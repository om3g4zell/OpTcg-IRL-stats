import { listMyEvents, getHistory, getAttendance, attendanceFrom } from './tcgplus.js';
import { recapCandidate, typeBySize, isLocal, eventDate, isCanceled, isOnePiece, ONE_PIECE_GAME_ID, gameIdsForHistory } from './classify.js';

// Version 2 added locals.
export const RECAP_VERSION = 2;

function stopReason(signal) {
  return signal.reason instanceof Error ? signal.reason : new DOMException('Sync stopped', 'AbortError');
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(stopReason(signal));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(stopReason(signal));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function pacer(delayMs, signal) {
  let last = -Infinity;
  return async () => {
    const wait = last + delayMs - Date.now();
    if (wait > 0) await sleep(wait, signal);
    if (signal?.aborted) throw stopReason(signal);
    last = Date.now();
  };
}

function byDate(a, b) {
  return (
    a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id), 'en', { numeric: true })
  );
}

function majorsFirst(a, b) {
  return isLocal(a) - isLocal(b) || byDate(a, b);
}

function isObject(value) {
  return value !== null && typeof value === 'object';
}

function uniqueById(items) {
  return [...new Map(items.map((item) => [String(item.id), item])).values()];
}

function newnessCheck(previous, year) {
  if (!previous?.sync?.lastSuccessAt || previous.year !== year) return () => false;
  const previousWasComplete = previous.syncedAt === previous.sync.lastSuccessAt;
  const known = new Set(
    (previous.events ?? []).filter((e) => previousWasComplete || !e.isNew).map((e) => String(e.id))
  );
  const localsAreNew = previous.version >= 2;
  return (event) => !known.has(String(event.id)) && (localsAreNew || !isLocal(event));
}

export async function runSync({
  token,
  year,
  previous = null,
  refresh = false,
  fetchImpl = globalThis.fetch,
  delayMs = 700,
  onProgress,
  signal,
  playerName,
  now = () => new Date()
}) {
  const previousEvents = previous?.events ?? [];
  const saved = new Map(previousEvents.map(e => [String(e.id), e]));
  // Empty histories are also known events. Keep the warning until a full refresh.
  const priorIssues = new Map((previous?.issues ?? [])
    .filter(e => e.reason === 'empty' || e.reason === 'unreadable')
    .map(e => [String(e.id), e]));
  const needsHistory = e => refresh || (!saved.has(String(e.id)) && !priorIssues.has(String(e.id)));
  const issues = [];
  const isNew = newnessCheck(previous, year);
  const pace = pacer(delayMs, signal);
  const played = [];
  const processed = new Set();
  let candidates = null;
  let coverage = previous?.coverage ?? null;

  let downloads = 0;
  let requested = 0;
  const report = () => onProgress?.({ done: downloads, total: requested });

  const storedRecap = () => ({
    year: previous?.year ?? year,
    syncedAt: previous?.syncedAt ?? null,
    events: previous?.events ?? []
  });

  const mergedRecap = (at) => {
    const kept = previousEvents.filter(e => !processed.has(String(e.id)));
    return {
      year,
      syncedAt: at,
      events: [...played, ...kept].map((e) => ({ ...e, isNew: isNew(e) })).sort(byDate)
    };
  };

  const build = (outcome, error) => {
    const at = now().toISOString();
    const base = {
      version: outcome === 'complete' ? RECAP_VERSION : (previous?.version ?? RECAP_VERSION),
      playerName: playerName ?? previous?.playerName ?? null,
      coverage,
      emptyLocals: [],
      archivesImported: Boolean(previous?.playerName),
      issues: outcome === 'complete' ? issues : [
        ...issues,
        ...(previous?.issues ?? []).filter(e => !processed.has(String(e.id)))
      ]
    };
    const counts = { done: downloads, total: requested };
    if (outcome === 'complete') {
      const events = played.map((e) => ({ ...e, isNew: isNew(e) })).sort(byDate);
      return {
        ...base,
        year,
        syncedAt: at,
        events,
        sync: { state: 'idle', ...counts, error: null, lastSuccessAt: at, keptCount: events.length }
      };
    }
    const partial = processed.size ? mergedRecap(at) : storedRecap();
    const kind = error?.kind ?? 'unknown';
    const state =
      outcome === 'stopped'
        ? 'idle'
        : kind === 'signed_out' && processed.size === 0
          ? 'signed_out'
          : 'failed';
    return {
      ...base,
      ...partial,
      sync: {
        state,
        ...counts,
        error: outcome === 'stopped' ? null : { kind, at },
        lastSuccessAt: previous?.sync?.lastSuccessAt ?? null,
        keptCount: partial.events.length
      }
    };
  };

  try {
    const { events: listed, pages, total } = await listMyEvents(token, { fetchImpl, signal, beforeRequest: pace });
    const unique = uniqueById(listed.filter(isObject));
    const gameIds = gameIdsForHistory(unique);
    const excluded = [];
    candidates = [];
    for (const event of unique) {
      // Keep previously identified Instant Events when a later listing omits the game ID.
      const prior = saved.get(String(event.id));
      const knownInstant = prior && prior.date === eventDate(event) &&
        /^instant event$/i.test(event.title || event.event_series_title || '') &&
        (!event.game_title_id || event.game_title_id === '0');
      const candidate = recapCandidate(knownInstant ? { ...event, game_title_id: ONE_PIECE_GAME_ID } : event, gameIds);
      if (candidate) candidates.push({ ...candidate, ...attendanceFrom(event) });
      else {
        const reason = !isOnePiece(event, gameIds) ? 'Other or unknown game'
          : isCanceled(event) ? 'Canceled' : !eventDate(event) ? 'Unknown date'
          : event.id == null ? 'Missing ID' : 'Excluded format';
        excluded.push({ date: eventDate(event), name: event.title || event.event_series_title, reason });
      }
    }
    candidates.sort(majorsFirst);
    // Backfill the metadata once for pre-1.10 caches, without downloading their rounds.
    const needsCounts = e => {
      const old = saved.get(String(e.id));
      return e.registered == null && old && old.registered == null && !old.attendanceChecked;
    };
    requested = candidates.filter(e => needsHistory(e) || needsCounts(e)).length;
    let detailsAvailable = true;
    coverage = { cached: candidates.length - requested, full: refresh, includesFrenchFormats: true, pages, total, read: listed.length, unique: unique.length, excluded,
      years: [...new Set(unique.map(eventDate).filter(Boolean).map(d => Number(d.slice(0, 4))))] };
    report();
    const checkedAt = now().getTime();
    for (const candidate of candidates) {
      if (signal?.aborted) throw stopReason(signal);
      const key = String(candidate.id);
      const old = saved.get(key);
      const prior = priorIssues.get(key);
      let history = old;
      const recheck = needsHistory(candidate);
      const backfill = needsCounts(candidate);
      if (recheck) {
        await pace();
        try {
          const data = await getHistory(token, candidate.id, { fetchImpl, signal });
          if (data.rounds.length) history = { ...data, checkedAt };
          else issues.push({ ...candidate, reason: 'empty', retained: !!old });
        } catch (error) {
          if (error?.kind !== 'changed') throw error;
          issues.push({ ...candidate, reason: 'unreadable', retained: !!old });
        }
      } else if (prior) {
        issues.push({ ...candidate, reason: prior.reason, retained: !!old });
      }
      if (history?.rounds.length) {
        const freshHistory = history !== old;
        let registered = candidate.registered ?? (freshHistory ? history.registered : null);
        let capacity = candidate.capacity ?? (freshHistory ? history.capacity : null);
        let attendanceChecked = old?.attendanceChecked ?? false;
        if (registered == null && (recheck || backfill) && detailsAvailable) {
          await pace();
          try {
            const counts = await getAttendance(token, candidate.id, { fetchImpl, signal });
            registered = counts.registered;
            capacity = counts.capacity ?? capacity;
            attendanceChecked = true;
          } catch (error) {
            if (signal?.aborted) throw error;
            // Keep the match history even if the optional event details are unavailable.
            if (error.kind === 'changed') attendanceChecked = true;
            else detailsAvailable = false;
          }
        }
        registered ??= old?.registered ?? null;
        capacity ??= old?.capacity ?? null;
        played.push({
          ...candidate,
          registered, capacity,
          attendanceChecked: attendanceChecked || registered != null,
          type: typeBySize(candidate.type, registered, candidate.name),
          rank: history.rank,
          rounds: history.rounds,
          opponents: history.opponents,
          checkedAt: history === old && recheck ? null : history.checkedAt
        });
      }
      processed.add(key);
      if (recheck || backfill) { downloads++; report(); }
    }
    // Some lists omit older seasons. Keep those results distinct from events
    // explicitly listed as canceled or otherwise ineligible.
    const listedIds = new Set(listed.filter(isObject).map(e => String(e.id)));
    for (const event of saved.values()) {
      if (listedIds.has(String(event.id))) continue;
      played.push(event);
      const { id, name, date, type } = event;
      issues.push({ id, name, date, type, reason: 'missing', retained: true });
    }
    if (!played.length && issues.some(i => i.reason === 'unreadable')) return build('failed', { kind: 'changed' });
    return build('complete');
  } catch (error) {
    if (signal?.aborted) return build('stopped');
    return build('failed', error);
  }
}
