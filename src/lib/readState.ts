import { getStore } from './store';

/**
 * What each person has read on a trip (v0.133): comment threads (with the time they were last
 * opened), comments that tagged them, announcements, and bell notifications they dismissed. It's
 * kept in the trip's data under the person, so it follows them from device to device. Older
 * versions kept it on each device; those notes are still read, so nothing comes back as new.
 */
export type ReadState = { threads?: Record<string, string>; mentions?: string[]; posts?: string[]; dismissed?: string[] };

const KIND = 'readState';
const local = <T,>(key: string, fallback: T): T => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };

let cache: { key: string; ver: number; val: ReadState } = { key: '', ver: -1, val: {} };

/** Everything this person has read on this trip, from the trip data and this device's older notes. */
export function readState(tripId: string, me: string): ReadState {
  if (!tripId || !me) return {};
  const st = getStore(tripId);
  const key = tripId + ':' + me;
  const ver = (st as unknown as { version?: number }).version ?? 0;
  if (cache.key === key && cache.ver === ver && ver !== 0) return cache.val;
  const rec = st.get<ReadState>(KIND, me) || {};
  const oldThreads = local<Record<string, string>>(`srtp:seen:${key}`, {});
  const threads = { ...oldThreads };
  for (const [t, at] of Object.entries(rec.threads || {})) if (!threads[t] || at > threads[t]) threads[t] = at;
  const val: ReadState = {
    threads,
    mentions: [...new Set([...(rec.mentions || []), ...local<string[]>(`srtp:mseen:${key}`, [])])],
    posts: [...new Set([...(rec.posts || []), ...local<string[]>(`srtp:seenPosts:${tripId}`, [])])],
    dismissed: rec.dismissed || [],
  };
  cache = { key, ver, val };
  return val;
}

/** Adds to what this person has read; saved to the trip so their other devices see it too. */
export function updateReadState(tripId: string, me: string, add: { threads?: string[]; mentions?: string[]; posts?: string[]; dismissed?: string[] }) {
  if (!tripId || !me) return;
  const st = getStore(tripId);
  const cur = st.get<ReadState>(KIND, me) || {};
  const now = new Date().toISOString();
  const threads = { ...(cur.threads || {}) };
  (add.threads || []).forEach((t) => (threads[t] = now));
  const merge = (a: string[] | undefined, b: string[] | undefined, cap: number) => [...new Set([...(a || []), ...(b || [])])].slice(-cap);
  const next: ReadState = {
    threads,
    mentions: merge(cur.mentions, add.mentions, 500),
    posts: merge(cur.posts, add.posts, 300),
    dismissed: merge(cur.dismissed, add.dismissed, 800),
  };
  const same = JSON.stringify(next) === JSON.stringify({ threads: cur.threads || {}, mentions: cur.mentions || [], posts: cur.posts || [], dismissed: cur.dismissed || [] });
  if (!same) st.put(KIND, me, next);
  cache.key = '';
}
