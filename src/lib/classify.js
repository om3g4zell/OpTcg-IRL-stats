export const ONE_PIECE_GAME_ID = '4';

function normalizedTitle(series, title) {
  return [series, title].join(' ').normalize('NFKD')
    .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const EXTRA_GRAND_BATTLE = /\b(?:extra\s*(?:regulation\s*)?grand\s*battles?|EGB|ERGB)\b/i;

const EXCLUDED = [
  /DO NOT USE/i,
  /\bPre\s*Region/i,
  /\bStore (?:Regional|Treasure|Extra (?:Regulation )?Grand Battle|EGB|ERGB)/i,
  /\bfor Stores?\b/i,
  /Online/i
];

// Not majors Recap recognizes, but not store events either.
const NOT_LOCAL = [/DO NOT USE/i, /Online/i, /\bFest\b/i, /World (?:Final|Championship)/i];

export function isSideEvent(name) {
  return /\bSide\s*Events?\b/i.test(normalizedTitle('', name));
}

export function typeBySize(type, registered, name) {
  if (isSideEvent(name)) return classifyText('', name) === 'treasure_cup' ? 'treasure_cup' : 'local';
  return type === 'local' && registered >= 64 ? 'large_event' : type;
}

export function isLocal(event) {
  return event.type === 'local';
}

export function classifyText(seriesTitle, title) {
  const text = normalizedTitle(seriesTitle, title);
  if (isSideEvent(text)) {
    if (/DO NOT USE|Online/i.test(text)) return null;
    return /\bTreasure\s*Cups?\b/i.test(text) ? 'treasure_cup' : null;
  }
  if (EXCLUDED.some((pattern) => pattern.test(text))) return null;
  if (/\bStore\s*Championships?\b/i.test(text)) return 'store_championship';
  if (/\b(?:LCQ|Last[\s-]+Chance[\s-]+Qualifiers?)\b/i.test(text)) return 'lcq';
  if (/\bFlame[\s‐‑–-]+Flame\s+Fruit\s+Coliseum\b/i.test(text)) return 'flame_flame';
  if (EXTRA_GRAND_BATTLE.test(text)) return 'extra_grand_battle';
  if (/Championship/i.test(text) && /Finals/i.test(text)) return 'championship_finals';
  if (/\b(?:regionals?|regionaux|regionales?|regionalchampionships?)\b/i.test(text)) return 'regional';
  if (/\bTreasure\s*Cups?\b/i.test(text)) return 'treasure_cup';
  return null;
}

export function isCanceled(event) {
  return event.is_canceled === true || event.is_canceled === 1 || event.is_canceled === '1';
}

function frenchOnePiece(event) {
  const text = normalizedTitle(event.event_series_title, event.title);
  return /\b(?:fr|fra|french|francais(?:e)?|vf|evenement de sortie)\b/i.test(text) &&
    /\b(?:one\s*piece|combat des heroines|fetes? des decks pour debutants)\b/i.test(text);
}

// Use explicit French One Piece titles from this history to identify shorter titles.
export function gameIdsForHistory(events) {
  const ids = new Set([ONE_PIECE_GAME_ID]);
  for (const event of events) {
    const id = String(event.game_title_id);
    if (/^[1-9]\d*$/.test(id) && frenchOnePiece(event)) ids.add(id);
  }
  return ids;
}

export function isOnePiece(event, ids) {
  const id = String(event.game_title_id);
  return id === ONE_PIECE_GAME_ID || ids?.has(id) || frenchOnePiece(event);
}

export function classifyEvent(event, ids) {
  if (!isOnePiece(event, ids) || isCanceled(event)) return null;
  const label = normalizedTitle(event.event_series_title, event.title);
  if (/\bcard fest\b.*\bretail\b/i.test(label)) return null;
  const major = classifyText(event.event_series_title, event.title);
  if (major) return major;
  return NOT_LOCAL.some((pattern) => pattern.test(label)) ? null : 'local';
}

export function eventDate(event) {
  const start = typeof event.start_datetime === 'string' ? event.start_datetime : '';
  const iso = start.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if (iso) return iso.slice(1).join('-');
  const french = start.match(/^(?:\S+\s+)?(\d{2})\/(\d{2})\/(\d{4})/);
  return french ? french.slice(1).reverse().join('-') : null;
}

export function eventName(event) {
  const title = (event.title ?? '').trim();
  const series = (event.event_series_title ?? '').trim();
  if (!series || (classifyText('', title) && !isSideEvent(series))) return title || series;
  if (title.toLowerCase().includes(series.toLowerCase())) return title;
  return title ? `${series} ${title}` : series;
}

const STREET_PREFIX =
  /^\d+[\w\s.'-]*?\b(?:Rd|Road|St|Street|Ave|Avenue|Blvd|Boulevard|Dr|Drive|Way|Pkwy|Parkway|Ln|Lane|Hwy|Highway|Ct|Court|Pl|Place)\.?,?\s+/i;

export function cityOf(cityCode) {
  if (typeof cityCode !== 'string') return null;
  const city = cityCode.replace(STREET_PREFIX, '').trim();
  return city || cityCode.trim() || null;
}

function regionOf(prefCode) {
  if (typeof prefCode !== 'string') return null;
  const dash = prefCode.indexOf('-');
  return (dash >= 0 ? prefCode.slice(dash + 1) : prefCode) || null;
}

export function recapCandidate(event, ids) {
  const type = classifyEvent(event, ids);
  const date = eventDate(event);
  if (event.id == null || !type || !date) return null;
  return {
    id: event.id,
    date,
    name: eventName(event),
    type,
    city: cityOf(event.city_code),
    region: regionOf(event.pref_code),
    country: event.country_code || null,
    organizer: event.organizer_name || null
  };
}
