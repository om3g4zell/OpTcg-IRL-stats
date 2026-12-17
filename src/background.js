import { ext } from './shared/extension.js';
import { runSync } from './lib/sync.js';
import { getRecap, setRecap, getSession, setSession, includeArchives } from './lib/store.js';

const SYNC_COOLDOWN_MS = 10 * 60 * 1000;
const TCGPLUS_ORIGIN = 'https://www.bandai-tcg-plus.com';
const PAGES = { openStats: 'src/stats/stats.html', openCard: 'src/card/card.html' };

let running = null;

function isRecent(iso) {
  const at = Date.parse(iso ?? '');
  return Number.isFinite(at) && Date.now() - at < SYNC_COOLDOWN_MS;
}

function fromExtensionPage(sender) {
  return (
    sender.id === ext().runtime.id &&
    typeof sender.url === 'string' &&
    sender.url.startsWith(ext().runtime.getURL(''))
  );
}

function fromTcgplus(sender) {
  if (sender.id !== ext().runtime.id || !sender.tab) return false;
  try {
    return (sender.origin ?? new URL(sender.url).origin) === TCGPLUS_ORIGIN;
  } catch {
    return false;
  }
}

function textOrNull(value) {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function markNeedsTcgplus() {
  return setRecap({ sync: { state: 'signed_out', error: null } });
}

async function startSync(refresh = false) {
  if (running) return { ok: false, reason: 'running' };
  const controller = new AbortController();
  running = controller;
  try {
    const session = await getSession();
    if (!session?.token) {
      await markNeedsTcgplus();
      return { ok: false, reason: 'signed_out' };
    }
    const year = new Date().getFullYear();
    const previous = await includeArchives(await getRecap());
    if (session.userName && previous.playerName && session.userName !== previous.playerName) {
      previous.events = [];
      previous.issues = [];
      previous.coverage = null;
      previous.sync.lastSuccessAt = null;
    }
    await setRecap({ sync: { state: 'syncing', done: 0, total: 0, error: null } });
    const result = await runSync({
      token: session.token,
      year,
      previous,
      refresh,
      playerName: session.userName ?? previous.playerName,
      signal: controller.signal,
      onProgress: ({ done, total }) => {
        setRecap({ sync: { state: 'syncing', done, total } }).catch(() => {});
      }
    });
    if (result.sync.error?.kind === 'signed_out') {
      await setSession({ ...session, token: null, seenAt: new Date().toISOString() });
    }
    await setRecap(result);
    return { ok: true, state: result.sync.state };
  } catch {
    await setRecap({
      sync: { state: 'failed', error: { kind: 'unknown', at: new Date().toISOString() } }
    }).catch(() => {});
    return { ok: false, reason: 'unknown' };
  } finally {
    running = null;
  }
}

async function onSession(message) {
  const session = {
    token: textOrNull(message.token),
    userName: textOrNull(message.userName),
    seenAt: new Date().toISOString()
  };
  await setSession(session);
  if (!session.token) return { ok: true };
  const recap = await getRecap();
  if (running) return { ok: true };
  if ((session.userName && session.userName !== recap.playerName) || !isRecent(recap.sync.lastSuccessAt)) {
    startSync();
    return { ok: true, syncing: true };
  }
  if (recap.sync.state === 'signed_out') await setRecap({ sync: { state: 'idle', error: null } });
  return { ok: true };
}

async function onManualSync(refresh = false) {
  if (running) return { ok: false, reason: 'running' };
  const recap = await getRecap();
  if (isRecent(recap.sync.lastSuccessAt)) return { ok: false, reason: 'cooldown' };
  const session = await getSession();
  if (!session?.token) {
    await markNeedsTcgplus();
    return { ok: false, reason: 'signed_out' };
  }
  startSync(refresh);
  return { ok: true };
}

async function handle(message, sender) {
  if (message?.type === 'tcgplusSession' && fromTcgplus(sender)) return onSession(message);
  if (!fromExtensionPage(sender)) return { ok: false, reason: 'ignored' };
  switch (message?.type) {
    case 'sync':
      return onManualSync();
    case 'fullSync':
      return onManualSync(true);
    case 'stop':
      running?.abort();
      return { ok: true, stopping: Boolean(running) };
    case 'openStats':
    case 'openCard':
      await ext().tabs.create({ url: ext().runtime.getURL(PAGES[message.type]) + (Number.isInteger(message.year) || message.year === 'all' ? '?year=' + message.year : '') });
      return { ok: true };
    default:
      return { ok: false, reason: 'unknown_message' };
  }
}

ext().runtime.onMessage.addListener((message, sender, sendResponse) => {
  handle(message, sender).then(sendResponse, () => sendResponse({ ok: false, reason: 'error' }));
  return true;
});

getRecap()
  .then((recap) => {
    if (recap.sync.state === 'syncing' && !running) {
      return setRecap({
        sync: { state: 'failed', error: { kind: 'unknown', at: new Date().toISOString() } }
      });
    }
  })
  .catch(() => {});
