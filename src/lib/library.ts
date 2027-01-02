/**
 * The SRO Gear Lending Library ("borrow", v0.184): what the planner reads from Bill's library through
 * its own script (action 'library'), and the loans it copies into the trip so the crew's borrowing
 * features (Gear to return, the post-trip to-do list, return reminders) include them.
 *
 * Read only: requests, pick-ups, extensions and returns all happen in the library app itself.
 */
import { useEffect, useState } from 'react';
import { callSheet, getStore, isShared } from './store';
import { tripCalendar } from './calendar';
type TripStore = ReturnType<typeof getStore>;

export const LIB_URL = 'https://borrow.splitrockoutdoors.ca';

export type LibItem = {
  id: string; maker: string; product: string; category: string; size: string; description: string; condition: string;
  access: string; components: string; instructions: string; where: string; owner: string; mine: boolean;
  qty: number; lendable: number; free: number; photo: boolean;
};
export type LibLoan = { id: string; gearId: string; item: string; owner: string; start: string; end: string; status: string; qty: number };
export type LibData = { member: boolean; active?: boolean; name?: string; core?: boolean; items?: LibItem[]; total?: number; loans?: LibLoan[] };
/** A library loan as kept in the trip, so everyone on the trip sees it. */
export type TripLibLoan = LibLoan & { personId: string; seen: string };

export const itemName = (i: { maker?: string; product: string }) => [i.maker, i.product].filter(Boolean).join(' ');

const CACHE = 'srtp:library';
type State = { data: LibData | null; loading: boolean; error: string; at: number };

/** The library for the signed-in paddler, for the trip's dates. Kept for offline use. */
/**
 * The library for the trip's dates. v0.205.3: `newest` asks for only that many of the latest items
 * added (the card shows 8), and `q` for the items matching a search, so the card never loads the
 * whole library.
 */
export function useLibrary(start: string, end: string, opts: { newest?: number; q?: string } = {}) {
  const q = (opts.q || '').trim();
  const key = `${CACHE}:${start}:${end}:${q ? 'q:' + q.toLowerCase() : 'n' + (opts.newest || 'all')}`;
  const [st, setSt] = useState<State>(() => {
    try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c) return { data: c.data, loading: true, error: '', at: c.at }; } catch { /* none */ }
    return { data: null, loading: true, error: '', at: 0 };
  });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!isShared) { setSt((s) => ({ ...s, loading: false })); return; }
    let off = false;
    setSt((s) => ({ ...s, loading: true, error: '' }));
    const t = setTimeout(() => callSheet({ action: 'library', start, end, newest: opts.newest, q: q || undefined }).then((j: any) => {
      if (off) return;
      if (!j?.ok) throw new Error(j?.error || 'The library could not be reached.');
      const data: LibData = { member: !!j.member, active: j.active, name: j.name, core: j.core, items: j.items, total: j.total, loans: j.loans };
      const at = Date.now();
      try { localStorage.setItem(key, JSON.stringify({ data, at })); } catch { /* full */ }
      setSt({ data, loading: false, error: '', at });
    }).catch((e) => { if (!off) setSt((s) => ({ ...s, loading: false, error: String((e as Error).message || e) })); }), q ? 450 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [key, n, start, end]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...st, reload: () => setN((x) => x + 1) };
}

/** Pictures, one at a time, remembered for the session. */
const photos = new Map<string, Promise<string>>();
export function libPhoto(id: string): Promise<string> {
  if (!photos.has(id)) photos.set(id, callSheet({ action: 'libraryPhoto', id }).then((j: any) => (j?.ok ? String(j.data || '') : '')).catch(() => ''));
  return photos.get(id)!;
}

/**
 * Copy my library loans that touch this trip (from two weeks before it to a week after) into the trip,
 * and keep their status up to date. Loans that were cancelled or declined drop out of the library's
 * list; their copies are marked Cancelled.
 */
export function syncLibLoans(store: TripStore, me: string | null, loans: LibLoan[] | undefined, start: string, end: string) {
  if (!me || !loans || !start) return;
  const from = shift(start, -14), to = shift(end || start, 7);
  const near = loans.filter((l) => l.start <= to && l.end >= from);
  const now = new Date().toISOString();
  for (const l of near) {
    const old = store.get<TripLibLoan>('libLoan', l.id);
    if (!old || old.status !== l.status || old.end !== l.end || old.start !== l.start || old.qty !== l.qty) store.put('libLoan', l.id, { ...l, personId: me, seen: now });
  }
  for (const old of store.list<TripLibLoan & { id: string }>('libLoan')) {
    if (old.personId === me && !loans.some((l) => l.id === old.id) && old.status !== 'Cancelled' && old.status !== 'Returned') store.patch('libLoan', old.id, { status: 'Cancelled', seen: now });
  }
}
export function shift(day: string, n: number) {
  const d = new Date(day + 'T12:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Loans on this trip that still matter (not cancelled). */
export const liveLibLoans = (store: TripStore) => store.list<TripLibLoan & { id: string }>('libLoan').filter((l) => l.status !== 'Cancelled' && l.status !== 'Declined');
export const fmtDay = (d: string) => (d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');

/** The trip's first and last day (travel days included), as yyyy-mm-dd. */
export function tripWindow(meta: Parameters<typeof tripCalendar>[0]): [string, string] {
  const days = tripCalendar(meta).map((d) => d.iso).filter(Boolean) as string[];
  return [days[0] || '', days[days.length - 1] || days[0] || ''];
}
