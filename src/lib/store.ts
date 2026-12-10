/**
 * Trip data store.
 *
 * Every piece of trip data is a small record { id, kind, data } that belongs to a trip.
 * Records are edited one at a time, so two people editing different things never
 * overwrite each other (last write wins per record).
 *
 * - Demo mode (no Supabase configured): records live in this browser's localStorage and
 *   sync between tabs on the same device.
 * - Shared mode (Supabase configured): records are cached locally (so the app works with
 *   no signal on the river), queued while offline, and synced live to everyone on the trip.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState, useSyncExternalStore } from 'react';

export type Rec<T = any> = { id: string; kind: string; data: T; updated_at: string; updated_by?: string; deleted?: boolean };
type TripCache = Record<string, Record<string, Rec>>; // kind -> id -> record

// Settings come from public/config.js (editable after deploying) or build-time env vars.
const RUNTIME = ((window as any).SRTP_CONFIG || {}) as { supabaseUrl?: string; supabaseAnonKey?: string };
const SUPA_URL = RUNTIME.supabaseUrl || (import.meta.env.VITE_SUPABASE_URL as string | undefined);
const SUPA_KEY = RUNTIME.supabaseAnonKey || (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);
export const supabase: SupabaseClient | null = SUPA_URL && SUPA_KEY ? createClient(SUPA_URL, SUPA_KEY) : null;
export const isShared = !!supabase;

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const now = () => new Date().toISOString();

const cacheKey = (trip: string) => `srtp:trip:${trip}`;
const outboxKey = (trip: string) => `srtp:outbox:${trip}`;

class TripStore {
  cache: TripCache;
  listeners = new Set<() => void>();
  version = 0;
  channel: BroadcastChannel | null = null;
  status: 'local' | 'online' | 'offline' | 'syncing' = isShared ? 'syncing' : 'local';
  me = '';

  constructor(public tripId: string) {
    this.cache = JSON.parse(localStorage.getItem(cacheKey(tripId)) || '{}');
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(cacheKey(tripId));
      this.channel.onmessage = () => {
        this.cache = JSON.parse(localStorage.getItem(cacheKey(tripId)) || '{}');
        this.emit();
      };
    }
    if (supabase) this.connect();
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

  get<T>(kind: string, id: string): T | undefined {
    const r = this.cache[kind]?.[id];
    return r && !r.deleted ? (r.data as T) : undefined;
  }

  private apply(rec: Rec, fromRemote = false) {
    const bucket = (this.cache[rec.kind] ||= {});
    const cur = bucket[rec.id];
    if (fromRemote && cur && cur.updated_at > rec.updated_at) return false;
    bucket[rec.id] = rec;
    return true;
  }

  put<T>(kind: string, id: string, data: T) {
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
      if (this.cache[r.kind]?.[r.id]) continue;
      this.apply({ id: r.id, kind: r.kind, data: r.data, updated_at: '2000-01-01T00:00:00.000Z' });
      changed = true;
    }
    if (changed) {
      this.persist();
      this.emit();
    }
  }

  // ---------- Shared (Supabase) sync ----------
  private outbox(): Rec[] {
    return JSON.parse(localStorage.getItem(outboxKey(this.tripId)) || '[]');
  }
  private queue(rec: Rec, flush = true) {
    if (!supabase) return;
    const ob = this.outbox().filter((r) => !(r.kind === rec.kind && r.id === rec.id));
    ob.push(rec);
    localStorage.setItem(outboxKey(this.tripId), JSON.stringify(ob));
    if (flush) this.flush();
  }

  private flushing = false;
  async flush() {
    if (!supabase || this.flushing) return;
    const ob = this.outbox();
    if (!ob.length) return;
    this.flushing = true;
    const rows = ob.map((r) => ({ trip_id: this.tripId, kind: r.kind, id: r.id, data: r.data, updated_at: r.updated_at, updated_by: r.updated_by, deleted: !!r.deleted }));
    const { error } = await supabase.from('trip_items').upsert(rows);
    this.flushing = false;
    if (error) {
      this.setStatus('offline');
      return;
    }
    // Remove only what we sent (new edits may have been queued meanwhile).
    const sent = new Set(ob.map((r) => `${r.kind}/${r.id}/${r.updated_at}`));
    const rest = this.outbox().filter((r) => !sent.has(`${r.kind}/${r.id}/${r.updated_at}`));
    localStorage.setItem(outboxKey(this.tripId), JSON.stringify(rest));
    this.setStatus('online');
    if (rest.length) this.flush();
  }

  private setStatus(s: TripStore['status']) {
    if (this.status !== s) {
      this.status = s;
      this.emit();
    }
  }

  private async connect() {
    if (!supabase) return;
    const pull = async () => {
      const { data, error } = await supabase!.from('trip_items').select('*').eq('trip_id', this.tripId);
      if (error) return this.setStatus('offline');
      let changed = false;
      for (const row of data || []) changed = this.apply(rowToRec(row), true) || changed;
      if (changed) {
        this.persist();
        this.emit();
      }
      this.setStatus('online');
      this.flush();
    };
    await pull();
    supabase
      .channel(`trip:${this.tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_items', filter: `trip_id=eq.${this.tripId}` }, (payload) => {
        const row = payload.new as any;
        if (row && row.id && this.apply(rowToRec(row), true)) {
          this.persist();
          this.emit();
        }
      })
      .subscribe();
    window.addEventListener('online', pull);
    window.addEventListener('offline', () => this.setStatus('offline'));
    setInterval(() => this.flush(), 30000);
  }
}

function rowToRec(row: any): Rec {
  return { id: row.id, kind: row.kind, data: row.data, updated_at: row.updated_at, updated_by: row.updated_by, deleted: row.deleted };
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
export type TripSummary = { id: string; name: string; river: string; dates?: string };
export function knownTrips(): TripSummary[] {
  return JSON.parse(localStorage.getItem('srtp:trips') || '[]');
}
export function rememberTrip(t: TripSummary) {
  const list = knownTrips().filter((x) => x.id !== t.id);
  list.unshift(t);
  localStorage.setItem('srtp:trips', JSON.stringify(list.slice(0, 30)));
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

/** Returns a URL for the stored photo. Shared mode uses the central `trip-photos` bucket. */
export async function uploadPhoto(tripId: string, file: File, folder: string): Promise<string> {
  if (supabase) {
    const blob = await shrinkImage(file);
    const path = `${tripId}/${folder}/${uid()}.jpg`;
    const { error } = await supabase.storage.from('trip-photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (error) throw error;
    return supabase.storage.from('trip-photos').getPublicUrl(path).data.publicUrl;
  }
  // Demo mode: keep a small copy in the browser.
  const blob = await shrinkImage(file, 800, 0.6);
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(blob);
  });
}

/** Any file (permit PDF, photo of a permit). Images are shrunk; other files are stored as-is. */
export async function uploadFile(tripId: string, file: File, folder: string): Promise<{ url: string; name: string; type: string }> {
  if (file.type.startsWith('image/')) return { url: await uploadPhoto(tripId, file, folder), name: file.name, type: 'image/jpeg' };
  if (supabase) {
    const path = `${tripId}/${folder}/${uid()}-${file.name.replace(/[^\w.-]+/g, '_')}`;
    const { error } = await supabase.storage.from('trip-photos').upload(path, file, { contentType: file.type });
    if (error) throw error;
    return { url: supabase.storage.from('trip-photos').getPublicUrl(path).data.publicUrl, name: file.name, type: file.type };
  }
  if (file.size > 2_500_000) throw new Error('In demo mode files must be under 2.5 MB. Try a photo of the permit instead.');
  const url = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(file);
  });
  return { url, name: file.name, type: file.type };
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
