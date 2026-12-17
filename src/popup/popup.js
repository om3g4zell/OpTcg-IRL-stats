import { ext } from '../shared/extension.js';
import { finishSummary } from '../shared/finishes.js';
import { scopeSwitch } from '../shared/scope.js';
import { tally, winRate, formatPct, formatRecord, formatPlacement, shortName } from '../lib/stats.js';
import { selectPeriod, getResults, onResultsChange } from '../lib/drops.js';
import { getSession, hasRecapData, SESSION_KEY } from '../lib/store.js';

const TCGPLUS_URL = 'https://www.bandai-tcg-plus.com/';
const SYNC_COOLDOWN_MS = 10 * 60 * 1000;
const SECONDS_PER_EVENT = 0.7;
const MAX_NEW_RESULTS = 3;
const ROUND_CODES = new Set(['W', 'L', 'D', 'B']);
const FAILURE_TEXT = {
  signed_out: 'Your TCG+ sign-in expired.',
  offline: "You're offline.",
  changed: 'TCG+ changed something Recap reads.',
  unknown: 'Something went wrong.'
};
const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC'
});

const titleEl = document.getElementById('title');
const statusEl = document.getElementById('status');
const bodyEl = document.getElementById('body');
const warningIcon = document.getElementById('warning-icon');
const scopes = scopeSwitch();
document.querySelector('.brand').append(scopes.node);

let recap = null;
let allResults;
let period = 'all';
function setResults(data) {
  allResults = data;
  if (!data.years.includes(period)) period = 'all';
  recap = selectPeriod(data, period);
}
let session = null;
let notice = null;
let mounted = null;
let tickTimer = 0;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'className') node.className = value;
    else if (key === 'onClick') node.addEventListener('click', value);
    else node.setAttribute(key, String(value));
  }
  node.append(...children);
  return node;
}

function actionButton(className, label, key, onClick) {
  return el('button', { type: 'button', className, 'data-key': key, text: label, onClick });
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function send(type) {
  try {
    await ext().runtime.sendMessage({ type, year: period });
    return true;
  } catch {
    notice = "Recap didn't respond. Close this popup and try again.";
    render({ rebuild: false });
    return false;
  }
}

function openSignIn() {
  ext().tabs.create({ url: TCGPLUS_URL });
}

async function checkSignedIn() {
  if (!(await send('sync'))) return;
  await load();
  if (currentView() !== 'signed_out') return;
  notice = 'Still signed out. Sign in on the TCG+ tab, then check again.';
  render({ rebuild: false });
}

async function load() {
  [allResults, session] = await Promise.all([getResults('all'), getSession()]);
  setResults(allResults);
}

function currentView() {
  const state = recap?.sync?.state;
  if (state === 'syncing') return 'syncing';
  if (state === 'failed') return 'failed';
  if (state === 'signed_out') return 'signed_out';
  if (!session?.token && !hasRecapData(recap)) return 'signed_out';
  return 'idle';
}

function timeLeftText(done, total) {
  if (total <= 0) return 'Looking up your events on TCG+.';
  const seconds = Math.ceil(Math.max(0, total - done) * SECONDS_PER_EVENT);
  if (seconds <= 5) return 'A few seconds left.';
  if (seconds < 60) return `About ${Math.ceil(seconds / 5) * 5} seconds left.`;
  return `About ${Math.ceil(seconds / 60)} min left.`;
}

function lastSyncedText(lastSuccessMs) {
  if (Number.isNaN(lastSuccessMs)) return 'Not synced yet';
  const minutes = Math.max(1, Math.floor((Date.now() - lastSuccessMs) / 60000));
  if (minutes < 60) return `Last synced ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Last synced ${plural(hours, 'hour')} ago`;
  return `Last synced ${plural(Math.floor(hours / 24), 'day')} ago`;
}

function formatDate(isoDate) {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  return Number.isNaN(ms) ? '' : DATE_FORMAT.format(ms);
}

function mountSignedOut() {
  const check = actionButton('text-btn', "I've signed in, check again", 'check-sign-in', checkSignedIn);
  if (hasRecapData(recap) || recap?.absent?.length) {
    return {
      rebuildOnChange: false,
      blocks: [
        el('div', { className: 'stack' }, [
          el('div', { className: 'row' }, [
            actionButton('btn-primary', 'Open TCG+', 'open-sign-in', openSignIn),
            actionButton('btn-secondary', 'Open my stats', 'open-stats', () => send('openStats'))
          ]),
          check
        ])
      ],
      update: () => ({
        title: 'Open TCG+ to sync',
        status: 'Recap syncs while you are signed in to TCG+. Your password never goes to Recap.'
      })
    };
  }
  return {
    rebuildOnChange: false,
    blocks: [
      el('div', { className: 'stack' }, [
        actionButton('btn-primary', 'Open TCG+ sign-in', 'open-sign-in', openSignIn),
        check
      ])
    ],
    update: () => ({ title: 'Sign in to Bandai TCG+', status: 'Your password never goes to Recap.' })
  };
}

function mountSyncing() {
  const count = el('span', { className: 'progress-count num' });
  const fill = el('div', { className: 'progress-fill' });
  const bar = el(
    'div',
    {
      className: 'progress-track',
      role: 'progressbar',
      'aria-label': 'Match history',
      'aria-valuemin': 0
    },
    [fill]
  );
  const stop = actionButton('btn-secondary', 'Stop', 'stop', () => send('stop'));
  return {
    rebuildOnChange: false,
    blocks: [
      el('div', { className: 'progress' }, [
        el('div', { className: 'progress-head' }, [
          el('span', { className: 'progress-label', text: 'Match history' }),
          count
        ]),
        bar
      ]),
      stop
    ],
    update() {
      const total = recap.sync.total ?? 0;
      const done = Math.min(recap.sync.done ?? 0, total);
      const progressText = total > 0 ? `${done} of ${plural(total, 'event')}` : 'Finding your events';
      count.textContent = progressText;
      bar.setAttribute('aria-valuetext', progressText);
      if (total > 0) {
        bar.setAttribute('aria-valuemax', total);
        bar.setAttribute('aria-valuenow', done);
      } else {
        bar.removeAttribute('aria-valuemax');
        bar.removeAttribute('aria-valuenow');
      }
      fill.style.width = total > 0 ? `${(done / total) * 100}%` : '0%';
      stop.textContent = done > 0 ? `Stop (keeps ${plural(done, 'event')})` : 'Stop';
      return { title: 'Syncing your history', status: timeLeftText(done, total) };
    }
  };
}

function mountFailed() {
  const { sync } = recap;
  const kind = Object.hasOwn(FAILURE_TEXT, sync.error?.kind) ? sync.error.kind : 'unknown';
  const total = sync.total ?? 0;
  const kept = sync.keptCount ?? sync.done ?? 0;
  const keptLine =
    total > 0
      ? `${kept} of ${plural(total, 'event')} synced and kept`
      : 'Results you already had are kept';
  const retry = (className) => actionButton(className, 'Try again', 'retry', () => send('sync'));
  const actions =
    kind === 'signed_out'
      ? [actionButton('btn-primary', 'Sign in to TCG+', 'sign-in', openSignIn), retry('btn-secondary')]
      : [retry('btn-primary')];
  return {
    rebuildOnChange: true,
    blocks: [
      el('p', { className: 'note num', text: keptLine }),
      el('div', { className: 'row' }, actions),
      actionButton('btn-secondary', 'Open my stats', 'open-stats', () => send('openStats'))
    ],
    update: () => ({ title: "Sync didn't finish", status: FAILURE_TEXT[kind], warning: true })
  };
}

function resultItem(event) {
  const meta = [
    formatDate(event.date),
    event.original || event.rank ? formatPlacement(event) :
      event.registered != null ? event.registered + ' registered' : null,
    formatRecord(tally([event]))
  ]
    .filter(Boolean)
    .join(' · ');
  const squares = event.rounds
    .filter((r) => ROUND_CODES.has(r))
    .map((r) => el('span', { className: `sq sq-${r}` }));
  return el('li', {}, [
    el('span', { className: 'result-name', text: shortName(event.name, event.city) }),
    el('span', { className: 'result-meta num' }, [
      el('span', { text: meta }),
      el('span', { className: 'squares', 'aria-hidden': 'true' }, squares)
    ])
  ]);
}

function newResults(events) {
  const fresh = events.filter((e) => e.isNew).sort((a, b) => b.date.localeCompare(a.date));
  if (fresh.length === 0) return null;
  const shown = fresh.length > MAX_NEW_RESULTS ? fresh.slice(0, MAX_NEW_RESULTS - 1) : fresh;
  const children = [
    el('h2', { className: 'section-title', text: 'New since last sync' }),
    el('ul', { className: 'results' }, shown.map(resultItem))
  ];
  if (shown.length < fresh.length) {
    children.push(
      el('p', { className: 'more', text: `+${fresh.length - shown.length} more in your stats` })
    );
  }
  return el('section', { className: 'stack' }, children);
}

function statTiles(events, year) {
  const t = tally(events);
  const tile = (value, label, valueClass) =>
    el('div', { className: 'tile' }, [
      el('div', { className: `${valueClass} num`, text: value }),
      el('div', { className: 'tile-label', text: label })
    ]);
  return el('div', { className: 'tiles' }, [
    tile(formatPct(winRate(t)), `${year} win rate`, 'tile-value is-rate'),
    tile(formatRecord(t), `${year} record`, 'tile-value')
  ]);
}

function mountIdle() {
  const events = recap?.events ?? [];
  const year = period === 'all' ? 'All years' : period;
  const tabs = el('nav', { className: 'periods', 'aria-label': 'Season' },
    ['all', ...[...new Set(recap.years)].sort((a,b) => b-a)].map(value =>
      el('button', { type: 'button', text: value === 'all' ? 'All years' : String(value),
        'aria-pressed': String(period === value), 'data-key': 'period-' + value,
        onClick: () => { period = value; setResults(allResults); render(); }
      })
    ));
  const coverage = recap.coverage;
  const summary = el('small', { className: 'note', text: coverage
    ? 'TCG+ · ' + coverage.read + ' / ' + coverage.total + ' results · ' + coverage.pages + ' pages before filters' + (coverage.cached == null ? '' : ' · ' + coverage.cached + ' cached')
    : 'Sync to load all seasons' });
  const syncNow = actionButton(
    events.length ? 'text-btn' : 'btn-primary',
    'Sync now',
    'sync-now',
    () => {
      if (syncNow.getAttribute('aria-disabled') !== 'true') send('sync');
    }
  );
  const blocks = events.length
    ? [
        newResults([...recap.majors, ...recap.locals]),
        statTiles(events, year),
        finishSummary(events),
        el('div', { className: 'stack' }, [
          el('div', { className: 'row' }, [
            actionButton('btn-primary', 'Share PDF / PNG', 'open-card', () => send('openCard')),
            actionButton('btn-secondary', 'Open my stats', 'open-stats', () => send('openStats'))
          ]),
          syncNow
        ])
      ]
    : recap?.absent?.length
      ? [
          el('p', { className: 'note', text: 'All events are marked “Did not attend”.' }),
          actionButton('btn-secondary', 'Open my stats', 'open-stats', () => send('openStats')),
          syncNow
        ]
      : [
          el('p', { className: 'note', text: `No eligible ${recap.scope === 'locals' ? 'local' : 'tournament'} results in ${year} yet.` }),
          actionButton('btn-secondary', 'Open my stats · All years', 'open-stats', () => send('openStats')),
          syncNow
        ];
  return {
    rebuildOnChange: true,
    blocks: [tabs, summary, ...blocks.filter(Boolean)],
    update() {
      const lastSuccessMs = Date.parse(recap.sync.lastSuccessAt);
      const waitMs = Number.isNaN(lastSuccessMs)
        ? 0
        : Math.min(SYNC_COOLDOWN_MS, lastSuccessMs + SYNC_COOLDOWN_MS - Date.now());
      const coolingDown = waitMs > 0;
      if (coolingDown) {
        syncNow.setAttribute('aria-disabled', 'true');
        syncNow.setAttribute('aria-describedby', 'status');
      } else {
        syncNow.removeAttribute('aria-disabled');
        syncNow.removeAttribute('aria-describedby');
      }
      return {
        title: period === 'all' ? 'All years' : `Your ${year} recap`,
        status: coolingDown
          ? `Up to date · Sync now available in ${Math.ceil(waitMs / 60000)} min`
          : lastSyncedText(lastSuccessMs),
        refreshInMs: coolingDown ? (waitMs % 60000 || 60000) + 50 : 60000
      };
    }
  };
}

const MOUNTS = {
  signed_out: mountSignedOut,
  syncing: mountSyncing,
  failed: mountFailed,
  idle: mountIdle
};

function mount(name) {
  const active = document.activeElement;
  const hadFocus = bodyEl.contains(active);
  const focusKey = hadFocus ? active.dataset.key : undefined;
  mounted = { name, ...MOUNTS[name]() };
  bodyEl.replaceChildren(...mounted.blocks);
  if (!hadFocus) return;
  const sameControl = focusKey ? bodyEl.querySelector(`[data-key="${focusKey}"]`) : null;
  (sameControl ?? titleEl).focus();
}

function render({ rebuild = true } = {}) {
  clearTimeout(tickTimer);
  const name = currentView();
  if (mounted?.name !== name || (rebuild && mounted.rebuildOnChange)) mount(name);
  const view = mounted.update();
  scopes.node.hidden = name !== 'idle';
  scopes.update(recap);
  titleEl.textContent = view.title;
  warningIcon.toggleAttribute('hidden', !view.warning);
  const status = notice ?? view.status;
  if (statusEl.textContent !== status) statusEl.textContent = status;
  if (view.refreshInMs) tickTimer = setTimeout(() => render({ rebuild: false }), view.refreshInMs);
}

await load();
render();

onResultsChange((next) => {
  setResults(next);
  notice = null;
  render();
}, 'all');

ext().storage.onChanged.addListener((changes, area) => {
  if (area !== 'session' || !(SESSION_KEY in changes)) return;
  session = changes[SESSION_KEY].newValue ?? null;
  notice = null;
  render();
});
