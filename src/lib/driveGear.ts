/**
 * Gear library in the person's own Google Drive (v0.146).
 *
 * Optional. When someone turns it on, their gear library stops being saved on their paddler
 * profile (which the app shares with every device) and is saved instead as one file,
 * "SRO gear library.json", in a folder called "SRO Trip Planner" in their own Google Drive.
 * Photos they add after that go in the same folder.
 *
 * How it connects: the browser asks Google for permission (Google Identity Services, the same
 * library as "Sign in with Google") with the narrowest Drive permission there is, drive.file:
 * the app can only see files it made itself, never the rest of their Drive. Google's permission
 * lasts about an hour; after that the next save opens a quick Google window again (usually no
 * password). Nothing goes through the Sheet or Apps Script.
 *
 * On each device a copy is kept in localStorage, so the library shows straight away and works
 * offline. Changes made offline wait ("pending") and go to Drive on the next save or Sync now.
 * The profile only keeps where the file is ({fileId, folderId}), so other devices can find it.
 *
 * Photos are stored as "drive:<file id>" and shown through useGearImg(), which fetches them with
 * the permission and keeps a copy in the browser's Cache Storage for offline use.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { GOOGLE_CLIENT_ID } from './store';
import { account, loadGoogle } from './auth';
import type { GearLib } from '../profile/GearLibrary';

export type DriveLink = { fileId: string; folderId: string; since: string };
type Cache = { lib: GearLib; at: string; pending?: boolean; synced?: string };
export type DriveState = { state: 'idle' | 'busy' | 'missing' | 'error' | 'needsLoad'; msg?: string };

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER = 'SRO Trip Planner';
const FILE = 'SRO gear library.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UP = 'https://www.googleapis.com/upload/drive/v3/files';
export const driveAvailable = !!GOOGLE_CLIENT_ID;

// ---------- little store for the local copy, the status line and the permission ----------
const listeners = new Set<() => void>();
const emit = () => { snap = {}; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
let snap: Record<string, Cache | null> = {};
let status: DriveState = { state: 'idle' };
const setStatus = (s: DriveState) => { status = s; emit(); };
let tokVersion = 0;

const cacheKey = (pid: string) => `srtp:gearlibDrive:${pid}`;
export function readCache(pid: string): Cache | null {
  if (pid in snap) return snap[pid];
  let c: Cache | null = null;
  try { c = JSON.parse(localStorage.getItem(cacheKey(pid)) || 'null'); } catch { c = null; }
  snap[pid] = c;
  return c;
}
function writeCache(pid: string, c: Cache | null) {
  try { if (c) localStorage.setItem(cacheKey(pid), JSON.stringify(c)); else localStorage.removeItem(cacheKey(pid)); } catch { /* full: the Drive copy still saves */ }
  emit();
}
export const useDriveCache = (pid: string | null) => useSyncExternalStore(subscribe, () => (pid ? readCache(pid) : null));
export const useDriveStatus = () => useSyncExternalStore(subscribe, () => status);
const useTokVersion = () => useSyncExternalStore(subscribe, () => tokVersion);

// ---------- Google's permission (an access token, about an hour) ----------
type Tok = { t: string; exp: number };
const TOK_KEY = 'srtp:gdriveTok';
let tok: Tok | null = (() => { try { const x = JSON.parse(sessionStorage.getItem(TOK_KEY) || 'null'); return x && x.exp > Date.now() ? x : null; } catch { return null; } })();
export const hasToken = () => !!tok && tok.exp > Date.now() + 30_000;

class NeedPermission extends Error {}

/**
 * Gets permission. interactive=false only uses one already in hand (no window). interactive=true
 * may open Google's window, so it must run from a click (browsers block pop-ups otherwise).
 */
export async function getToken(interactive: boolean, consent = false): Promise<string> {
  if (hasToken() && !consent) return tok!.t;
  if (!interactive) throw new NeedPermission('Google Drive needs permission again.');
  await loadGoogle();
  const o = (window as any).google?.accounts?.oauth2;
  if (!o) throw new Error('Google sign-in could not load. Check your connection.');
  return new Promise<string>((res, rej) => {
    const client = o.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      login_hint: account()?.email,
      callback: (r: { access_token?: string; expires_in?: number | string; error?: string; error_description?: string }) => {
        if (r.error || !r.access_token) { rej(new Error(r.error === 'access_denied' ? 'Google Drive access was not allowed.' : r.error_description || 'Google Drive could not connect.')); return; }
        if (!o.hasGrantedAllScopes(r, SCOPE)) { rej(new Error('Google Drive access was not allowed. Tick the Drive box on Google\u2019s screen to use this.')); return; }
        tok = { t: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        try { sessionStorage.setItem(TOK_KEY, JSON.stringify(tok)); } catch { /* private mode */ }
        tokVersion++;
        emit();
        res(r.access_token);
      },
      error_callback: (e: { type?: string }) => rej(new Error(
        e?.type === 'popup_closed' ? 'The Google window was closed before it finished.'
          : e?.type === 'popup_failed_to_open' ? 'The browser blocked Google\u2019s window. Allow pop-ups for this site, then try again.'
            : 'Google Drive could not connect.')),
    });
    client.requestAccessToken({ prompt: consent ? 'consent' : '' });
  });
}

/** fetch() to Google Drive with the permission; one retry with a fresh permission on 401. */
async function gfetch(url: string, init: RequestInit = {}, interactive = true): Promise<Response> {
  let t = await getToken(interactive);
  let r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + t } });
  if (r.status === 401) {
    tok = null; sessionStorage.removeItem(TOK_KEY);
    t = await getToken(interactive);
    r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + t } });
  }
  return r;
}
const fail = async (r: Response, what: string) => {
  let m = '';
  try { m = (await r.json())?.error?.message || ''; } catch { /* not JSON */ }
  if (r.status === 403 && /has not been used|is disabled/i.test(m)) m = 'The Google Drive API is not turned on for this app yet.';
  return new Error(`${what} (${r.status}${m ? ': ' + m : ''})`);
};
function multipart(meta: object, body: Blob) {
  const b = 'srtp' + Math.random().toString(36).slice(2);
  return {
    body: new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${body.type || 'application/octet-stream'}\r\n\r\n`, body, `\r\n--${b}--`]),
    type: `multipart/related; boundary=${b}`,
  };
}
const jsonBlob = (lib: GearLib) => new Blob([JSON.stringify({ app: 'SRO Trip Planner', kind: 'gear library', version: 1, savedAt: new Date().toISOString(), lib }, null, 1)], { type: 'application/json' });

async function folderOk(id: string) {
  const r = await gfetch(`${API}/${id}?fields=id,trashed`);
  if (!r.ok) return false;
  return !(await r.json()).trashed;
}
async function makeFolder(): Promise<string> {
  // drive.file only lets the app see folders it made, so this finds the app's own folder, if any.
  const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const f = await gfetch(`${API}?q=${q}&fields=files(id)&spaces=drive`);
  if (f.ok) { const id = (await f.json()).files?.[0]?.id; if (id) return id; }
  const r = await gfetch(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
  if (!r.ok) throw await fail(r, 'Could not make the folder in Google Drive');
  return (await r.json()).id;
}
async function makeFile(folderId: string, lib: GearLib): Promise<string> {
  const m = multipart({ name: FILE, parents: [folderId], mimeType: 'application/json', description: 'Gear library from the Split Rock Outdoors Trip Planner (planner.splitrockoutdoors.ca). Edit it in the app.' }, jsonBlob(lib));
  const r = await gfetch(`${UP}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body });
  if (!r.ok) throw await fail(r, 'Could not save the file to Google Drive');
  return (await r.json()).id;
}

// ---------- turning it on and off ----------
/** Must run from a click. Saves `lib` to a new file in their Drive; returns the link for the profile. */
export async function connectDrive(pid: string, lib: GearLib): Promise<DriveLink> {
  setStatus({ state: 'busy', msg: 'Connecting to Google Drive…' });
  try {
    await getToken(true, true);
    const folderId = await makeFolder();
    const fileId = await makeFile(folderId, lib);
    const now = new Date().toISOString();
    writeCache(pid, { lib, at: now, synced: now });
    setStatus({ state: 'idle' });
    return { fileId, folderId, since: now };
  } catch (e) {
    setStatus({ state: 'idle' });
    throw e;
  }
}

/**
 * Must run from a click. Brings the library back onto the profile: Drive photos are copied out
 * with `upload` (the app's usual photo saving), so they show for this person on any device again.
 * The file in Drive is left where it is.
 */
export async function disconnectDrive(pid: string, upload: (f: File) => Promise<string>): Promise<GearLib> {
  const c = readCache(pid);
  const lib: GearLib = c?.lib ? JSON.parse(JSON.stringify(c.lib)) : { cats: [], items: [], sets: [] };
  const withPhotos = lib.items.filter((i) => [i.photo, ...(i.morePhotos || [])].some((x) => x?.startsWith('drive:')));
  if (withPhotos.length) {
    setStatus({ state: 'busy', msg: 'Copying photos out of Google Drive…' });
    const out = async (src?: string) => {
      if (!src?.startsWith('drive:')) return src;
      const blob = await photoBlob(src.slice(6), true);
      return blob ? upload(new File([blob], 'gear.jpg', { type: blob.type || 'image/jpeg' })) : undefined;
    };
    try {
      for (const it of withPhotos) {
        it.photo = await out(it.photo);
        if (it.morePhotos) it.morePhotos = (await Promise.all(it.morePhotos.map(out))).filter(Boolean) as string[];
      }
    } finally { setStatus({ state: 'idle' }); }
  }
  writeCache(pid, null);
  return lib;
}

// ---------- reading and saving ----------
/** Saves the whole library. Keeps a local copy first, so nothing is lost if Drive can't be reached. */
export async function saveDrive(pid: string, link: DriveLink, lib: GearLib): Promise<void> {
  const now = new Date().toISOString();
  writeCache(pid, { ...(readCache(pid) || {}), lib, at: now, pending: true });
  if (!navigator.onLine) { setStatus({ state: 'idle' }); return; }
  try {
    const r = await gfetch(`${UP}/${link.fileId}?uploadType=media&fields=id,trashed`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: jsonBlob(lib) });
    if (r.status === 404) { setStatus({ state: 'missing' }); return; }
    if (!r.ok) throw await fail(r, 'Could not save to Google Drive');
    if ((await r.json()).trashed) { setStatus({ state: 'missing' }); return; }
    const c = readCache(pid);
    if (c && c.at === now) writeCache(pid, { ...c, pending: false, synced: new Date().toISOString() });
    setStatus({ state: 'idle' });
  } catch (e) {
    setStatus(e instanceof NeedPermission ? { state: 'idle' } : { state: 'error', msg: (e as Error).message });
  }
}

/**
 * Saves without ever opening a Google window (v0.193, for changes made in the background, such as
 * ones coming from the lending library): with no permission in hand the change waits as "pending"
 * and goes to Drive on the next ordinary save or Sync now.
 */
export async function saveDriveQuiet(pid: string, link: DriveLink, lib: GearLib): Promise<void> {
  if (hasToken()) return saveDrive(pid, link, lib);
  writeCache(pid, { ...(readCache(pid) || {}), lib, at: new Date().toISOString(), pending: true });
}

/**
 * Gets the latest from Drive. interactive=false only works with a permission already in hand.
 * If this device has changes waiting, they are sent instead (this device's copy wins).
 */
export async function loadDrive(pid: string, link: DriveLink, interactive: boolean): Promise<void> {
  const c = readCache(pid);
  if (c?.pending) return saveDrive(pid, link, c.lib);
  if (!interactive && !hasToken()) { if (!c) setStatus({ state: 'needsLoad' }); return; }
  setStatus({ state: 'busy', msg: 'Getting your gear shed from Google Drive…' });
  try {
    const m = await gfetch(`${API}/${link.fileId}?fields=id,trashed`, {}, interactive);
    if (m.status === 404 || (m.ok && (await m.json()).trashed)) { setStatus({ state: 'missing' }); return; }
    if (!m.ok) throw await fail(m, 'Could not read from Google Drive');
    const r = await gfetch(`${API}/${link.fileId}?alt=media`, {}, interactive);
    if (!r.ok) throw await fail(r, 'Could not read from Google Drive');
    const j = await r.json();
    const lib: GearLib = j?.lib && Array.isArray(j.lib.items) ? j.lib : { cats: [], items: [], sets: [] };
    if (readCache(pid)?.pending) return; // edited meanwhile; that save sends it
    const now = new Date().toISOString();
    writeCache(pid, { lib, at: j?.savedAt || now, synced: now });
    setStatus({ state: 'idle' });
  } catch (e) {
    setStatus(e instanceof NeedPermission ? (c ? { state: 'idle' } : { state: 'needsLoad' }) : { state: 'error', msg: (e as Error).message });
  }
}

/** After the file was deleted or moved: saves this device's copy as a new file. Returns the new link. */
export async function recreateDrive(pid: string, link: DriveLink): Promise<DriveLink> {
  const c = readCache(pid);
  const lib = c?.lib || { cats: [], items: [], sets: [] };
  setStatus({ state: 'busy', msg: 'Saving a new file in Google Drive…' });
  try {
    const folderId = (await folderOk(link.folderId)) ? link.folderId : await makeFolder();
    const fileId = await makeFile(folderId, lib);
    const now = new Date().toISOString();
    writeCache(pid, { lib, at: now, synced: now });
    setStatus({ state: 'idle' });
    return { ...link, fileId, folderId };
  } catch (e) {
    setStatus({ state: 'error', msg: (e as Error).message });
    throw e;
  }
}

// ---------- photos ----------
const PHOTO_CACHE = 'srtp-drive-photos';
const photoKey = (id: string) => `${location.origin}/__drive-photo/${id}`;
const urls = new Map<string, string>();

/** Uploads a gear photo (already shrunk) into the Drive folder; returns "drive:<id>". */
export async function uploadDrivePhoto(link: DriveLink, file: Blob): Promise<string> {
  const m = multipart({ name: `gear photo ${new Date().toISOString().slice(0, 10)}.jpg`, parents: [link.folderId] }, file);
  const r = await gfetch(`${UP}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body });
  if (!r.ok) throw await fail(r, 'Could not save the photo to Google Drive');
  const id = (await r.json()).id as string;
  try { if ('caches' in window) await (await caches.open(PHOTO_CACHE)).put(photoKey(id), new Response(file, { headers: { 'Content-Type': file.type || 'image/jpeg' } })); } catch { /* no cache: fetched again later */ }
  urls.set(id, URL.createObjectURL(file));
  return 'drive:' + id;
}
export async function photoBlob(id: string, interactive: boolean): Promise<Blob | null> {
  try {
    if ('caches' in window) {
      const hit = await (await caches.open(PHOTO_CACHE)).match(photoKey(id));
      if (hit) return await hit.blob();
    }
  } catch { /* fall through */ }
  if (!interactive && !hasToken()) return null;
  try {
    const r = await gfetch(`${API}/${id}?alt=media`, {}, interactive);
    if (!r.ok) return null;
    const b = await r.blob();
    try { if ('caches' in window) await (await caches.open(PHOTO_CACHE)).put(photoKey(id), new Response(b, { headers: { 'Content-Type': b.type || 'image/jpeg' } })); } catch { /* fine */ }
    return b;
  } catch { return null; }
}
/** The address to show a gear photo at: "drive:" photos come from this device's copy or Drive. */
export function useGearImg(src?: string): string | undefined {
  const v = useTokVersion();
  const id = src?.startsWith('drive:') ? src.slice(6) : null;
  const [u, setU] = useState<string | undefined>(() => (id ? urls.get(id) : src));
  useEffect(() => {
    if (!id) { setU(src); return; }
    if (urls.has(id)) { setU(urls.get(id)); return; }
    let off = false;
    photoBlob(id, false).then((b) => { if (b && !off) { const x = URL.createObjectURL(b); urls.set(id, x); setU(x); } });
    return () => { off = true; };
  }, [src, id, v]);
  return u;
}
