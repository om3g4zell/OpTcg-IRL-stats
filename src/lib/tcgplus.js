import { isHistoryShape, parseHistory } from './rounds.js';

export const API_BASE = 'https://api.bandai-tcg-plus.com';
export const PAGE_SIZE = 20;

export class TcgplusError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = new.target.name;
    this.kind = kind;
  }
}

export class SignedOutError extends TcgplusError {
  constructor(message = 'TCG+ sign-in expired') {
    super('signed_out', message);
  }
}

export class OfflineError extends TcgplusError {
  constructor(message = 'Could not reach TCG+') {
    super('offline', message);
  }
}

export class ChangedError extends TcgplusError {
  constructor(message = 'TCG+ answered in an unexpected shape') {
    super('changed', message);
  }
}

export class ServerError extends TcgplusError {
  constructor(status) {
    super('unknown', `TCG+ answered with status ${status}`);
    this.status = status;
  }
}

function abortError(signal) {
  return signal.reason instanceof Error ? signal.reason : new DOMException('Sync stopped', 'AbortError');
}

async function getJson(path, token, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (signal?.aborted) throw abortError(signal);
  let response;
  try {
    response = await fetchImpl(API_BASE + path, {
      method: 'GET',
      headers: { 'X-Authentication': token ?? '', Accept: 'application/json' },
      signal
    });
  } catch {
    if (signal?.aborted) throw abortError(signal);
    throw new OfflineError();
  }
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (response.status === 404 || response.status === 410)
    throw new ChangedError(`TCG+ answered with status ${response.status}`);
  if (!response.ok) throw new ServerError(response.status);
  try {
    return await response.json();
  } catch {
    if (signal?.aborted) throw abortError(signal);
    throw new ChangedError('TCG+ answered with something that is not JSON');
  }
}

export function eventListPath(offset) {
  const query = `favorite=0&game_title_id=&limit=${PAGE_SIZE}&offset=${offset}&past_event_display_flg=1&selected_tab=3`;
  return `/api/user/my/event?${query}`;
}

export async function listMyEvents(token, { fetchImpl, signal, beforeRequest } = {}) {
  const events = [];
  let pages = 0;
  const seen = new Set();
  let offset = 0;
  let total = Infinity;
  while (offset < total) {
    if (beforeRequest) await beforeRequest();
    const json = await getJson(eventListPath(offset), token, { fetchImpl, signal });
    const page = json?.success;
    if (!page || !Array.isArray(page.events) || page.total == null || !Number.isSafeInteger(Number(page.total)) || Number(page.total) < 0) {
      throw new ChangedError('Event list has an unexpected shape');
    }
    pages++;
    total = Math.max(Number(page.total), pages === 1 ? 0 : total);
    const before = seen.size;
    for (const event of page.events) seen.add(String(event?.id));
    if (page.events.length && seen.size === before) throw new ChangedError('Repeated history page');
    events.push(...page.events);
    if (!page.events.length && offset < total) throw new ChangedError('Incomplete event list');
    if (!page.events.length) break;
    offset += page.events.length;
  }
  return { events, pages, total };
}

function nonNegativeInt(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  return String(value).trim() && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function attendanceFrom(data) {
  return {
    registered: nonNegativeInt(data?.count_applicants ?? data?.event?.count_applicants),
    capacity: nonNegativeInt(data?.event?.max_join_count ?? data?.max_join_count) || null
  };
}

export async function getAttendance(token, eventId, { fetchImpl, signal } = {}) {
  const json = await getJson('/api/user/event/' + encodeURIComponent(eventId), token, { fetchImpl, signal });
  if (String(json?.success?.event?.id) !== String(eventId)) throw new ChangedError();
  return attendanceFrom(json.success);
}

export async function getHistory(token, eventId, { fetchImpl, signal } = {}) {
  const json = await getJson(`/api/user/event/${encodeURIComponent(eventId)}/history`, token, {
    fetchImpl,
    signal
  });
  if (!isHistoryShape(json?.success)) throw new ChangedError('Match history has an unexpected shape');
  return { ...parseHistory(json.success), ...attendanceFrom(json.success) };
}
