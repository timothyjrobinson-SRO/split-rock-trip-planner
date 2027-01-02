/**
 * Google accounts (v0.27).
 *
 * People sign in with "Sign in with Google". Google hands this page an ID token; the Sheet's
 * script checks it with Google and returns a session code that this device keeps. The paddler
 * profile is tied to the Google account, so it can be edited from any device the person signs
 * in on, and it starts out filled in from the account: name, email and photo. The rest of the
 * profile (skills, training, emergency contact) the person fills in themselves.
 *
 * Sign-in is only used when the app talks to the shared Sheet and a Google client ID is set in
 * config.js. Demo mode (no Sheet) works without accounts.
 */
import { useSyncExternalStore } from 'react';
import { registerPhoto } from '../components/Avatar';
import { GOOGLE_CLIENT_ID, authOn, callSheet, rememberTrip, knownTrips, sessionCode, updateKnownTrip } from './store';
import { riverById } from '../data/rivers';
import { myProfileId, newProfileId, profileKey, profileStore, setMyProfileId, type Profile } from './profile';

export { authOn };

export type Account = { email: string; name: string; givenName?: string; familyName?: string; picture?: string; profileId?: string;
  /** v0.205: how this account signs in: 'google', or 'email' (a code sent by email). */
  via?: 'google' | 'email' };
type ServerTrip = { id: string; name: string; dates?: string; role: string; cover?: string; riverId?: string; customRiver?: string };

const ACCOUNT_KEY = 'srtp:account';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cached: Account | null | undefined;

export function account(): Account | null {
  if (cached === undefined) {
    try { cached = sessionCode() ? JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null') : null; } catch { cached = null; }
    if (cached) registerPhoto(cached.name, cached.picture, true);
  }
  return cached ?? null;
}
function setAccount(a: Account | null, session?: string) {
  if (session) localStorage.setItem('srtp:session', session);
  if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
  else { localStorage.removeItem(ACCOUNT_KEY); localStorage.removeItem('srtp:session'); }
  cached = a;
  if (a) registerPhoto(a.name, a.picture, true);
  emit();
}
export function useAccount(): Account | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, account, account);
}
/** Signed in, or sign-in not in use (demo mode, or no client ID yet). */
export const signedInOrOpen = () => !authOn || !!account();

// ---------- Google Identity Services ----------
let gisLoading: Promise<void> | null = null;
export function loadGoogle(): Promise<void> {
  if ((window as any).google?.accounts?.id) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => res();
      s.onerror = () => { gisLoading = null; rej(new Error('Google sign-in could not load. Check your connection.')); };
      document.head.appendChild(s);
    });
  }
  return gisLoading;
}

/** Draws Google's own sign-in button into `el`. */
export async function renderGoogleButton(el: HTMLElement, onCredential: (cred: string) => void, width = 300) {
  await loadGoogle();
  const g = (window as any).google.accounts.id;
  g.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential: string }) => onCredential(r.credential), auto_select: true, itp_support: true, use_fedcm_for_prompt: true });
  g.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', logo_alignment: 'left', width });
}

// ---------- Session ----------
export async function signIn(credential: string): Promise<Account> {
  const pid = myProfileId();
  const j = await callSheet({ action: 'signIn', credential, profileId: pid || undefined, profileKey: pid ? profileKey(pid) : undefined });
  setAccount(j.account as Account, j.session);
  await afterSignIn(j.account as Account);
  return account()!;
}

/** Email sign-in, step 1 (v0.205): email a 6-digit code to this address. */
export async function emailStart(email: string) {
  await callSheet({ action: 'emailStart', email: email.trim() });
}

/** Email sign-in, step 2: the code from the email signs in (making the account the first time). */
export async function emailVerify(email: string, code: string, name?: string): Promise<Account> {
  const pid = myProfileId();
  const j = await callSheet({ action: 'emailVerify', email: email.trim(), code, name: name?.trim() || undefined, profileId: pid || undefined, profileKey: pid ? profileKey(pid) : undefined });
  setAccount(j.account as Account, j.session);
  await afterSignIn(j.account as Account);
  return account()!;
}

export async function signOut() {
  try { await callSheet({ action: 'signOut' }); } catch { /* offline: the code is dropped here anyway */ }
  try { (window as any).google?.accounts?.id?.disableAutoSelect(); } catch { /* not loaded */ }
  setAccount(null);
}

/**
 * Ties the paddler profile to the account and fills it in from Google:
 * - the account already has a profile (made on another device): use it here too;
 * - this device has a profile: link it to the account;
 * - neither: start a new profile with the name, email and photo from Google.
 */
async function afterSignIn(a: Account) {
  const ps = profileStore();
  let pid = a.profileId || '';
  if (pid) {
    if (myProfileId() !== pid) setMyProfileId(pid);
  } else {
    pid = myProfileId();
    if (!pid) {
      pid = newProfileId();
      setMyProfileId(pid);
    }
    try {
      const j = await callSheet({ action: 'linkProfile', profileId: pid, profileKey: profileKey(pid) });
      setAccount(j.account as Account);
    } catch {
      // The profile id belongs to someone else on the server (rare): start fresh.
      pid = newProfileId();
      setMyProfileId(pid);
      try { const j = await callSheet({ action: 'linkProfile', profileId: pid, profileKey: profileKey(pid) }); setAccount(j.account as Account); } catch { /* try again next sign-in */ }
    }
  }
  // Fetch the profile first (v0.69). Filling it in before the fetch made a nearly empty profile on a new
  // device (or a newly installed app) that was then saved over the full one in the Sheet.
  await ps.pull();
  if (ps.status === 'online' || ps.get<Profile>('profile', pid)) prefillFromGoogle(pid, a);
  refreshMyTrips();
}

/** Fills in what Google knows and the profile is missing. Never overwrites the person's own answers. */
export function prefillFromGoogle(pid: string, a: Account) {
  const ps = profileStore();
  const cur = ps.get<Profile>('profile', pid);
  const patch: Partial<Profile> & Record<string, unknown> = {};
  if (!cur?.name?.trim()) patch.name = a.name;
  if (!cur?.email?.trim()) patch.email = a.email;
  if (!cur?.photo && a.picture) patch.photo = a.picture;
  if (!(cur as Record<string, unknown> | undefined)?.googleEmail) patch.googleEmail = a.email;
  if (!Object.keys(patch).length) return;
  ps.put('profile', pid, { ...(cur || {}), ...patch });
}

/** Trips this account is on, from the Sheet, so "My trips" is the same on every device. */
export async function refreshMyTrips() {
  if (!authOn || !account()) return;
  try {
    const j = await callSheet({ action: 'whoami' });
    setAccount({ ...account()!, ...(j.account as Account) });
    const known = new Set(knownTrips().map((t) => t.id));
    // Leaders and editors on any trip see the Ideas & bugs board links (v0.75).
    if (((j.trips || []) as ServerTrip[]).some((t) => t.role === 'leader' || t.role === 'editor')) { try { localStorage.setItem('srtp:fbStaff', '1'); } catch { /* storage off */ } }
    for (const t of (j.trips || []) as ServerTrip[]) {
      if (!t.name) continue;
      // The trip's photo and river come with the list, so cards look right before the trip is opened here (v0.48).
      const river = t.riverId === 'custom' ? t.customRiver || '' : t.riverId ? riverById(t.riverId)?.name || '' : '';
      if (!known.has(t.id)) rememberTrip({ id: t.id, name: t.name, river, dates: t.dates, cover: t.cover || undefined });
      else updateKnownTrip(t.id, { cover: t.cover, river, dates: t.dates });
    }
  } catch { /* offline */ }
}

