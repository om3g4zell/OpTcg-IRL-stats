export const BYE_MARK = 'BYE@@@';

function isSet(flag) {
  return flag === true || flag === 1 || flag === '1' || flag === 'true';
}

function count(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function isBye(round) {
  const opponents = Array.isArray(round.opponent_users) ? round.opponent_users : [];
  return opponents.some((o) => typeof o?.player_name === 'string' && o.player_name.includes(BYE_MARK));
}

export function roundCode(round) {
  if (isBye(round)) return 'B';
  const w = count(round.win_count);
  const l = count(round.lose_count);
  const d = count(round.draw_count);
  if (isSet(round.is_win) || w > l) return 'W';
  if (isSet(round.is_both_lose) || l > w) return 'L';
  if (d > 0) return 'D';
  return 'L';
}

function roundNumber(round, index) {
  const n = Number(round.round_no);
  return Number.isFinite(n) ? n : index + 1;
}

function sortedRounds(rounds) {
  return rounds
    .map((round, index) => ({ n: roundNumber(round, index), index, round, code: roundCode(round) }))
    .sort((a, b) => a.n - b.n || a.index - b.index);
}

export function roundCodes(rounds) {
  return sortedRounds(rounds).map(r => r.code);
}

// Never group players by nickname or by a tournament-specific entry ID.
function opponentFor({round,code}) {
  const users = round.opponent_users;
  if (code === 'B' || !Array.isArray(users) || users.length !== 1) return null;
  const opponent = users[0];
  const value = opponent?.member_number ?? opponent?.membership_number ??
    opponent?.member_no ?? opponent?.membership_no ?? opponent?.bandai_id ??
    opponent?.bandai_namco_id ?? opponent?.member_id;
  const id = String(value ?? '').trim();
  if (!/^[0-9]{1,10}$/.test(id) || Number(id) === 0) return null;
  return {id:id.padStart(10,'0'), name:String(opponent.player_name ?? '').trim()};
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isHistoryShape(success) {
  if (!isObject(success)) return false;
  if (success.user != null && typeof success.user !== 'object') return false;
  if (success.rounds == null) return true;
  return Array.isArray(success.rounds) && success.rounds.every(isObject);
}

export function parseHistory(success) {
  const ordered = sortedRounds(success.rounds ?? []);
  const rawRank = success.user?.rank;
  const rank = rawRank == null || rawRank === '' ? null : Number(rawRank);
  return {
    rank: Number.isInteger(rank) && rank > 0 ? rank : null,
    rounds: ordered.map(r => r.code),
    opponents: ordered.map(opponentFor)
  };
}
