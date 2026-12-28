import { useEffect, useMemo, useRef, useState } from 'react';
import type { Profile } from '../lib/profile';
import { blobToDataUrl, isShared, shrinkImage, uid, uploadPhoto } from '../lib/store';
import { Dialog } from '../components/m3';
import { Linkify } from '../components/ui';

/**
 * My gear library (v0.137): an optional list of the gear someone owns, kept on their profile and
 * not tied to any trip. Items have a name, an optional brand, a category, a description and a
 * photo. Categories start with a suggested set; people can add, rename and remove their own, and
 * drag items between them. Trips pick from this list for the "Personal gear list" card.
 */

export type GearLibItem = { id: string; name: string; brand?: string; cat: string; desc?: string; photo?: string; added?: string;
  /** Where it's kept at home (v0.139), e.g. "Garage, bin 3". */
  where?: string;
  /** How many of this item the person owns (v0.140). Blank means one. */
  qty?: number };
export type GearLib = { cats: string[]; items: GearLibItem[] };

export const SUGGESTED_CATS = ['Camp gear', 'Kitchen gear', 'Boat gear', 'Whitewater gear', 'Clothing', 'Sleep system', 'Safety and first aid', 'Electronics', 'Personal items'];
/**
 * Gear people entered before the library existed (v0.139.1): "Camping gear I own" (with the details
 * they typed, one item per comma), "My tents" and "My whitewater gear". The first time a library is
 * opened, it starts with these, so nothing has to be typed again. Saving the library keeps them.
 */
const OWNED_CAT: Record<string, string> = { drysuit: 'Clothing', wetsuit: 'Clothing', drybag: 'Camp gear', tent: 'Camp gear', sleeping: 'Sleep system', stove: 'Kitchen gear', filter: 'Kitchen gear', inreach: 'Electronics', firstaidkit: 'Safety and first aid' };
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
  for (const t of p.tents || []) push('tent-' + t.id, t.name || 'Tent', 'Camp gear', t.sleeps ? `Sleeps ${t.sleeps}` : undefined);
  if (gear.tent?.has && !(p.tents || []).length) push('tent', 'Tent', 'Camp gear', gear.tent.detail);
  for (const [id, v] of Object.entries(p.myGear || {})) if (v === 'yes' && MY_GEAR_NAME[id]) push('my-' + id, MY_GEAR_NAME[id], 'Whitewater gear');
  return out;
}
export const libOf = (p?: Profile): GearLib => ({
  cats: p?.gearLib?.cats?.length ? p.gearLib.cats : SUGGESTED_CATS,
  items: p?.gearLib ? p.gearLib.items || [] : seedFromProfile(p),
});
const UNSORTED = 'Other';
const touch = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Saves a gear photo: to Drive when signed in and online, or a small copy inside the profile. */
async function saveGearPhoto(file: File): Promise<string> {
  if (isShared && navigator.onLine) {
    try {
      const url = await uploadPhoto('profiles', file, 'gear', 1200);
      if (!url.startsWith('data:')) return url;
    } catch { /* below */ }
  }
  return blobToDataUrl(await shrinkImage(file, 320, 0.6));
}

/** Picture of an item, or a plain placeholder with the first letter. */
function GearPic({ item, className }: { item: GearLibItem; className?: string }) {
  return item.photo
    ? <img className={className} src={item.photo} alt="" loading="lazy" />
    : <span className={(className || '') + ' gl-noimg'} aria-hidden="true">{item.name.trim()[0]?.toUpperCase() || '•'}</span>;
}

/** Add or edit one item: name, brand, category, description, photo (upload, or the camera on a phone). */
export function GearItemDialog({ open, item, cats, places = [], onSave, onDelete, onClose }: {
  open: boolean; item: GearLibItem | null; cats: string[]; places?: string[]; onSave: (it: GearLibItem, newCat?: string) => void; onDelete?: () => void; onClose: () => void;
}) {
  const [d, setD] = useState<GearLibItem>(item || { id: uid(), name: '', cat: cats[0] || UNSORTED });
  const [newCat, setNewCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const last = useRef<string | null>(null);
  if (open && last.current !== (item?.id || 'new')) { last.current = item?.id || 'new'; setD(item || { id: uid(), name: '', cat: cats[0] || UNSORTED }); setNewCat(''); setErr(''); }
  if (!open && last.current) last.current = null;
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true); setErr('');
    try { const photo = await saveGearPhoto(f); setD((x) => ({ ...x, photo })); } catch (e) { setErr(String((e as Error).message || e)); }
    setBusy(false);
  };
  const save = () => {
    if (!d.name.trim()) { setErr('Give the item a name.'); return; }
    const cat = d.cat === '__new' ? newCat.trim() || UNSORTED : d.cat;
    onSave({ ...d, name: d.name.trim(), brand: d.brand?.trim() || undefined, where: d.where?.trim() || undefined, qty: d.qty && d.qty > 1 ? Math.min(999, Math.round(d.qty)) : undefined, desc: d.desc?.trim() || undefined, cat, added: d.added || new Date().toISOString() }, d.cat === '__new' ? cat : undefined);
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
        <datalist id="gl-where">{places.map((w) => <option key={w} value={w} />)}</datalist>
        <label className="field"><span className="field-label">Name</span>
          <input value={d.name} maxLength={80} autoFocus placeholder="e.g. Throw bag" onChange={(e) => setD({ ...d, name: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Brand (optional)</span>
          <input value={d.brand || ''} maxLength={60} placeholder="e.g. NRS" onChange={(e) => setD({ ...d, brand: e.target.value })} />
        </label>
        <label className="field gl-qty"><span className="field-label">Quantity</span>
          <input type="number" inputMode="numeric" min={1} max={999} step={1} value={d.qty ?? 1} onChange={(e) => setD({ ...d, qty: Math.max(1, parseInt(e.target.value, 10) || 1) })} />
        </label>
        <label className="field"><span className="field-label">Category</span>
          <select value={d.cat} onChange={(e) => setD({ ...d, cat: e.target.value })}>
            {[...new Set([...cats, d.cat !== '__new' ? d.cat : ''])].filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__new">+ New category…</option>
          </select>
        </label>
        {d.cat === '__new' && (
          <label className="field"><span className="field-label">New category name</span>
            <input value={newCat} maxLength={40} autoFocus placeholder="e.g. Fishing gear" onChange={(e) => setNewCat(e.target.value)} />
          </label>
        )}
        <label className="field"><span className="field-label">Storage location (optional)</span>
          <input value={d.where || ''} maxLength={80} placeholder="e.g. Garage, blue bin 3" list="gl-where" onChange={(e) => setD({ ...d, where: e.target.value })} />
        </label>
        <label className="field"><span className="field-label">Description (optional)</span>
          <textarea rows={3} value={d.desc || ''} maxLength={1000} placeholder="Size, weight, colour, what it's good for…" onChange={(e) => setD({ ...d, desc: e.target.value })} />
        </label>
        <div className="gl-photo">
          <span className="field-label">Photo (optional)</span>
          {d.photo && <div className="gl-photo-prev"><img src={d.photo} alt="" /><button type="button" className="text-btn small" onClick={() => setD({ ...d, photo: undefined })}>Remove photo</button></div>}
          <div className="row wrap">
            <label className="button outlined small gl-pick"><span aria-hidden="true">🖼</span> {d.photo ? 'Change picture' : 'Upload a picture'}
              <input type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {touch() && (
              <label className="button outlined small gl-pick"><span aria-hidden="true">📷</span> Take a photo
                <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            )}
          </div>
          {busy && <p className="muted small">Saving the photo…</p>}
        </div>
        {err && <p className="banner warn small">{err}</p>}
      </div>
    </Dialog>
  );
}

/** The library itself, on the profile. */
export function GearLibrary({ p, set, page }: { p: Profile; set: (x: Partial<Profile>) => void; page?: boolean }) {
  // On the full-page library, a floating + sits in the bottom-right corner; the feedback button moves up above it.
  useEffect(() => { if (!page) return; document.body.classList.add('gl-onpage'); return () => document.body.classList.remove('gl-onpage'); }, [page]);
  const lib = libOf(p);
  const save = (next: Partial<GearLib>) => set({ gearLib: { ...lib, ...next } });
  const [view, setView] = useState<'list' | 'cards'>(() => (localStorage.getItem('srtp:glView') as 'list' | 'cards') || 'list');
  const [sort, setSort] = useState<'cat' | 'az' | 'new' | 'where'>(() => (localStorage.getItem('srtp:glSort') as 'cat' | 'az' | 'new' | 'where') || 'cat');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<GearLibItem | null | 'new'>(null);
  const [show, setShow] = useState<GearLibItem | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [catEdit, setCatEdit] = useState<{ old: string; name: string } | null>(null);
  const [addCat, setAddCat] = useState(false);
  const [newCat, setNewCat] = useState('');
  const pickView = (v: 'list' | 'cards') => { setView(v); try { localStorage.setItem('srtp:glView', v); } catch { /* */ } };
  const pickSort = (v: 'cat' | 'az' | 'new' | 'where') => { setSort(v); try { localStorage.setItem('srtp:glSort', v); } catch { /* */ } };

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lib.items.filter((i) => !t || [i.name, i.brand, i.cat, i.desc, i.where].some((x) => x?.toLowerCase().includes(t)));
  }, [lib.items, q]);
  const az = (a: GearLibItem, b: GearLibItem) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const cats = [...lib.cats, ...[...new Set(lib.items.map((i) => i.cat))].filter((c) => !lib.cats.includes(c))];
  const groups: [string, GearLibItem[]][] = sort === 'cat'
    ? cats.map((c) => [c, shown.filter((i) => i.cat === c).sort(az)] as [string, GearLibItem[]]).filter(([c, l]) => l.length || (!q && lib.cats.includes(c)))
    : sort === 'where'
      ? [...new Set(shown.map((i) => i.where?.trim() || ''))].sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b))).map((w) => [w ? '📦 ' + w : 'No storage location', shown.filter((i) => (i.where?.trim() || '') === w).sort(az)] as [string, GearLibItem[]])
      : [['', [...shown].sort(sort === 'az' ? az : (a, b) => (b.added || '').localeCompare(a.added || ''))]];

  const upsert = (it: GearLibItem, newC?: string) => {
    const items = lib.items.some((x) => x.id === it.id) ? lib.items.map((x) => (x.id === it.id ? it : x)) : [...lib.items, it];
    save({ items, cats: newC && !lib.cats.includes(newC) ? [...lib.cats, newC] : lib.cats });
    setEdit(null);
  };
  const remove = (id: string) => { save({ items: lib.items.filter((x) => x.id !== id) }); setEdit(null); setShow(null); };
  const moveTo = (id: string, cat: string) => save({ items: lib.items.map((x) => (x.id === id ? { ...x, cat } : x)) });
  const renameCat = (old: string, name: string) => {
    const n = name.trim();
    if (!n || n === old) { setCatEdit(null); return; }
    save({ cats: [...new Set(cats.map((c) => (c === old ? n : c)))], items: lib.items.map((x) => (x.cat === old ? { ...x, cat: n } : x)) });
    setCatEdit(null);
  };
  const deleteCat = (c: string) => {
    const n = lib.items.filter((x) => x.cat === c).length;
    if (n && !confirm(`Delete the "${c}" category? Its ${n} item${n === 1 ? '' : 's'} move to "${UNSORTED}".`)) return;
    save({ cats: cats.filter((x) => x !== c).concat(n && !cats.includes(UNSORTED) ? [UNSORTED] : []), items: lib.items.map((x) => (x.cat === c ? { ...x, cat: UNSORTED } : x)) });
  };

  const item = (i: GearLibItem) => (
    <li key={i.id} className={'gl-item' + (drag === i.id ? ' dragging' : '')} draggable={sort === 'cat'}
      onDragStart={(e) => { setDrag(i.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.id); }}
      onDragEnd={() => { setDrag(null); setOver(null); }}>
      <button type="button" className="gl-open" onClick={() => setShow(i)}>
        {view === 'cards' ? (
          <>
            {i.photo ? <img className="gl-cardimg" src={i.photo} alt="" loading="lazy" /> : <span className="gl-cardimg gl-noimg" aria-hidden="true">{i.name.trim()[0]?.toUpperCase() || '•'}</span>}
            <span className="gl-cardtext">
              <strong>{i.qty && i.qty > 1 ? <span className="gl-qtytag">×{i.qty}</span> : null}{i.name}</strong>
              {i.brand && <span className="muted small">{i.brand}</span>}
              {i.where && <span className="gl-where muted small">📦 {i.where}</span>}
              {sort !== 'cat' && <span className="tag">{i.cat}</span>}
            </span>
          </>
        ) : (
          <>
            {sort === 'cat' && <span className="gl-grip" aria-hidden="true">⋮⋮</span>}
            <GearPic item={i} className="gl-thumb" />
            <span className="gl-name"><strong>{i.qty && i.qty > 1 ? <span className="gl-qtytag">×{i.qty}</span> : null}{i.name}</strong>{i.brand && <span className="muted"> · {i.brand}</span>}</span>
            {i.where && sort !== 'where' && <span className="gl-where muted small" title="Storage location">📦 {i.where}</span>}
            {sort !== 'cat' && <span className="tag">{i.cat}</span>}
          </>
        )}
      </button>
    </li>
  );

  return (
    <div className="gearlib">
      <div className="gl-bar">
        <button type="button" className={"filled small" + (page ? " gl-addbtn" : "")} onClick={() => setEdit('new')}>+ Add an item</button>
        <input className="gl-search" type="search" value={q} placeholder="Search my gear" aria-label="Search my gear" onChange={(e) => setQ(e.target.value)} />
        <div className="seg" role="group" aria-label="Sort">
          {([['cat', 'By category', 'Category'], ['where', 'By location', 'Location'], ['az', 'A–Z', 'A–Z'], ['new', 'Newest', 'Newest']] as const).map(([k, l, sh]) => <button key={k} type="button" className={sort === k ? 'on' : ''} aria-pressed={sort === k} aria-label={l} onClick={() => pickSort(k)}><span className="gl-long">{l}</span><span className="gl-short" aria-hidden="true">{sh}</span></button>)}
        </div>
        <div className="seg" role="group" aria-label="View">
          {([['list', '☰ List'], ['cards', '▦ Cards']] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => pickView(k)}>{l}</button>)}
        </div>
      </div>
      {!lib.items.length && <p className="ask-help">Nothing here yet. Add your first item, or start with a category below.</p>}
      {p.gearLib && (() => { const fresh = seedFromProfile(p).filter((x) => !lib.items.some((i) => i.id === x.id || i.name.toLowerCase() === x.name.toLowerCase())); return fresh.length ? (
        <p className="gl-import small">{fresh.length} item{fresh.length === 1 ? '' : 's'} from your other profile answers (camping gear, tents, whitewater gear) {fresh.length === 1 ? "isn't" : "aren't"} in your library yet.{' '}
          <button type="button" className="text-btn small" onClick={() => save({ items: [...lib.items, ...fresh] })}>Add {fresh.length === 1 ? 'it' : 'them'}</button></p>
      ) : null; })()}
      {groups.map(([cat, list]) => (
        <section key={cat || 'all'} className={'gl-group' + (over === cat && drag ? ' drop-on' : '')}
          onDragOver={sort === 'cat' ? (e) => { if (drag) { e.preventDefault(); setOver(cat); } } : undefined}
          onDragLeave={sort === 'cat' ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((x) => (x === cat ? null : x)); } : undefined}
          onDrop={sort === 'cat' ? (e) => { e.preventDefault(); if (drag) moveTo(drag, cat); setDrag(null); setOver(null); } : undefined}>
          {cat && (
            <div className="gl-cathead">
              {catEdit?.old === cat ? (
                <input className="gl-catinput" autoFocus value={catEdit.name} maxLength={40} aria-label="Category name"
                  onChange={(e) => setCatEdit({ old: cat, name: e.target.value })} onBlur={() => renameCat(cat, catEdit.name)}
                  onKeyDown={(e) => { if (e.key === 'Enter') renameCat(cat, catEdit.name); if (e.key === 'Escape') setCatEdit(null); }} />
              ) : <h4>{cat} <span className="muted small">{list.length}</span></h4>}
              {sort === 'cat' && <span className="gl-catacts">
                <button type="button" className="text-btn small" onClick={() => setCatEdit({ old: cat, name: cat })}>Rename</button>
                <button type="button" className="text-btn small" onClick={() => deleteCat(cat)}>Remove</button>
              </span>}
            </div>
          )}
          {list.length ? <ul className={view === 'cards' ? 'gl-cards' : 'gl-list'}>{list.map(item)}</ul>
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
      {sort === 'cat' && lib.items.length > 1 && <p className="muted small">Drag an item onto another category to move it. On a phone, open the item and change its category.</p>}

      <Dialog open={!!show} onClose={() => setShow(null)} title={show?.name || ''} closeX supporting={[show?.brand, show?.cat].filter(Boolean).join(' · ')}
        footer={<>
          <span className="spacer" />
          <button type="button" className="outlined" onClick={() => { const s = show; setShow(null); setEdit(s); }}>Edit</button>
          <button type="button" className="filled" onClick={() => setShow(null)}>Done</button>
        </>}>
        {show && (
          <div className="gl-detail">
            {show.photo && <img className="gl-detailimg" src={show.photo} alt={show.name} />}
            {show.qty && show.qty > 1 && <p><strong>Quantity:</strong> {show.qty}</p>}
            {show.where && <p><strong>Storage location:</strong> {show.where}</p>}
            {show.desc ? <p className="prewrap"><Linkify text={show.desc} /></p> : <p className="muted">No description.</p>}
          </div>
        )}
      </Dialog>
      {page && !edit && !show && <button type="button" className="fab gl-fab" aria-label="Add an item" title="Add an item" onClick={() => setEdit('new')}><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg></button>}
      <GearItemDialog open={!!edit} item={edit === 'new' ? null : edit} cats={cats} places={[...new Set(lib.items.map((i) => i.where).filter(Boolean) as string[])]} onSave={upsert}
        onDelete={edit && edit !== 'new' ? () => { if (confirm(`Delete "${edit.name}" from your gear?`)) remove(edit.id); } : undefined} onClose={() => setEdit(null)} />
    </div>
  );
}
