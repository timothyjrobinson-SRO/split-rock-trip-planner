/**
 * Trip membership (v0.27): who may open a trip, who leads it, and asking to join.
 * The Sheet decides; this keeps the last answer on the device so trips still open offline.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { authOn, callSheet, getStore } from './store';
import { account } from './auth';

export type Access = 'leader' | 'editor' | 'member' | 'observer' | 'left' | 'pending' | 'declined' | 'removed' | 'none' | 'open' | 'signin';
export type AccessInfo = { access: Access; tripName?: string; leaders?: string[]; requestedAt?: string; startDate?: string };
export type Member = { mid: string; name: string; email: string; role: Access; profileId?: string; requestedAt?: string; note?: string; decidedBy?: string; /** When they last used the app (leaders only, v0.124). */ lastSeen?: string };
export type Invite = { id: string; createdBy: string; createdAt: string; expires: string; uses: number };

const KEY = (trip: string) => `srtp:access:${trip}`;
export const cachedAccess = (trip: string): AccessInfo | null => { try { return JSON.parse(localStorage.getItem(KEY(trip)) || 'null'); } catch { return null; } };
const listeners = new Set<() => void>();
const save = (trip: string, a: AccessInfo) => { try { localStorage.setItem(KEY(trip), JSON.stringify(a)); } catch { /* full */ } listeners.forEach((l) => l()); };
/** This person's role on a trip, kept up to date. 'open' when sign-in isn't in use. */
export function useMyRole(trip: string): Access {
  const read = () => (authOn ? cachedAccess(trip)?.access || 'none' : 'open');
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, read, read);
}
export const canUse = (a?: Access) => a === 'leader' || a === 'editor' || a === 'member' || a === 'observer' || a === 'open';

/**
 * Declining the trip (v0.79): stay on as a view-only observer, or leave it. The person's crew record
 * is updated first (it can't be once they are an observer), then the Sheet changes their access.
 */
export async function leaveTrip(trip: string, personId: string, observe: boolean) {
  const st = getStore(trip);
  if (personId) st.patch('person', personId, { rsvp: 'no', committed: false, observer: observe || undefined, left: !observe || undefined });
  // Their automatic own tent goes, and they come out of any tent spot (v0.81.3).
  if (personId) for (const t of st.list<{ ownerId: string; occupants: string[]; capacity: number; own?: boolean }>('tent')) {
    if (t.own && t.capacity === 1 && t.ownerId === personId) st.remove('tent', t.id);
    else if (t.occupants.includes(personId)) st.patch('tent', t.id, { occupants: t.occupants.filter((o) => o !== personId) });
  }
  await st.flush();
  if (authOn) {
    try {
      const j = await callSheet({ action: 'leaveTrip', trip, observe });
      save(trip, { ...(cachedAccess(trip) || {}), access: j.access as Access });
    } catch (e) {
      // Not allowed (the only leader, say): put the crew record back as it was.
      if (personId) { st.patch('person', personId, { observer: undefined, left: undefined }); await st.flush(); }
      throw e;
    }
  }
}
export type TripRole = 'leader' | 'editor' | 'member' | 'removed';

/** Marks a trip this device just created, so the Sheet makes this person its first leader. */
export const markCreated = (trip: string) => sessionStorage.setItem('srtp:created:' + trip, '1');

/** An invite code in the trip link (…/home?invite=…), kept until it has been used. */
function inviteFromHash(trip: string) {
  const q = location.hash.split('?')[1] || '';
  const inv = new URLSearchParams(q).get('invite');
  if (inv) sessionStorage.setItem('srtp:invite:' + trip, inv);
  return sessionStorage.getItem('srtp:invite:' + trip) || '';
}

export function useTripAccess(trip: string) {
  const [info, setInfo] = useState<AccessInfo | null>(() => (authOn ? cachedAccess(trip) : { access: 'open' }));
  const [error, setError] = useState('');
  const check = useCallback(async () => {
    if (!authOn) return;
    if (!account()) { setInfo({ access: 'signin' }); return; }
    try {
      const j = await callSheet({ action: 'access', trip, invite: inviteFromHash(trip) || undefined, create: sessionStorage.getItem('srtp:created:' + trip) === '1' || undefined });
      const a: AccessInfo = { access: j.access, tripName: j.tripName, leaders: j.leaders, requestedAt: j.requestedAt, startDate: j.startDate };
      if (canUse(a.access)) sessionStorage.removeItem('srtp:invite:' + trip);
      save(trip, a);
      setInfo(a);
      setError('');
      if (canUse(a.access)) getStore(trip).pull();
    } catch (e) {
      // Offline: keep the last answer; with none, let the trip open from this device's copy.
      setInfo((cur) => cur || { access: 'open' });
      setError(String((e as Error).message || e));
    }
  }, [trip]);
  useEffect(() => { check(); }, [check]);
  // The Sheet refused a sync (removed from the trip, say): ask again.
  useEffect(() => {
    if (!authOn) return;
    const st = getStore(trip);
    const t = setInterval(() => { if (st.denied) { st.setDenied(''); check(); } }, 3000);
    return () => clearInterval(t);
  }, [trip, check]);
  const request = async (note?: string) => {
    const j = await callSheet({ action: 'requestJoin', trip, note: note?.trim() || undefined });
    const a: AccessInfo = { access: j.access, tripName: j.tripName, leaders: j.leaders, requestedAt: j.requestedAt };
    save(trip, a);
    setInfo(a);
  };
  return { info, error, check, request };
}

/** Leaders and members of a trip (leaders also see requests and emails). */
export function useCrewList(trip: string, enabled = true) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [me, setMe] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    if (!authOn || !enabled) return;
    try {
      const j = await callSheet({ action: 'crew', trip });
      setMembers(j.members);
      setMe(j.me);
      setErr('');
    } catch (e) { setErr(String((e as Error).message || e)); }
  }, [trip, enabled]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);
  const act = async (body: Record<string, unknown>) => {
    const j = await callSheet({ trip, ...body });
    if (j.members) setMembers(j.members);
    return j;
  };
  return {
    members, me, err, reload: load,
    decide: (mid: string, approve: boolean) => act({ action: 'decide', mid, approve }),
    setRole: (mid: string, role: TripRole) => act({ action: 'setRole', mid, role }),
  };
}

export async function makeInvite(trip: string, days: number) {
  return callSheet({ action: 'makeInvite', trip, days }) as Promise<{ token: string; expires: string; invites: Invite[] }>;
}
export async function listInvites(trip: string) {
  return ((await callSheet({ action: 'listInvites', trip })).invites || []) as Invite[];
}
export async function revokeInvite(trip: string, id: string) {
  return ((await callSheet({ action: 'revokeInvite', trip, id })).invites || []) as Invite[];
}
export const inviteLink = (trip: string, token: string) => `${location.origin}${location.pathname}#/trip/${trip}/home?invite=${token}`;

/**
 * Welcome announcement (v0.131): when someone sets themselves as confirmed, the trip planner posts
 * "[name] is in!" in Announcements. Its id is fixed per person, so it's posted once, even if they
 * change their answer and confirm again, or two devices do it at the same moment.
 */
export function welcomeIfConfirmed(st: { get: <T>(k: string, id: string) => T | undefined; put: (k: string, id: string, v: object) => void }, person: { id: string; name: string }, rsvp: string | undefined, by: string | undefined) {
  if (rsvp !== 'yes' || !by || by !== person.id || !person.name?.trim()) return;
  const id = 'welcome-' + person.id;
  if (st.get('post', id)) return;
  const name = person.name.trim().split(/\s+/)[0];
  st.put('post', id, {
    title: `${name} is in!`,
    body: `${name} just set their status to confirmed! Welcome to the trip, ${name}.`,
    images: [], author: 'planner', authorName: 'Trip planner', created: new Date().toISOString(),
  });
}
