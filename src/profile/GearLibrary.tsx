import { useEffect, useMemo, useRef, useState } from 'react';
import { DriveButton } from '../components/DrivePick';
import { cropImages } from '../components/Cropper';
import { myProfileId, type Profile } from '../lib/profile';
import { account } from '../lib/auth';
import { connectDrive, disconnectDrive, driveAvailable, loadDrive, recreateDrive, saveDrive, uploadDrivePhoto, useDriveCache, useDriveStatus, useGearImg, hasToken, type DriveLink } from '../lib/driveGear';
import { blobToDataUrl, isShared, shrinkImage, uid, uploadPhoto } from '../lib/store';
import { Dialog } from '../components/m3';
import { EditIcon, Linkify } from '../components/ui';
import { BoatDetails, boatTitle, kindOf, makeModel } from '../components/Fleet';
import { BoatGlyph } from '../components/VehicleLoad';
import { go } from '../lib/useHash';
import { unlinkFromLibrary } from '../lib/shedLink';
import { LIB_URL } from '../lib/library';
import type { FleetBoat } from '../lib/profile';

/** Plain plus, the same weight as the pen icon beside it. */
function PlusIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}
/** Google Drive's triangle mark, drawn in one colour (outline), to sit beside the Drive option. */
function DriveIcon() {
  return <svg className="gl-driveicon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M8.6 3.5h6.8l6.1 10.6-3.4 5.9H5.9l-3.4-5.9z" /><path d="M8.6 3.5l6.1 10.6h6.8M15.4 3.5L9.3 14.1 5.9 20M2.5 14.1h12.2" /></svg>;
}
/** A small outline trash can, matching the pen icon's line weight. */
function TrashIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5" /></svg>;
}

/**
 * My gear shed (v0.137): an optional list of the gear someone owns, kept on their profile and
 * not tied to any trip. Items have a name, an optional brand, a category, a description and a
 * photo. Categories start with a suggested set; people can add, rename and remove their own, and
 * drag items between them. Trips pick from this list for the "Personal gear list" card.
 */

export type GearLibItem = { id: string; name: string; brand?: string; cat: string; desc?: string; photo?: string; added?: string;
  /** Photos after the first (v0.151). `photo` stays the main one, shown on cards and lists. */
  morePhotos?: string[];
  /** Where it's kept at home (v0.139), e.g. "Garage, bin 3". */
  where?: string;
  /** How many of this item the person owns (v0.140). Blank means one. */
  qty?: number;
  /** Subcategory within its category (v0.147), e.g. Paddling › Helmets. Blank means none. */
  sub?: string;
  /** "More details" (v0.143), all optional and tucked behind a More button in the form. */
  size?: string;
  /** Only shown to the owner in the app. */
  privateNotes?: string;
  condition?: GearCondition;
  /** What it would cost to replace, in dollars. */
  value?: number;
  components?: string;
  lendHow?: string;
  /** Who may borrow it: core members only, or core members and guests. Blank means not for lending. */
  lendTo?: 'core' | 'guests';
  /** v0.166: kept out of view when others browse this library. */
  hidden?: boolean;
  /** v0.193: listed in the SRO Gear Lending Library and kept in step with it (lib/shedLink.ts). */
  lib?: ShedLibLink };
/** gearId: the library's id. base: the item as last agreed, in the library's terms. seen: the library's copy as last read. */
export type ShedLibLink = { id: string; base: Record<string, string>; seen: Record<string, string>; err?: string; errKey?: string; at?: string };
export type GearCondition = 'new' | 'excellent' | 'good' | 'fair' | 'poor' | 'repair';
export const CONDITIONS: [GearCondition, string][] = [['new', 'New'], ['excellent', 'Excellent'], ['good', 'Good'], ['fair', 'Fair'], ['poor', 'Poor'], ['repair', 'Requires repair']];
export const LEND_TO: ['core' | 'guests', string][] = [['core', 'Core SRO members'], ['guests', 'Core SRO members and guests']];
const MORE_KEYS = ['size', 'privateNotes', 'condition', 'value', 'components', 'lendHow'] as const;
const money = (n: number) => '$' + n.toLocaleString('en-CA', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
/**
 * A set (v0.143) is a named group of items that cuts across categories, like "Day paddle" or
 * "Winter camping". An item stays in its one category and can be in any number of sets.
 */
export type GearSet = { id: string; name: string; items: string[] };
/** subs: each category's subcategories, in order (v0.147). */
export type GearLib = { cats: string[]; items: GearLibItem[]; sets?: GearSet[]; subs?: Record<string, string[]> };

export const SUGGESTED_CATS = ['Shelters', 'Paddling', 'Sleep systems', 'Camp kitchen', 'Storage', 'Outdoor tech', 'Canoes', 'Clothing', 'Safety', 'Tools', 'Furniture', 'Other'];
/**
 * Gear people entered before the library existed (v0.139.1): "Camping gear I own" (with the details
 * they typed, one item per comma), "My tents" and "My whitewater gear". The first time a library is
 * opened, it starts with these, so nothing has to be typed again. Saving the library keeps them.
 */
const OWNED_CAT: Record<string, string> = { drysuit: 'Clothing', wetsuit: 'Clothing', drybag: 'Storage', tent: 'Shelters', sleeping: 'Sleep systems', stove: 'Camp kitchen', filter: 'Camp kitchen', inreach: 'Outdoor tech', firstaidkit: 'Safety' };
const MY_GEAR_CAT: Record<string, string> = { pinkit: 'Safety', throwbag: 'Safety', knife: 'Safety', footwear: 'Clothing' };
const OWNED_NAME: Record<string, string> = { drysuit: 'Drysuit', wetsuit: 'Wetsuit', drybag: 'Dry bag or barrel', tent: 'Tent', sleeping: 'Sleeping bag or mat', stove: 'Stove', filter: 'Water filter', inreach: 'Satellite messenger', firstaidkit: 'First aid kit' };
const MY_GEAR_NAME: Record<string, string> = { pfd: 'Whitewater PFD', helmet: 'Helmet', knife: 'River knife', footwear: 'River footwear', paddle: 'Whitewater paddle', pinkit: 'Pin kit', throwbag: 'Throw bag' };
export function seedFromProfile(p?: Profile): GearLibItem[] {
  if (!p) return [];
  const out: GearLibItem[] = [];
  const added = p.created || new Date(0).toISOString();
  const seen = new Set<string>();
  const push = (key: string, name: string, cat: string, desc?: string) => {
    const k = (name + '|' + cat).toLowerCase();
    if (!name.trim() || seen.has(k)) return;
    seen.add(k);
    const m = name.match(/\s+x\s*(\d+)\b/i);
    const qty = m ? +m[1] : undefined;
    const clean = m ? name.replace(m[0], '') : name;
    out.push({ id: 'seed-' + key, name: clean.trim().replace(/^./, (c) => c.toUpperCase()), cat, desc, added, ...(qty && qty > 1 ? { qty } : {}) });
  };
  const gear = (p as Profile & { gear?: Record<string, { has?: boolean; detail?: string; kind?: string }> }).gear || {};
  for (const [id, g] of Object.entries(gear)) {
    if (!g?.has || id === 'tent') continue;
    const cat = OWNED_CAT[id] || 'Other';
    const parts = (g.detail || '').split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
    if (parts.length && id !== 'inreach' && !(parts.length === 1 && parts[0].split(/\s+/).length <= 2)) parts.forEach((d, i) => push(`${id}-${i}`, d, cat));
    else push(id, OWNED_NAME[id] || id, cat, [g.kind, g.detail].filter(Boolean).join(': ') || undefined);
  }
  for (const t of p.tents || []) push('tent-' + t.id, t.name || 'Tent', 'Shelters', t.sleeps ? `Sleeps ${t.sleeps}` : undefined);
  if (gear.tent?.has && !(p.tents || []).length) push('tent', 'Tent', 'Shelters', gear.tent.detail);
  for (const [id, v] of Object.entries(p.myGear || {})) if (v === 'yes' && MY_GEAR_NAME[id]) push('my-' + id, MY_GEAR_NAME[id], MY_GEAR_CAT[id] || 'Paddling');
  return out;
}
/**
 * The person's own library and how to save it: on the profile (the usual), or in their Google
 * Drive when they've turned that on (v0.146; see lib/driveGear.ts). setProfile is only needed
 * for the profile case.
 */
export function useMyLib(p: Profile | undefined, pid: string | null, setProfile?: (x: Partial<Profile>) => void) {
  const link = p?.gearLibDrive;
  const dc = useDriveCache(link && pid ? pid : null);
  const lib: GearLib = link
    ? { cats: dc?.lib?.cats?.length ? dc.lib.cats : SUGGESTED_CATS, items: dc?.lib?.items || [], sets: dc?.lib?.sets || [], subs: dc?.lib?.subs || {} }
    : libOf(p);
  const save = (next: Partial<GearLib>) => {
    if (link && pid) void saveDrive(pid, link, { ...lib, ...next });
    else setProfile?.({ gearLib: { ...lib, ...next } });
  };
  return { lib, save, link, hasCopy: !link || !!dc };
}
export const libOf = (p?: Profile): GearLib => ({
  cats: p?.gearLib?.cats?.length ? p.gearLib.cats : SUGGESTED_CATS,
  items: p?.gearLib ? p.gearLib.items || [] : seedFromProfile(p),
  sets: p?.gearLib?.sets || [],
  subs: p?.gearLib?.subs || {},
});
const UNSORTED = 'Other';
const touch = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Saves a gear photo: to Drive when signed in and online, or a small copy inside the profile. */
export async function saveGearPhoto(file: File): Promise<string> {
  if (isShared && navigator.onLine) {
    try {
      const url = await uploadPhoto('profiles', file, 'gear', 1200);
      if (!url.startsWith('data:')) return url;
    } catch { /* below */ }
  }
  return blobToDataUrl(await shrinkImage(file, 320, 0.6));
}

/** Every photo of an item (or a boat), main first. */
export const photosOf = (i: { photo?: string; morePhotos?: string[] }) => [i.photo, ...(i.morePhotos || [])].filter(Boolean) as string[];

/**
 * Photos for a gear item or a boat (v0.151, shared v0.153): tiles with ✕ and "Make main", and
 * buttons to upload several pictures or take one with the camera. `upload` saves one picture and
 * returns its address; `onChange` gets an updater, so pictures picked together all land.
 */
export function PhotoField({ photos, upload, onChange, onBusy, label = 'Photos (optional)', acceptPaste }: {
  photos: string[]; upload: (f: File) => Promise<string>; onChange: (fn: (prev: string[]) => string[]) => void; onBusy?: (b: boolean) => void; label?: string;
  /** Also take pictures pasted anywhere while this is showing (Ctrl/Cmd+V of a copied image). */
  acceptPaste?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pick = async (files?: FileList | File[] | null) => {
    const fs = await cropImages(files ? [...files] : [], { shape: '4:3' });
    if (!fs.length) return;
    setBusy(true); onBusy?.(true); setErr('');
    try { for (const f of fs) { const one = await upload(f); onChange((l) => [...l, one]); } } catch (e) { setErr(String((e as Error).message || e)); }
    setBusy(false); onBusy?.(false);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    if (!acceptPaste) return;
    const onPaste = (e: ClipboardEvent) => {
      const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (!imgs.length) return;
      e.preventDefault();
      void pickRef.current(imgs);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [acceptPaste]);
  return (
    <div className="gl-photo">
      <span className="field-label">{label}</span>
      {photos.length > 0 && (
        <ul className="gl-thumbs">
          {photos.map((src, i) => (
            <li key={src + i} className="gl-ph">
              <GearImg src={src} alt={`Photo ${i + 1}`} />
              {i === 0 ? <span className="gl-mainpill">Main</span>
                : <button type="button" className="gl-makemain" title="Show this one first, on the card" onClick={() => onChange((l) => [src, ...l.filter((x) => x !== src)])}>Make main</button>}
              <button type="button" className="gl-thumbx" aria-label={`Remove photo ${i + 1}`} title="Remove" onClick={() => onChange((l) => l.filter((x) => x !== src))}>✕</button>
            </li>
          ))}
        </ul>
      )}
      <div className="row wrap">
        <label className="button outlined small gl-pick"><span aria-hidden="true">🖼</span> {photos.length ? 'Add more pictures' : 'Upload pictures'}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
        </label>
        <DriveButton multiple onFiles={pick} className="outlined small gl-pick" />
        {touch() && (
          <label className="button outlined small gl-pick"><span aria-hidden="true">📷</span> Take a photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
          </label>
        )}
      </div>
      {photos.length > 1 && <p className="muted small">The main photo shows on the card. Open it to flip through the rest.</p>}
      {acceptPaste && <p className="muted small">You can also paste a copied picture here.</p>}
      {busy && <p className="muted small">Saving the photo…</p>}
      {err && <p className="error small">{err}</p>}
    </div>
  );
}

/** The photos of an opened item, one at a time: arrows, dots, swipe on a phone, arrow keys. */
export function GearCarousel({ photos, name }: { photos: string[]; name: string }) {
  const [at, setAt] = useState(0);
  const n = photos.length;
  const go = (k: number) => setAt((x) => (x + k + n) % n);
  const startX = useRef<number | null>(null);
  if (at >= n && n) setAt(0);
  if (n < 2) return <GearImg className="gl-detailimg" src={photos[0]} alt={name} />;
  return (
    <div className="gl-carousel" role="group" aria-roledescription="carousel" aria-label={`Photos of ${name}`} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } }}
      onTouchStart={(e) => { startX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (startX.current == null) return; const dx = e.changedTouches[0].clientX - startX.current; startX.current = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}>
      <div className="gl-car-frame">
        <GearImg className="gl-detailimg" src={photos[at]} alt={`${name}, photo ${at + 1} of ${n}`} />
        <button type="button" className="gl-car-btn prev" aria-label="Previous photo" onClick={() => go(-1)}>‹</button>
        <button type="button" className="gl-car-btn next" aria-label="Next photo" onClick={() => go(1)}>›</button>
        <span className="gl-car-count" aria-live="polite">{at + 1} / {n}</span>
      </div>
      <div className="gl-car-dots">
        {photos.map((_, i) => <button key={i} type="button" className={i === at ? 'on' : ''} aria-label={`Photo ${i + 1}`} aria-current={i === at} onClick={() => setAt(i)} />)}
      </div>
    </div>
  );
}

/** A gear photo; "drive:" photos (kept in the person's own Google Drive) are fetched for display. */
export function GearImg({ src, className, alt = '' }: { src?: string; className?: string; alt?: string }) {
  const u = useGearImg(src);
  return u ? <img className={className} src={u} alt={alt} loading="lazy" /> : null;
}
/** Picture of an item, or a plain placeholder with the first letter (also while a Drive photo is out of reach). */
export function GearPic({ item, className }: { item: GearLibItem; className?: string }) {
  const u = useGearImg(item.photo);
  return u
    ? <img className={className} src={u} alt="" loading="lazy" />
    : <span className={(className || '') + ' gl-noimg'} aria-hidden="true">{item.name.trim()[0]?.toUpperCase() || '•'}</span>;
}

/** Add or edit one item: name, brand, category, description, photo (upload, or the camera on a phone). */
export function GearItemDialog({ open, item, preset, cats, subs = {}, places = [], sets: allSets, drive, onSave, onDelete, onClose }: {
  /** For a new item: start it in this category (and subcategory), e.g. from a category's + button. */
  preset?: { cat: string; sub?: string };
  open: boolean; item: GearLibItem | null; cats: string[]; places?: string[];
  /** Each category's subcategories, offered once a category is picked. */
  subs?: Record<string, string[]>;
  /** Set when the library is kept in the person's Google Drive: new photos go there too. */
  drive?: DriveLink;
  /** The library's sets; when given, the form shows them as chips to tick (and can start a new one). */
  sets?: GearSet[];
  /** setsAfter: every set (new ones included) with this item's membership applied. */
  onSave: (it: GearLibItem, newCat?: string, setsAfter?: GearSet[]) => void; onDelete?: () => void; onClose: () => void;
}) {
  const [made, setMade] = useState<GearSet[]>([]);
  const sets = allSets ? [...allSets, ...made] : undefined;
  const [inSets, setInSets] = useState<string[]>([]);
  const [newSet, setNewSet] = useState<string | null>(null);
  const addNewSet = () => {
    const n = (newSet || '').trim();
    if (!n) return;
    const hit = sets?.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (hit) setInSets((x) => [...new Set([...x, hit.id])]);
    else { const st = { id: uid(), name: n, items: [] }; setMade((x) => [...x, st]); setInSets((x) => [...x, st.id]); }
    setNewSet(null);
  };
  const [d, setD] = useState<GearLibItem>(item || { id: uid(), name: '', cat: cats[0] || UNSORTED });
  const [newCat, setNewCat] = useState('');
  const [more, setMore] = useState(false);
  const [qtyText, setQtyText] = useState('1');
  const [newSub, setNewSub] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const last = useRef<string | null>(null);
  if (!open && last.current) last.current = null;
  if (open && last.current !== (item?.id || 'new')) { last.current = item?.id || 'new'; setD(item || { id: uid(), name: '', cat: preset?.cat || cats[0] || UNSORTED, sub: preset?.sub }); setNewCat(''); setErr(''); setMore(false); setNewSub(''); setQtyText(String(item?.qty || 1)); setMade([]); setNewSet(null); setInSets(item && allSets ? allSets.filter((x) => x.items.includes(item.id)).map((x) => x.id) : []); }
  if (!open && last.current) last.current = null;
  const upload = async (f: File) => (drive ? uploadDrivePhoto(drive, await shrinkImage(f, 1200, 0.8)) : saveGearPhoto(f));
  const save = () => {
    if (!d.name.trim()) { setErr('Give the item a name.'); return; }
    if (d.sub === '__new' && !newSub.trim()) { setErr('Give the new subcategory a name, or pick None.'); return; }
    const sub = d.sub === '__new' ? newSub.trim() : d.sub || undefined;
    const cat = d.cat === '__new' ? newCat.trim() || UNSORTED : d.cat;
    onSave({ ...d, name: d.name.trim(), brand: d.brand?.trim() || undefined, where: d.where?.trim() || undefined, qty: d.qty && d.qty > 1 ? Math.min(999, Math.round(d.qty)) : undefined,
      size: d.size?.trim() || undefined, privateNotes: d.privateNotes?.trim() || undefined, components: d.components?.trim() || undefined, lendHow: d.lendHow?.trim() || undefined,
      value: d.value && d.value > 0 ? Math.round(d.value * 100) / 100 : undefined, condition: d.condition || undefined, lendTo: d.lendTo || undefined, hidden: d.hidden || undefined, desc: d.desc?.trim() || undefined, cat, sub, added: d.added || new Date().toISOString() }, d.cat === '__new' ? cat : undefined, sets ? sets.map((x) => ({ ...x, items: inSets.includes(x.id) ? [...new Set([...x.items, d.id])] : x.items.filter((y) => y !== d.id) })) : undefined);
  };
  return (
    <Dialog open={open} onClose={() => !busy && onClose()} title={item ? 'Edit item' : 'Add an item'} closeX
      footer={<>
        {item && onDelete && <button type="button" className="text-btn danger" onClick={onDelete}>Delete</button>}
        <span className="spacer" />
        <button type="button" className="text-btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="filled" onClick={save} disabled={busy}>{item ? 'Save' : 'Add'}</button>
      </>}>
      <div className="gl-form">
        {item?.lib && <p className="gl-libnote small">📚 Also listed in the lending library. Saving here updates it there too.</p>}
        <datalist id="gl-where">{places.map((w) => <option key={w} value={w} />)}</datalist>
        <label className="field"><span className="field-label">Name</span>
          <input value={d.name} maxLength={80} autoFocus placeholder="e.g. Throw bag" onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Brand (optional)</span>
          <input value={d.brand || ''} maxLength={60} placeholder="e.g. NRS" onChange={(e) => setD({ ...d, brand: e.target.value })} />
        </label>
        <label className="field gl-qty"><span className="field-label">Quantity</span>
          {/* The box may be emptied while typing (so "1" can be replaced by "4"); empty or 0 saves as 1. */}
          <input type="number" inputMode="numeric" min={1} max={999} step={1} value={qtyText}
            onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, '').slice(0, 3); setQtyText(t); setD({ ...d, qty: Math.max(1, parseInt(t, 10) || 1) }); }}
            onBlur={() => { if (!qtyText || +qtyText < 1) setQtyText('1'); }} />
        </label>
        <label className="field"><span className="field-label">Category</span>
          <select value={d.cat} onChange={(e) => setD({ ...d, cat: e.target.value, sub: (subs[e.target.value] || []).includes(d.sub || '') ? d.sub : undefined })}>
            {[...new Set([...cats, d.cat !== '__new' ? d.cat : ''])].filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__new">+ New category…</option>
          </select>
        </label>
        {d.cat === '__new' && (
          <label className="field"><span className="field-label">New category name</span>
            <input value={newCat} maxLength={40} autoFocus placeholder="e.g. Fishing gear" onChange={(e) => setNewCat(e.target.value)} />
          </label>
        )}
        {d.cat && (
          <label className="field"><span className="field-label">Subcategory (optional)</span>
            <select value={d.sub || ''} onChange={(e) => setD({ ...d, sub: e.target.value || undefined })}>
              <option value="">None</option>
              {[...new Set([...(subs[d.cat] || []), d.sub && d.sub !== '__new' ? d.sub : ''])].filter(Boolean).map((x) => <option key={x} value={x}>{x}</option>)}
              <option value="__new">+ New subcategory…</option>
            </select>
          </label>
        )}
        {d.sub === '__new' && (
          <label className="field"><span className="field-label">New subcategory name</span>
            <input value={newSub} maxLength={40} autoFocus placeholder="e.g. Helmets" onChange={(e) => setNewSub(e.target.value)} />
          </label>
        )}
        {sets && (
          <fieldset className="gl-setpick">
            <legend className="field-label">Sets (optional)</legend>
            <div className="gl-setchips">
              {sets.map((st) => { const on = inSets.includes(st.id); return (
                <button key={st.id} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setInSets(on ? inSets.filter((x) => x !== st.id) : [...inSets, st.id])}>{on ? '✓ ' : ''}{st.name}</button>
              ); })}
              {newSet === null
                ? <button type="button" className="text-btn small" onClick={() => setNewSet('')}>+ New set</button>
                : <span className="gl-newset"><input autoFocus value={newSet} maxLength={40} placeholder="e.g. Day paddle" aria-label="New set name" onChange={(e) => setNewSet(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addNewSet(); } if (e.key === 'Escape') setNewSet(null); }} />
                    <button type="button" className="text-btn small" disabled={!newSet.trim()} onClick={addNewSet}>Add</button></span>}
            </div>
          </fieldset>
        )}
        <label className="field"><span className="field-label">Lending</span>
          <select value={d.lendTo || ''} onChange={(e) => setD({ ...d, lendTo: (e.target.value || undefined) as GearLibItem['lendTo'] })}>
            <option value="">Not for lending</option>
            {LEND_TO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {d.lendTo && (
          <label className="field"><span className="field-label">Lending instructions (optional)</span>
            <textarea rows={2} value={d.lendHow || ''} maxLength={600} placeholder="e.g. Dry it out before returning. Pick up from my garage." onChange={(e) => setD({ ...d, lendHow: e.target.value })} />
          </label>
        )}
        <label className="check gl-hidecheck"><input type="checkbox" checked={!!d.hidden} onChange={(e) => setD({ ...d, hidden: e.target.checked || undefined, ...(e.target.checked ? { lendTo: undefined } : {}) })} /> Hide from others <span className="muted small">(only you see it in your gear shed)</span></label>
        <label className="field"><span className="field-label">Storage location (optional)</span>
          <input value={d.where || ''} maxLength={80} placeholder="e.g. Garage, blue bin 3" list="gl-where" onChange={(e) => setD({ ...d, where: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Description (optional)</span>
          <textarea rows={3} value={d.desc || ''} maxLength={1000} placeholder="Weight, colour, what it's good for…" onChange={(e) => setD({ ...d, desc: e.target.value })} />
        </label>
        <PhotoField photos={photosOf(d)} upload={upload} onBusy={setBusy} acceptPaste={open}
          onChange={(fn) => setD((x) => { const l = fn(photosOf(x)); return { ...x, photo: l[0], morePhotos: l.length > 1 ? l.slice(1) : undefined }; })} />
        {(() => { const filled = MORE_KEYS.filter((k) => d[k] !== undefined && d[k] !== '').length; return (
          <button type="button" className="text-btn gl-morebtn" aria-expanded={more} onClick={() => setMore(!more)}>
            <span aria-hidden="true">{more ? '−' : '+'}</span> {more ? 'Fewer details' : 'More details'}{!more && filled ? ` (${filled} filled in)` : ''}
          </button>
        ); })()}
        {more && (
          <div className="gl-more">
            <label className="field"><span className="field-label">Size (optional)</span>
              <input value={d.size || ''} maxLength={60} placeholder="e.g. Large, 60 L, 5'10&quot;" onChange={(e) => setD({ ...d, size: e.target.value })} />
            </label>
            <label className="field"><span className="field-label">Condition (optional)</span>
              <select value={d.condition || ''} onChange={(e) => setD({ ...d, condition: (e.target.value || undefined) as GearCondition | undefined })}>
                <option value="">Not set</option>
                {CONDITIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">Replacement value in $ (optional)</span>
              <input type="number" inputMode="decimal" min={0} step="0.01" value={d.value ?? ''} placeholder="e.g. 250" onChange={(e) => setD({ ...d, value: e.target.value === '' ? undefined : Math.max(0, parseFloat(e.target.value) || 0) })} />
            </label>
            <label className="field"><span className="field-label">Included components (optional)</span>
              <textarea rows={2} value={d.components || ''} maxLength={600} placeholder="e.g. Poles, fly, footprint, stuff sack" onChange={(e) => setD({ ...d, components: e.target.value })} />
            </label>
            <label className="field"><span className="field-label">Private notes (optional)</span>
              <textarea rows={2} value={d.privateNotes || ''} maxLength={1000} placeholder="Only you see these" onChange={(e) => setD({ ...d, privateNotes: e.target.value })} />
            </label>
          </div>
        )}
        {err && <p className="banner warn small">{err}</p>}
      </div>
    </Dialog>
  );
}

/** The library itself, on the profile. */
export function GearLibrary({ p, set, page, readOnly }: { p: Profile; set: (x: Partial<Profile>) => void; page?: boolean;
  /** Someone else's library (v0.157): browse only. Nothing can be added, moved or changed, and private notes stay hidden. */
  readOnly?: boolean;
}) {
  // On the full-page library, a floating + sits in the bottom-right corner; the feedback button moves up above it.
  useEffect(() => { if (!page || readOnly) return; document.body.classList.add('gl-onpage'); return () => document.body.classList.remove('gl-onpage'); }, [page, readOnly]);
  const pid = readOnly ? null : myProfileId();
  const mine = useMyLib(p, pid, set);
  const { lib, link } = mine;
  const hasCopy = readOnly ? true : mine.hasCopy;
  const save = readOnly ? ((_x: Partial<GearLib>) => { /* browsing only */ }) : mine.save;
  const [view, setView] = useState<'list' | 'cards'>(() => (localStorage.getItem('srtp:glView') as 'list' | 'cards') || 'list');
  const [sort, setSort] = useState<'cat' | 'set' | 'az' | 'new' | 'where'>(() => (localStorage.getItem('srtp:glSort') as 'cat' | 'set' | 'az' | 'new' | 'where') || 'cat');
  const [q, setQ] = useState('');
  const [edit, setEditRaw] = useState<GearLibItem | null | 'new'>(null);
  const setEdit = (x: GearLibItem | null | 'new') => { if (!readOnly || x === null) setEditRaw(x); };
  const [preset, setPreset] = useState<{ cat: string; sub?: string } | undefined>(undefined);
  const addIn = (cat: string, sub?: string) => { setPreset({ cat, sub }); setEdit('new'); };
  const [show, setShow] = useState<GearLibItem | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // Category being dragged by its heading (separate from items, so the two never mix).
  const [catDrag, setCatDrag] = useState<string | null>(null);
  const [catEdit, setCatEdit] = useState<{ old: string; name: string } | null>(null);
  const [addCat, setAddCat] = useState(false);
  const [newCat, setNewCat] = useState('');
  const sets = lib.sets || [];
  const [setName, setSetName] = useState<{ id: string; name: string } | null>(null);
  const [addSet, setAddSet] = useState(false);
  const [newSetName, setNewSetName] = useState('');
  const [choose, setChoose] = useState<GearSet | null>(null);
  const saveSets = (next: GearSet[]) => save({ sets: next });
  const createSet = () => { const n = newSetName.trim(); if (!n) return; const st = { id: uid(), name: n, items: [] }; saveSets([...sets, st]); setNewSetName(''); setAddSet(false); setChoose(st); };
  const renameSet = (id: string, name: string) => { const n = name.trim(); if (n) saveSets(sets.map((x) => (x.id === id ? { ...x, name: n } : x))); setSetName(null); };
  const deleteSet = (st: GearSet) => { if (confirm(`Remove the "${st.name}" set? The gear in it stays in your gear shed.`)) saveSets(sets.filter((x) => x.id !== st.id)); };
  const addToSet = (setId: string, itemId: string) => saveSets(sets.map((x) => (x.id === setId ? { ...x, items: [...new Set([...x.items, itemId])] } : x)));
  const dropFromSet = (setId: string, itemId: string) => saveSets(sets.map((x) => (x.id === setId ? { ...x, items: x.items.filter((y) => y !== itemId) } : x)));
  const pickView = (v: 'list' | 'cards') => { setView(v); try { localStorage.setItem('srtp:glView', v); } catch { /* */ } };
  const pickSort = (v: 'cat' | 'set' | 'az' | 'new' | 'where') => { setSort(v); try { localStorage.setItem('srtp:glSort', v); } catch { /* */ } };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lib.items.filter((i) => !(readOnly && i.hidden)).filter((i) => !t || [i.name, i.brand, i.cat, i.sub, i.desc, i.where, i.size, i.components, i.privateNotes].some((x) => x?.toLowerCase().includes(t)));
  }, [lib.items, q, readOnly]);
  const az = (a: GearLibItem, b: GearLibItem) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const baseCats = [...lib.cats, ...[...new Set(lib.items.map((i) => i.cat))].filter((c) => !lib.cats.includes(c))];
  /*
   * Boats (v0.152) come from the person's boat list (My boats), not from the library: they're shown,
   * read-only, in the Boats/Canoes category and open the same boat details as the boat list. Nothing
   * about them is saved here, and no library item can be moved into that category.
   */
  const fleet: FleetBoat[] = (p.fleet || []).filter((b) => !(readOnly && b.hidden));
  const boatCat = baseCats.find((c) => /^(boats?|canoes?)$/i.test(c.trim())) || (fleet.length ? 'Boats' : null);
  const cats = boatCat && !baseCats.includes(boatCat) ? [...baseCats, boatCat] : baseCats;
  const boatsShown = fleet.filter((b) => !q.trim() || [boatTitle(p.name, b), makeModel(b), kindOf(b)].some((x) => x?.toLowerCase().includes(q.trim().toLowerCase())));
  const [boat, setBoat] = useState<FleetBoat | null>(null);
  const [boatInfo, setBoatInfo] = useState(false);
  const toBoatList = (editId?: string) => { try { if (editId) sessionStorage.setItem('srtp:editBoat', editId); } catch { /* fine */ } go('boats'); };
  const groups: [string, GearLibItem[]][] = sort === 'cat'
    ? cats.map((c) => [c, shown.filter((i) => i.cat === c).sort(az)] as [string, GearLibItem[]]).filter(([c, l]) => l.length || (c === boatCat && boatsShown.length) || (!q && !readOnly && (lib.cats.includes(c) || c === boatCat)))
    : sort === 'where'
      ? [...new Set(shown.map((i) => i.where?.trim() || ''))].sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b))).map((w) => [w ? '📦 ' + w : 'No storage location', shown.filter((i) => (i.where?.trim() || '') === w).sort(az)] as [string, GearLibItem[]])
      : [['', [...shown].sort(sort === 'az' ? az : (a, b) => (b.added || '').localeCompare(a.added || ''))]];

  const subs = lib.subs || {};
  /** A category's subcategories: the saved list, plus any an item names that isn't in it. */
  const subsOf = (c: string) => [...new Set([...(subs[c] || []), ...lib.items.filter((i) => i.cat === c && i.sub).map((i) => i.sub!)])];
  const withSub = (c: string, sb?: string) => (sb && !(subs[c] || []).includes(sb) ? { ...subs, [c]: [...(subs[c] || []), sb] } : subs);
  const upsert = (it: GearLibItem, newC?: string, setsAfter?: GearSet[]) => {
    const items = lib.items.some((x) => x.id === it.id) ? lib.items.map((x) => (x.id === it.id ? it : x)) : [...lib.items, it];
    save({ items, cats: newC && !lib.cats.includes(newC) ? [...lib.cats, newC] : lib.cats, subs: withSub(it.cat, it.sub), ...(setsAfter ? { sets: setsAfter } : {}) });
    setEdit(null);
  };
  // v0.166: change one item straight from its details (lending, hide from others), keeping it open.
  const quick = (it: GearLibItem) => { save({ items: lib.items.map((x) => (x.id === it.id ? it : x)) }); setShow(it); };
  const remove = (id: string) => { const gone = lib.items.find((x) => x.id === id); if (gone?.lib && pid) unlinkFromLibrary(pid, gone); save({ items: lib.items.filter((x) => x.id !== id), sets: sets.map((x) => ({ ...x, items: x.items.filter((y) => y !== id) })) }); setEdit(null); setShow(null); };
  const moveTo = (id: string, cat: string, sub?: string) => save({ items: lib.items.map((x) => (x.id === id ? { ...x, cat, sub } : x)) });
  const [subEdit, setSubEdit] = useState<{ cat: string; old: string; name: string } | null>(null);
  const [subAdd, setSubAdd] = useState<string | null>(null);
  const [subNew, setSubNew] = useState('');
  const addSub = (c: string) => { const n = subNew.trim(); if (n) save({ subs: withSub(c, n) }); setSubNew(''); setSubAdd(null); };
  const renameSub = (c: string, old: string, name: string) => {
    const n = name.trim();
    setSubEdit(null);
    if (!n || n === old) return;
    save({ subs: { ...subs, [c]: [...new Set(subsOf(c).map((x) => (x === old ? n : x)))] }, items: lib.items.map((x) => (x.cat === c && x.sub === old ? { ...x, sub: n } : x)) });
  };
  const deleteSub = (c: string, sb: string) => {
    const n = lib.items.filter((x) => x.cat === c && x.sub === sb).length;
    if (n && !confirm(`Delete the "${sb}" subcategory? Its ${n} item${n === 1 ? '' : 's'} stay in ${c}.`)) return;
    save({ subs: { ...subs, [c]: subsOf(c).filter((x) => x !== sb) }, items: lib.items.map((x) => (x.cat === c && x.sub === sb ? { ...x, sub: undefined } : x)) });
  };
  /** Reorders categories: by one step (the arrows while editing a name) or to just before another (dragging a heading). */
  const moveCat = (c: string, delta: number) => {
    const a = [...cats]; const i = a.indexOf(c); const j = i + delta;
    if (i < 0 || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    save({ cats: a });
  };
  const dropCat = (c: string, before: string) => {
    if (c === before) return;
    const a = cats.filter((x) => x !== c);
    a.splice(a.indexOf(before), 0, c);
    save({ cats: a });
  };
  const renameCat = (old: string, name: string) => {
    const n = name.trim();
    if (!n || n === old) { setCatEdit(null); return; }
    const { [old]: moved, ...rest } = subs;
    save({ cats: [...new Set(cats.map((c) => (c === old ? n : c)))], items: lib.items.map((x) => (x.cat === old ? { ...x, cat: n } : x)), subs: moved ? { ...rest, [n]: [...new Set([...(rest[n] || []), ...moved])] } : subs });
    setCatEdit(null);
  };
  const deleteCat = (c: string) => {
    const n = lib.items.filter((x) => x.cat === c).length;
    if (n && !confirm(`Delete the "${c}" category? Its ${n} item${n === 1 ? '' : 's'} move to "${UNSORTED}".`)) return;
    const { [c]: _gone, ...rest } = subs;
    save({ cats: cats.filter((x) => x !== c).concat(n && !cats.includes(UNSORTED) ? [UNSORTED] : []), items: lib.items.map((x) => (x.cat === c ? { ...x, cat: UNSORTED, sub: undefined } : x)), subs: rest });
  };

  const item = (i: GearLibItem, inSet?: string) => (
    <li key={i.id} className={'gl-item' + (drag === i.id ? ' dragging' : '')} draggable={!readOnly && (sort === 'cat' || sort === 'set')}
      onDragStart={(e) => { setDrag(i.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.id); }}
      onDragEnd={() => { setDrag(null); setOver(null); }}>
      <button type="button" className="gl-open" onClick={() => setShow(i)}>
        {view === 'cards' ? (
          <>
            <GearPic item={i} className="gl-cardimg" />
            <span className="gl-cardtext">
              <strong>{i.qty && i.qty > 1 ? <span className="gl-qtytag">×{i.qty}</span> : null}{i.name}</strong>
              {i.hidden && !readOnly && <span className="gl-hiddentag muted small">Hidden from others</span>}
              {i.lib && !readOnly && <span className="gl-libtag">📚 In the lending library</span>}
              {i.brand && <span className="muted small">{i.brand}</span>}
              {i.where && <span className="gl-where muted small">📦 {i.where}</span>}
              {sort !== 'cat' && <span className="tag">{i.sub ? `${i.cat} › ${i.sub}` : i.cat}</span>}
            </span>
          </>
        ) : (
          <>
            {(sort === 'cat' || sort === 'set') && <span className="gl-grip" aria-hidden="true">⋮⋮</span>}
            <GearPic item={i} className="gl-thumb" />
            <span className="gl-name"><strong>{i.qty && i.qty > 1 ? <span className="gl-qtytag">×{i.qty}</span> : null}{i.name}</strong>{i.brand && <span className="muted"> · {i.brand}</span>}</span>
            {i.hidden && !readOnly && <span className="gl-hiddentag muted small">Hidden</span>}
            {i.lib && !readOnly && <span className="gl-libtag" title="Listed in the SRO Gear Lending Library">📚 Library</span>}
            {i.condition === 'repair' && <span className="tag gl-repairtag">Needs repair</span>}
            {i.where && sort !== 'where' && <span className="gl-where muted small" title="Storage location">📦 {i.where}</span>}
            {sort !== 'cat' && <span className="tag">{i.cat}</span>}
          </>
        )}
      </button>
      {inSet && <button type="button" className="icon-btn sm gl-unset" aria-label={`Take ${i.name} out of this set`} title="Take out of this set" onClick={() => dropFromSet(inSet, i.id)}>✕</button>}
    </li>
  );

  // Kept in Google Drive but this device has no copy yet: only the load button, not an empty library.
  if (readOnly && link) return <div className="gearlib"><p className="ask-help">{(p.name || 'This paddler').split(' ')[0]} keeps their gear shed in their own Google Drive, so it can't be browsed here.</p></div>;
  if (link && !hasCopy) return <div className="gearlib"><DriveBar p={p} pid={pid} set={set} lib={lib} /></div>;
  return (
    <div className={'gearlib' + (readOnly ? ' gl-ro' : '')}>
      <div className="gl-bar">
        {!readOnly && <button type="button" className={"filled small" + (page ? " gl-addbtn" : "")} onClick={() => { setPreset(undefined); setEdit('new'); }}>+ Add an item</button>}
        <input className="gl-search" type="search" value={q} placeholder={readOnly ? "Search gear" : "Search my gear"} aria-label="Search my gear" onChange={(e) => setQ(e.target.value)} />
        <div className="seg" role="group" aria-label="Sort">
          {([['cat', 'By category', 'Category'], ['set', 'By set', 'Set'], ['where', 'By location', 'Location'], ['az', 'A–Z', 'A–Z'], ['new', 'Newest', 'Newest']] as const).map(([k, l, sh]) => <button key={k} type="button" className={sort === k ? 'on' : ''} aria-pressed={sort === k} aria-label={l} onClick={() => pickSort(k)}><span className="gl-long">{l}</span><span className="gl-short" aria-hidden="true">{sh}</span></button>)}
        </div>
        <div className="seg" role="group" aria-label="View">
          {([['list', '☰ List'], ['cards', '▦ Cards']] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => pickView(k)}>{l}</button>)}
        </div>
      </div>
      {!lib.items.length && <p className="ask-help">Nothing here yet. Add your first item, or start with a category below.</p>}
      {p.gearLib && (() => { const fresh = seedFromProfile(p).filter((x) => !lib.items.some((i) => i.id === x.id || i.name.toLowerCase() === x.name.toLowerCase())); return fresh.length ? (
        <p className="gl-import small">{fresh.length} item{fresh.length === 1 ? '' : 's'} from your other profile answers (camping gear, tents, whitewater gear) {fresh.length === 1 ? "isn't" : "aren't"} in your gear shed yet.{' '}
          <button type="button" className="text-btn small" onClick={() => save({ items: [...lib.items, ...fresh] })}>Add {fresh.length === 1 ? 'it' : 'them'}</button></p>
      ) : null; })()}
      {sort === 'set' && (
        <>
          {!sets.length && <p className="ask-help">Sets group gear for a kind of outing, like "Day paddle" or "Winter camping", whatever its category. An item can be in any number of sets.</p>}
          {sets.map((st) => { const list = shown.filter((i) => st.items.includes(i.id)).sort(az); if (q && !list.length) return null; return (
            <section key={st.id} className={'gl-group gl-set' + (over === 'set:' + st.id && drag ? ' drop-on' : '')}
              onDragOver={(e) => { if (drag) { e.preventDefault(); setOver('set:' + st.id); } }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((x) => (x === 'set:' + st.id ? null : x)); }}
              onDrop={(e) => { e.preventDefault(); if (drag) addToSet(st.id, drag); setDrag(null); setOver(null); }}>
              <div className="gl-cathead">
                {setName?.id === st.id ? (
                  <span className="gl-nameedit">
                    <input className="gl-catinput" autoFocus value={setName.name} maxLength={40} aria-label="Set name"
                      onChange={(e) => setSetName({ id: st.id, name: e.target.value })} onBlur={() => renameSet(st.id, setName.name)}
                      onKeyDown={(e) => { if (e.key === 'Enter') renameSet(st.id, setName.name); if (e.key === 'Escape') setSetName(null); }} />
                    <button type="button" className="icon-btn sm gl-trash" aria-label={`Delete the ${st.name} set`} title="Delete this set"
                      onMouseDown={(e) => e.preventDefault()} onClick={() => { setSetName(null); deleteSet(st); }}><TrashIcon /></button>
                  </span>
                ) : <h4>{st.name} <span className="muted small">{list.length}</span>
                  <button type="button" className="icon-btn sm gl-pen" aria-label={`Rename or delete the ${st.name} set`} title="Edit" onClick={() => setSetName({ id: st.id, name: st.name })}><EditIcon /></button>
                </h4>}
                <span className="gl-catacts">
                  <button type="button" className="text-btn small" onClick={() => setChoose(st)}>Choose gear</button>
                </span>
              </div>
              {list.length ? <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{list.map((i) => item(i, st.id))}</ul>
                : <p className="gl-empty muted small">{drag ? 'Drop here to add it to this set' : 'Nothing in this set yet. Choose gear, or drag items here.'}</p>}
            </section>
          ); })}
          {(() => { const loose = shown.filter((i) => !sets.some((st) => st.items.includes(i.id))).sort(az); return loose.length ? (
            <section className="gl-group gl-loose">
              <div className="gl-cathead"><h4>Not in a set <span className="muted small">{loose.length}</span></h4></div>
              <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{loose.map((i) => item(i))}</ul>
            </section>
          ) : null; })()}
          {addSet ? (
            <div className="row wrap gl-newcat">
              <input autoFocus value={newSetName} maxLength={40} placeholder="e.g. Day paddle" aria-label="New set name" onChange={(e) => setNewSetName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') createSet(); if (e.key === 'Escape') setAddSet(false); }} />
              <button type="button" className="filled small" disabled={!newSetName.trim()} onClick={createSet}>Add set</button>
              <button type="button" className="text-btn small" onClick={() => setAddSet(false)}>Cancel</button>
            </div>
          ) : <button type="button" className="text-btn small gl-addcat" onClick={() => setAddSet(true)}>+ New set</button>}
          {sets.length > 0 && lib.items.length > 1 && <p className="muted small gl-hint">Drag an item onto a set, or use Choose gear, to add it. An item can be in more than one set.</p>}
        </>
      )}
      {sort !== 'set' && groups.map(([cat, list]) => (
        <section key={cat || 'all'} className={'gl-group' + (over === cat && drag ? (cat === boatCat ? ' no-drop' : ' drop-on') : '') + (over === cat && catDrag && catDrag !== cat ? ' cat-drop' : '') + (catDrag === cat ? ' dragging' : '')}
          onDragOver={sort === 'cat' ? (e) => { if (catDrag || (drag && cat !== boatCat)) { e.preventDefault(); setOver(cat); } else if (drag) { e.dataTransfer.dropEffect = 'none'; setOver(cat); } } : undefined}
          onDragLeave={sort === 'cat' ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((x) => (x === cat ? null : x)); } : undefined}
          onDrop={sort === 'cat' ? (e) => { e.preventDefault(); if (catDrag) dropCat(catDrag, cat); else if (drag && cat !== boatCat) moveTo(drag, cat); setDrag(null); setCatDrag(null); setOver(null); } : undefined}>
          {/* Dropping on the category itself (outside a subcategory) files the item with no subcategory. */}
          {cat && (
            <div className="gl-cathead" draggable={!readOnly && sort === 'cat' && catEdit?.old !== cat}
              onDragStart={(e) => { if ((e.target as HTMLElement).closest('.gl-item')) return; e.stopPropagation(); setCatDrag(cat); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', cat); }}
              onDragEnd={() => { setCatDrag(null); setOver(null); }}>
              {sort === 'cat' && catEdit?.old !== cat && <span className="gl-grip gl-catgrip" aria-hidden="true" title="Drag to reorder">⋮⋮</span>}
              {catEdit?.old === cat && cat === boatCat ? (
                <span className="gl-nameedit gl-boatedit">
                  <h4>{cat}</h4>
                  <button type="button" className="icon-btn sm gl-move" aria-label={`Move ${cat} up`} title="Move up" disabled={cats.indexOf(cat) === 0} onClick={() => moveCat(cat, -1)}>↑</button>
                  <button type="button" className="icon-btn sm gl-move" aria-label={`Move ${cat} down`} title="Move down" disabled={cats.indexOf(cat) === cats.length - 1} onClick={() => moveCat(cat, 1)}>↓</button>
                  <button type="button" className="text-btn small" onClick={() => setCatEdit(null)}>Done</button>
                  <span className="muted small">Boats come from your boat list, so this category can only be moved.</span>
                </span>
              ) : catEdit?.old === cat ? (
                <span className="gl-nameedit">
                  <input className="gl-catinput" autoFocus value={catEdit.name} maxLength={40} aria-label="Category name"
                    onChange={(e) => setCatEdit({ old: cat, name: e.target.value })} onBlur={() => renameCat(cat, catEdit.name)}
                    onKeyDown={(e) => { if (e.key === 'Enter') renameCat(cat, catEdit.name); if (e.key === 'Escape') setCatEdit(null); }} />
                  {/* mousedown is stopped so the field doesn't save (blur) before the delete runs */}
                  <button type="button" className="icon-btn sm gl-trash" aria-label={`Delete the ${cat} category`} title="Delete this category"
                    onMouseDown={(e) => e.preventDefault()} onClick={() => { setCatEdit(null); deleteCat(cat); }}><TrashIcon /></button>
                  <button type="button" className="icon-btn sm gl-move" aria-label={`Move ${cat} up`} title="Move up" disabled={cats.indexOf(cat) === 0}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => moveCat(cat, -1)}>↑</button>
                  <button type="button" className="icon-btn sm gl-move" aria-label={`Move ${cat} down`} title="Move down" disabled={cats.indexOf(cat) === cats.length - 1}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => moveCat(cat, 1)}>↓</button>
                  <button type="button" className="text-btn small gl-addsub" onMouseDown={(e) => e.preventDefault()} onClick={() => { setCatEdit(null); setSubAdd(cat); setSubNew(''); }}>+ Subcategory</button>
                </span>
              ) : <h4>{cat} <span className="muted small">{list.length + (cat === boatCat ? boatsShown.length : 0)}</span>
                {sort === 'cat' && <button type="button" className="icon-btn sm gl-pen" aria-label={`Rename or delete the ${cat} category`} title="Edit" onClick={() => setCatEdit({ old: cat, name: cat })}><EditIcon /></button>}
                {sort === 'cat' && <button type="button" className="icon-btn sm gl-pen gl-plus" aria-label={`Add an item to ${cat}`} title={`Add an item to ${cat}`} onClick={() => (cat === boatCat ? setBoatInfo(true) : addIn(cat))}><PlusIcon /></button>}
              </h4>}
            </div>
          )}
          {sort === 'cat' && cat ? (() => {
            const sbs = subsOf(cat).filter((sb) => !q || list.some((i) => i.sub === sb));
            const loose = list.filter((i) => !i.sub || !sbs.includes(i.sub));
            const boatsHere = cat === boatCat ? boatsShown : [];
            return (
              <>
                {boatsHere.length > 0 && (
                  <ul className={(view === 'cards' ? 'gl-cards' : 'gl-list') + ' gl-boats'}>
                    {boatsHere.map((b) => (
                      <li key={'boat-' + b.id} className="gl-item gl-boat">
                        <button type="button" className="gl-open" onClick={() => setBoat(b)}>
                          {view === 'cards' ? (
                            <>
                              <span className="gl-cardimg gl-noimg gl-boatpic" aria-hidden="true">{b.photo ? <GearImg className="gl-cardimg" src={b.photo} /> : <BoatGlyph kind={kindOf(b)} width={110} />}</span>
                              <span className="gl-cardtext"><strong>{boatTitle(p.name, b)}</strong><span className="muted small">{[kindOf(b), makeModel(b)].filter(Boolean).join(' · ')}</span><span className="gl-boatlink small" aria-hidden="true"><span className="gl-bl-word">Boat details </span>›</span></span>
                            </>
                          ) : (
                            <>
                              <span className="gl-thumb gl-noimg gl-boatpic" aria-hidden="true">{b.photo ? <GearImg className="gl-thumb" src={b.photo} /> : <BoatGlyph kind={kindOf(b)} width={32} />}</span>
                              <span className="gl-name"><strong>{boatTitle(p.name, b)}</strong><span className="muted small">{[kindOf(b), makeModel(b)].filter(Boolean).join(' · ')}</span></span>
                              <span className="gl-boatlink small" aria-hidden="true"><span className="gl-bl-word">Boat details </span>›</span>
                            </>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {loose.length ? <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{loose.map((i) => item(i))}</ul>
                  : !sbs.length && subAdd !== cat && !boatsHere.length ? <p className="gl-empty muted small">{drag ? 'Drop here' : 'Empty. Drag items here, or add one.'}</p> : null}
                {sbs.map((sb) => { const sl = list.filter((i) => i.sub === sb); const key = cat + '\u0000' + sb; return (
                  <div key={sb} className={'gl-sub' + (over === key && drag ? ' drop-on' : '')}
                    onDragOver={(e) => { if (drag && !catDrag) { e.preventDefault(); e.stopPropagation(); setOver(key); } }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((x) => (x === key ? cat : x)); }}
                    onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (drag) moveTo(drag, cat, sb); setDrag(null); setOver(null); }}>
                    <div className="gl-subhead">
                      {subEdit?.cat === cat && subEdit.old === sb ? (
                        <span className="gl-nameedit">
                          <input className="gl-catinput" autoFocus value={subEdit.name} maxLength={40} aria-label="Subcategory name"
                            onChange={(e) => setSubEdit({ cat, old: sb, name: e.target.value })} onBlur={() => renameSub(cat, sb, subEdit.name)}
                            onKeyDown={(e) => { if (e.key === 'Enter') renameSub(cat, sb, subEdit.name); if (e.key === 'Escape') setSubEdit(null); }} />
                          <button type="button" className="icon-btn sm gl-trash" aria-label={`Delete the ${sb} subcategory`} title="Delete this subcategory"
                            onMouseDown={(e) => e.preventDefault()} onClick={() => { setSubEdit(null); deleteSub(cat, sb); }}><TrashIcon /></button>
                        </span>
                      ) : <h5>{sb} <span className="muted small">{sl.length}</span>
                        <button type="button" className="icon-btn sm gl-pen" aria-label={`Rename or delete the ${sb} subcategory`} title="Edit" onClick={() => setSubEdit({ cat, old: sb, name: sb })}><EditIcon /></button>
                        <button type="button" className="icon-btn sm gl-pen gl-plus" aria-label={`Add an item to ${sb}`} title={`Add an item to ${sb}`} onClick={() => addIn(cat, sb)}><PlusIcon /></button>
                      </h5>}
                    </div>
                    {sl.length ? <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{sl.map((i) => item(i))}</ul>
                      : <p className="gl-empty muted small">{drag ? 'Drop here' : 'Empty. Drag items here.'}</p>}
                  </div>
                ); })}
                {subAdd === cat && (
                  <div className="row wrap gl-newcat gl-newsub">
                    <input autoFocus value={subNew} maxLength={40} placeholder="New subcategory name" aria-label={`New subcategory in ${cat}`} onChange={(e) => setSubNew(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') addSub(cat); if (e.key === 'Escape') setSubAdd(null); }} />
                    <button type="button" className="filled small" disabled={!subNew.trim()} onClick={() => addSub(cat)}>Add subcategory</button>
                    <button type="button" className="text-btn small" onClick={() => setSubAdd(null)}>Cancel</button>
                  </div>
                )}
              </>
            );
          })() : list.length ? <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{list.map((i) => item(i))}</ul>
            : <p className="gl-empty muted small">{drag ? 'Drop here' : 'Empty. Drag items here, or add one.'}</p>}
        </section>
      ))}
      {sort === 'cat' && (addCat ? (
        <div className="row wrap gl-newcat">
          <input autoFocus value={newCat} maxLength={40} placeholder="New category name" aria-label="New category name" onChange={(e) => setNewCat(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && newCat.trim()) { save({ cats: [...new Set([...cats, newCat.trim()])] }); setNewCat(''); setAddCat(false); } }} />
          <button type="button" className="filled small" disabled={!newCat.trim()} onClick={() => { save({ cats: [...new Set([...cats, newCat.trim()])] }); setNewCat(''); setAddCat(false); }}>Add category</button>
          <button type="button" className="text-btn small" onClick={() => setAddCat(false)}>Cancel</button>
        </div>
      ) : <button type="button" className="text-btn small gl-addcat" onClick={() => setAddCat(true)}>+ New category</button>)}
      {sort === 'cat' && lib.items.length > 1 && <p className="muted small gl-hint">Drag an item onto another category or subcategory to move it. On a phone, open the item and change it there. Drag a category by its heading to reorder, or use the pen beside it (which also adds subcategories).</p>}

      <Dialog open={!!show} onClose={() => setShow(null)} title={show?.name || ''} closeX supporting={[show?.brand, show && (show.sub ? `${show.cat} › ${show.sub}` : show.cat)].filter(Boolean).join(' · ')}
        footer={<>
          <span className="spacer" />
          {!readOnly && <button type="button" className="outlined" onClick={() => { const s = show; setShow(null); setEdit(s); }}>Edit</button>}
          <button type="button" className="filled" onClick={() => setShow(null)}>Done</button>
        </>}>
        {show && (
          <div className="gl-detail">
            {show.photo && <GearCarousel photos={photosOf(show)} name={show.name} />}
            {show.qty && show.qty > 1 && <p><strong>Quantity:</strong> {show.qty}</p>}
            {sets.some((st) => st.items.includes(show.id)) && <p className="gl-insets"><strong>Sets:</strong> {sets.filter((st) => st.items.includes(show.id)).map((st) => <span key={st.id} className="tag">{st.name}</span>)}</p>}
            {show.lib && !readOnly && (
              <div className="gl-libnote">
                <p><strong>📚 Listed in the SRO Gear Lending Library.</strong> Changes you make here show there, and changes made there show here.</p>
                {show.lib.err && <p className="gl-liberr">Couldn't update the library: {show.lib.err}</p>}
                <a href={LIB_URL} target="_blank" rel="noopener">Open the library</a>
              </div>
            )}
            {show.where && <p><strong>Storage location:</strong> {show.where}</p>}
            {show.desc ? <p className="prewrap"><Linkify text={show.desc} /></p> : !MORE_KEYS.some((k) => show[k]) && !show.where && !show.photo ? <p className="muted">No description.</p> : null}
            {(show.size || show.condition || show.value) && (
              <dl className="gl-facts">
                {show.size && <><dt>Size</dt><dd>{show.size}</dd></>}
                {show.condition && <><dt>Condition</dt><dd className={show.condition === 'repair' ? 'gl-repair' : ''}>{CONDITIONS.find(([k]) => k === show.condition)?.[1]}</dd></>}
                {show.value ? <><dt>Replacement value</dt><dd>{money(show.value)}</dd></> : null}
              </dl>
            )}
            {show.components && <div><strong>Included components</strong><p className="prewrap"><Linkify text={show.components} /></p></div>}
            {readOnly
              ? show.lendTo && <div><strong>Lending: {LEND_TO.find(([k]) => k === show.lendTo)?.[1]}</strong>{show.lendHow && <p className="prewrap"><Linkify text={show.lendHow} /></p>}</div>
              : (
                <div className="gl-lendrow">
                  <label className="field"><span className="field-label">Lending</span>
                    <select value={show.lendTo || ''} onChange={(e) => { const it = { ...show, lendTo: (e.target.value || undefined) as GearLibItem['lendTo'], ...(e.target.value ? { hidden: undefined } : {}) }; quick(it); }}>
                      <option value="">Not for lending</option>
                      {LEND_TO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </label>
                  <label className="check"><input type="checkbox" checked={!!show.hidden} onChange={(e) => quick({ ...show, hidden: e.target.checked || undefined, ...(e.target.checked ? { lendTo: undefined } : {}) })} /> Hide from others</label>
                  {show.lendTo && show.lendHow && <p className="prewrap"><Linkify text={show.lendHow} /></p>}
                </div>
              )}
            {show.privateNotes && !readOnly && <div className="gl-private"><strong>Private notes</strong><p className="prewrap"><Linkify text={show.privateNotes} /></p></div>}
          </div>
        )}
      </Dialog>
      {page && !readOnly && !edit && !show && <button type="button" className="fab gl-fab" aria-label="Add an item" title="Add an item" onClick={() => { setPreset(undefined); setEdit('new'); }}><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg></button>}
      <SetItemsDialog set={choose} lib={lib} onClose={() => setChoose(null)} onSave={(ids) => { if (choose) saveSets(sets.map((x) => (x.id === choose.id ? { ...x, items: ids } : x))); setChoose(null); }} />
      {boat && <BoatDetails owner={p.name} b={boat} onClose={() => setBoat(null)} onEdit={readOnly ? undefined : () => { const id = boat.id; setBoat(null); toBoatList(id); }} />}
      <Dialog open={boatInfo} onClose={() => setBoatInfo(false)} title="Boats live in your boat list" closeX
        footer={<><span className="spacer" /><button type="button" className="text-btn" onClick={() => setBoatInfo(false)}>Close</button><button type="button" className="filled" onClick={() => { setBoatInfo(false); toBoatList(); }}>Open my boat list</button></>}>
        <p>Boats have their own details (hull, outfitting, float bags, lending and more), so they’re added and edited in My boats on your profile. Every boat there shows up here on its own.</p>
      </Dialog>
      {!readOnly && <DriveBar p={p} pid={pid} set={set} lib={lib} />}
      <GearItemDialog open={!!edit} item={edit === 'new' ? null : edit} preset={edit === 'new' ? preset : undefined} cats={cats.filter((c) => c !== boatCat)} subs={Object.fromEntries(cats.map((c) => [c, subsOf(c)]))} sets={sets} drive={link} places={[...new Set(lib.items.map((i) => i.where).filter(Boolean) as string[])]} onSave={upsert}
        onDelete={edit && edit !== 'new' ? () => { if (confirm(`Delete "${edit.name}" from your gear?` + (edit.lib ? '\n\nIt stays listed in the lending library. Remove it there if you want it gone from there too.' : ''))) remove(edit.id); } : undefined} onClose={() => setEdit(null)} />
    </div>
  );
}

/** Tick the gear that belongs in one set, grouped by category. */
function SetItemsDialog({ set: st, lib, onSave, onClose }: { set: GearSet | null; lib: GearLib; onSave: (ids: string[]) => void; onClose: () => void }) {
  const [pick, setPick] = useState<string[]>([]);
  const last = useRef<string | null>(null);
  if (st && last.current !== st.id) { last.current = st.id; setPick(st.items); }
  if (!st && last.current) last.current = null;
  const cats = [...new Set([...lib.cats, ...lib.items.map((i) => i.cat)])];
  return (
    <Dialog open={!!st} onClose={onClose} title={st ? `Gear in "${st.name}"` : ''} wide closeX supporting="Tick everything that belongs in this set. It stays in its own category too."
      footer={<><span className="spacer" /><button type="button" className="text-btn" onClick={onClose}>Cancel</button><button type="button" className="filled" onClick={() => onSave(pick)}>Save ({pick.length})</button></>}>
      {lib.items.length ? (
        <div className="pl-pick">
          {cats.map((c) => { const list = lib.items.filter((i) => i.cat === c).sort((a, b) => a.name.localeCompare(b.name)); return list.length ? (
            <fieldset key={c} className="pl-pickcat">
              <legend>{c}</legend>
              {list.map((i) => (
                <label key={i.id} className="check pl-pickrow">
                  <input type="checkbox" checked={pick.includes(i.id)} onChange={(e) => setPick(e.target.checked ? [...pick, i.id] : pick.filter((x) => x !== i.id))} />
                  <GearImg className="pl-thumb" src={i.photo} />
                  <span>{i.name}{i.brand && <span className="muted"> · {i.brand}</span>}</span>
                </label>
              ))}
            </fieldset>
          ) : null; })}
        </div>
      ) : <p className="ask-help">Add some gear to your gear shed first.</p>}
    </Dialog>
  );
}

const ago = (iso?: string) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
};
/**
 * The small line at the bottom of the library about where it's kept, with the switch to keep it
 * in the person's own Google Drive (or back on their profile), and Drive's status when it's on.
 */
function DriveBar({ p, pid, set, lib }: { p: Profile; pid: string | null; set: (x: Partial<Profile>) => void; lib: GearLib }) {
  const link = p.gearLibDrive;
  const st = useDriveStatus();
  const dc = useDriveCache(link && pid ? pid : null);
  const [ask, setAsk] = useState<'on' | 'off' | null>(null);
  const [err, setErr] = useState('');
  const [working, setWorking] = useState(false);
  // Opening the library on a device with Google's permission in hand fetches the latest quietly.
  useEffect(() => { if (link && pid) void loadDrive(pid, link, false); }, [link?.fileId, pid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!driveAvailable || !pid) return null;
  const run = async (f: () => Promise<void>) => { setErr(''); setWorking(true); try { await f(); } catch (e) { setErr((e as Error).message || String(e)); } setWorking(false); };
  const turnOn = () => run(async () => { const l = await connectDrive(pid, lib); set({ gearLibDrive: l, gearLib: undefined }); setAsk(null); });
  const turnOff = () => run(async () => { const back = await disconnectDrive(pid, saveGearPhoto); set({ gearLib: back, gearLibDrive: undefined }); setAsk(null); });
  const busy = working || st.state === 'busy';
  return (
    <div className="gl-drive">
      {link && st.state === 'missing' && (
        <div className="gl-drivewarn" role="alert">
          <p><strong>Your gear shed file is missing from Google Drive.</strong> It was deleted, moved to the trash or moved out of the app’s reach. You can restore it from Drive’s trash, then Sync now, or save the copy on this device as a new file.</p>
          <div className="row wrap">
            <button type="button" className="outlined small" disabled={busy} onClick={() => run(async () => { await loadDrive(pid, link, true); })}>Sync now</button>
            <button type="button" className="filled small" disabled={busy} onClick={() => run(async () => { const l = await recreateDrive(pid, link); set({ gearLibDrive: l }); })}>Save this copy as a new file</button>
          </div>
        </div>
      )}
      {link && !dc && st.state !== 'missing' && (
        <div className="gl-drivewarn">
          <p>Your gear shed is kept in your Google Drive. This device doesn’t have a copy yet.</p>
          <button type="button" className="filled small" disabled={busy} onClick={() => run(() => loadDrive(pid, link, true))}>Load it from Google Drive</button>
        </div>
      )}
      {link && st.state === 'error' && <p className="gl-driveerr small" role="alert">{st.msg} Your changes are kept on this device. <button type="button" className="text-btn small" disabled={busy} onClick={() => run(() => loadDrive(pid, link, true))}>Try again</button></p>}
      {err && <p className="gl-driveerr small" role="alert">{err}</p>}
      <p className="gl-driveline muted small">
        {link ? (
          <>
            <span aria-hidden="true">☁</span>{' '}
            {busy ? (st.msg || 'Saving…')
              : dc?.pending ? 'Saved on this device; not yet in your Google Drive.'
                : <>Kept in your Google Drive{dc?.synced ? `, synced ${ago(dc.synced)}` : ''}.</>}
            {/* Without a copy here, moving it back would empty the library, so that waits until it's loaded. */}
            {dc && <>{' '}<button type="button" className="text-btn small" disabled={busy} onClick={() => run(() => loadDrive(pid, link, true))}>{dc.pending ? 'Save now' : 'Sync now'}</button>
            <button type="button" className="text-btn small" disabled={busy} onClick={() => setAsk('off')}>Keep it on my profile instead</button></>}
          </>
        ) : (
          <>
          <button type="button" className="gl-drivelink" onClick={() => setAsk('on')}>
            <DriveIcon />
            <span>Host this data in your own Google Drive account.</span>
          </button>
          <span className="gl-drivenote">It will still be accessible here, but will live in your account.{account()?.via === 'email' && ' This needs a Google account (you signed in to the planner with email).'}</span>
          </>
        )}
      </p>
      <Dialog open={ask === 'on'} onClose={() => setAsk(null)} title="Keep your gear shed in your Google Drive?" closeX
        footer={<><span className="spacer" /><button type="button" className="text-btn" onClick={() => setAsk(null)}>Cancel</button><button type="button" className="filled" disabled={busy} onClick={turnOn}>{busy ? 'Connecting…' : 'Continue to Google'}</button></>}>
        <div className="gl-driveask">
          <p>Your gear shed will be saved as a file called “SRO gear library.json” in a folder called “SRO Trip Planner” in your own Google Drive. Photos you add from now on go in that folder too. It will no longer be saved on your paddler profile.</p>
          <p>Google will ask you to let this app use Google Drive. The app can only see the files it makes itself, never the rest of your Drive.</p>
          <p className="muted small">Every so often, saving opens a quick Google window to confirm again. If you delete or move the file in Drive, the app will tell you and can save its own copy again.</p>
          {err && <p className="gl-driveerr small" role="alert">{err}</p>}
        </div>
      </Dialog>
      <Dialog open={ask === 'off'} onClose={() => setAsk(null)} title="Keep your gear shed on your profile?" closeX
        footer={<><span className="spacer" /><button type="button" className="text-btn" onClick={() => setAsk(null)}>Cancel</button><button type="button" className="filled" disabled={busy} onClick={turnOff}>{busy ? 'Moving…' : 'Move it back'}</button></>}>
        <div className="gl-driveask">
          <p>Your gear shed will be saved on your paddler profile again, with copies of its photos. The file in your Google Drive stays there; you can delete it yourself.</p>
          {dc?.pending && !hasToken() && <p className="muted small">This device has changes that aren’t in Drive yet. They come with it.</p>}
          {err && <p className="gl-driveerr small" role="alert">{err}</p>}
        </div>
      </Dialog>
    </div>
  );
}
