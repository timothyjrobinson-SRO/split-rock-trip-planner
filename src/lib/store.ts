/**
 * Trip data store.
 *
 * Every piece of trip data is a small record { id, kind, data } that belongs to a trip.
 * Records are edited one at a time, so two people editing different things never
 * overwrite each other (last write wins per record).
 *
 * - Demo mode (no Sheet configured): records live in this browser's localStorage and
 *   sync between tabs on the same device.
 * - Shared mode (Google Sheet web app configured): records are cached on the device (so the
 *   app works with no signal on the river), edits queue while offline and are sent when
 *   signal returns, and the app checks the Sheet for other people's changes every 20 seconds
 *   while it is open. The Sheet's Apps Script is in apps-script/Code.gs.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

export type Rec<T = any> = { id: string; kind: string; data: T; updated_at: string; updated_by?: string; deleted?: boolean };
type TripCache = Record<string, Record<string, Rec>>; // kind -> id -> record

// The Sheet's web app URL comes from public/config.js (editable after deploying) or a build-time env var.
const RUNTIME = ((window as any).SRTP_CONFIG || {}) as { sheetUrl?: string; googleClientId?: string; googleApiKey?: string };
const SHEET_URL = (RUNTIME.sheetUrl || (import.meta.env.VITE_SHEET_URL as string | undefined) || '').trim();
export const isShared = !!SHEET_URL;

/** Google sign-in (v0.27): the session code this device got when signing in, sent with every request. */
export const GOOGLE_CLIENT_ID = (RUNTIME.googleClientId || '').trim();
/** A Google API key (v0.180), only for Google's file picker ("From Google Drive"). */
export const GOOGLE_API_KEY = (RUNTIME.googleApiKey || '').trim();
export const authOn = isShared && !!GOOGLE_CLIENT_ID;
export const sessionCode = () => localStorage.getItem('srtp:session') || '';

/** The Sheet refused because of trip membership: 'signin' | 'none' | 'pending' | 'declined' | 'removed'. */
export class AccessError extends Error {
  constructor(public reason: string) { super('ACCESS:' + reason); }
}

/** Talks to the Apps Script web app. POSTs use text/plain so the browser sends them without a CORS preflight. */
async function sheetApi(params: Record<string, string> | null, body?: unknown): Promise<any> {
  if (body && typeof body === 'object' && sessionCode()) body = { ...(body as object), session: sessionCode() };
  const url = params ? SHEET_URL + (SHEET_URL.includes('?') ? '&' : '?') + new URLSearchParams(params) : SHEET_URL;
  const res = await fetch(
    url,
    body === undefined ? { method: 'GET' } : { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) },
  );
  if (!res.ok) throw new Error('Sheet HTTP ' + res.status);
  const j = await res.json();
  if (!j.ok) {
    if (/^ACCESS:/.test(j.error || '')) throw new AccessError(j.error.slice(7));
    throw new Error(j.error || 'Sheet error');
  }
  return j;
}

/** For features that talk to the Sheet's script directly (email notification set-up). */
export const callSheet = (body: Record<string, unknown>) => sheetApi(null, body);

const POLL_MS = 20000;
const PULL_OVERLAP_MS = 120000; // re-ask for the last 2 minutes each time, so no change slips through
const PUSH_BATCH_CHARS = 3_000_000;

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const now = () => new Date().toISOString();

const cacheKey = (trip: string) => `srtp:trip:${trip}`;
const outboxKey = (trip: string) => `srtp:outbox:${trip}`;
const sinceKey = (trip: string) => `srtp:since:${trip}`;
const PROFILES = 'profiles';

/**
 * Paddler profiles hold personal details, so the Sheet never hands them out as a set.
 * This device asks only for the profiles it already knows about (its own, its connections,
 * and the people on its trips), and proves which ones it owns with their edit keys.
 */
let keysProvider: () => Record<string, string> = () => ({});
export function setProfileKeysProvider(f: () => Record<string, string>) {
  keysProvider = f;
}
function knownProfileIds(cache: TripCache): string[] {
  const ids = new Set<string>(Object.keys(cache.profile || {}));
  Object.keys(keysProvider()).forEach((id) => ids.add(id));
  for (const r of Object.values(cache.profile || {})) for (const c of (r.data as any)?.connections || []) ids.add(String(c));
  for (const t of knownTrips()) {
    try {
      const tc = JSON.parse(localStorage.getItem(cacheKey(t.id)) || '{}') as TripCache;
      for (const r of Object.values(tc.person || {})) if ((r.data as any)?.profileId) ids.add(String((r.data as any).profileId));
    } catch {
      /* skip */
    }
  }
  return [...ids].filter((x) => /^[A-Za-z0-9:_.-]{1,120}$/.test(x)).sort().slice(0, 300);
}

class TripStore {
  cache: TripCache;
  listeners = new Set<() => void>();
  version = 0;
  channel: BroadcastChannel | null = null;
  status: 'local' | 'online' | 'offline' | 'syncing' = isShared ? 'syncing' : 'local';
  /** Set when the Sheet says this person may not use the trip (yet). */
  denied = '';
  me = '';
  /** v0.194.1: true once this session has heard back from the Sheet, so "am I on the crew?" is a fair question. */
  pulledOnce = !isShared;

  constructor(public tripId: string) {
    const saved = localStorage.getItem(cacheKey(tripId));
    this.cache = JSON.parse(saved || '{}');
    // No saved copy on this device: fetch the whole trip, not just recent changes.
    if (!saved) localStorage.removeItem(sinceKey(tripId));
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(cacheKey(tripId));
      this.channel.onmessage = () => {
        this.cache = JSON.parse(localStorage.getItem(cacheKey(tripId)) || '{}');
        this.emit();
      };
    }
    if (isShared) this.connect();
  }

  private persist(broadcast = true) {
    try {
      localStorage.setItem(cacheKey(this.tripId), JSON.stringify(this.cache));
    } catch (e) {
      alertOnce('This device is out of storage space for trip data. Older photos may need to be removed.');
    }
    if (broadcast) this.channel?.postMessage('changed');
  }

  emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  list<T>(kind: string): (T & { id: string; _rec: Rec<T> })[] {
    const bucket = this.cache[kind] || {};
    return Object.values(bucket)
      .filter((r) => !r.deleted)
      .map((r) => ({ ...(r.data as T), id: r.id, _rec: r }));
  }

  /** Every live record in the trip, newest change first (for the Recent updates card). */
  recent(limit = 200): Rec[] {
    const out: Rec[] = [];
    for (const bucket of Object.values(this.cache)) for (const r of Object.values(bucket)) out.push(r);
    return out.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, limit);
  }

  get<T>(kind: string, id: string): T | undefined {
    const r = this.cache[kind]?.[id];
    return r && !r.deleted ? (r.data as T) : undefined;
  }

  private apply(rec: Rec, fromRemote = false) {
    const bucket = (this.cache[rec.kind] ||= {});
    const cur = bucket[rec.id];
    if (fromRemote && cur && cur.updated_at > rec.updated_at) return false;
    if (fromRemote && cur && cur.updated_at === rec.updated_at && !!cur.deleted === !!rec.deleted) return false;
    bucket[rec.id] = rec;
    return true;
  }

  /** Observers (v0.79) can look but not change anything: every write is dropped here. */
  readOnly = false;

  put<T>(kind: string, id: string, data: T) {
    if (this.readOnly) { window.dispatchEvent(new Event('srtp:viewOnly')); return id; }
    // list() adds id and _rec to each item; saving one back used to nest _rec inside _rec, making
    // records grow every save (a person record reached 175 KB). Strip them here, for every caller (v0.70).
    if (data && typeof data === 'object' && !Array.isArray(data) && ('_rec' in (data as object) || 'id' in (data as object))) {
      const { _rec, id: _id, ...rest } = data as Record<string, unknown>;
      void _rec; void _id;
      data = rest as T;
    }
    const rec: Rec<T> = { id, kind, data, updated_at: now(), updated_by: this.me };
    this.apply(rec);
    this.persist();
    this.emit();
    this.queue(rec);
    return id;
  }

  patch<T>(kind: string, id: string, partial: Partial<T>) {
    const cur = (this.get<T>(kind, id) || {}) as T;
    return this.put(kind, id, { ...cur, ...partial });
  }

  add<T>(kind: string, data: T) {
    return this.put(kind, uid(), data);
  }

  remove(kind: string, id: string) {
    if (this.readOnly) { window.dispatchEvent(new Event('srtp:viewOnly')); return; }
    const cur = this.cache[kind]?.[id];
    if (!cur) return;
    const rec: Rec = { ...cur, deleted: true, updated_at: now(), updated_by: this.me };
    this.apply(rec);
    this.persist();
    this.emit();
    this.queue(rec);
  }

  /** Bulk insert without per-record emits (used for seeding a new trip). */
  bulk(recs: { kind: string; id?: string; data: any }[]) {
    const out: Rec[] = recs.map((r) => ({ id: r.id || uid(), kind: r.kind, data: r.data, updated_at: now(), updated_by: this.me }));
    out.forEach((r) => this.apply(r));
    this.persist();
    this.emit();
    out.forEach((r) => this.queue(r, false));
    this.flush();
  }

  /**
   * Fill in default records (e.g. a river's rapids) that every device generates identically.
   * Seeds never overwrite anything and are never uploaded: only real edits are shared,
   * and any real edit (newer timestamp) wins over a seed.
   */
  seed(recs: { kind: string; id: string; data: any }[]) {
    let changed = false;
    for (const r of recs) {
      const cur = this.cache[r.kind]?.[r.id];
      // Seeded records nobody has edited follow the app's data when it changes (v0.44).
      if (cur && !(cur.updated_at === '2000-01-01T00:00:00.000Z' && JSON.stringify(cur.data) !== JSON.stringify(r.data))) continue;
      this.apply({ id: r.id, kind: r.kind, data: r.data, updated_at: '2000-01-01T00:00:00.000Z' });
      changed = true;
    }
    if (changed) {
      this.persist();
      this.emit();
    }
  }

  // ---------- Shared (Google Sheet) sync ----------
  private outbox(): Rec[] {
    return JSON.parse(localStorage.getItem(outboxKey(this.tripId)) || '[]');
  }
  private queue(rec: Rec, flush = true) {
    if (!isShared) return;
    const ob = this.outbox().filter((r) => !(r.kind === rec.kind && r.id === rec.id));
    ob.push(rec);
    try {
      localStorage.setItem(outboxKey(this.tripId), JSON.stringify(ob));
    } catch (e) {
      alertOnce('This device is out of storage space for unsent changes.');
    }
    if (flush) this.flush();
  }

  private flushing = false;
  /** Sends queued edits to the Sheet. Safe to call any time; does nothing offline or when nothing is queued. */
  async flush() {
    if (!isShared || this.flushing || !navigator.onLine) return;
    const ob = this.outbox();
    if (!ob.length) return;
    this.flushing = true;
    try {
      // Send in batches so a few big items (photos inside a profile) don't make one huge request.
      let batch: Rec[] = [];
      let size = 0;
      const send = async () => {
        if (!batch.length) return;
        const rows = batch.map((r) => ({ kind: r.kind, id: r.id, data: r.data, updated_at: r.updated_at, updated_by: r.updated_by || '', deleted: !!r.deleted }));
        await sheetApi(null, { action: 'push', trip: this.tripId, rows, ...(this.tripId === PROFILES ? { keys: keysProvider() } : {}) });
        // Remove only what was sent (new edits may have been queued meanwhile).
        const sent = new Set(batch.map((r) => `${r.kind}/${r.id}/${r.updated_at}`));
        const rest = this.outbox().filter((r) => !sent.has(`${r.kind}/${r.id}/${r.updated_at}`));
        localStorage.setItem(outboxKey(this.tripId), JSON.stringify(rest));
        batch = [];
        size = 0;
      };
      for (const r of ob) {
        const n = JSON.stringify(r.data ?? null).length;
        if (batch.length && (size + n > PUSH_BATCH_CHARS || batch.length >= 200)) await send();
        batch.push(r);
        size += n;
      }
      await send();
      this.setStatus('online');
    } catch (e) {
      if (e instanceof AccessError) this.setDenied(e.reason);
      this.setStatus('offline');
      return;
    } finally {
      this.flushing = false;
    }
    if (this.outbox().length) this.flush();
  }

  setDenied(reason: string) {
    if (this.denied !== reason) {
      this.denied = reason;
      this.emit();
    }
  }

  private setStatus(s: TripStore['status']) {
    if (this.status !== s) {
      this.status = s;
      this.emit();
    }
  }

  private pulling = false;
  /** Sends anything queued, then fetches everything changed in the Sheet since the last check. */
  pull = async () => {
    if (!isShared || this.pulling) return;
    if (!navigator.onLine) return this.setStatus('offline');
    this.pulling = true;
    try {
      await this.flush();
      const params: Record<string, string> = { action: 'pull', trip: this.tripId };
      if (this.tripId === PROFILES) {
        const ids = knownProfileIds(this.cache).join(',');
        const own = Object.entries(keysProvider()).map(([id, k]) => `${id}:${k}`).join(',');
        // A new profile id to follow: fetch everything again, not just recent changes.
        const sig = ids + '|' + own;
        if (localStorage.getItem(sinceKey(this.tripId) + ':ids') !== sig) {
          localStorage.removeItem(sinceKey(this.tripId));
          localStorage.setItem(sinceKey(this.tripId) + ':ids', sig);
        }
        params.ids = ids;
        params.own = own;
      }
      const last = localStorage.getItem(sinceKey(this.tripId)) || '';
      params.since = last ? new Date(Date.parse(last) - PULL_OVERLAP_MS).toISOString() : '';
      // Always a POST: requests carry the sign-in session (and, for profiles, keys and many ids).
      const j = await sheetApi(null, params);
      if (this.denied) this.setDenied('');
      let changed = false;
      let newest = last;
      for (const row of j.rows || []) {
        changed = this.apply(rowToRec(row), true) || changed;
        if (row.server_at > newest) newest = row.server_at;
      }
      if (changed) {
        this.persist();
        this.emit();
      }
      if (newest) localStorage.setItem(sinceKey(this.tripId), newest);
      if (!this.pulledOnce) { this.pulledOnce = true; this.emit(); }
      this.setStatus('online');
      this.unnest();
    } catch (e) {
      if (e instanceof AccessError) this.setDenied(e.reason);
      this.setStatus('offline');
    } finally {
      this.pulling = false;
    }
  };

  /**
   * Records saved before v0.70 can hold copies of themselves nested inside (_rec in _rec, one person
   * reached 1.5 MB). Once per visit, save any such record again: put() strips the copies (v0.78).
   */
  private unnested = false;
  private unnest() {
    if (this.unnested || this.tripId === PROFILES || this.readOnly) return;
    this.unnested = true;
    for (const [kind, bucket] of Object.entries(this.cache)) {
      for (const r of Object.values(bucket)) {
        if (r.deleted || !r.data || typeof r.data !== 'object' || Array.isArray(r.data)) continue;
        if ('_rec' in (r.data as object)) this.put(kind, r.id, r.data);
      }
    }
  }

  private connect() {
    this.pull();
    window.addEventListener('online', this.pull);
    window.addEventListener('offline', () => this.setStatus('offline'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.pull();
    });
    // Check for other people's changes while the app is open on screen.
    setInterval(() => {
      if (document.visibilityState === 'visible') this.pull();
    }, POLL_MS);
  }
}

function rowToRec(row: any): Rec {
  return { id: row.id, kind: row.kind, data: row.data, updated_at: row.updated_at, updated_by: row.updated_by || undefined, deleted: !!row.deleted };
}

let alerted = false;
function alertOnce(msg: string) {
  if (!alerted) {
    alerted = true;
    console.warn(msg);
  }
}

// ---------- Store registry + React hooks ----------
const stores = new Map<string, TripStore>();
export function getStore(tripId: string) {
  let s = stores.get(tripId);
  if (!s) {
    s = new TripStore(tripId);
    s.me = localStorage.getItem('srtp:me:' + tripId) || '';
    stores.set(tripId, s);
  }
  return s;
}

/** Re-render whenever anything in the trip changes. */
export function useTrip(store: TripStore) {
  useSyncExternalStore(store.subscribe, () => store.version);
  return store;
}

export type { TripStore };

// ---------- Known trips on this device ----------
export type TripSummary = { id: string; name: string; river: string; dates?: string; cover?: string };
export function knownTrips(): TripSummary[] {
  return JSON.parse(localStorage.getItem('srtp:trips') || '[]');
}
export function rememberTrip(t: TripSummary) {
  const list = knownTrips().filter((x) => x.id !== t.id);
  list.unshift(t);
  localStorage.setItem('srtp:trips', JSON.stringify(list.slice(0, 30)));
}
/** Fills in a known trip's details without moving it in the list (v0.48). */
export function updateKnownTrip(id: string, patch: Partial<TripSummary>) {
  const list = knownTrips();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return;
  const next = { ...list[i] };
  for (const [k, v] of Object.entries(patch)) if (v) (next as Record<string, unknown>)[k] = v;
  if (JSON.stringify(next) === JSON.stringify(list[i])) return;
  list[i] = next;
  localStorage.setItem('srtp:trips', JSON.stringify(list));
}
export function forgetTrip(id: string) {
  localStorage.setItem('srtp:trips', JSON.stringify(knownTrips().filter((x) => x.id !== id)));
}

// ---------- Photos ----------
/** Shrinks a photo on the phone before upload so it's quick on weak signal. */
export async function shrinkImage(file: File, maxSize = 1280, quality = 0.75): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', quality));
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Sends a file to the Sheet's Drive folder and returns its link. */
export async function uploadToDrive(tripId: string, folder: string, blob: Blob, name: string, type: string): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  const j = await sheetApi(null, { action: 'upload', trip: tripId, folder, name, type, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) });
  return j.url as string;
}

/** A Drive file's bytes, through the Apps Script (v0.83), so it can be kept on the device for offline use. */
export async function fetchDriveFile(tripId: string, id: string): Promise<{ base64: string; type: string; name: string }> {
  if (!isShared) throw new Error('No shared Sheet');
  const j = await sheetApi(null, { action: 'fileData', trip: tripId, id });
  return { base64: j.base64, type: j.type, name: j.name };
}

/**
 * Returns a URL for the stored photo. Shared mode saves it to Drive (in the Sheet owner's
 * "Split Rock Trip Planner files" folder). With no signal, or in demo mode, a small copy is
 * kept inside the trip data instead, so taking photos on the river still works.
 */
export async function uploadPhoto(tripId: string, file: File, folder: string, maxSize = 1280): Promise<string> {
  if (isShared && navigator.onLine) {
    try {
      const blob = await shrinkImage(file, maxSize, maxSize > 1280 ? 0.82 : 0.75);
      return await uploadToDrive(tripId, folder, blob, `${uid()}.jpg`, 'image/jpeg');
    } catch (e) {
      // fall through to a local copy
    }
  }
  return blobToDataUrl(await shrinkImage(file, 800, 0.6));
}

/** Any file (permit PDF, photo of a permit). Images are shrunk; other files are stored as-is. */
export async function uploadFile(tripId: string, file: File, folder: string): Promise<{ url: string; name: string; type: string }> {
  if (file.type.startsWith('image/')) return { url: await uploadPhoto(tripId, file, folder), name: file.name, type: 'image/jpeg' };
  if (isShared && navigator.onLine) {
    if (file.size > 20_000_000) throw new Error('Files must be under 20 MB.');
    try {
      return { url: await uploadToDrive(tripId, folder, file, `${uid()}-${file.name}`, file.type || 'application/octet-stream'), name: file.name, type: file.type };
    } catch (e) {
      // fall through to a local copy
    }
  }
  if (file.size > 2_500_000) throw new Error(isShared ? 'No connection right now. Files over 2.5 MB can be added once you have signal.' : 'In demo mode files must be under 2.5 MB. Try a photo of the permit instead.');
  return { url: await blobToDataUrl(file), name: file.name, type: file.type };
}

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true);
    const b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  return on;
}
