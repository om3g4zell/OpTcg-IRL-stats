import { ext } from '../shared/extension.js';
import { resolveVenue } from './venues.js';
import { getRecap } from './store.js';
import { classifyText, isLocal, typeBySize } from './classify.js';

const PREFIX = 'drop:';
const ABSENT = 'absent:';
const SCOPE = 'scope';

function dropKey(recap, event, prefix = PREFIX) {
  return prefix + JSON.stringify([recap.playerName, Number(event.date.slice(0, 4)), event.id]);
}

export function applyDrop(original, last) {
  if (!Number.isInteger(last) || last < 1 || last > original.rounds.length) return original;
  return { ...original, original, rank: null, opponents: original.opponents?.slice(0, last), rounds: original.rounds.slice(0, last) };
}

export async function saveDrop(recap, event, last) {
  const key = dropKey(recap, event);
  if (last === null) return ext().storage.local.remove(key);
  const original = event.original ?? event;
  if (applyDrop(original, last) === original) throw new RangeError('Invalid round');
  await ext().storage.local.set({ [key]: last });
}

export async function setAbsent(recap, event, absent) {
  const key = dropKey(recap, event, ABSENT);
  if (!absent) return ext().storage.local.remove(key);
  await ext().storage.local.set({ [key]: true });
}

export async function setScope(scope) {
  await ext().storage.local.set({ [SCOPE]: scope });
}

export function selectPeriod(results, year) {
  const within = e => year === 'all' || Number(e.date.slice(0, 4)) === year;
  const majors = results.majors.filter(within);
  const locals = results.locals.filter(within);
  const events = results.scope === 'locals' ? locals : majors;
  return { ...results, year, majors, locals, events, absent: results.absent.filter(within),
    issues: (results.issues ?? []).filter(within) };
}

export async function getResults(period = Number(new URLSearchParams(globalThis.location?.search).get('year')) || null) {
  const recap = await getRecap();
  const keys = recap.events.map((event) => dropKey(recap, event));
  const absentKeys = recap.events.map((event) => dropKey(recap, event, ABSENT));
  const drops = await ext().storage.local.get([SCOPE, ...keys, ...absentKeys]);
  const majors = [];
  const locals = [];
  const absent = [];
  recap.events.forEach((raw, i) => {
    // Reclassify cached results offline, including old size-based promotions.
    // The next incremental sync also saves the new type with the original rounds.
    const type = isLocal(raw) ? classifyText('', raw.name) : null;
    const updated = type === 'treasure_cup' || type === 'store_championship';
    const category = typeBySize(updated ? type : raw.type, raw.registered, raw.name);
    const event = resolveVenue(category === raw.type ? raw : { ...raw, type: category });
    const group = drops[absentKeys[i]] === true ? absent : isLocal(event) ? locals : majors;
    group.push(applyDrop(event, drops[keys[i]]));
  });
  const scope = drops[SCOPE] ?? (locals.length && !majors.length ? 'locals' : 'majors');
  const inLocals = scope === 'locals';
  return selectPeriod({
    ...recap,
    years: [recap.year, ...(recap.coverage?.years ?? []), ...[...recap.events, ...(recap.issues ?? [])].map(e => Number(e.date.slice(0, 4)))],
    scope,
    majors,
    locals,
    events: inLocals ? locals : majors,
    absent: absent.filter((event) => isLocal(event) === inLocals)
  }, period ?? recap.year);
}

export function onResultsChange(callback, period) {
  let revision = 0;
  const listener = async (changes, area) => {
    if (
      area !== 'local' ||
      !Object.keys(changes).some(
        (key) =>
          key === 'recap' || key === SCOPE || key.startsWith(PREFIX) || key.startsWith(ABSENT)
      )
    )
      return;
    const current = ++revision;
    const results = await getResults(period);
    if (current === revision) callback(results);
  };
  ext().storage.onChanged.addListener(listener);
  return () => ext().storage.onChanged.removeListener(listener);
}
