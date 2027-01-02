import { ScrollTabs } from '../components/ScrollTabs';
import { Avatar } from '../components/Avatar';
import { boatSummary, boatTitle, catalogOf, colourModel, fleetFor, kindOf, makeModel, okForTrip, outfitOf, tripKind } from '../components/Fleet';
import { BoatLayout, CanyonTop, LoadEditor, MERGE_PAIRS, ZONE_KIND_LABEL, defaultHull, useWide, zonesWith } from '../components/BoatLayout';
import { drawHull } from '../data/hulls';
import { EditIcon } from '../components/ui';
import { Dialog } from '../components/m3';
import { LAYOUTS, type BoatLoad, type LayoutKind } from '../data/loadout';
import { CANOES } from '../data/canoes';
import { HULLS, hullById, hullFor, hullName, hullSize, type Hull } from '../data/hulls';
import { colourHex } from '../components/BoatSchematic';
import type { FleetBoat } from '../lib/profile';
import { useEffect, useRef, useState } from 'react';
import { Field, Q, YesNo } from '../components/itin';
import { BOAT_TYPES, FULLY_OUTFITTED, OUTFIT_ITEMS, OUTFIT_SHORT, isCanoe, seatsOf, type BoatType } from '../data/boats';
import type { YN } from '../lib/itinerary';
import { positionPrefs, profileStore, type Profile } from '../lib/profile';
import { uid, useTrip } from '../lib/store';
import { RepairDialog, type RepairDraft } from '../components/RepairEdit';
import { isFlat, useTripCtx } from '../lib/trip';
import { CarriedOn } from '../components/VehicleLoad';
import { go } from '../lib/useHash';
import { More } from '../components/ui';
import { Comments } from '../components/Comments';
import { useImageUpload } from '../components/ImagePicker';
import { GearImg, photosOf } from '../profile/GearLibrary';
import { imgUrl } from '../lib/safe';

/** A repair before the trip. `doer` is who will do it (v0.32); it goes on their personal to-do list. Defaults to the owner. */
export type Repair = { id: string; text: string; by?: string; done?: boolean; doer?: string };
export type BoatAnswers = {
  bringing?: YN;
  /** Boat chosen from the paddler's My fleet ('' = another boat). */
  fleetBoatId?: string;
  /** Other fleet boats offered to borrow on this trip. */
  lend?: string[];
  boatType?: BoatType;
  model?: string;
  /** Which hull drawing to use (data/hulls.ts), v0.76. Missing: guessed from the fleet boat or the make and model. */
  hull?: string;
  outfitted?: YN;
  cages?: YN;
  floatBags?: YN;
  kneelingPads?: YN;
  thighStraps?: YN;
  addFeatures?: YN;
  inspected?: YN;
  needRepairs?: YN;
  repairs?: Repair[];
  hasSpace?: YN;
  withPerson?: string; // a boat owner's person id, or 'other'
  withText?: string;
};
type Seat = 'bow' | 'stern' | 'solo';
export type BoatPlan = {
  /** `key` is the boat's own id: the owner's id for their first boat (kept from older versions), a record id for any more. */
  boats: { key: string; ownerId: string; type: BoatType; model?: string; titled?: boolean; seats: Partial<Record<Seat, string>>; full: string[] }[];
  needsRide: { id: string; why: string }[];
  elsewhere: { id: string; text: string }[];
  unanswered: string[];
};

/** Paddlers' profile preferences: side and tandem position. */
function usePrefs() {
  const { store } = useTripCtx();
  const ps = useTrip(profileStore());
  return (personId: string) => {
    const pid = store.get<{ profileId?: string }>('person', personId)?.profileId;
    const p = pid ? ps.get<Profile>('profile', pid) : undefined;
    return { side: p?.side, pos: p ? positionPrefs(p) : {} };
  };
}

/** Put everyone in a seat: manual choices first, then owners and their partners by preference. */
/** Every boat on the trip: each person's first boat (their boat answers) plus any more they own (v0.38). */
export type BoatRec = { key: string; ownerId: string; a: BoatAnswers; extra: boolean };
export function buildBoats(people: { id: string }[], ans: Record<string, BoatAnswers>, overrides: Record<string, Partial<Record<Seat, string>>>, prefs: (id: string) => { pos: Record<string, string> }, extras: BoatRec[] = []): BoatPlan {
  const ids = new Set(people.map((p) => p.id));
  const placed = new Set<string>();
  const recs: BoatRec[] = [
    ...people.filter((p) => ans[p.id]?.bringing === 'yes' && ans[p.id]?.boatType).map((p) => ({ key: p.id, ownerId: p.id, a: ans[p.id], extra: false })),
    ...extras.filter((r) => ids.has(r.ownerId) && r.a.boatType),
  ];
  const boats = recs.map((r) => ({ key: r.key, ownerId: r.ownerId, type: r.a.boatType!, model: r.a.model, titled: !!r.a.fleetBoatId, seats: {} as Partial<Record<Seat, string>>, full: [] as string[] }));
  for (const b of boats) {
    const o = overrides[b.key] || {};
    for (const s of seatsOf(b.type)) {
      const who = o[s];
      if (who && ids.has(who) && !placed.has(who)) { b.seats[s] = who; placed.add(who); }
    }
  }
  const order = (id: string, owner: boolean): Seat[] => {
    const pos = prefs(id).pos;
    if (pos.stern === 'Prefer' || pos.bow === 'Rather not') return ['stern', 'bow'];
    if (pos.bow === 'Prefer' || pos.stern === 'Rather not') return ['bow', 'stern'];
    return owner ? ['stern', 'bow'] : ['bow', 'stern'];
  };
  const seatFor = (b: (typeof boats)[0], id: string, owner: boolean) => {
    const free = seatsOf(b.type).filter((s) => !b.seats[s]);
    if (!free.length) return false;
    const s = free.length === 1 ? free[0] : order(id, owner).find((x) => free.includes(x)) || free[0];
    b.seats[s] = id;
    placed.add(id);
    return true;
  };
  for (const b of boats) if (!placed.has(b.ownerId)) seatFor(b, b.ownerId, true);
  const needsRide: BoatPlan['needsRide'] = [];
  const elsewhere: BoatPlan['elsewhere'] = [];
  const unanswered: string[] = [];
  for (const p of people) {
    if (placed.has(p.id)) continue;
    const a = ans[p.id] || {};
    if (boats.some((b) => b.ownerId === p.id)) continue; // owns a boat, but all its seats were given to others
    if (a.bringing === 'yes') { if (!a.boatType) unanswered.push(p.id); continue; }
    if (a.bringing !== 'no') { unanswered.push(p.id); continue; }
    if (a.hasSpace === 'yes' && a.withPerson === 'other') { elsewhere.push({ id: p.id, text: a.withText || 'another boat' }); continue; }
    if (a.hasSpace === 'yes' && a.withPerson) {
      const theirs = boats.filter((x) => x.ownerId === a.withPerson);
      if (theirs.some((x) => seatFor(x, p.id, false))) continue;
      const b = theirs[0];
      if (b) { b.full.push(p.id); needsRide.push({ id: p.id, why: 'chosen boat is full' }); continue; }
    }
    if (a.hasSpace === 'yes' && !a.withPerson) { unanswered.push(p.id); continue; }
    if (a.hasSpace === 'no') needsRide.push({ id: p.id, why: '' });
    else unanswered.push(p.id);
  }
  return { boats, needsRide, elsewhere, unanswered };
}

export function useBoats() {
  const ctx = useTripCtx();
  const { store, people } = ctx;
  const prefs = usePrefs();
  const ans: Record<string, BoatAnswers> = Object.fromEntries(people.map((p) => [p.id, store.get<BoatAnswers>('boatAns', p.id) || {}]));
  const overrides: Record<string, Partial<Record<Seat, string>>> = Object.fromEntries(store.list<Partial<Record<Seat, string>> & { id: string }>('boatSeats').map((o) => [o.id, o]));
  const extras: BoatRec[] = store.list<BoatAnswers & { ownerId: string }>('boat').filter((r) => r.bringing === 'yes').map((r) => ({ key: r.id, ownerId: r.ownerId, a: r, extra: true }));
  const plan = buildBoats(people, ans, overrides, prefs, extras);
  const setAns = (id: string, p: Partial<BoatAnswers>) => store.put('boatAns', id, { ...(store.get<BoatAnswers>('boatAns', id) || {}), ...p });
  const boatRecs: BoatRec[] = [
    ...people.filter((p) => ans[p.id]?.bringing === 'yes' && ans[p.id]?.boatType).map((p) => ({ key: p.id, ownerId: p.id, a: ans[p.id], extra: false })),
    ...extras.filter((r) => people.some((p) => p.id === r.ownerId)),
  ];
  /** Change one boat, wherever it's kept. */
  const putBoat = (r: Pick<BoatRec, 'key' | 'extra'>, p: Partial<BoatAnswers> & { ownerId?: string }) => {
    if (r.extra) store.put('boat', r.key, { ...(store.get<BoatAnswers>('boat', r.key) || {}), ...p });
    else setAns(r.key, p);
  };
  return { ...ctx, ans, setAns, plan, prefs, overrides, boatRecs, putBoat };
}

/** A fleet boat's model already holds its full profile title ("Robin's Pocket Canyon"), so it is not prefixed again. */
export const boatName = (nameOf: (id?: string) => string, b: { ownerId: string; type: string; model?: string; titled?: boolean }) =>
  b.titled && b.model ? `${b.model} (${b.type.toLowerCase()})` : `${nameOf(b.ownerId)}'s ${b.model ? `${b.model} (${b.type.toLowerCase()})` : b.type.toLowerCase()}`;

export default function Boats() {
  const { people, me, plan, nameOf, boatRecs } = useBoats();
  const order = [...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0));
  const repairs = boatRecs.flatMap((b) => (b.a.needRepairs === 'yes' ? (b.a.repairs || []).map((r) => ({ ...r, who: b.ownerId, rec: b })) : []));
  const owners = new Set(boatRecs.map((b) => b.ownerId));
  const free = people.filter((p) => !owners.has(p.id));
  const seatsTotal = plan.boats.reduce((s, b) => s + seatsOf(b.type).length, 0);
  const seated = plan.boats.reduce((s, b) => s + Object.keys(b.seats).length, 0);
  const { tripId } = useTripCtx();
  void order;
  const toGear = (v: string) => { sessionStorage.setItem('srtp:gearView', v); go(`trip/${tripId}/gear`); };
  return (
    <div className="stack">
      {/* Same tab row as the Gear page (v0.70.1): Boats is one of Gear's sections. */}
      <ScrollTabs className="sectabs" role="tablist" aria-label="Gear sections">
        <button role="tab" aria-selected className="active">Boats</button>
        <button role="tab" aria-selected={false} onClick={() => toGear('list')}>Shared gear list</button>
        <button role="tab" aria-selected={false} onClick={() => toGear('mine')}>Personal gear</button>
        <button role="tab" aria-selected={false} onClick={() => toGear('borrow')}>Borrow / lend</button>
      </ScrollTabs>
      {/* v0.100: on wide screens the boats card and the pack space summary share the top row. */}
      <div className="boats-top">
        <BoatsList />
        <PackSummary />
      </div>

      {plan.boats.map((b) => <BoatDiagram key={b.key} boat={b} />)}

      {/* v0.198: repairs can be added, changed and deleted right here, not only in a boat's edit window. */}
      {boatRecs.length > 0 && <RepairsCard repairs={repairs} />}

      {/* v0.108.2: Need a seat and the canoe accessories share the bottom row on wide screens. */}
      <div className="boats-top">
        {free.length > 0 && (
          <section className="card needsride-card">
            <h2><span className="h-ic" aria-hidden="true">💺</span>Need a seat</h2>
            <p className="muted small">Everyone without a boat of their own, and whose boat they're in.</p>
            <ul className="nobot">
              {free.map((p) => {
                const b = plan.boats.find((x) => Object.values(x.seats).includes(p.id));
                const why = plan.needsRide.find((n) => n.id === p.id)?.why;
                return <li key={p.id} className={b ? '' : 'noseat'}><span>{nameOf(p.id)}{p.id === me ? ' (you)' : ''}</span><span className={b ? 'muted small' : 'small warn'}>{b ? `In ${boatName(nameOf, b)}` : why ? `No seat yet (${why})` : 'No seat yet'}</span></li>;
              })}
            </ul>
            {seatsTotal - seated > 0 && plan.needsRide.length > 0 && <p className="muted small">There {seatsTotal - seated === 1 ? 'is 1 open seat' : `are ${seatsTotal - seated} open seats`}. Use the pencil beside an open seat to place someone.</p>}
            {seatsTotal - seated < plan.needsRide.length && <p className="warn small">Not enough seats: {plan.needsRide.length - Math.max(0, seatsTotal - seated)} more paddler(s) need a boat. Consider renting or borrowing one.</p>}
          </section>
        )}

        <CanoeAccessories />
      </div>
    </div>
  );
}

/**
 * Canoe accessories the group needs (v0.108.2), worked out from the canoes on the trip:
 * a bailer for each canoe plus a spare, two painters each, two float bags each plus a spare,
 * and two thigh straps each.
 */
function CanoeAccessories() {
  const { plan } = useBoats();
  const { meta } = useTripCtx();
  const flat = meta.paddling === 'Flat Water';
  const n = plan.boats.filter((b) => isCanoe(b.type)).length;
  const rows: { name: string; qty: number; why: string }[] = [
    { name: 'Bailers', qty: n ? n + 1 : 0, why: 'One for each canoe, plus one spare for the group.' },
    { name: 'Painters', qty: n * 2, why: 'Two for each canoe, bow and stern.' },
    { name: 'Float bags', qty: n ? n * 2 + 1 : 0, why: 'Two for each canoe, plus one spare in case one is punctured.' },
    { name: 'Thigh straps', qty: n * 2, why: 'Two for each canoe. No spares needed.' },
  ].filter((r) => !flat || !/float|thigh/i.test(r.name)); // v0.110: whitewater-only items off on flatwater
  return (
    <section className="card accessories">
      <h2><span className="h-ic" aria-hidden="true">🪢</span>Canoe accessories needed</h2>
      <p className="muted small">{n ? `What the group needs for ${n} canoe${n === 1 ? '' : 's'}. The totals update as boats are added or removed.` : 'No canoes on the trip yet. The totals appear as canoes are added.'}</p>
      <ul className="acc-list">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="acc-qty">{r.qty}</span>
            <span><span className="acc-name">{r.name}</span><span className="acc-why">{r.why}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The boat's real length and width (from the catalog), and how it's laid out on this trip. */
/** The hull drawing for a boat: the one chosen, else the fleet boat's catalogue model, else the make and model typed. */
export function hullOf(a: BoatAnswers | undefined, fb?: FleetBoat): Hull | undefined {
  if (!a || !isCanoe(a.boatType)) return undefined;
  if (a.hull) return hullById(a.hull);
  return hullFor(fb?.catalogId, fb ? makeModel(fb) : a.model);
}
function boatShape(type: BoatType, fb?: FleetBoat, model?: string, hull?: Hull) {
  const cat = (fb && catalogOf(fb)) || (model ? CANOES.find((c) => model.toLowerCase().includes(c.model.toLowerCase())) : undefined);
  const kayak = type === 'Kayak';
  const L = hull?.lengthCm || cat?.lengthCm || (kayak ? 300 : type === 'Solo canoe' ? 440 : 490);
  const W = hull?.widthCm || cat?.widthCm || (kayak ? 70 : type === 'Solo canoe' ? 76 : 88);
  // A tandem hull paddled solo (e.g. a Pocket Canyon) keeps its yoke and front seat as load spaces.
  const tandemHull = cat ? cat.kinds.includes('Tandem canoe') : (fb ? kindOf(fb) === 'Tandem canoe' : false);
  const layout: LayoutKind = kayak ? 'kayak' : type === 'Tandem canoe' ? 'tandem' : tandemHull ? 'soloInTandem' : 'solo';
  return { L, W, layout, measured: !!hull || (!!cat?.lengthCm && !!cat?.widthCm), cat };
}

/** Overhead view of the boat, to scale, with each paddler in their seat and the load laid out. */
export function BoatDiagram({ boat }: { boat: BoatPlan['boats'][0] }) {
  const { people, nameOf, store, prefs, overrides, me, boatRecs } = useBoats();
  const [editLoad, setEditLoad] = useState(false);
  const seats = seatsOf(boat.type);
  const fb = fleetFor(store.get<{ profileId?: string; fleet?: FleetBoat[] }>('person', boat.ownerId)).find((x) => x.id === boatRecs.find((r) => r.key === boat.key)?.a.fleetBoatId);
  const tint = fb?.colour ? colourHex(fb.colour, fb.colourOther) : undefined;
  const hull = hullOf(boatRecs.find((r) => r.key === boat.key)?.a, fb);
  const shape = boatShape(boat.type, fb, boat.model, hull);
  const load = store.get<BoatLoad>('boatLoad', boat.key) || { zones: {} };
  const loadNow: BoatLoad = load.layout && load.layout !== shape.layout ? { zones: {} } : load;
  const dogNames = store.list<{ name: string }>('dog').map((d) => d.name).filter(Boolean);
  const setSeat = (s: Seat, who: string) => {
    const cur = { ...(overrides[boat.key] || {}) } as Record<string, string | undefined>;
    delete cur.id;
    // A person sits in one seat only: take them out of any other boat's manual seat.
    if (who) for (const [owner, o] of Object.entries(overrides)) for (const k of Object.keys(o) as Seat[]) if (k !== ('id' as string) && o[k] === who && !(owner === boat.key && k === s)) {
      if (owner === boat.key) cur[k] = undefined;
      else store.put('boatSeats', owner, { ...o, [k]: undefined });
    }
    cur[s] = who || undefined;
    store.put('boatSeats', boat.key, cur);
  };
  const swap = () => store.put('boatSeats', boat.key, { bow: boat.seats.stern, stern: boat.seats.bow });
  const sides = seats.map((s) => prefs(boat.seats[s] || '').side).filter((x) => x === 'Left' || x === 'Right');
  const paddlers = seats.filter((s) => boat.seats[s]).map((s) => ({ seat: s, name: nameOf(boat.seats[s]).split(' ')[0], side: prefs(boat.seats[s]!).side }));
  const items = Object.values(loadNow.zones).flat().length;
  const [editSeat, setEditSeat] = useState<Seat | null>(null);
  const { putBoat } = useBoats();
  const rec = boatRecs.find((r) => r.key === boat.key);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const saveName = () => { if (rec) putBoat(rec, { model: newName.trim() || undefined, named: !!newName.trim() } as any); setRenaming(false); };
  // "Tim's Evergreen Starburst" (v0.46): maker and hull model from the fleet, unless renamed here or in the fleet.
  const useFleetName = !!fb && !fb.name && !(rec?.a as any)?.named;
  // A club boat (v0.79) is "SRO's …" on the trip, whoever brings it.
  const ownerLabel = fb?.club || nameOf(boat.ownerId).split(' ')[0];
  const shownModel = useFleetName ? colourModel(fb!) : (rec?.a.model || boat.type).replace(new RegExp(`^${ownerLabel.replace(/[.*+?^${}()|[\]\\]/g, '')}'s\\s+`), '');
  const canoe = shape.layout !== 'kayak';
  const openRepairs = rec?.a.needRepairs === 'yes' ? (rec.a.repairs || []).filter((r) => !r.done) : [];
  const title = boatName(nameOf, boat);
  const photoOf = (id?: string) => (people.find((x) => x.id === id) as { photo?: string } | undefined)?.photo;
  const { tripId } = useTripCtx();
  const fleetPhoto = fb ? photosOf(fb)[0] : undefined;
  const tripPhoto = (rec?.a as { photo?: string } | undefined)?.photo;
  const boatPhoto = fleetPhoto || tripPhoto;
  const up = useImageUpload(tripId, 'boats', (url) => { if (rec) putBoat(rec, { photo: url } as any); });
  const [addRepair, setAddRepair] = useState(false);
  const saveRepair = (d: RepairDraft) => {
    if (!rec) return;
    putBoat(rec, { needRepairs: 'yes', repairs: [...(rec.a.repairs || []), { ...d, id: uid(), doer: d.doer || rec.ownerId } as Repair] });
    setAddRepair(false);
  };
  return (
    <section className="card boatcard">
      <div className="boatcard-head">
        <h3 className="boatcard-title">
          <strong>{ownerLabel}'s</strong>
          {renaming ? (
            <span className="boatcard-rename">
              <input autoFocus aria-label="Make and model" value={newName} maxLength={80} placeholder="Make and model" onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setRenaming(false); }} />
              <button type="button" className="filled small" onClick={saveName}>Save</button>
              <button type="button" className="text-btn small" onClick={() => setRenaming(false)}>Cancel</button>
            </span>
          ) : (
            <>
              <span className="boatcard-model">{shownModel}</span>
              {rec && <button type="button" className="icon-btn sm" aria-label="Rename this boat" title="Rename" onClick={() => { setNewName(shownModel); setRenaming(true); }}><EditIcon /></button>}
            </>
          )}
        </h3>
        <div className="boatcard-side">
          {canoe && (
            <p className="boatcard-hull small">
              {/* v0.199.3: add a repair right from the boat's card (just before the hull, v0.200.1). */}
              {rec && <button type="button" className="icon-btn sm boatcard-wrench" aria-label="Add a repair to this boat" title="Add a repair" onClick={() => setAddRepair(true)}><WrenchIcon /></button>}
              {hull ? <><strong>{hullName(hull)}</strong> hull · {hullSize(hull)}</> : <span className="muted">Hull not listed: drawn as {seats.length === 1 ? 'a Pocket Canyon' : 'a Canyon'}. Choose its hull with the pencil in the Boats list.</span>}
            </p>
          )}
          {!canoe && rec && <button type="button" className="icon-btn sm boatcard-wrench" aria-label="Add a repair to this boat" title="Add a repair" onClick={() => setAddRepair(true)}><WrenchIcon /></button>}
          {/* v0.130: a boat with an unfinished repair says so, on the right of its card. */}
          {openRepairs.length > 0 && (
            <span className="boatcard-repair" title={openRepairs.map((r) => r.text || 'Repair').join('\n')}>
              <span aria-hidden="true">🔧</span> Awaiting repair{openRepairs.length > 1 ? ` (${openRepairs.length})` : ''}
            </span>
          )}
          {/* v0.133: which roof rack or trailer carries it (the same data as Transportation). */}
          <CarriedOn boatKey={boat.key} />
        </div>
      </div>
      {/* v0.199: the boat's photo beside the diagram on wide screens (from its owner's boat list, or added on
          this trip for a boat that isn't in anyone's boat list, such as a guest's). No photo: the diagram is
          centred, with a small link to add one. */}
      <div className={'boatcard-body' + (boatPhoto ? ' has-photo' : '')}>
        {boatPhoto && (
          <div className="boatcard-photo">
            {fleetPhoto ? <GearImg src={fleetPhoto} alt={title} /> : <img src={imgUrl(tripPhoto) || ''} alt={title} loading="lazy" />}
            {!fleetPhoto && rec && <span className="boatcard-photo-acts"><button type="button" className="text-btn small" onClick={up.choose}>Change</button><button type="button" className="text-btn small" onClick={() => putBoat(rec, { photo: undefined } as any)}>Remove</button></span>}
          </div>
        )}
        <div className="boatcard-diagram">
          {canoe
            ? <PackSpaces ownerId={boat.key} solo={seats.length === 1} hull={hull} />
            : <BoatLayout L={shape.L} W={shape.W} layout={shape.layout} colour={tint} paddlers={[]} load={loadNow} />}
          {!boatPhoto && rec && <p className="boatcard-addphoto"><button type="button" className="text-btn small" onClick={up.choose} disabled={up.busy > 0}>{up.busy ? 'Adding the photo…' : '📷 Add a photo of this boat'}</button></p>}
          {up.error && <p className="warn small">{up.error}</p>}
        </div>
        {up.fileInput}
      </div>
      <RepairDialog open={addRepair} initial={{ text: '' }} onClose={() => setAddRepair(false)} onSave={saveRepair}
        people={people.map((p) => ({ value: p.id, label: p.name }))} />
      <div className="seatlines">
        {[...seats].reverse().map((s) => {
          const who = boat.seats[s];
          const seatName = s === 'solo' ? (boat.type === 'Kayak' ? 'Cockpit' : 'Solo seat') : s === 'bow' ? 'Bow' : 'Stern';
          return (
            <div key={s} className="seatline">
              <span className="seatlbl">{seatName}</span>
              {editSeat === s ? (
                <select autoFocus aria-label={`${seatName} paddler`} value={who || ''} onChange={(e) => { setSeat(s, e.target.value); setEditSeat(null); }} onBlur={() => setEditSeat(null)} onKeyDown={(e) => { if (e.key === 'Escape') setEditSeat(null); }}>
                  <option value="">Open seat</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              ) : (
                <>
                  {who && <Avatar name={nameOf(who)} photo={photoOf(who)} size={26} />}
                  <span className={who ? 'seatwho' : 'seatwho muted'}>{who ? nameOf(who) : 'Open seat'}</span>
                  <button type="button" className="icon-btn sm" aria-label={`Change the ${seatName.toLowerCase()} paddler`} title="Change" onClick={() => setEditSeat(s)}><EditIcon /></button>
                </>
              )}
            </div>
          );
        })}
        {seats.length === 2 && boat.seats.bow && boat.seats.stern && <button className="text-btn small" onClick={swap}>⇄ Swap bow and stern</button>}
        {!canoe && <button className="small" onClick={() => setEditLoad(!editLoad)}>{editLoad ? 'Done packing' : items ? `Packing (${items})` : '+ Plan the packing'}</button>}
      </div>
      {sides.length === 2 && sides[0] === sides[1] && <div className="warn small">Both paddlers prefer {sides[0].toLowerCase()} side. One will need to switch.</div>}
      {boat.full.length > 0 && <div className="warn small">Also asked to paddle here (boat full): {boat.full.map((id) => nameOf(id)).join(', ')}</div>}
      {!canoe && editLoad && <LoadEditor L={shape.L} W={shape.W} layout={shape.layout} load={loadNow} dogNames={dogNames} onChange={(l) => store.put('boatLoad', boat.key, { ...l, by: me })} />}
      <Comments thread={'boat:' + boat.key} label={title} />
    </section>
  );
}

/** A small wrench (v0.199.3), drawn in the current colour like the other icons. */
function WrenchIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.6 17.2a1.8 1.8 0 0 0 2.6 2.6l5.7-5.7a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.4-.4-2.4 2.9-2.1z" /></svg>;
}

function RepairsCard({ repairs }: { repairs: (Repair & { who: string; rec: BoatRec })[] }) {
  const { boatRecs, people, nameOf, putBoat } = useBoats();
  const [open, setOpen] = useState<(RepairDraft & { place?: string }) | null>(null);
  const label = (r: BoatRec) => (/’s |'s /.test(r.a.model || '') ? r.a.model! : `${nameOf(r.ownerId)}'s ${r.a.model || r.a.boatType || 'boat'}`);
  const recOf = (key?: string) => boatRecs.find((b) => b.key === key);
  const save = (d: RepairDraft, place?: string) => {
    const rec = recOf(place);
    if (!rec) return;
    const list = rec.a.repairs || [];
    const next = d.id ? list.map((x) => (x.id === d.id ? { ...x, ...d, id: x.id } : x)) : [...list, { ...d, id: uid(), doer: d.doer || rec.ownerId }];
    putBoat(rec, { needRepairs: 'yes', repairs: next as Repair[] });
    setOpen(null);
  };
  const del = () => {
    const rec = recOf(open?.place);
    if (!rec || !open?.id) return;
    const next = (rec.a.repairs || []).filter((x) => x.id !== open.id);
    putBoat(rec, { repairs: next, needRepairs: next.length ? 'yes' : 'no' });
    setOpen(null);
  };
  return (
    <section className="card">
      <div className="row spread wrap">
        <h2><span className="h-ic" aria-hidden="true">🔧</span>Repairs before the trip</h2>
        <button type="button" className="outlined small" onClick={() => setOpen({ text: '', place: boatRecs.length === 1 ? boatRecs[0].key : '' })}>+ Add a repair</button>
      </div>
      {repairs.length ? repairs.map((r) => <RepairRow key={r.rec.key + r.id} rec={r.rec} repair={r} onEdit={() => setOpen({ id: r.id, text: r.text, doer: r.doer, by: r.by, done: r.done, place: r.rec.key })} />)
        : <p className="muted small">No repairs listed.</p>}
      <p className="muted small">Each repair is on the to-do list of whoever is doing it, and shows as a reminder at the top of the app for them as the finish-by date gets close.</p>
      <RepairDialog open={!!open} initial={open || { text: '' }} onClose={() => setOpen(null)} onSave={save} onDelete={del}
        places={open?.id ? undefined : boatRecs.map((b) => ({ value: b.key, label: label(b) }))}
        people={people.map((p) => ({ value: p.id, label: p.name }))} />
    </section>
  );
}

function RepairRow({ rec, repair, onEdit }: { rec: BoatRec; repair: Repair & { who: string }; onEdit?: () => void }) {
  const { nameOf, putBoat } = useBoats();
  const who = rec.ownerId;
  const due = repair.by ? Math.ceil((new Date(repair.by + 'T23:59').getTime() - Date.now()) / 86400000) : undefined;
  const toggle = () => putBoat(rec, { repairs: (rec.a.repairs || []).map((r) => (r.id === repair.id ? { ...r, done: !r.done } : r)) });
  return (
    <div className="repair-row">
    <label className="check repair">
      <input type="checkbox" checked={!!repair.done} onChange={toggle} />
      {/* v0.173: the countdown sits in line after the text, so the row isn't squeezed on phones. A boat
          already named for its owner (e.g. "SRO's Blue Dagger Legend") isn't prefixed with a person's name. */}
      <span className={repair.done ? 'done' : ''}><strong>{/’s |'s /.test(rec.a.model || '') ? rec.a.model : `${nameOf(who)}'s ${rec.a.model || 'boat'}`}:</strong> {repair.text || 'Repair'} · {repair.doer && repair.doer !== who ? `${nameOf(repair.doer)} is doing it` : `${nameOf(who).split(' ')[0]} is doing it`}{repair.by ? ` · finish by ${repair.by}` : ''}
        {!repair.done && due != null && <> <span className={'tag repair-due' + (due < 0 ? ' bad' : due <= 14 ? ' warn' : '')}>{due < 0 ? `${-due} ${due === -1 ? 'day' : 'days'} overdue` : `${due} ${due === 1 ? 'day' : 'days'} left`}</span></>}
      </span>
    </label>
    {onEdit && <button type="button" className="icon-btn sm" aria-label="Edit this repair" title="Edit" onClick={onEdit}><EditIcon /></button>}
    </div>
  );
}

type Draft = {
  editing?: string; extra?: boolean; owner: string; fleetBoatId: string; model: string; boatType: BoatType | ''; hull: string;
  cages: boolean; floatBags: boolean; kneelingPads: boolean; thighStraps: boolean; inspected: boolean; needRepairs: boolean; repairs: Repair[]; lend: string[];
};
const OUTFIT_CHECKS: { id: 'cages' | 'floatBags' | 'kneelingPads' | 'thighStraps'; label: string }[] = [
  { id: 'cages', label: 'Flotation cages or lacing' }, { id: 'floatBags', label: 'Float bags' }, { id: 'kneelingPads', label: 'Kneeling pads' }, { id: 'thighStraps', label: 'Thigh straps' },
];
const yn = (b: boolean): YN => (b ? 'yes' : 'no');

/** Everything the fleet already knows about a boat (v0.59), so picking it is enough to add it. */
/** Which hull the boat plan draws (v0.76): each is drawn to its real length and width, with the same outfitting. */
function HullPicker({ value, onChange, solo }: { value: string; onChange: (id: string) => void; solo: boolean }) {
  const h = hullById(value);
  return (
    <div className="hullpick">
      <label className="field"><span className="field-label">Hull for the pack-space drawing</span>
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not listed (drawn as {solo ? 'a Pocket Canyon' : 'a Canyon'})</option>
          {HULLS.map((x) => <option key={x.id} value={x.id}>{hullName(x)} · {x.spec.length} × {x.spec.width}</option>)}
        </select>
      </label>
      {h && <CanyonTop hull={h} label={`Overhead drawing of an ${hullName(h)}`} />}
      {h && <p className="muted small">{hullSize(h)}. {h.basis}{h.thwartNote ? ` Thwarts: ${h.thwartNote}` : ''}</p>}
    </div>
  );
}

function fromFleet(fb: FleetBoat, ownerName: string): Partial<Draft> {
  const type = tripKind(fb) as BoatType;
  const o = outfitOf(fb);
  const list = (/solo/i.test(type) ? o.solo : o.tandem) || [];
  const has = (x: string) => list.some((y) => y.toLowerCase() === x.toLowerCase());
  return {
    fleetBoatId: fb.id, boatType: type, model: boatTitle(ownerName, fb), hull: hullFor(fb.catalogId, makeModel(fb))?.id || '',
    cages: has('Floatation Cage'), kneelingPads: has('Kneeling Pads'), thighStraps: has('Thigh straps') || fb.dedThighStraps === 'yes', floatBags: fb.dedFloatBags === 'yes',
  };
}

/** Add a boat (v0.32): who owns it and what it is, then simple checkboxes. Replaces "Are you bringing a boat?". */
function BoatDialog({ draft, setDraft, onRemove }: { draft: Draft | null; setDraft: (d: Draft | null) => void; onRemove?: (key: string) => void }) {
  const { people, store, setAns, ans, nameOf } = useBoats();
  const { meta: tripMeta } = useTripCtx();
  const [tried, setTried] = useState(false);
  if (!draft) return null;
  const d = draft;
  const set = (p: Partial<Draft>) => setDraft({ ...d, ...p });
  const person = d.owner ? store.get<{ name: string; profileId?: string; fleet?: FleetBoat[] }>('person', d.owner) : undefined;
  const fleet = fleetFor(person);
  const tripPaddling = store.get<{ paddling?: string }>('meta', 'trip')?.paddling;
  const chosen = fleet.find((x) => x.id === d.fleetBoatId);
  const lendable = fleet.filter((fb) => fb.id !== d.fleetBoatId && fb.lend === 'yes' && !fb.club && okForTrip(fb, tripPaddling));
  const hasFirst = (id: string) => ans[id]?.bringing === 'yes' && !!ans[id]?.boatType;
  const canoe = isCanoe(d.boatType || undefined);
  const ok = !!d.owner && !!d.boatType;
  const save = () => {
    // v0.131: never fail silently: say what's missing.
    if (!ok) { setTried(true); return; }
    if (chosen) { const keep = d.hull; Object.assign(d, fromFleet(chosen, person?.name || '')); if (keep) d.hull = keep; }
    const data: BoatAnswers = {
      bringing: 'yes', boatType: d.boatType as BoatType, model: d.model.trim() || undefined, fleetBoatId: d.fleetBoatId || undefined, hull: isCanoe(d.boatType as BoatType) ? d.hull : '',
      cages: yn(d.cages), floatBags: yn(d.floatBags), kneelingPads: yn(d.kneelingPads), thighStraps: yn(d.thighStraps),
      outfitted: yn(d.cages && d.floatBags && d.kneelingPads && d.thighStraps), inspected: yn(d.inspected),
      needRepairs: yn(d.needRepairs && d.repairs.some((r) => r.text.trim())), repairs: d.needRepairs ? d.repairs.filter((r) => r.text.trim()) : [],
      lend: d.lend.filter((id) => lendable.some((fb) => fb.id === id)),
    };
    const CLEAR: Partial<BoatAnswers> = { bringing: undefined, boatType: undefined, model: undefined, fleetBoatId: undefined, repairs: [], needRepairs: undefined };
    // An extra boat stays its own record (its seats, packing and comments go with it); a first boat
    // lives in its owner's boat answers. Moving a first boat to a new owner moves it into theirs.
    if (d.editing && d.extra) store.put('boat', d.editing, { ...data, ownerId: d.owner });
    else if (d.editing && d.editing === d.owner) setAns(d.owner, { ...data, hasSpace: undefined, withPerson: undefined });
    else {
      if (d.editing) setAns(d.editing, CLEAR);
      if (hasFirst(d.owner)) store.add('boat', { ...data, ownerId: d.owner });
      else setAns(d.owner, { ...data, hasSpace: undefined, withPerson: undefined });
    }
    setDraft(null);
  };
  const setRepair = (id: string, p: Partial<Repair>) => set({ repairs: d.repairs.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  return (
    <Dialog open onClose={() => setDraft(null)} title={d.editing ? 'Edit boat' : 'Add a boat'} actionLabel={d.editing ? 'Save' : 'Add boat'} action={save} wide>
      <div className="boatform">
        <label className="field"><span className="field-label">Boat owner</span>
          <select value={d.owner} onChange={(e) => set({ owner: e.target.value, fleetBoatId: '', lend: [] })}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {fleet.length > 0 && (
          <div className="field"><span className="field-label">Pick from {nameOf(d.owner).split(' ')[0]}'s fleet</span>
            <div className="chips">
              {fleet.map((fb) => { const ok = okForTrip(fb, tripPaddling); return (
                <button key={fb.id} type="button" disabled={!ok} className={'chip' + (d.fleetBoatId === fb.id ? ' on' : '')} onClick={() => set(d.fleetBoatId === fb.id ? { fleetBoatId: '', model: '', boatType: '' } : fromFleet(fb, person?.name || ''))}>
                  {boatTitle(person?.name || '', fb)}{!ok ? ' (flat water boat)' : ''}
                </button>
              ); })}
              <button type="button" className={'chip' + (!d.fleetBoatId ? ' on' : '')} onClick={() => set({ fleetBoatId: '' })}>Another boat</button>
            </div>
          </div>
        )}
        {chosen && (
          <div className="fleet-picked">
            <p><strong>{boatTitle(person?.name || '', chosen)}</strong><br /><span className="muted small">{boatSummary(chosen) || d.boatType}</span></p>
            <p className="muted small">The make, model, type and outfitting come from {nameOf(d.owner).split(' ')[0]}'s fleet. Press <strong>{d.editing ? 'Save' : 'Add boat'}</strong>, or add repairs below if it needs work before this trip.</p>
          </div>
        )}
        {!chosen && <div className="form-row">
          <label className="field grow"><span className="field-label">Make and model</span>
            <input value={d.model} onChange={(e) => { const g = hullFor(undefined, e.target.value); set({ model: e.target.value, ...(g && (!d.hull || d.hull === hullFor(undefined, d.model)?.id) ? { hull: g.id } : {}) }); }} placeholder="e.g. Esquif Canyon" maxLength={80} disabled={!!chosen} />
          </label>
          <label className="field"><span className="field-label">Type</span>
            <select value={d.boatType} onChange={(e) => set({ boatType: e.target.value as BoatType })} disabled={!!chosen}>
              <option value="">Choose…</option>
              {BOAT_TYPES.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
            </select>
          </label>
        </div>}
        {canoe && <HullPicker value={d.hull} onChange={(hull) => set({ hull })} solo={d.boatType === 'Solo canoe'} />}
        {/* v0.127: flatwater trips don't ask about whitewater outfitting. */}
        {canoe && !chosen && !isFlat(tripMeta) && (
          <fieldset className="checkset">
            <legend>Outfitting</legend>
            {OUTFIT_CHECKS.map((o) => <label key={o.id} className="check"><input type="checkbox" checked={d[o.id]} onChange={(e) => set({ [o.id]: e.target.checked } as Partial<Draft>)} /> {o.label}</label>)}
          </fieldset>
        )}
        <fieldset className="checkset">
          <legend>Condition</legend>
          <label className="check"><input type="checkbox" checked={d.inspected} onChange={(e) => set({ inspected: e.target.checked })} /> Hull inspected for damage</label>
          <label className="check"><input type="checkbox" checked={d.needRepairs} onChange={(e) => set({ needRepairs: e.target.checked, repairs: e.target.checked && !d.repairs.length ? [{ id: uid(), text: '', doer: d.owner }] : d.repairs })} /> Needs repairs before the trip</label>
        </fieldset>
        {d.needRepairs && (
          <div className="repairlist">
            {d.repairs.map((r) => (
              <div key={r.id} className="repairedit2">
                <label className="field grow"><span className="field-label">What needs fixing</span>
                  <input value={r.text} onChange={(e) => setRepair(r.id, { text: e.target.value })} placeholder="e.g. patch the stern skid plate" maxLength={160} />
                </label>
                <label className="field"><span className="field-label">Who will do it</span>
                  <select value={r.doer || d.owner} onChange={(e) => setRepair(r.id, { doer: e.target.value })}>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <label className="field"><span className="field-label">Finish by</span>
                  <input type="date" value={r.by || ''} onChange={(e) => setRepair(r.id, { by: e.target.value || undefined })} />
                </label>
                <button type="button" className="icon-btn sm" aria-label="Remove this repair" onClick={() => set({ repairs: d.repairs.filter((x) => x.id !== r.id) })}>✕</button>
              </div>
            ))}
            <button type="button" className="text-btn" onClick={() => set({ repairs: [...d.repairs, { id: uid(), text: '', doer: d.owner }] })}>+ Another repair</button>
            <p className="muted small">Each repair goes on that person's own to-do list.</p>
          </div>
        )}
        {/* v0.131: only boats the owner marked "willing to lend" in their fleet can be offered here. */}
        {!d.editing && lendable.length > 0 && (
          <fieldset className="checkset">
            <legend>Offer to lend on this trip</legend>
            {lendable.map((fb) => (
              <label key={fb.id} className="check"><input type="checkbox" checked={d.lend.includes(fb.id)} onChange={() => set({ lend: d.lend.includes(fb.id) ? d.lend.filter((x) => x !== fb.id) : [...d.lend, fb.id] })} /> {boatTitle(person?.name || '', fb)}</label>
            ))}
          </fieldset>
        )}
        {!ok && <p className={tried ? 'banner warn small' : 'muted small'}>{!d.owner ? 'Choose the boat owner' : 'Choose the type of boat'} to add it.</p>}
        {/* v0.205.12: removing a boat lives here now, not as an ✕ on the list. */}
        {d.editing && onRemove && <div className="boat-remove"><button type="button" className="text-btn danger" onClick={() => onRemove(d.editing!)}>Remove this boat</button></div>}
      </div>
    </Dialog>
  );
}

function draftFor(r: BoatRec): Draft {
  const a = r.a, id = r.ownerId;
  return {
    editing: r.key, extra: r.extra, owner: id, fleetBoatId: a.fleetBoatId || '', model: a.model || '', boatType: a.boatType || '', hull: a.hull || '',
    cages: a.cages === 'yes' || a.outfitted === 'yes', floatBags: a.floatBags === 'yes' || a.outfitted === 'yes', kneelingPads: a.kneelingPads === 'yes' || a.outfitted === 'yes', thighStraps: a.thighStraps === 'yes' || a.outfitted === 'yes',
    inspected: a.inspected === 'yes', needRepairs: a.needRepairs === 'yes', repairs: (a.repairs || []).map((r) => ({ ...r, doer: r.doer || id })), lend: a.lend || [],
  };
}
const blankDraft = (owner: string): Draft => ({ owner, fleetBoatId: '', model: '', boatType: '', hull: '', cages: false, floatBags: false, kneelingPads: false, thighStraps: false, inspected: false, needRepairs: false, repairs: [], lend: [] });

/** The boats on the trip, and "Add a boat". */
/** The one Boats card (v0.75): the summary, every boat with who is paddling it, the lending list and the boat plan comments. */
function BoatsList() {
  const { nameOf, me, plan, boatRecs, putBoat, store, setAns, people } = useBoats();
  const seatsTotal = plan.boats.reduce((s, b) => s + seatsOf(b.type).length, 0);
  const seated = plan.boats.reduce((s, b) => s + Object.keys(b.seats).length, 0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<BoatRec | null>(null);
  const remove = (r: BoatRec) => {
    if (r.extra) store.remove('boat', r.key);
    else setAns(r.key, { bringing: 'no', boatType: undefined, model: undefined, fleetBoatId: undefined, repairs: [], needRepairs: undefined });
  };
  return (
    <section className="card">
      <div className="row spread wrap boats-head">
        <h2><span className="h-ic" aria-hidden="true">🛶</span>Boats</h2>
        <button className="filled" onClick={() => setDraft(blankDraft(me || ''))}>+ Add a boat</button>
      </div>
      <p className="muted small">{plan.boats.length} boat{plan.boats.length === 1 ? '' : 's'} · {seated} of {seatsTotal} seats filled · {people.length} paddlers</p>
      <More label="How seating works"><p className="muted small">Each paddler's seat comes from the boat owners and the bow/stern preference in each profile. Change a seat with the pencil beside Stern or Bow under a boat, and tap the numbered spaces in a canoe to say what's packed where.</p></More>
      {plan.elsewhere.length > 0 && <p className="small">Paddling with someone not listed: {plan.elsewhere.map((e) => `${nameOf(e.id)} (${e.text})`).join(', ')}</p>}
      {!boatRecs.length && <p className="muted">No boats yet. Add each boat coming on the trip.</p>}
      <ul className="boatlist">
        {boatRecs.map((r) => {
          const a = r.a;
          const b = plan.boats.find((x) => x.key === r.key);
          // A fleet boat's name comes from the fleet as it is now: "SRO's Green Esquif Canyon" (v0.81).
          const fbL = a.fleetBoatId ? fleetFor(store.get<{ profileId?: string; fleet?: FleetBoat[] }>('person', r.ownerId)).find((x) => x.id === a.fleetBoatId) : undefined;
          const name = fbL && !(a as { named?: boolean }).named ? boatTitle(nameOf(r.ownerId), fbL) : b ? boatName(nameOf, b) : `${nameOf(r.ownerId)}'s boat`;
          return (
            <li key={r.key} className="boatrow">
              <div className="boatrow-main">
                <strong>{name}</strong>
                {/* v0.105: just the boat and who's in it; the boat's own card below has the details. */}
                {b && (
                  <span className="boatrow-crew">
                    <span className="crew-lbl">Paddlers</span>
                    {(['stern', 'bow', 'solo'] as const).filter((st) => seatsOf(b.type).includes(st as any)).map((st) => {
                      const who = b.seats[st as keyof typeof b.seats];
                      return who
                        ? <span key={st} className="crewchip"><Avatar name={nameOf(who)} size={24} />{nameOf(who).split(' ')[0]}</span>
                        : <span key={st} className="crewchip muted">Open seat</span>;
                    })}
                  </span>
                )}
              </div>
              <div className="boatrow-acts">
                <button className="icon-btn sm" aria-label={`Edit ${name}`} title="Edit (remove the boat from there too)" onClick={() => setDraft(draftFor(r))}><EditIcon /></button>
              </div>
            </li>
          );
        })}
      </ul>
      <Lendable />
      <Comments thread="boats" label="Boat plan" />
      <BoatDialog draft={draft} setDraft={setDraft} onRemove={(key) => { const r = boatRecs.find((x) => x.key === key); setDraft(null); if (r) setDel(r); }} />
      <Dialog open={!!del} onClose={() => setDel(null)} title="Remove this boat?" actionLabel="Remove" action={() => { if (del) remove(del); setDel(null); }}>
        <p>{del ? `${nameOf(del.ownerId)}'s ${del.a.model || 'boat'}` : ''} comes off the boat plan, along with its repairs.</p>
      </Dialog>
    </section>
  );
}

/** Shown at the top of every page to a boat owner with an unfinished repair due within three weeks (or with no date). */
export function RepairNudge() {
  const { store, me, tripId } = useTripCtx();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('srtp:repairNudge') === tripId);
  if (!me || hidden) return null;
  const open = [...store.list<BoatAnswers & { id: string; ownerId?: string }>('boatAns'), ...store.list<BoatAnswers & { id: string; ownerId?: string }>('boat')]
    .filter((x) => x.bringing === 'yes' && x.needRepairs === 'yes')
    .flatMap((x) => (x.repairs || []).filter((r) => (r.doer || x.ownerId || x.id) === me))
    .filter((r) => !r.done && (!r.by || new Date(r.by + 'T23:59').getTime() - Date.now() < 21 * 86400000));
  if (!open.length) return null;
  const first = open[0];
  return (
    <div className="banner">
      🔧 <strong>Boat repair reminder:</strong> {first.text || 'a repair'}{first.by ? ` (finish by ${first.by})` : ''}{open.length > 1 ? ` and ${open.length - 1} more` : ''}.{' '}
      <button className="small" onClick={() => go(`trip/${tripId}/boats`)}>Open boats</button>{' '}
      <button className="ghost small" onClick={() => { sessionStorage.setItem('srtp:repairNudge', tripId); setHidden(true); }}>Hide for now</button>
    </div>
  );
}

/** Boats paddlers have offered to lend on this trip (from their My fleet). */
function Lendable() {
  const { people, store, ans } = useBoats();
  const rows = people.flatMap((p) => {
    const fleet = fleetFor(store.get<{ profileId?: string; fleet?: FleetBoat[] }>('person', p.id));
    // v0.131: only boats still marked "willing to lend" in the owner's fleet.
    return (ans[p.id]?.lend || []).map((id) => fleet.find((b) => b.id === id)).filter((b) => b && b.lend === 'yes' && !b.club).map((b) => ({ owner: p.name, b: b! }));
  });
  if (!rows.length) return null;
  return (
    <div className="lendable small">
      <strong>Available to borrow</strong>
      <ul>{rows.map(({ owner, b }) => <li key={b.id}><strong>{boatTitle(owner, b)}</strong> <span className="muted">({tripKind(b).toLowerCase()} · {boatSummary(b)})</span></li>)}</ul>
    </div>
  );
}

/** The hull a trip boat is drawn with (shared by the boat card and the pack summary). */
function useBoatHull() {
  const { store, boatRecs } = useBoats();
  return (boat: BoatPlan['boats'][0]) => {
    const fb = fleetFor(store.get<{ profileId?: string; fleet?: FleetBoat[] }>('person', boat.ownerId)).find((x) => x.id === boatRecs.find((r) => r.key === boat.key)?.a.fleetBoatId);
    return hullOf(boatRecs.find((r) => r.key === boat.key)?.a, fb);
  };
}

/**
 * Pack space summary (v0.87), at the bottom of Boats: across every canoe, how many large spaces
 * there are, how many are set to personal dry bags, and how many are still free for shared gear
 * (barrels, food packs, group gear). Two merged spaces count as one, since they hold one big item.
 */
function PackSummary() {
  const { plan, nameOf, store } = useBoats();
  const hullFor = useBoatHull();
  const rows = plan.boats.filter((b) => b.type !== 'Kayak').map((b) => {
    const rec = store.get<PackLabels>('packZones', b.key) || { labels: {} };
    const labels = rec.labels || {};
    const zones = zonesWith(rec.merged || [], drawHull(hullFor(b) || defaultHull(seatsOf(b.type).length === 1)).zones);
    const large = zones.filter((z) => z.kind === 'large');
    const personal = large.filter((z) => /personal/i.test(labels[z.n] || '')).length;
    const shared = large.filter((z) => (labels[z.n] || '').trim() && !/personal/i.test(labels[z.n] || '')).length;
    const small = zones.filter((z) => z.kind === 'bag').length;
    return { b, large: large.length, personal, shared, free: large.length - personal - shared, small };
  });
  if (!rows.length) return null;
  const sum = (k: 'large' | 'personal' | 'shared' | 'free' | 'small') => rows.reduce((t, r) => t + r[k], 0);
  return (
    <section className="card packsum">
      <h2><span className="h-ic" aria-hidden="true">🎒</span>Pack space summary</h2>
      <ul className="daytotals" aria-label="Large pack spaces across all boats">
        <li><strong>{sum('large')}</strong><span>large spaces in total</span></li>
        <li><strong>{sum('personal')}</strong><span>set to personal packs</span></li>
        <li className="hl"><strong>{sum('free')}</strong><span>free for shared gear</span></li>
      </ul>
      <p className="muted small">
        {sum('shared') > 0 && <>{sum('shared')} more large space{sum('shared') === 1 ? ' is' : 's are'} already holding shared gear. </>}
        Large spaces fit a 60 L barrel or a 70–115 L dry bag. There are also {sum('small')} smaller spaces for 20–30 L boat bags, but those are not tracked here.
      </p>
      {rows.length > 1 && (
        <table className="packsum-table small">
          <thead><tr><th>Boat</th><th>Large</th><th>Personal</th><th>Shared</th><th>Free</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.b.key}><td>{boatName(nameOf, r.b)}</td><td>{r.large}</td><td>{r.personal}</td><td>{r.shared}</td><td><strong>{r.free}</strong></td></tr>)}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Pack spaces for one boat (v0.30): tap a numbered space to say what goes there. */
type PackLabels = { labels: Record<number, string>; merged?: number[] };
const SUGGEST: Record<'bag' | 'large', string[]> = {
  bag: [],
  large: ['Personal dry bag', 'Large dry bag', '60L Barrel'],
};
function PackSpaces({ ownerId, solo, hull }: { ownerId: string; solo: boolean; hull?: Hull }) {
  const { store } = useTripCtx();
  const wide = useWide();
  const box = useRef<HTMLDivElement>(null);
  const [pxWidth, setPxWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setPxWidth(el.clientWidth));
    ro.observe(el);
    setPxWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const rec = store.get<PackLabels>('packZones', ownerId) || { labels: {} };
  const labels = rec.labels || {};
  const merged = rec.merged || [];
  const zones = zonesWith(merged, drawHull(hull || defaultHull(solo)).zones);
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [merge, setMerge] = useState(false);
  const zone = zones.find((z) => z.n === open);
  const partner = open != null ? MERGE_PAIRS[open] : undefined;
  const pick = (n: number) => {
    // A tap on either half of a merged pair opens the pair (kept under its first number).
    const lead = MERGE_PAIRS[n] && merged.includes(Math.min(n, MERGE_PAIRS[n])) ? Math.min(n, MERGE_PAIRS[n]) : n;
    setOpen(lead);
    setText(labels[lead] || '');
    setMerge(merged.includes(lead));
  };
  const save = (v: string) => {
    if (open == null) return;
    const cur = store.get<PackLabels>('packZones', ownerId) || { labels: {} };
    const next = { ...(cur.labels || {}) };
    let m = [...(cur.merged || [])];
    let key = open;
    if (partner != null) {
      const lead = Math.min(open, partner);
      if (merge && !m.includes(lead)) { m.push(lead); key = lead; }
      if (!merge && m.includes(lead)) m = m.filter((x) => x !== lead);
      if (merge) key = lead;
    }
    if (v.trim()) next[key] = v.trim(); else delete next[key];
    store.put('packZones', ownerId, { labels: next, merged: m });
    setOpen(null);
  };
  const kindName = (k: 'bag' | 'large') => (k === 'bag' ? 'Boat bag (20–30 L)' : 'Large pack');
  return (
    <div className="packspaces" ref={box}>
      <CanyonTop solo={solo} hull={hull} labels={labels} merged={merged} onZone={pick} callouts={wide} pxWidth={pxWidth} />
      {!wide && <ol className="pz-legend">
        {zones.map((z) => (
          <li key={z.n}>
            <button className={'pz-row pz-' + z.kind} onClick={() => pick(z.n)}>
              <span className={'pz-badge' + (z.merged ? ' two' : '')}>{z.name}</span>
              <span className="pz-what">{labels[z.n] || <span className="muted">{z.merged ? 'Merged large space' : kindName(z.kind)}: tap to label</span>}</span>
            </button>
          </li>
        ))}
      </ol>}
      <p className="muted small pz-keyline"><span className="pz-key bag" /> 20–30 L boat bags &nbsp; <span className="pz-key large" /> 60 L barrels or 70–115 L dry bags. Tap a space to say what goes there.</p>
      <Dialog open={open != null} onClose={() => setOpen(null)} title={zone?.merged && merge ? `Spaces ${zone.name}` : `Space ${open}`} supporting={zone ? ZONE_KIND_LABEL[zone.kind] : ''} actionLabel="Save" action={() => save(text)}>
        {zone && (
          <div className="mealform">
            <label className="field"><span className="field-label">What goes here</span>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={zone.kind === 'bag' ? 'For example: First aid kit' : 'For example: Food barrel'} maxLength={40} autoFocus onKeyDown={(e) => { if (e.key === 'Enter') save(text); }} />
            </label>
            {SUGGEST[zone.kind].length > 0 && <div className="chips">{SUGGEST[zone.kind].map((x) => <button key={x} type="button" className={'chip' + (text === x ? ' on' : '')} onClick={() => setText(x)}>{x}</button>)}</div>}
            {partner != null && (
              <label className="check">
                <input type="checkbox" checked={merge} onChange={(e) => { setMerge(e.target.checked); if (e.target.checked && !text && labels[partner]) setText(labels[partner]); }} />
                <span>Merge with #{zone.merged ? MERGE_PAIRS[zone.n] : partner} <span className="muted small">(one big item across both spaces)</span></span>
              </label>
            )}
            {labels[zone.n] && <button type="button" className="text-btn danger" onClick={() => save('')}>Clear this space</button>}
          </div>
        )}
      </Dialog>
    </div>
  );
}
