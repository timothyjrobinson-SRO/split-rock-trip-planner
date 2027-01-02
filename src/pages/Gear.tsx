import { usePersonColor } from '../lib/personColor';
import { ScrollTabs } from '../components/ScrollTabs';
import { LibraryCard } from '../components/LibraryCard';
import { PersonalPackList } from '../components/PackList';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { GEAR_SECTIONS, PERSONAL_CATEGORIES, migrateGear, migrateGear17 } from '../data/template';
import { ruleFor, recommendedQty } from '../data/gearRules';
import { type Tent, TentEditDialog, removeTent } from './Tents';
import { useIsLeader } from './Dashboard';
import { Dialog } from '../components/m3';
import { boatName, useBoats } from './Boats';
import { go } from '../lib/useHash';
import { Editable, EditIcon } from '../components/ui';
import { useTripCtx } from '../lib/trip';
import { useMenuGear } from './Menu';
import { More, Section } from '../components/ui';
import { BAKED_GEAR, GEAR_SECTIONS as ALL_SECTIONS, gearShown } from '../data/template';
import { addDefault, bakedKey, isOwner, setDefault, useDefaults } from '../lib/defaults';
import { DefaultsTick, useBakedDelete } from '../components/DefaultScope';
import { TextField } from '../components/m3';
import { useTrip } from '../lib/store';
import { kitItems, profileStore, type Profile } from '../lib/profile';

type GearItem = { name: string; group: 'communal' | 'personal'; category: string; notes?: string; qty?: number; order?: number; fromMenu?: boolean; /** recommended number set by hand */ need?: number; /** why the app added it (v0.17.1) */ why?: string; /** taken off the list (kept so the app doesn't add it back) */ removed?: boolean };
type Status = 'have' | 'borrow' | 'lend';
type GS = { gearId: string; personId: string; status: Status; spare?: number; lenderId?: string; handed?: boolean; packed?: boolean };

const LABEL: Record<Status, string> = { have: '✓ Have it', borrow: 'Need to borrow', lend: 'Can lend' };

/** How a gear category is titled on screen (v0.109.1). */
const catTitle = (c: string) => (c === 'Camp Gear' ? 'Camp gear' : c);
const GEAR_ICONS: Record<string, string> = { 'Camp Gear': '⛺', 'Kitchen Gear': '🍽', 'Emergency Gear': '🩹', 'Packing Gear': '🛢', 'Dog Gear': '🐕', Children: '🧒' };

export default function Gear() {
  const { store, people, me, nameOf, meta, tripId } = useTripCtx();
  const pc = usePersonColor();
  const leader = useIsLeader();
  const [tentEdit, setTentEdit] = useState<Tent | null>(null);
  const [tentDel, setTentDel] = useState<Tent | null>(null);
  const rescuePfds = people.filter((p: any) => p.rescuePfd).map((p) => p.name);
  // Boats live in the same tab row (v0.70.1); coming back from Boats opens the tab that was tapped.
  const [view, setViewState] = useState<'list' | 'mine' | 'grid' | 'borrow'>(() => {
    const v = sessionStorage.getItem('srtp:gearView'); sessionStorage.removeItem('srtp:gearView');
    return v === 'mine' || v === 'borrow' ? v : 'list';
  });
  const setView = setViewState;
  // Remove buttons, "add item" boxes and removed-item lines only show while editing the lists.
  const [editing, setEditing] = useState(false);
  const countLabel = (n: number) => <span className="muted">{n} item{n === 1 ? '' : 's'}</span>;
  const kids = store.list<{ name: string; guardian?: string }>('child');
  const dogs = store.list<{ name: string; owner?: string }>('dog');
  const groupSize = people.length + kids.length;
  // v0.194: the drive-home bag belongs with Personal items (trips made before then have it under At the site).
  const allGear = store.list<GearItem>('gear').map((g) => (g.group === 'personal' && g.name === 'Drive-home bag' && g.category === 'At the site' ? { ...g, category: 'Personal items' } : g));
  const gear = allGear.filter((g) => gearShown(g, meta as { children?: string; dogs?: string; paddling?: string }, kids.length, dogs.length)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const statuses = store.list<GS>('gearStatus');
  const menuGear = useMenuGear();
  // Menu gear (note 85): add what the recipes need to Kitchen Gear, keep the counts in step with the group size,
  // and take an item away again when no recipe needs it and nobody has ticked it.
  useEffect(() => {
    const all = store.list<GearItem>('gear');
    const sameName = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();
    for (const [name, m] of menuGear.gear) {
      const hit = all.find((g) => sameName(g.name, name));
      const notes = `For ${m.uses.join(', ')}`;
      if (!hit) store.add('gear', { name, group: 'communal', category: 'Kitchen Gear', qty: m.qty, notes, fromMenu: true, order: 900 });
      else if (hit.fromMenu && (hit.qty !== m.qty || hit.notes !== notes)) store.patch('gear', hit.id, { qty: m.qty, notes });
    }
    for (const g of all) {
      if (!g.fromMenu || [...menuGear.gear.keys()].some((n) => sameName(n, g.name))) continue;
      if (!statuses.some((s) => s.gearId === g.id)) store.remove('gear', g.id);
    }
  }, [menuGear]); // eslint-disable-line react-hooks/exhaustive-deps
  // v0.110: trips made before the barrels moved to each paddler's list get them added once.
  useEffect(() => {
    if (!allGear.length) return;
    for (const name of ['60 L barrel', '30 L barrel']) {
      const re = new RegExp('^' + name.replace(' L', ' ?L'), 'i');
      if (!allGear.some((g) => g.group === 'personal' && re.test(g.name))) store.add('gear', { name, group: 'personal', category: 'Packing', order: 950 });
    }
  }, [allGear.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const of = (gearId: string) => statuses.filter((s) => s.gearId === gearId);
  const mine = (gearId: string) => statuses.find((s) => s.gearId === gearId && s.personId === me);
  const setStatus = (gearId: string, personId: string, status: Status | null, extra: Partial<GS> = {}) => {
    const id = `${gearId}:${personId}`;
    const cur = store.get<GS>('gearStatus', id);
    if (!status || (cur?.status === status && !Object.keys(extra).length)) store.remove('gearStatus', id);
    else store.put('gearStatus', id, { ...(cur || {}), gearId, personId, status, fromProfile: false, ...extra });
  };

  const renderItems = (items: (GearItem & { id: string })[], group: 'communal' | 'personal') => (
    <>
                {view === 'mine' ? (
        <ul className="gearlist">
          {items.map((g) => {
            const s = mine(g.id);
            const others = of(g.id).filter((x) => x.personId !== me && x.status !== 'borrow');
            return (
              <li key={g.id} className={s ? 's-' + s.status : ''}>
                <div className="gname">
                  <strong>{g.name}{(g.qty ?? 1) > 1 ? ` ×${g.qty}` : ''}</strong>{whyOf(g) && <span className="tag auto">{whyOf(g)!.tag}</span>}
                  {canEdit && <button className="rmgear editgear" title={`Edit ${g.name}`} aria-label={`Edit ${g.name}`} onClick={() => setGearEdit(g)}><EditIcon /></button>}
          <button className="rmgear" title={`Take ${g.name} off the list`} aria-label={`Remove ${g.name}`} onClick={() => removeItem(g)}>✕</button>
                  {[whyOf(g)?.note, g.notes !== whyOf(g)?.note && g.notes].filter(Boolean).map((n) => <div key={n as string} className="muted small">{n}</div>)}
                  {g.name === 'PFD' && rescuePfds.length > 0 && <div className="muted small">Rescue PFDs: {rescuePfds.join(', ')}</div>}
                  {group === 'communal' && others.length > 0 && <div className="muted small">Also: {others.map((o) => nameOf(o.personId) + (o.status === 'lend' ? ' (spare)' : '')).join(', ')}</div>}
                  {s?.status === 'borrow' && <div className="small">{s.lenderId ? `Borrowing from ${nameOf(s.lenderId)}` : 'Waiting for a lender'}</div>}
                </div>
                <div className="seg3">
                  {(['have', 'borrow', 'lend'] as Status[]).map((st) => (
                    <button key={st} className={s?.status === st ? 'on ' + st : ''} onClick={() => setStatus(g.id, me, st)}>{LABEL[st]}</button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="gridwrap">
          <table className="tbl grid">
            <thead>
              <tr>
                <th>Item</th>
                {people.map((p) => <th key={p.id} className="rot"><span>{p.name}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {items.map((g) => {
                const ss = of(g.id);
                const covered = ss.some((s) => s.status === 'have' || s.status === 'lend');
                return (
                  <tr key={g.id}>
                    <td>
                      <Editable value={g.name} onSave={(name) => store.patch('gear', g.id, { name })} />
                      {(g.qty ?? 1) > 1 && <span className="muted"> ×{g.qty}</span>}{g.fromMenu && <span className="tag">from the menu</span>}
                      {group === 'communal' && !covered && <span className="tag warn">nobody yet</span>}
                      {g.name === 'PFD' && rescuePfds.length > 0 && <div className="muted small">Rescue: {rescuePfds.join(', ')}</div>}
                    </td>
                    {people.map((p) => {
                      const s = ss.find((x) => x.personId === p.id);
                      const next: Record<string, Status | null> = { none: 'have', have: 'borrow', borrow: 'lend', lend: null };
                      return (
                        <td key={p.id} className={'cell ' + (s?.status || '')}>
                          <button title={`${p.name}: ${s ? LABEL[s.status] : 'not set'} (tap to change)`} onClick={() => setStatus(g.id, p.id, next[s?.status || 'none'])}>
                            {s?.status === 'have' ? '✓' : s?.status === 'borrow' ? '?' : s?.status === 'lend' ? '+' : ''}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Tap a cell to cycle: {'✓'} have {'→'} ? needs to borrow {'→'} + can lend a spare {'→'} blank.</p>
        </div>
      )}
    </>
  );
  const dogsComing = meta.dogs === 'yes' || dogs.length > 0;
  const HIDDEN_CATS = ['Boats', 'Children', 'Dogs'];
  const removedIn = (group: string, cats: string[]) => allGear.filter((g) => g.removed && g.group === group && cats.includes(g.category));
  const sections = GEAR_SECTIONS.filter((c) => (c !== 'Dog Gear' || dogsComing) && c !== 'Packing Gear').concat([...new Set(gear.filter((g) => g.group === 'communal' && !HIDDEN_CATS.includes(g.category)).map((g) => g.category))].filter((c) => !GEAR_SECTIONS.includes(c)));
  const personalCats = PERSONAL_CATEGORIES.concat([...new Set(gear.filter((g) => g.group === 'personal' && !HIDDEN_CATS.includes(g.category)).map((g) => g.category))].filter((c) => !PERSONAL_CATEGORIES.includes(c)));
  useEffect(() => { migrateGear(store); migrateGear17(store as any); }, [store]);

  // ---- v0.17 tables (notes 114, 115, 117, 118, 119), one layout for all of them (v0.17.1, notes 122 and 123) ----
  const holders = (gearId: string) => of(gearId).filter((s) => s.status === 'have' || s.status === 'lend');
  const recommended = (g: GearItem) => recommendedQty(g, groupSize);
  const ruled = (g: GearItem) => g.need == null && !g.fromMenu && !!ruleFor(g.name);
  const toggle = (gearId: string, pid: string, on: boolean) => setStatus(gearId, pid, on ? 'have' : null);
  type Col = { id: string; name: string; kid?: boolean; dog?: boolean };
  const cols: Col[] = people.map((p) => ({ id: p.id, name: p.name.split(' ')[0] }));
  const kidCols: Col[] = kids.map((k) => ({ id: k.id, name: k.name.split(' ')[0], kid: true }));
  const dogCols: Col[] = dogs.length ? dogs.map((d) => ({ id: d.id, name: d.name, dog: true })) : [{ id: 'dog', name: 'Dog', dog: true }];
  /** Why the app put an item on the list (note 124). Items people add themselves have none. */
  const whyOf = (g: GearItem): { tag: string; note?: string } | undefined => {
    if (g.fromMenu) return { tag: 'from the menu', note: g.notes };
    if (g.why) return { tag: g.why.split(':')[0], note: g.why.split(':').slice(1).join(':').trim() || undefined };
    if (/^Epi-Pen for /.test(g.name)) return { tag: 'from a profile', note: 'A paddler on this trip carries an epi-pen.' };
    if (g.category === 'Dogs' || g.category === 'Dog Gear') return { tag: 'dog coming', note: dogs.length ? `Added because ${dogs.map((d) => d.name).join(' and ')} ${dogs.length > 1 ? 'are' : 'is'} coming` : 'Added because a dog is coming' };
    if (g.category === 'Children') return { tag: 'children coming', note: `Added because ${kids.length ? kids.map((k) => k.name.split(' ')[0]).join(' and ') : 'children'} ${kids.length === 1 ? 'is' : 'are'} coming` };
    if (ruled(g)) return { tag: 'group size', note: `Number worked out for ${groupSize} ${groupSize === 1 ? 'person' : 'people'}` };
    return undefined;
  };
  // v0.104: leaders (and the app owner) can reword any item, including the ones the app starts with.
  useDefaults();
  const [gearEdit, setGearEdit] = useState<(GearItem & { id: string }) | null>(null);
  const baked = useBakedDelete();
  const canEdit = leader || isOwner();
  const removeItem = (g: GearItem & { id: string }) => {
    const key = bakedKey('gear', BAKED_GEAR(), g.name);
    baked.request({ name: g.name, baked: !!key, trip: () => store.patch('gear', g.id, { removed: true }), all: () => key && setDefault('gear', key, { removed: true }) });
  };
  /** Item cell, the same in every table: name, why it was added, notes, and a remove button. */
  // Drag to reorder while editing (v0.105). Works with a mouse or a finger: hold the ⠿ handle and move.
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null);
  const startDrag = (e: React.PointerEvent, id: string, ids: string[]) => {
    e.preventDefault();
    let over: string | null = id;
    setDrag({ id, over });
    const move = (ev: PointerEvent) => {
      const row = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-gid]') as HTMLElement | null;
      const gid = row?.dataset.gid || null;
      if (gid && ids.includes(gid) && gid !== over) { over = gid; setDrag({ id, over }); }
      // Scroll the page when the finger or mouse nears the top or bottom edge.
      if (ev.clientY < 90) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!over || over === id) return;
      const next = ids.filter((x) => x !== id);
      next.splice(next.indexOf(over) + (ids.indexOf(over) > ids.indexOf(id) ? 1 : 0), 0, id);
      next.forEach((gid, i) => store.patch('gear', gid, { order: i }));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const rowProps = (id: string) => ({ 'data-gid': id, className: drag?.id === id ? 'dragging' : drag?.over === id ? 'drop-over' : undefined });
  const itemCell = (g: GearItem & { id: string }, ids: string[] = []) => <td className="itemcell">{itemBody(g, ids)}</td>;
  const itemBody = (g: GearItem & { id: string }, ids: string[] = []) => {
    const w = whyOf(g);
    const notes = [w?.note, g.notes && g.notes !== w?.note ? g.notes : ''].filter(Boolean);
    return (
      <>
        <div className="itemtop">
          {ids.length > 1 && <button className="draghandle" aria-label={`Drag to move ${g.name}`} title="Drag to reorder" onPointerDown={(e) => startDrag(e, g.id, ids)}>⠿</button>}
          <span className="gitem">{g.name}</span>
          {w && <span className="tag auto" title="The app added this">{w.tag}</span>}
          {canEdit && <button className="rmgear editgear" title={`Edit ${g.name}`} aria-label={`Edit ${g.name}`} onClick={() => setGearEdit(g)}><EditIcon /></button>}
          <button className="rmgear" title={`Take ${g.name} off the list`} aria-label={`Remove ${g.name}`} onClick={() => removeItem(g)}>✕</button>
        </div>
        {notes.map((n) => <div key={n} className="muted small">{n}</div>)}
        {g.name === 'PFD' && rescuePfds.length > 0 && <div className="muted small">Rescue PFDs: {rescuePfds.join(', ')}</div>}
      </>
    );
  };
  /** The table frame: Item, Recommended, then one equal column per person (or dog). */
  const frame = (c: Col[], body: ReactNode) => (
    <div className="tblwrap">
      <table className="tbl geartable" style={{ minWidth: `calc(15rem + 7.5rem + ${c.length} * 3.25rem)` }}>
        <colgroup><col /><col className="reccol" />{c.map((x) => <col key={x.id} className="pcol" />)}</colgroup>
        <thead><tr><th>Item</th><th className="recnum">Recommended</th>{c.map((x) => <th key={x.id} className={'rot' + (x.id === me ? ' mecol' : '')}><span>{x.name}{x.kid ? ' (child)' : ''}</span></th>)}</tr></thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
  const tickCell = (gid: string, c: Col, label: string, opts: { show?: boolean; full?: boolean } = {}) => {
    const on = holders(gid).some((x) => x.personId === c.id);
    const borrow = of(gid).some((x) => x.personId === c.id && x.status === 'borrow');
    return (
      <td key={c.id} className={'cell' + (c.id === me ? ' mecol' : '') + (borrow ? ' borrow' : '')}>
        {opts.show !== false && <input type="checkbox" aria-label={`${c.name}: ${label}`} checked={on} disabled={!on && !!opts.full} onChange={(e) => toggle(gid, c.id, e.target.checked)} />}
        {borrow && <span title="Needs to borrow">?</span>}
      </td>
    );
  };
  /**
   * A shared list (v0.176, remade): one compact row per item. Your own "Can bring" box on the left, the
   * item, and in line after it the names of everyone bringing one. No recommended numbers or caps.
   */
  const bringRow = (key: string, gid: string, body: ReactNode, label: string, canTick: boolean, extra: Record<string, unknown> = {}) => {
    const h = holders(gid).filter((x) => people.some((p) => p.id === x.personId));
    const mine = !!me && h.some((x) => x.personId === me);
    const names = h.map((x) => nameOf(x.personId).split(' ')[0]);
    return (
      <li key={key} {...extra} className={['gg-row', h.length ? 'covered' : '', (extra.className as string) || ''].filter(Boolean).join(' ')}>
        <span className="gg-ckcell">
          {canTick && me ? <input type="checkbox" className="gg-ck" aria-label={`I can bring ${label}`} checked={mine} onChange={(e) => toggle(gid, me, e.target.checked)} /> : <span className="gg-ck-none" aria-hidden="true" />}
        </span>
        {/* v0.194: who's bringing it has a column of its own. */}
        <div className="gg-item">
          {body}
        </div>
        <span className="gg-who" title={names.length ? `Bringing: ${names.join(', ')}` : undefined}>{h.map((x) => <span key={x.personId} className="gg-name pc" style={pc(x.personId)}>{nameOf(x.personId).split(' ')[0]}</span>)}</span>
      </li>
    );
  };
  const sharedTable = (cat: string, items: (GearItem & { id: string })[]) => {
    const tents = cat === 'Camp Gear' ? store.list<Tent>('tent') : [];
    return (
      <div className="gg">
        <div className="gg-headrow" aria-hidden="true"><span className="gg-ckcell">Can bring</span><span>Item</span><span>Bringing</span></div>
        <ul className="gg-list">
          {tents.map((t) => {
            const gid = `tent:${t.id}`;
            const crew = [t.ownerId, ...t.occupants];
            const label = t.name || `${nameOf(t.ownerId)}'s tent`;
            return bringRow(gid, gid, <>
              <div className="itemtop">
                <span className="gitem">⛺ {label}</span><span className="tag auto">from Tents</span>
                {leader && (
                  <span className="tentrow-acts">
                    <button type="button" className="icon-btn sm" aria-label={`Edit ${label}`} title="Edit" onClick={() => setTentEdit(t)}><EditIcon /></button>
                    <button type="button" className="icon-btn sm" aria-label={`Remove ${label}`} title="Remove" onClick={() => setTentDel(t)}>✕</button>
                  </span>
                )}
              </div>
              <div className="muted small">Sleeps {t.capacity}. Someone sleeping in it ticks it.</div>
            </>, label, !!me && crew.includes(me));
          })}
          {items.map((g) => bringRow(g.id, g.id, itemBody(g, items.map((x) => x.id)), g.name, true, rowProps(g.id)))}
        </ul>
      </div>
    );
  };
  /** One each: every paddler (child, or dog) ticks that they have their own. */
  const eachTable = (groups: { label?: string; items: (GearItem & { id: string })[] }[], c: Col[], each: string) => frame(c, groups.filter((x) => x.items.length).map((grp) => [
    grp.label ? <tr key={'h' + grp.label} className="subhead"><th>{grp.label}</th><th />{c.map((x) => <th key={x.id} className="subcol" title={x.name}>{x.name}</th>)}</tr> : null,
    ...grp.items.map((g) => (
      <tr key={g.id} {...rowProps(g.id)}>
        {itemCell(g, grp.items.map((x) => x.id))}
        <td className="recnum"><span className="recfixed">{each}</span></td>
        {c.map((x) => tickCell(g.id, x, g.name))}
      </tr>
    )),
  ]));
  /**
   * The personal gear list (v0.116): one row per item with your own three ticks (Have it, Need to
   * borrow, Can lend) and who in the crew has one. When you need to borrow something, the people
   * offering to lend it show in their own column.
   */
  const myGearTable = (cats: string[]) => {
    const groups = cats.map((cat) => ({ cat, items: gear.filter((g) => g.group === 'personal' && g.category === cat) })).filter((x) => x.items.length);
    const first = (id: string) => nameOf(id).split(' ')[0];
    const crewIds = new Set(people.map((p) => p.id));
    const mineOf = (gid: string) => (me ? of(gid).find((x) => x.personId === me)?.status : undefined);
    // v0.178: SRO-style list, like Group gear: the item, a three-way switch (Have it, Need to borrow,
    // Can lend) and, in line, who else has one and who can lend it to you.
    const opts: [Status, string][] = [['have', 'Have it'], ['borrow', 'Need to borrow'], ['lend', 'Can lend']];
    const pick = (gid: string, st: Status | undefined, v: Status) => {
      if (!me) return;
      if (st === v) setStatus(gid, me, v === 'lend' ? 'have' : null);
      else setStatus(gid, me, v);
    };
    return (
      <div className="mg">
        {groups.map((grp) => (
          <div key={grp.cat} className="mg-group">
            {groups.length > 1 && <h3 className="mg-cat">{grp.cat}<span className="mg-cat-n">{grp.items.length}</span></h3>}
            <ul className="gg-list mg-list">
              {grp.items.map((g) => {
                // v0.194: Personal items (toothbrush and the like) are everyone's own: no Have it / borrow / lend.
                const plain = grp.cat === 'Personal items';
                const st = plain ? undefined : mineOf(g.id);
                const have = holders(g.id).map((x) => x.personId).filter((id) => crewIds.has(id) && id !== me);
                const lenders = of(g.id).filter((x) => x.status === 'lend' && x.personId !== me && crewIds.has(x.personId)).map((x) => x.personId);
                const rp = rowProps(g.id);
                return (
                  <li key={g.id} {...rp} className={['mg-row', st === 'have' || st === 'lend' ? 'covered' : st === 'borrow' ? 'borrow' : '', rp.className || ''].filter(Boolean).join(' ')}>
                    <div className="mg-item">
                      {itemBody(g, grp.items.map((x) => x.id))}
                      {!plain && (have.length > 0 || (st === 'borrow')) && (
                        <div className="mg-people">
                          {have.length > 0 && <span className="mg-lbl">Also has one</span>}
                          {have.map((id) => <span key={id} className="gg-name pc" style={pc(id)}>{first(id)}</span>)}
                          {st === 'borrow' && <>
                            <span className="mg-lbl mg-lend">Can lend to you</span>
                            {lenders.length ? lenders.map((id) => <span key={id} className="gg-name mg-lender pc" style={pc(id)}>{first(id)}</span>) : <span className="mg-none">No offers yet</span>}
                          </>}
                        </div>
                      )}
                    </div>
                    {!plain && <div className="mg-seg" role="group" aria-label={`${g.name}: your answer`}>
                      {opts.map(([v, l]) => {
                        const on = v === 'have' ? st === 'have' || st === 'lend' : st === v;
                        return <button key={v} type="button" aria-pressed={on} className={(on ? 'on ' : '') + 'mg-' + v} onClick={() => pick(g.id, st, v)}>{l}</button>;
                      })}
                    </div>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    );
  };
  const personalTable = (cats: string[]) => eachTable(cats.map((cat) => ({ label: cats.length > 1 ? cat : undefined, items: gear.filter((g) => g.group === 'personal' && g.category === cat) })), [...cols, ...kidCols], '1 each');
  /** Dog Gear (note 119): named for the dog when there's one, a column per dog. */
  const dogGear = () => {
    const items = gear.filter((g) => g.group === 'communal' && (g.category === 'Dog Gear' || g.category === 'Dogs'));
    return (
      <Section collapsible thread={['gear:dogs', 'Gear · Dog gear']} icon="🐕" title={dogs.length === 1 ? `${dogs[0].name}'s gear` : 'Dog gear'} summary={countLabel(items.length)}>
        {eachTable([{ items }], dogCols, dogs.length > 1 ? '1 per dog' : '1')}
        <p className="muted small">{dogs.length ? `The owner ticks each dog's gear: ${dogs.map((d) => `${d.name} (${nameOf(d.owner) || 'owner not set'})`).join(', ')}.` : 'The dog owner ticks this off.'}</p>
        <AddGear group="communal" category="Dog Gear" count={gear.length} />
        <RemovedLine items={allGear.filter((g) => g.removed && (g.category === 'Dog Gear' || g.category === 'Dogs'))} />
      </Section>
    );
  };
  /** Children's gear: added when children are coming (Plan a Trip), ticked by the adult responsible. */
  const kidGear = () => {
    const items = gear.filter((g) => g.category === 'Children');
    if (!kids.length && (meta as { children?: string }).children !== 'yes') return null;
    return (
      <Section collapsible thread={['gear:children', "Gear · Children's gear"]} icon="🧒" title="Children's gear" summary={countLabel(items.length)}>
        {eachTable([{ items }], kidCols.length ? kidCols : [{ id: 'child', name: 'Child', kid: true }], '1 each')}
        <AddGear group="communal" category="Children" count={gear.length} />
        <RemovedLine items={allGear.filter((g) => g.removed && g.category === 'Children')} />
      </Section>
    );
  };
  const borrowReqs = statuses.filter((s) => s.status === 'borrow');
  const unmatched = borrowReqs.filter((b) => !b.lenderId).length;

  return (
    <div className={'stack gearpage' + (editing ? ' gear-editing' : '')}>
      <TentEditDialog t={tentEdit} onClose={() => setTentEdit(null)} />
      {baked.el}
      {gearEdit && <GearEdit g={gearEdit} onClose={() => setGearEdit(null)} />}
      <Dialog open={!!tentDel} onClose={() => setTentDel(null)} title="Remove this tent?" actionLabel="Remove" action={() => { if (tentDel) removeTent(store, tentDel); setTentDel(null); }}>
        <p>{tentDel ? (tentDel.name || `${nameOf(tentDel.ownerId)}'s tent`) : ''} comes off the Tents page and the gear list. Anyone sleeping in it will need a new spot.</p>
      </Dialog>
      <ScrollTabs className="sectabs" role="tablist" aria-label="Gear sections">
        <button role="tab" aria-selected={false} onClick={() => go(`trip/${tripId}/boats`)}>Boats</button>
        <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>Group gear</button>
        <button role="tab" aria-selected={view === 'mine'} className={view === 'mine' ? 'active' : ''} onClick={() => setView('mine')}>Personal gear</button>
        <button role="tab" aria-selected={view === 'borrow'} className={view === 'borrow' ? 'active' : ''} onClick={() => setView('borrow')}>Borrow / lend {unmatched > 0 && <span className="badge">{unmatched}</span>}</button>
      </ScrollTabs>

      {view === 'mine' && !me && <section className="card"><p>Pick your name at the top (“I am…”) to tick off your gear.</p></section>}

      {view === 'list' && (
        <div className="stack">
          <div className="row spread nowrap gearhead">
            <h2 className="grouphead">Group gear</h2>
            <button className={'small' + (editing ? ' primary' : '')} onClick={() => setEditing(!editing)}>{editing ? '✓ Done editing' : '✏ Edit lists'}</button>
          </div>
          <p className="lead">Tick Can bring for anything you're bringing. Everyone bringing an item is listed beside it.</p>
          {sections.filter((c) => c !== 'Dog Gear').map((cat) => (<Fragment key={cat}>
            <Section collapsible thread={[`gear:${cat}`, `Gear · ${cat}`]} icon={GEAR_ICONS[cat] || '📦'} title={catTitle(cat)} summary={countLabel(gear.filter((g) => g.group === 'communal' && g.category === cat).length)}>
              {cat === 'Emergency Gear' && <p className="muted small">Bring more than one first aid kit on a group trip.</p>}
              {cat === 'Packing Gear' && <p className="muted small">Barrels and big dry bags for packing the group's gear and food, worked out from the group size. Add anything else you pack with.</p>}
              {sharedTable(cat, gear.filter((g) => g.group === 'communal' && g.category === cat))}
              <AddGear group="communal" category={cat} count={gear.length} />
              <RemovedLine items={removedIn('communal', [cat])} />
            </Section>
          </Fragment>))}
          <RepairKits />
          {dogsComing && dogGear()}
          {kidGear()}
        </div>
      )}

      {view === 'mine' && me && (
      <div className="stack">
        <div className="row spread nowrap gearhead">
          <p className="muted small">Mark what you have, what you need to borrow and what you can lend.</p>
          {/* v0.109: leaders can edit these lists here too, including Everyone brings their own. */}
          {canEdit && <button className={'small' + (editing ? ' primary' : '')} onClick={() => setEditing(!editing)}>{editing ? '✓ Done editing' : '✏ Edit lists'}</button>}
        </div>
        {/* v0.119: group lists like Emergency gear live on Group gear only; this tab is your personal gear. */}
      </div>
      )}

      {/* v0.116: one personal gear list (the old Suggested camp gear and Personal gear list together):
          your own Have it / Need to borrow / Can lend ticks, and who has each item. */}
      {view === 'mine' && me && (
        <div className="stack">
          {/* v0.137: the trip's suggested list, then your own list picked from your gear shed. */}
          <Section collapsible defaultOpen thread={['gear:personal', 'Gear · Personal gear']} icon="🎒" title="Suggested gear" summary={countLabel(gear.filter((g) => g.group === 'personal').length)}>
            <p className="muted small">Everyone brings their own. Tick what you have, what you need to borrow and what you can lend.</p>
            {myGearTable(personalCats)}
            <AddGear group="personal" category="Personal items" count={gear.length} />
            <RemovedLine items={removedIn('personal', personalCats)} />
          </Section>
          <PersonalPackList />
        </div>
      )}

      {view === 'borrow' && (() => {
        // v0.179: grouped by item. Each item once, with who needs one (and who they're borrowing from)
        // and everyone who can lend one. Items with spares but no one asking follow, under Spares on offer.
        const first = (id: string) => nameOf(id).split(' ')[0];
        const ids = [...new Set(statuses.filter((s) => s.status === 'borrow' || s.status === 'lend').map((s) => s.gearId))]
          .filter((id) => gear.some((g) => g.id === id))
          .sort((a, b) => (gear.find((g) => g.id === a)?.name || '').localeCompare(gear.find((g) => g.id === b)?.name || ''));
        const needs = ids.filter((id) => borrowReqs.some((b) => b.gearId === id));
        const spares = ids.filter((id) => !borrowReqs.some((b) => b.gearId === id));
        const row = (gid: string) => {
          const g = gear.find((x) => x.id === gid)!;
          const reqs = borrowReqs.filter((b) => b.gearId === gid);
          const lenders = statuses.filter((s) => s.gearId === gid && s.status === 'lend').map((s) => s.personId);
          return (
            <li key={gid} className={'brl-item' + (reqs.length && reqs.every((r) => r.lenderId) ? ' covered' : '')}>
              <div className="brl-name">{g.name}</div>
              {/* v0.194: Needs one and Can lend are columns of their own. */}
              <div className="brl-line brl-col-need">
                  <span className="mg-lbl">Needs one</span>
                  {!reqs.length && <span className="mg-none">No one</span>}
                  <div className="brl-needs">
                    {reqs.map((b) => (
                      <div key={b.id} className={'brl-need' + (b.lenderId ? ' matched' : '')}>
                        <span className="gg-name mg-lender pc" style={pc(b.personId)}>{first(b.personId)}</span>
                        {b.lenderId ? <>
                          <span className="brl-from">borrowing from <strong>{first(b.lenderId)}</strong></span>
                          <label className="check small"><input type="checkbox" checked={!!b.handed} onChange={(e) => setStatus(b.gearId, b.personId, 'borrow', { handed: e.target.checked })} /> handed over</label>
                          <button type="button" className="text-btn small" onClick={() => setStatus(b.gearId, b.personId, 'borrow', { lenderId: undefined, handed: false })}>Undo</button>
                        </> : <>
                          {lenders.filter((l) => l !== b.personId).map((l) => <button key={l} type="button" className="outlined small" onClick={() => setStatus(b.gearId, b.personId, 'borrow', { lenderId: l })}>Borrow from {first(l)}</button>)}
                          {me && me !== b.personId && !lenders.includes(me) && <button type="button" className="filled small" onClick={() => { setStatus(b.gearId, me, 'lend'); setStatus(b.gearId, b.personId, 'borrow', { lenderId: me }); }}>I can lend it</button>}
                          {!lenders.filter((l) => l !== b.personId).length && <span className="mg-none">No offers yet</span>}
                        </>}
                      </div>
                    ))}
                  </div>
              </div>
              <div className="brl-line brl-col-lend">
                <span className="mg-lbl">Can lend</span>
                {lenders.length ? lenders.map((l) => {
                  const to = borrowReqs.filter((b) => b.gearId === gid && b.lenderId === l).map((b) => first(b.personId));
                  return <span key={l} className="gg-name pc" style={pc(l)} title={to.length ? `Lent to ${to.join(', ')}` : undefined}>{first(l)}{to.length ? ` → ${to.join(', ')}` : ''}</span>;
                }) : <span className="mg-none">No one yet</span>}
              </div>
            </li>
          );
        };
        return (
          <section className="card brl-card">
            <h2><span className="h-ic" aria-hidden="true">🤝</span>Borrow and lend</h2>
            <p className="muted">Each item once: who needs one, and everyone who said they can lend it. Pick who's lending, then tick it off when it's handed over.</p>
            {!ids.length && <p className="muted">Nothing to borrow or lend yet. Mark "Need to borrow" or "Can lend" on Personal gear.</p>}
            {ids.length > 0 && <div className="brl-headrow" aria-hidden="true"><span>Item</span><span>Needs one</span><span>Can lend</span></div>}
            {needs.length > 0 && <ul className="brl-list">{needs.map(row)}</ul>}
            {spares.length > 0 && <>
              <h3 className="brl-h">Spares on offer</h3>
              <ul className="brl-list">{spares.map(row)}</ul>
            </>}
          </section>
        );
      })()}
      {view === 'borrow' && <LibraryCard />}
    </div>
  );
}

/**
 * Repair kits (v0.105): a link for each crew member who has listed a repair kit on their profile.
 * The list itself opens in a pop-up. Nothing to tick here.
 */
function RepairKits() {
  const { people, store } = useTripCtx();
  const ps = useTrip(profileStore());
  const [open, setOpen] = useState<{ name: string; items: string[] } | null>(null);
  const kits = people.map((p) => {
    const pid = store.get<{ profileId?: string }>('person', p.id)?.profileId;
    const prof = pid ? ps.get<Profile>('profile', pid) : undefined;
    return { name: p.name, items: kitItems(prof) };
  }).filter((k) => k.items.length);
  return (
    <Section collapsible thread={['gear:repairkits', 'Gear · Repair kits']} icon="🔧" title="Repair kits" summary={<span className="muted">{kits.length ? `${kits.length} kit${kits.length === 1 ? '' : 's'}` : 'None yet'}</span>}>
      {kits.length ? (
        <ul className="kitlinks">
          {kits.map((k) => <li key={k.name}><button className="linkish" onClick={() => setOpen(k)}>{k.name.split(' ')[0]}'s repair kit</button><span className="muted small"> {k.items.length} item{k.items.length === 1 ? '' : 's'}</span></li>)}
        </ul>
      ) : <p className="muted small">Nobody on this trip has listed a repair kit yet. Add yours on your profile, under My repair kit.</p>}
      <Dialog open={!!open} onClose={() => setOpen(null)} title={open ? `${open.name.split(' ')[0]}'s repair kit` : ''}>
        {open && <ul className="kitlist">{open.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
      </Dialog>
    </Section>
  );
}

/** Edit one gear item (v0.104): wording, notes and section; the owner can change the app's default too. */
function GearEdit({ g, onClose }: { g: GearItem & { id: string }; onClose: () => void }) {
  const { store } = useTripCtx();
  const key = bakedKey('gear', BAKED_GEAR(), g.name);
  const [name, setName] = useState(g.name);
  const [notes, setNotes] = useState(g.notes || '');
  const [category, setCategory] = useState(g.category);
  const [both, setBoth] = useState(false);
  const cats = g.group === 'personal' ? PERSONAL_CATEGORIES : [...ALL_SECTIONS, ...(ALL_SECTIONS.includes(g.category) ? [] : [g.category])];
  const save = () => {
    if (!name.trim()) return;
    store.patch('gear', g.id, { name: name.trim(), notes: notes.trim() || undefined, category });
    if (both && key) setDefault('gear', key, { text: name.trim(), notes: notes.trim() || undefined, category, group: g.group });
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Edit gear item" footer={<>
      <button className="text-btn" onClick={onClose}>Cancel</button>
      <button className="filled" onClick={save} disabled={!name.trim()}>Save</button>
    </>}>
      <div className="info-form">
        <label className="field"><span className="field-label">Item</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <TextField label="Notes" value={notes} onSave={setNotes} />
        <label className="field"><span className="field-label">Section</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </label>
        <DefaultsTick show={!!key} checked={both} onChange={setBoth} />
      </div>
    </Dialog>
  );
}

function AddGear({ group, category, count }: { group: 'communal' | 'personal'; category: string; count: number }) {
  const { store } = useTripCtx();
  const [name, setName] = useState('');
  const [both, setBoth] = useState(false);
  const add = () => {
    if (!name.trim()) return;
    if (both) addDefault('gear', { text: name.trim(), group, category });
    const gone = store.list<GearItem>('gear').find((g) => g.removed && g.category === category && g.name.toLowerCase() === name.trim().toLowerCase());
    if (gone) store.patch('gear', gone.id, { removed: false });
    else store.add('gear', { name: name.trim(), group, category, order: count });
    setName('');
  };
  // v0.109: the box only appears once "+ Add" is pressed.
  const [open, setOpen] = useState(false);
  if (!open) return <div className="row addrow closed"><button className="text-btn small" onClick={() => setOpen(true)}>+ Add to {category}</button></div>;
  return (
    <div className="row addrow">
      <input autoFocus placeholder={`Add to ${category}`} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button className="small" onClick={add} disabled={!name.trim()}>Add</button>
      <button className="text-btn small" onClick={() => { setName(''); setOpen(false); }}>Close</button>
      {name.trim() && <DefaultsTick show checked={both} onChange={setBoth} adding />}
    </div>
  );
}

/** "2 items taken off · Put back": removed items stay saved so the app doesn't add them again. */
function RemovedLine({ items }: { items: (GearItem & { id: string })[] }) {
  const { store } = useTripCtx();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="removedline small muted">
      {items.length} item{items.length === 1 ? '' : 's'} taken off this list. <button className="linkish small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      {open && <ul>{items.map((g) => <li key={g.id}>{g.name} <button className="linkish small" onClick={() => store.patch('gear', g.id, { removed: false })}>Put back</button></li>)}</ul>}
    </div>
  );
}

/** The gear under each boat going on the trip (v0.16), from the boat plan. Who brings it: the boat's owner. */
export const BOAT_KIT: { id: string; label: string; qty?: (paddlers: number) => number; note?: string }[] = [
  { id: 'painters', label: 'Painters', qty: () => 2 },
  { id: 'flotation', label: 'Flotation', qty: () => 2 },
  { id: 'sparepaddle', label: 'Spare paddle', qty: () => 1 },
  { id: 'bailer', label: 'Bailer & sponge' },
  { id: 'skirt', label: 'Skirt', note: 'if required' },
  { id: 'pinkit', label: 'Pin kit' },
  { id: 'throwbag', label: 'Throw bag' },
  { id: 'radio', label: 'Two-way radio', qty: (n) => Math.max(1, n), note: '1 per paddler in the boat' },
];

function BoatsSection() {
  const { store, nameOf, me } = useTripCtx();
  const { plan } = useBoats();
  const person = (id: string) => store.get<{ pinKitOnPerson?: boolean }>('person', id) || {};
  // v0.17.1 (note 124): the boat kit can lose items and gain new ones, for every boat on the trip.
  const kitCfg = store.get<{ hidden?: string[]; extra?: { id: string; label: string }[] }>('itin', 'boatkit') || {};
  const hidden = kitCfg.hidden || [];
  const kit = [...BOAT_KIT.filter((k) => !hidden.includes(k.id)), ...(kitCfg.extra || []).filter((k) => !hidden.includes(k.id))];
  const saveKit = (x: typeof kitCfg) => store.put('itin', 'boatkit', { ...kitCfg, ...x });
  const [newItem, setNewItem] = useState('');
  const addKit = () => { const label = newItem.trim(); if (!label) return; saveKit({ extra: [...(kitCfg.extra || []), { id: 'x' + Date.now().toString(36), label }] }); setNewItem(''); };
  const goneKit = [...BOAT_KIT, ...(kitCfg.extra || [])].filter((k) => hidden.includes(k.id));
  return (
    <Section collapsible thread={['gear:boats', 'Gear · Boats']} icon="🛶" title="Boats" summary={<span className="muted">{plan.boats.length} boat{plan.boats.length === 1 ? '' : 's'}, kit for each</span>}>
      {!plan.boats.length && <p className="muted small">No boats yet. Paddlers say which boat they're bringing on Trip details › Boats.</p>}
      {plan.boats.map((b) => {
        const crew = Object.values(b.seats).filter(Boolean) as string[];
        const pinOn = crew.filter((id) => person(id).pinKitOnPerson);
        return (
          <details key={b.key} className="boatkit">
            <summary><strong>{boatName(nameOf, b)}</strong> <span className="muted small">{crew.length ? crew.map(nameOf).join(' and ') : 'no one seated yet'} · {kit.filter((k) => (k.id === 'pinkit' && pinOn.length > 0) || store.get<{ done: boolean }>('boatGear', `${b.ownerId}:${k.id}`)?.done).length} of {kit.length} packed</span></summary>
            <ul className="checklist">
              {kit.map((k: { id: string; label: string; qty?: (n: number) => number; note?: string }) => {
                const id = `${b.key}:${k.id}`;
                const auto = k.id === 'pinkit' && pinOn.length > 0;
                const done = auto || !!store.get<{ done: boolean }>('boatGear', id)?.done;
                const q = k.qty?.(crew.length);
                return (
                  <li key={k.id} className={done ? 'done' : ''}>
                    <label className="check"><input type="checkbox" disabled={auto || (!!me && me !== b.ownerId && !crew.includes(me))} checked={done} onChange={(e) => store.put('boatGear', id, { done: e.target.checked, by: me })} /> {k.label}{q ? ` x${q}` : ''}{k.note ? <span className="muted small"> ({k.note})</span> : null}</label>
                    {auto && <span className="muted small"> carried on {pinOn.map(nameOf).join(', ')} (profile)</span>}
                    <button className="rmgear" title={`Take ${k.label} off every boat's kit`} aria-label={`Remove ${k.label}`} onClick={() => saveKit({ hidden: [...hidden, k.id] })}>✕</button>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
      {plan.boats.length > 0 && (
        <div className="row addrow">
          <input placeholder="Add to every boat's kit" value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addKit()} />
          <button className="small" onClick={addKit} disabled={!newItem.trim()}>Add</button>
        </div>
      )}
      {goneKit.length > 0 && <div className="removedline small muted">Taken off the boat kit: {goneKit.map((k) => <span key={k.id}>{k.label} <button className="linkish small" onClick={() => saveKit({ hidden: hidden.filter((h) => h !== k.id) })}>Put back</button> </span>)}</div>}
      <p className="muted small">A pin kit is ticked on its own when a paddler's profile says they carry one on their person at all times.</p>
    </Section>
  );
}

/** Camp Gear: the tents identified on Tents. */
function TentsLine() {
  const { store, nameOf, tripId } = useTripCtx();
  const tents = store.list<{ ownerId: string; name?: string; capacity: number }>('tent');
  return (
    <p className="small">⛺ Tents: {tents.length ? tents.map((t) => `${t.name || `${nameOf(t.ownerId)}'s tent`} (sleeps ${t.capacity})`).join(', ') : <span className="muted">none identified yet</span>} <button className="linkish small" onClick={() => go(`trip/${tripId}/tents`)}>Tents</button></p>
  );
}
