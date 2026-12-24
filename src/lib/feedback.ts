/**
 * Ideas & bugs board (v0.73), modelled on the Catch that eddy board.
 *
 * Cards live in the Sheet's "Feedback" tab (apps-script/Code.gs, fb* actions). Anyone signed in can send a
 * bug or an idea, vote "me too", comment and check fixes; only the app's owner (the account that deployed
 * the script) changes statuses, edits or deletes. Without the Sheet (the demo), cards are kept in this
 * browser so the board can still be tried out.
 */
import { authOn, callSheet, knownTrips } from './store';
import { cachedAccess } from './membership';
import { account } from './auth';
import { APP_VERSION } from '../version';

export type FbType = 'bug' | 'idea';
export type FbStatus = 'new' | 'planned' | 'maybe' | 'info' | 'check' | 'done' | 'rejected' | 'dup';
export type FbComment = { by: string; at: number; text: string; kind: 'comment' | 'works' | 'broken'; owner?: boolean };
export type FbCard = {
  id: string; type: FbType; status: FbStatus; title: string; text: string; sev: string; votes: string[]; from: string;
  created: number; updated: number; ver: string; page: string; where: string; device: string; pic: string;
  fixedIn: string; dupOf: string; comments: FbComment[];
};
export type FbNew = { type: FbType; title: string; text: string; sev: string; img?: string; page: string; where: string; device: string; ver: string };

export const FB_STATUS: { id: FbStatus; label: string; fg: string; bg: string }[] = [
  { id: 'new', label: 'New', fg: '#c91a73', bg: '#fdf0f6' },
  { id: 'planned', label: 'Planned', fg: '#0F1253', bg: '#e9eafc' },
  { id: 'maybe', label: 'Maybe later', fg: '#a06200', bg: '#fff4e0' },
  { id: 'info', label: 'Needs info', fg: '#1f6fb2', bg: '#e8f3fc' },
  { id: 'check', label: 'Fixed: please check', fg: '#18794e', bg: '#e6f6ed' },
  { id: 'done', label: 'Done', fg: '#5d6275', bg: '#eff0f4' },
  { id: 'rejected', label: "Won't do", fg: '#a12d2d', bg: '#f9eded' },
  { id: 'dup', label: 'Duplicate', fg: '#5d6275', bg: '#eff0f4' },
];
export const FB_CLOSED: FbStatus[] = ['done', 'rejected', 'dup'];
export const FB_SEV = [
  { id: 'breaking', label: 'Stops me', color: '#d12c4a' },
  { id: 'annoying', label: 'Annoying', color: '#e08a00' },
  { id: 'small', label: 'Small', color: '#9aa0b2' },
];
export const statusOf = (s: string) => FB_STATUS.find((x) => x.id === s) || FB_STATUS[0];
export const headOf = (c: FbCard) => c.title || (c.text.split('\n').find((l) => l.trim()) || '').trim().slice(0, 90) || '(no text)';

/** On the Sheet when the app has sign-in and someone is signed in; otherwise kept in this browser. */
export const fbOnline = () => authOn && !!account();

// ---------- the in-browser stand-in ----------
const LKEY = 'srtp:fbLocal';
const lall = (): FbCard[] => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch { return []; } };
const lsave = (a: FbCard[]) => { try { localStorage.setItem(LKEY, JSON.stringify(a)); } catch { /* full */ } };
const lname = () => account()?.name || localStorage.getItem('srtp:fbName') || 'Someone';
const ledit = (id: string, f: (c: FbCard) => void) => { const a = lall(); const c = a.find((x) => x.id === id); if (!c) throw new Error('That card is gone.'); f(c); c.updated = Date.now(); lsave(a); return c; };

const emit = () => window.dispatchEvent(new Event('srtp:fb'));

export async function fbList(): Promise<{ items: FbCard[]; owner: boolean; digest: boolean }> {
  if (!fbOnline()) return { items: lall(), owner: true, digest: false };
  const j = await callSheet({ action: 'fbList' });
  return { items: j.items, owner: !!j.owner, digest: !!j.digest };
}

export async function fbAdd(item: FbNew): Promise<FbCard> {
  let c: FbCard;
  if (fbOnline()) c = (await callSheet({ action: 'fbAdd', item })).item;
  else {
    const a = lall(), pre = item.type === 'idea' ? 'I-' : 'B-';
    const n = a.filter((x) => x.id.startsWith(pre)).reduce((m, x) => Math.max(m, parseInt(x.id.slice(2), 10) || 0), 0) + 1;
    const now = Date.now();
    c = { id: pre + n, type: item.type, status: 'new', title: item.title, text: item.text, sev: item.sev, votes: [], from: lname(), created: now, updated: now,
      ver: item.ver, page: item.page, where: item.where, device: item.device, pic: item.img ? 'local:' + pre + n : '', fixedIn: '', dupOf: '', comments: [] };
    if (item.img) { try { localStorage.setItem('srtp:fbPic:' + c.id, item.img); } catch { c.pic = ''; } }
    a.push(c); lsave(a);
  }
  emit();
  return c;
}

export async function fbVote(id: string): Promise<FbCard> {
  if (fbOnline()) return (await callSheet({ action: 'fbVote', id })).item;
  const me = lname();
  return ledit(id, (c) => { c.votes = c.votes.includes(me) ? c.votes.filter((v) => v !== me) : [...c.votes, me]; });
}

export async function fbComment(id: string, text: string, kind: FbComment['kind'] = 'comment'): Promise<FbCard> {
  if (fbOnline()) return (await callSheet({ action: 'fbComment', id, text, kind })).item;
  return ledit(id, (c) => c.comments.push({ by: lname(), at: Date.now(), text, kind, owner: true }));
}

export async function fbImage(file: string): Promise<string> {
  if (file.startsWith('local:')) return localStorage.getItem('srtp:fbPic:' + file.slice(6)) || '';
  return (await callSheet({ action: 'fbImage', file })).data;
}

export type FbPatch = Partial<Pick<FbCard, 'status' | 'type' | 'sev' | 'title' | 'text' | 'fixedIn' | 'dupOf'>>;
export async function fbUpdate(id: string, patch: FbPatch): Promise<FbCard> {
  if (fbOnline()) return (await callSheet({ action: 'fbUpdate', id, patch })).item;
  return ledit(id, (c) => Object.assign(c, patch));
}
export async function fbBulk(ids: string[], patch: FbPatch): Promise<FbCard[]> {
  if (fbOnline()) return (await callSheet({ action: 'fbBulk', ids, patch })).items;
  const want = new Set(ids.map((x) => x.trim().toUpperCase()));
  const a = lall(); const out: FbCard[] = [];
  for (const c of a) if (want.has(c.id.toUpperCase())) { Object.assign(c, patch); c.updated = Date.now(); out.push(c); }
  lsave(a); return out;
}
export async function fbDelete(ids: string[]): Promise<string[]> {
  if (fbOnline()) return (await callSheet({ action: 'fbDelete', ids })).ids;
  const want = new Set(ids);
  lsave(lall().filter((c) => !want.has(c.id)));
  ids.forEach((id) => { try { localStorage.removeItem('srtp:fbPic:' + id); } catch { /* ignore */ } });
  return ids;
}
export async function fbSetDigest(on: boolean): Promise<boolean> {
  if (!fbOnline()) return false;
  return !!(await callSheet({ action: 'fbSetDigest', on })).digest;
}

/** What the box fills in for you: the version, the page you were on, and your device. */
export function fbContext(): { ver: string; page: string; where: string; device: string } {
  const hash = location.hash.replace(/^#\/?/, '').split('?')[0];
  const parts = hash.split('/');
  const tripName = (document.querySelector('.topbar .trip-name, .topbar h1, .tb-title') as HTMLElement | null)?.innerText?.trim() || '';
  const tab = (document.querySelector('.tabs .active, .tabs [aria-selected="true"]') as HTMLElement | null)?.innerText?.trim() || '';
  const sub = (document.querySelector('.subtabs .active, .subtabs [aria-selected="true"]') as HTMLElement | null)?.innerText?.trim() || '';
  const page = parts[0] === 'trip' ? [tripName, tab, sub && sub !== tab ? sub : ''].filter(Boolean).join(' › ') || 'Trip' : parts[0] === 'profile' ? 'Profile' : parts[0] === 'feedback' ? 'Ideas & bugs' : 'Home';
  const u = navigator.userAgent;
  const os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Win/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'Chromebook' : /Linux/.test(u) ? 'Linux' : '';
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
  const app = matchMedia('(display-mode: standalone)').matches ? 'installed app' : '';
  return { ver: 'v' + APP_VERSION, page, where: '#/' + hash, device: [os, br, app, `${innerWidth}×${innerHeight}`].filter(Boolean).join(' · ') };
}

/**
 * Who sees links to the board (v0.75): trip leaders and editors, and the app's owner. Everyone can still send
 * an idea or bug with the floating button. Leaders are known from the trips this device has opened and from
 * the Sheet's trip list (lib/auth.ts refreshMyTrips); the owner from the board's own answer.
 */
const STAFF = 'srtp:fbStaff';
export const setFbStaff = (on: boolean) => { try { if (on) localStorage.setItem(STAFF, '1'); else localStorage.removeItem(STAFF); } catch { /* storage off */ } };
export function isFbStaff() {
  if (!authOn) return true;
  try { if (localStorage.getItem(STAFF) === '1') return true; } catch { /* storage off */ }
  return knownTrips().some((t) => { const a = cachedAccess(t.id)?.access; return a === 'leader' || a === 'editor'; });
}
