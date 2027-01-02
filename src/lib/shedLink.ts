/**
 * Gear shed <-> SRO Gear Lending Library (v0.193).
 *
 * A paddler can list items from their gear shed in the library (from the library's "Add equipment",
 * which opens #/shed-pick here in a window). After that the two copies stay in step: change the item
 * in either place and the other follows.
 *
 * How: the gear shed item keeps `lib` = { id (the library's id), base, seen }. `base` is the item as
 * last agreed, written in the library's terms; `seen` is the library's copy as last read. Each sync
 * pass reads the library (the planner script can view its Sheet), then field by field:
 *   - changed here since `base`  -> sent to the library (this side wins if both changed),
 *   - changed there since `seen` -> copied into the gear shed.
 * Writing to the library always goes through the library's own script (action 'libLink' in Code.gs),
 * never straight into its Sheet. Photos: the first three photos are kept in step the same way.
 * Deleting an item from the gear shed only unlinks it: it stays listed in the library.
 *
 * Categories (v0.206): each app keeps its own. The gear shed's category and subcategory are the
 * paddler's; the library's main and extra categories are the library's. The library category is
 * chosen once, when an item is first listed (the picker asks), and after that category is never sent
 * or copied in either direction. Leaving it out of an update is safe: the library keeps the item's
 * current value for any field an update doesn't carry.
 */
import { useEffect, useRef } from 'react';
import { callSheet, isShared, shrinkImage, blobToDataUrl, fetchDriveFile, useTrip } from './store';
import { account } from './auth';
import { myProfileId, profileStore, type Profile } from './profile';
import { photoBlob, readCache, saveDriveQuiet, useDriveCache } from './driveGear';
import { libOf, photosOf, saveGearPhoto, CONDITIONS, type GearLib, type GearLibItem, type GearCondition } from '../profile/GearLibrary';

export const BORROW_ORIGIN = 'https://borrow.splitrockoutdoors.ca';

/** The library's fields that the gear shed keeps in step with, in the library's own names. */
export const LIB_KEYS = ['manufacturer', 'product', 'category', 'size', 'description', 'condition', 'access', 'replacementCAD',
  'storage', 'components', 'instructions', 'notes', 'quantity'] as const;
type Fields = Record<string, string>;
/** The fields kept in step after listing: all of them but the category (v0.206). */
const SYNC_KEYS = LIB_KEYS.filter((k) => k !== 'category');
/** An item's fields for an update: no category. */
const forUpdate = (f: Fields): Fields => { const { category, ...rest } = f; void category; return rest; };
const ACCESS: Record<string, string> = { core: 'Core', guests: 'All' };
const s = (v: unknown) => (v === undefined || v === null ? '' : String(v)).trim();

export const linkOf = (pid: string, item: GearLibItem) => `${pid}/${item.id}`;
/** A gear shed item, written the way the library writes it. */
export function toLib(i: GearLibItem): Fields {
  const cond = CONDITIONS.find(([k]) => k === i.condition)?.[1] || 'Good';
  return {
    manufacturer: s(i.brand), product: s(i.name), category: s(i.cat) || 'Other', size: s(i.size), description: s(i.desc),
    condition: cond, access: i.lendTo ? ACCESS[i.lendTo] : 'Private', replacementCAD: i.value === undefined || i.value === null ? '' : String(i.value),
    storage: s(i.where), components: s(i.components), instructions: s(i.lendHow), notes: s(i.privateNotes), quantity: String(i.qty || 1),
  };
}
/** The library's copy of one field, as a change to a gear shed item. */
function fromLib(k: string, v: string): Partial<GearLibItem> {
  switch (k) {
    case 'manufacturer': return { brand: v || undefined };
    case 'product': return v ? { name: v } : {};
    // No 'category': since v0.206 the library's category never replaces the paddler's own.
    case 'size': return { size: v || undefined };
    case 'description': return { desc: v || undefined };
    case 'condition': return { condition: (CONDITIONS.find(([, l]) => l === v)?.[0] as GearCondition | undefined) };
    case 'access': return { lendTo: v === 'Core' ? 'core' : v === 'All' ? 'guests' : undefined };
    case 'replacementCAD': return { value: v === '' || isNaN(Number(v)) ? undefined : Number(v) };
    case 'storage': return { where: v || undefined };
    case 'components': return { components: v || undefined };
    case 'instructions': return { lendHow: v || undefined };
    case 'notes': return { privateNotes: v || undefined };
    case 'quantity': { const n = parseInt(v, 10); return { qty: n > 1 ? n : undefined }; }
  }
  return {};
}
const photoRefs = (i: GearLibItem) => photosOf(i).slice(0, 3).join('|');
const same = (k: string, a: string, b: string) => (k === 'replacementCAD' ? (a === '' ? '' : String(Number(a))) === (b === '' ? '' : String(Number(b))) : a === b);

// ---------- photos ----------
/** A data: address as a Blob, without fetch() (the page's security rules don't let fetch read data: addresses). */
function dataBlob(d: string): Blob {
  const [head, b64] = d.split(',');
  const bin = atob(b64);
  const a = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
  return new Blob([a], { type: head.match(/data:([^;]+)/)?.[1] || 'image/jpeg' });
}
const LIMIT = 1_350_000; // the library takes JPEG/PNG/WebP under 1 MB (base64 just under 1.4 million characters)
async function refBlob(ref: string, interactive: boolean): Promise<Blob | null> {
  if (ref.startsWith('drive:')) return photoBlob(ref.slice(6), interactive);
  if (ref.startsWith('data:')) return dataBlob(ref);
  const id = ref.match(/\/d\/([\w-]{20,})/)?.[1] || ref.match(/[?&]id=([\w-]{20,})/)?.[1];
  if (id) {
    try { const f = await fetchDriveFile('profiles', id); return dataBlob(`data:${f.type};base64,${f.base64}`); } catch { /* below */ }
  }
  try { const r = await fetch(ref); return r.ok ? await r.blob() : null; } catch { return null; }
}
/** A gear photo as a JPEG the library accepts, or '' if it can't be had. */
export async function photoForLib(ref: string, interactive = true): Promise<string> {
  const b = await refBlob(ref, interactive);
  if (!b) return '';
  const f = new File([b], 'photo.jpg', { type: b.type || 'image/jpeg' });
  for (const [size, q] of [[1600, 0.82], [1280, 0.75], [1000, 0.7], [800, 0.6]] as const) {
    const d = await blobToDataUrl(await shrinkImage(f, size, q));
    if (d.length - d.indexOf(',') - 1 <= LIMIT) return d;
  }
  return '';
}
/** Up to three photos for the library. In the background (not interactive) it's all or nothing: null if any
 * photo can't be had right now, so a photo that's only out of reach is never removed from the library. */
async function photosForLib(i: GearLibItem, interactive = true): Promise<string[] | null> {
  const got = await Promise.all(photosOf(i).slice(0, 3).map((r) => photoForLib(r, interactive)));
  if (!interactive && got.some((x) => !x)) return null;
  return got.filter(Boolean);
}
/** The library's photos for an item, saved the way gear shed photos are saved. */
async function photosFromLib(gearId: string, key: string): Promise<string[]> {
  const out: string[] = [];
  const slots = key.split(',');
  for (let slot = 0; slot < 3; slot++) {
    if (!slots[slot]) continue;
    const j: any = await callSheet({ action: 'libraryPhoto', id: gearId, slot, full: true });
    if (!j?.data) continue;
    const b = dataBlob(j.data);
    out.push(await saveGearPhoto(new File([b], 'photo.jpg', { type: b.type || 'image/jpeg' })));
  }
  return out;
}

// ---------- talking to the library ----------
type LinkResult = { gearId: string; item: Fields };
export async function libLink(op: 'create' | 'update' | 'unlink', link: string, gearId: string, fields?: Fields, photos?: string[]): Promise<LinkResult> {
  const j: any = await callSheet({ action: 'libLink', op, link, gearId, fields, photos });
  return j.result as LinkResult;
}
/** The library's copy of my own items, by link; null if the library couldn't be read. */
async function readMine(): Promise<{ byLink: Map<string, { id: string; raw: Fields }>; ok: boolean } | null> {
  const j: any = await callSheet({ action: 'library' });
  if (!j?.member || !j.active) return { byLink: new Map(), ok: false };
  const byLink = new Map<string, { id: string; raw: Fields }>();
  for (const it of j.items || []) if (it.mine && it.raw?.link) byLink.set(it.raw.link, { id: it.id, raw: it.raw });
  return { byLink, ok: true };
}

// ---------- the gear shed, read and saved outside the gear shed page ----------
export function myShed(): { pid: string; p: Profile; lib: GearLib; save: (lib: GearLib) => Promise<void> } | null {
  const pid = myProfileId();
  const p = pid ? profileStore().get<Profile>('profile', pid) : undefined;
  if (!pid || !p) return null;
  const link = p.gearLibDrive;
  if (link) {
    const c = readCache(pid);
    if (!c) return null; // this device hasn't got the Drive copy yet
    return { pid, p, lib: c.lib, save: (lib) => saveDriveQuiet(pid, link, lib) };
  }
  return {
    pid, p, lib: libOf(p),
    save: async (lib) => {
      const cur = profileStore().get<Profile>('profile', pid) as Profile;
      profileStore().put('profile', pid, { ...cur, gearLib: lib, updated: new Date().toISOString() } as Profile);
    },
  };
}

/** Lists items in the library for the first time. Returns per item: the library's id, or the reason it failed. */
export async function listInLibrary(items: GearLibItem[], onStep?: (done: number) => void, libCats?: Record<string, string>): Promise<Record<string, { gearId?: string; error?: string }>> {
  const shed = myShed();
  if (!shed) throw new Error('Your gear shed is not on this device yet.');
  const out: Record<string, { gearId?: string; error?: string }> = {};
  const links: Record<string, GearLibItem['lib']> = {};
  let n = 0;
  for (const i of items) {
    try {
      const fields = toLib(i);
      // The library category the paddler picked for it (their own category stays as it is here).
      if (libCats?.[i.id]) fields.category = libCats[i.id];
      const r = await libLink('create', linkOf(shed.pid, i), '', fields, (await photosForLib(i)) || []);
      out[i.id] = { gearId: r.gearId };
      links[i.id] = { id: r.gearId, base: { ...fields, photos: photoRefs(i) }, seen: r.item, at: new Date().toISOString() };
    } catch (e) { out[i.id] = { error: (e as Error).message }; }
    onStep?.(++n);
  }
  // Read again just before saving, so edits made meanwhile aren't lost.
  const now = myShed();
  if (now && Object.keys(links).length) {
    await now.save({ ...now.lib, items: now.lib.items.map((x) => {
      const src = items.find((y) => y.id === x.id);
      return links[x.id] ? { ...x, ...(src ? { brand: src.brand, lendTo: src.lendTo, condition: src.condition } : {}), lib: links[x.id] } : x;
    }) });
  }
  return out;
}

/** Stops keeping an item in step (it stays in the library). */
export function unlinkFromLibrary(pid: string, item: GearLibItem) {
  if (!item.lib) return;
  libLink('unlink', linkOf(pid, item), item.lib.id).catch(() => { /* the next sync finds the item gone and lets it be */ });
}

// ---------- one sync pass ----------
let running = false;
export async function syncShedWithLibrary(): Promise<number> {
  if (running || !isShared || !account() || !navigator.onLine) return 0;
  const shed0 = myShed();
  if (!shed0 || !shed0.lib.items.some((i) => i.lib)) return 0;
  running = true;
  try {
    const lib = await readMine();
    if (!lib?.ok) return 0;
    const shed = myShed();
    if (!shed) return 0;
    const pid = shed.pid;
    let changed = 0;
    const items: GearLibItem[] = [];
    for (const i0 of shed.lib.items) {
      if (!i0.lib) { items.push(i0); continue; }
      let i = { ...i0 };
      const L = i.lib!;
      const row = lib.byLink.get(linkOf(pid, i));
      if (!row) { delete i.lib; items.push(i); changed++; continue; } // no longer in the library
      const raw = row.raw;
      const local = toLib(i);
      const mine = SYNC_KEYS.filter((k) => !same(k, local[k], s(L.base[k])));
      const theirs = SYNC_KEYS.filter((k) => !same(k, s(raw[k]), s(L.seen[k])) && !mine.includes(k));
      const myPhotos = photoRefs(i) !== s(L.base.photos);
      const theirPhotos = s(raw.photoKey) !== s(L.seen.photoKey) && !myPhotos;
      // Their changes first, so whatever is sent back carries them too.
      for (const k of theirs) i = { ...i, ...fromLib(k, s(raw[k])) };
      if (theirPhotos) {
        try {
          const got = await photosFromLib(row.id, s(raw.photoKey));
          const rest = photosOf(i0).slice(3);
          const all = [...got, ...rest];
          i = { ...i, photo: all[0], morePhotos: all.slice(1) };
        } catch { /* try again next time */ }
      }
      if (mine.length || myPhotos) {
        const fields = forUpdate(toLib(i));
        const key = JSON.stringify([fields, photoRefs(i)]);
        if (L.errKey === key) { items.push(i); continue; } // already failed with exactly this; wait for a new change
        try {
          const ph = myPhotos ? await photosForLib(i, false) : undefined;
          const r = await libLink('update', linkOf(pid, i), row.id, fields, ph || undefined);
          // Photos that couldn't be read just now are tried again next time.
          const sentPhotos = myPhotos && !ph ? s(L.base.photos) : photoRefs(i);
          i = { ...i, lib: { id: r.gearId, base: { ...fields, photos: sentPhotos }, seen: r.item, at: new Date().toISOString() } };
        } catch (e) {
          i = { ...i, lib: { ...L, err: (e as Error).message, errKey: key } };
        }
        changed++;
      } else if (theirs.length || theirPhotos || row.id !== L.id) {
        i = { ...i, lib: { id: row.id, base: { ...toLib(i), photos: photoRefs(i) }, seen: raw, at: new Date().toISOString() } };
        changed++;
      }
      items.push(i);
    }
    if (changed) {
      // Keep anything changed on this device while the library was being read.
      const now = myShed();
      const byId = new Map(items.map((x) => [x.id, x]));
      const before = new Map(shed.lib.items.map((x) => [x.id, JSON.stringify(x)]));
      if (now) await now.save({ ...now.lib, items: now.lib.items.map((x) => (byId.has(x.id) && before.get(x.id) === JSON.stringify(x) ? byId.get(x.id)! : x)) });
    }
    return changed;
  } catch { return 0; } finally { running = false; }
}

/**
 * Runs sync passes while the planner is open: soon after it opens, when it comes back to the front,
 * every five minutes, and a few seconds after a linked item is changed here.
 */
export function ShedLinkSync() {
  const ps = useTrip(profileStore()); // re-render when the profile changes
  const pid = myProfileId();
  const p = pid ? ps.get<Profile>('profile', pid) : undefined;
  useDriveCache(p?.gearLibDrive && pid ? pid : null); // ...or the Drive copy of the gear shed
  const sig = (() => {
    const shed = pid && p ? myShed() : null;
    return shed ? JSON.stringify(shed.lib.items.filter((i) => i.lib).map((i) => [i.id, forUpdate(toLib(i)), photoRefs(i)])) : '';
  })();
  const last = useRef(0);
  useEffect(() => {
    const run = () => { last.current = Date.now(); void syncShedWithLibrary(); };
    const t0 = setTimeout(run, 4000);
    const iv = setInterval(run, 5 * 60_000);
    const vis = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > 60_000) run(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearTimeout(t0); clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, []);
  useEffect(() => {
    if (!sig) return;
    const t = setTimeout(() => { void syncShedWithLibrary(); }, 3000);
    return () => clearTimeout(t);
  }, [sig]);
  return null;
}
