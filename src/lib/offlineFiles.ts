import { fetchDriveFile } from './store';
import { saveTilesForOffline } from './offlineTiles';
import { saveTopoForOffline } from './offlineTopo';
import { SATELLITE } from '../data/tileUrls';
import type { LatLng } from '../data/rivers';

/**
 * Offline copies of a trip's Drive files (v0.83).
 *
 * Photos, uploaded maps, PDFs and receipts live in the shared Google Drive; the trip data only
 * holds links to them. "Get this trip ready for offline" downloads each one through the
 * Apps Script (Drive itself won't hand files to another website) and keeps it in this
 * device's storage (IndexedDB). From then on the app shows the saved copy wherever it would
 * have loaded the file from Drive, with or without signal.
 */

const DB = 'srtp-files';
const STORE = 'files';
type Saved = { id: string; blob: Blob; type: string; size: number; saved: string };

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db();
  return new Promise((res, rej) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
};

/** The Drive file id inside any of the link shapes the app stores. */
export function driveId(u?: string | null): string | null {
  if (!u) return null;
  const m = String(u).match(/^https:\/\/(?:lh3\.googleusercontent\.com\/d\/|(?:drive|docs)\.google\.com\/(?:thumbnail\?(?:[^#]*&)?id=|uc\?(?:[^#]*&)?id=|open\?id=|file\/d\/))([\w-]{20,})/);
  return m ? m[1] : null;
}

/** File id → a link to the saved copy on this device. Filled once at start-up and after each download. */
const local = new Map<string, string>();
export const localCopy = (u?: string | null) => { const id = driveId(u); return id ? local.get(id) : undefined; };

/** The saved bytes of a Drive file, read straight from this device's storage. */
export async function savedBytes(u?: string | null): Promise<Uint8Array | null> {
  const id = driveId(u);
  if (!id) return null;
  const f = await tx<Saved | undefined>('readonly', (s) => s.get(id) as IDBRequest<Saved | undefined>);
  return f ? new Uint8Array(await f.blob.arrayBuffer()) : null;
}

export async function loadLocalFiles() {
  if (!('indexedDB' in window)) return;
  try {
    const all = await tx<Saved[]>('readonly', (s) => s.getAll() as IDBRequest<Saved[]>);
    for (const f of all) if (!local.has(f.id)) local.set(f.id, URL.createObjectURL(f.blob));
    if (all.length) window.dispatchEvent(new Event('srtp:files'));
  } catch {
    /* private browsing or storage off: everything still loads from Drive */
  }
}

/** Every Drive file a trip mentions: its own data, its river (campsite photos) and crew profile photos. */
export function tripDriveIds(tripId: string, riverId?: string): string[] {
  const keys = [`srtp:trip:${tripId}`, 'srtp:trip:profiles', 'srtp:trip:library'];
  if (riverId) keys.push(`srtp:trip:${riverId}`);
  const ids = new Set<string>();
  const re = /https:\/\/(?:lh3\.googleusercontent\.com\/d\/|(?:drive|docs)\.google\.com\/(?:thumbnail\?(?:[^"#]*&)?id=|uc\?(?:[^"#]*&)?id=|open\?id=|file\/d\/))([\w-]{20,})/g;
  for (const k of keys) {
    const raw = localStorage.getItem(k) || '';
    for (const m of raw.matchAll(re)) ids.add(m[1]);
  }
  return [...ids];
}

export type OfflineStatus = { at: string; files: number; missing: number; bytes: number; tiles?: number; tilesFailed?: string };
const statusKey = (tripId: string) => `srtp:offline:${tripId}`;
export function offlineStatus(tripId: string): OfflineStatus | null {
  try { return JSON.parse(localStorage.getItem(statusKey(tripId)) || 'null'); } catch { return null; }
}

/** How many of the trip's files are already on this device, and how much room they take. */
export async function savedCount(ids: string[]) {
  let n = 0, bytes = 0;
  for (const id of ids) {
    if (!local.has(id)) continue;
    n++;
    try { bytes += (await tx<Saved | undefined>('readonly', (s) => s.get(id) as IDBRequest<Saved | undefined>))?.size || 0; } catch { /* ignore */ }
  }
  return { n, bytes };
}

export type Progress = { step: 'data' | 'files' | 'map'; done: number; all: number; failed: number };

/**
 * Downloads everything the trip needs without signal. Files already on the device are skipped,
 * so pressing it again only fetches what's new.
 */
export async function prepareOffline(tripId: string, opts: { riverId?: string; line?: LatLng[]; maps?: ('SRO' | 'Satellite')[] }, progress: (p: Progress) => void): Promise<OfflineStatus> {
  const ids = tripDriveIds(tripId, opts.riverId);
  const todo = ids.filter((id) => !local.has(id));
  let done = 0, failed = 0;
  progress({ step: 'files', done, all: todo.length, failed });
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift()!;
      try {
        const f = await fetchDriveFile(tripId, id);
        const bin = atob(f.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: f.type });
        await tx('readwrite', (s) => s.put({ id, blob, type: f.type, size: blob.size, saved: new Date().toISOString() } as Saved));
        local.set(id, URL.createObjectURL(blob));
      } catch {
        failed++;
      }
      progress({ step: 'files', done: ++done, all: todo.length, failed });
    }
  };
  await Promise.all(Array.from({ length: 3 }, worker));
  if (todo.length) window.dispatchEvent(new Event('srtp:files'));

  let tiles: number | undefined, tilesFailed: string | undefined;
  if (opts.line?.length && opts.maps?.length) {
    const prog = (d: number, a: number) => progress({ step: 'map', done: d, all: a, failed: 0 });
    tiles = 0;
    for (const m of opts.maps) {
      try {
        tiles += m === 'SRO' ? await saveTopoForOffline(opts.line, prog) : await saveTilesForOffline(opts.line, SATELLITE, 16, prog);
      } catch (e: any) {
        tilesFailed = e.message;
      }
    }
  }
  const { n, bytes } = await savedCount(ids);
  const st: OfflineStatus = { at: new Date().toISOString(), files: n, missing: ids.length - n, bytes, tiles, tilesFailed };
  localStorage.setItem(statusKey(tripId), JSON.stringify(st));
  window.dispatchEvent(new Event('srtp:offline'));
  return st;
}

/** Asks the browser not to clear the saved files when the device runs low on space. */
export async function askToKeep() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}

/**
 * Pictures that aren't Drive files, like Google profile photos (v0.127): fetching them once puts
 * them in the app's picture cache, so faces still show on the river.
 */
export function tripPhotoUrls(tripId: string, riverId?: string): string[] {
  const keys = [`srtp:trip:${tripId}`, 'srtp:trip:profiles', 'srtp:trip:library'];
  if (riverId) keys.push(`srtp:trip:${riverId}`);
  const urls = new Set<string>();
  for (const k of keys) {
    const raw = localStorage.getItem(k) || '';
    for (const m of raw.matchAll(/https:\/\/lh3\.googleusercontent\.com\/(?!d\/)[^"\\\s)]+/g)) urls.add(m[0]);
  }
  return [...urls];
}

/** Loads each address once so the service worker keeps a copy. Failures are skipped. */
export async function warmUrls(urls: string[], mode: RequestMode = 'no-cors') {
  const queue = [...urls];
  const worker = async () => { while (queue.length) { const u = queue.shift()!; try { await fetch(u, { mode }); } catch { /* skip */ } } };
  await Promise.all(Array.from({ length: 4 }, worker));
}

/** The Google Fonts the app uses (Lexend, Open Sans and the rest), so text keeps its look offline. */
export async function warmFonts() {
  const sheets = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')].map((l) => l.href);
  const files: string[] = [];
  for (const href of sheets) {
    try {
      const css = await (await fetch(href)).text();
      for (const m of css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)) files.push(m[1]);
    } catch { /* offline or blocked */ }
  }
  await warmUrls(files, 'cors');
}
