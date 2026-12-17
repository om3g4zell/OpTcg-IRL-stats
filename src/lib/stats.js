import { isLocal } from './classify.js';

export const TYPE_LABEL = {
  regional: 'Regionals',
  treasure_cup: 'Treasure Cups',
  store_championship: 'Store Championships',
  extra_grand_battle: 'Extra Grand Battles',
  championship_finals: 'Championship Finals',
  lcq: 'Last Chance Qualifiers',
  flame_flame: 'Flame-Flame Fruit Coliseum',
  large_event: '64+ registrations',
  local: 'Locals'
};

export function formatPlacement(event) {
  if (event.original) return 'DNF';
  if (event.rank == null) return '—';
  return event.registered > 0 ? event.rank + ' / ' + event.registered : ordinal(event.rank);
}

export function registrationText(event) {
  const count = event.registered ?? '—';
  return count + ' registered' + (event.capacity ? ' · ' + event.capacity + ' places' : '');
}

function countRanks(events, groups) {
  for (const { rank } of events) {
    if (!Number.isInteger(rank) || rank < 1) continue;
    const group = groups.find(({ limit }) => rank <= limit);
    if (group) group.count++;
  }
  return groups;
}

// Locals are small, so they get their own tiers.
export function finishCounts(events) {
    if (events.length && events.every(isLocal))
        return countRanks(events, [
            { label: 'Wins', limit: 1, range: '1', count: 0 },
            { label: 'Top 3', limit: 3, range: '2–3', count: 0 },
            { label: 'Top 8', limit: 8, range: '4–8', count: 0 }
        ]);

    const eligible = events.filter(
        (e) => !(e.type === 'large_event' && (e.rounds?.length ?? 0) <= 4) && !(e.type === 'store_championship')
    );

    return countRanks(eligible, [
        { label: 'Top 8', limit: 8, range: '1–8', count: 0 },
        { label: 'Top 16', limit: 16, range: '9–16', count: 0 },
        { label: 'Top 64', limit: 64, range: '17–64', count: 0 }
    ]);
}

export function tally(events) {
  const t = { w: 0, l: 0, d: 0, b: 0, games: 0 };
  for (const event of events) {
    for (const r of event.rounds) {
      if (r === 'W') t.w += 1;
      else if (r === 'L') t.l += 1;
      else if (r === 'D') t.d += 1;
      else if (r === 'B') t.b += 1;
    }
  }
  t.games = t.w + t.l + t.d;
  return t;
}

export function winRate(t) {
  return t.games === 0 ? null : t.w / t.games;
}

export function formatPct(rate) {
  if (rate == null) return '—';
  if (rate === 1) return '100%';
  return `${(rate * 100).toFixed(1)}%`;
}

export function formatRecord(t) {
  return t.d > 0 ? `${t.w}–${t.l}–${t.d}` : `${t.w}–${t.l}`;
}

export function byType(events) {
  return Object.entries(TYPE_LABEL)
    .map(([type, label]) => {
      const t = tally(events.filter((e) => e.type === type));
      return {
        type,
        label,
        w: t.w,
        l: t.l,
        d: t.d,
        games: t.games,
        rate: winRate(t),
        count: events.filter((e) => e.type === type).length
      };
    })
    .filter((row) => row.count > 0);
}

export function byStore(events) {
  const stores = new Map();
  for (const event of events) {
    const store = event.organizer || 'Unknown store';
    if (!stores.has(store)) stores.set(store, []);
    stores.get(store).push(event);
  }
  return [...stores]
    .map(([label, played]) => {
      const t = tally(played);
      return { type: 'local', label, ...t, rate: winRate(t), count: played.length };
    })
    .sort((a, b) => b.count - a.count || b.w - a.w);
}

export function bestStores(events, n) {
  return byStore(events)
    .filter((store) => store.games > 0)
    .sort((a, b) => b.rate - a.rate || b.games - a.games)
    .slice(0, n);
}

export function bestRecords(events, n) {
  return events
    .map((event) => {
      const t = tally([event]);
      return { event, w: t.w, l: t.l, d: t.d, record: formatRecord(t) };
    })
    .filter(({ w, l, d }) => w + l + d > 0)
    .sort((a, b) => {
      const placement = (a.event.rank ?? Infinity) - (b.event.rank ?? Infinity);
      return placement || b.w / (b.w + b.l + b.d) - a.w / (a.w + a.l + a.d) || b.w - a.w;
    })
    .slice(0, n);
}

export function winningRecordCount(events) {
  return events.filter((event) => {
    const t = tally([event]);
    return t.w > t.l;
  }).length;
}

export function cityCount(events) {
  return new Set(events.filter((e) => e.city?.trim()).map(cityKey)).size;
}

export function cityKey(event) {
  return [event.country, event.region, event.city].map((s) => (s ?? '').trim().toLowerCase()).join('|');
}

export function ordinal(n) {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]);
}

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
const DATE_PATTERN = new RegExp(
  `\\b(?:${MONTHS})\\.?\\s*\\d{1,2}(?:\\s*-\\s*\\d{1,2})?,?\\s*\\d{4}\\b`,
  'gi'
);
const MONTH_WORD = new RegExp(`(?:^|[\\s-])(?:${MONTHS})(?=$|[\\s-])`, 'gi');

export function shortName(name, city) {
  let s = ` ${name} `;
  s = s.replace(/\s+at\s+.*$/i, ' ');
  s = s.replace(DATE_PATTERN, ' ');
  s = s.replace(MONTH_WORD, ' ');
  s = s.replace(/\bOne Piece(?: Card Game)?\b/gi, ' ');
  s = s.replace(/\b(?:Offline|Online|Canada|USA|United States)\b/gi, ' ');
  s = s.replace(/\bEvents\b/g, ' ');
  if (city) s = s.split(city).join(' ');
  s = s.replace(/\bRegionals\b/gi, 'Regional');
  s = s
    .replace(/[:\/]/g, ' ')
    .replace(/\s-\s|\s-|-\s/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^[-–,\s]+|[-–,\s]+$/g, '');
  const words = s.split(' ');
  const deduped = words.filter(
    (word, i) => i === 0 || word.toLowerCase() !== words[i - 1].toLowerCase()
  );
  const base = deduped.join(' ') || name;
  return city ? `${base}, ${city}` : base;
}

export function byOpponent(events) {
  const opponents = new Map();
  let unassigned = 0;
  for (const event of events) {
    event.rounds.forEach((code, index) => {
      if (!['W','L','D'].includes(code)) return;
      const opponent = event.opponents?.[index];
      if (!opponent?.id) { unassigned++; return; }
      const {id, name} = opponent;
      if (!opponents.has(id)) opponents.set(id,{id, names:new Set(), matches:[], w:0, l:0, d:0, games:0});
      const row = opponents.get(id);
      if (name) row.names.add(name);
      row[code.toLowerCase()]++;
      row.games++;
      row.matches.push({date:event.date, event:event.name, round:index+1, code, name});
    });
  }
  const rows = [...opponents.values()];
  for (const row of rows) {
    row.matches.sort((a,b) => b.date.localeCompare(a.date) || b.round-a.round);
    row.name = row.matches.find(m => m.name)?.name || 'Unknown player';
    row.rate = winRate(row);
  }
  rows.sort((a,b) => b.games-a.games || b.rate-a.rate || a.name.localeCompare(b.name));
  return {rows, unassigned};
}
