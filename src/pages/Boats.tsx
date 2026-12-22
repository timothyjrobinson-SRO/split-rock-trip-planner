import { Avatar } from '../components/Avatar';
import { boatSummary, boatTitle, catalogOf, kindOf, okForTrip, tripKind } from '../components/Fleet';
import { BoatLayout, CanyonTop, LoadEditor, MERGE_PAIRS, ZONE_KIND_LABEL, useWide, zonesWith } from '../components/BoatLayout';
import { EditIcon } from '../components/ui';
import { Dialog } from '../components/m3';
import { LAYOUTS, type BoatLoad, type LayoutKind } from '../data/loadout';
import { CANOES } from '../data/canoes';
import { colourHex } from '../components/BoatSchematic';
import type { FleetBoat } from '../lib/profile';
import { useEffect, useRef, useState } from 'react';
import { Field, Q, YesNo } from '../components/itin';
import { BOAT_TYPES, FULLY_OUTFITTED, OUTFIT_ITEMS, OUTFIT_SHORT, isCanoe, seatsOf, type BoatType } from '../data/boats';
import type { YN } from '../lib/itinerary';
import { positionPrefs, profileStore, type Profile } from '../lib/profile';
import { uid, useTrip } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { More } from '../components/ui';
import { Comments } from '../components/Comments';

/** A repair before the trip. `doer` is who will do it (v0.32); it goes on their personal to-do list. Defaults to the owner. */
export type Repair = { id: string; text: string; by?: string; done?: boolean; doer?: string };
export type BoatAnswers = {
  bringing?: YN;
  /** Boat chosen from the paddler's My Fleet ('' = another boat). */
  fleetBoatId?: string;
  /** Other fleet boats offered to borrow on this trip. */
  lend?: string[];
  boatType?: BoatType;
  model?: string;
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
  boats: { ownerId: string; type: BoatType; model?: string; titled?: boolean; seats: Partial<Record<Seat, string>>; full: string[] }[];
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
export function buildBoats(people: { id: string }[], ans: Record<string, BoatAnswers>, overrides: Record<string, Partial<Record<Seat, string>>>, prefs: (id: string) => { pos: Record<string, string> }): BoatPlan {
  const ids = new Set(people.map((p) => p.id));
  const placed = new Set<string>();
  const boats = people
    .filter((p) => ans[p.id]?.bringing === 'yes' && ans[p.id]?.boatType)
    .map((p) => ({ ownerId: p.id, type: ans[p.id].boatType!, model: ans[p.id].model, titled: !!ans[p.id].fleetBoatId, seats: {} as Partial<Record<Seat, string>>, full: [] as string[] }));
  for (const b of boats) {
    const o = overrides[b.ownerId] || {};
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
    if (a.bringing === 'yes') { if (!a.boatType) unanswered.push(p.id); continue; }
    if (a.bringing !== 'no') { unanswered.push(p.id); continue; }
    if (a.hasSpace === 'yes' && a.withPerson === 'other') { elsewhere.push({ id: p.id, text: a.withText || 'another boat' }); continue; }
    if (a.hasSpace === 'yes' && a.withPerson) {
      const b = boats.find((x) => x.ownerId === a.withPerson);
      if (b && seatFor(b, p.id, false)) continue;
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
  const plan = buildBoats(people, ans, overrides, prefs);
  const setAns = (id: string, p: Partial<BoatAnswers>) => store.put('boatAns', id, { ...(store.get<BoatAnswers>('boatAns', id) || {}), ...p });
  return { ...ctx, ans, setAns, plan, prefs, overrides };
}

/** A fleet boat's model already holds its full profile title ("Robin's Pocket Canyon"), so it is not prefixed again. */
export const boatName = (nameOf: (id?: string) => string, b: { ownerId: string; type: string; model?: string; titled?: boolean }) =>
  b.titled && b.model ? `${b.model} (${b.type.toLowerCase()})` : `${nameOf(b.ownerId)}'s ${b.model ? `${b.model} (${b.type.toLowerCase()})` : b.type.toLowerCase()}`;

export default function Boats() {
  const { people, me, plan, nameOf, ans } = useBoats();
  const order = [...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0));
  const repairs = people.flatMap((p) => (ans[p.id]?.needRepairs === 'yes' ? (ans[p.id].repairs || []).map((r) => ({ ...r, who: p.id })) : []));
  const seatsTotal = plan.boats.reduce((s, b) => s + seatsOf(b.type).length, 0);
  const seated = plan.boats.reduce((s, b) => s + Object.keys(b.seats).length, 0);
  return (
    <div className="stack">
      <section className="card">
        <div className="row spread wrap">
          <h2>🛶 Boat plan</h2>
          <span className="muted small">{plan.boats.length} boat{plan.boats.length === 1 ? '' : 's'} · {seated} of {seatsTotal} seats filled · {people.length} paddlers</span>
        </div>
        <More label="How seating works"><p className="muted small">Each paddler's seat comes from their answers below and the bow/stern preference in their profile. Every boat is drawn to the same scale from its real length and width. Each paddler sits in their seat with the paddle on the side they like. Change a seat with the pickers under the boat, and plan where the barrels, packs and dog go with "Plan the packing".</p></More>
        <div className="boats scaled">
          {plan.boats.map((b) => <BoatDiagram key={b.ownerId} boat={b} />)}
          {!plan.boats.length && <p className="muted">No boats yet. Use "Add a boat" below.</p>}
        </div>
        {plan.needsRide.length > 0 && (
          <div className="needsride">
            <strong>Needs a ride</strong>
            <div className="chips">{plan.needsRide.map((n) => <span key={n.id} className="chip nr">{nameOf(n.id)}{n.why ? ` (${n.why})` : ''}</span>)}</div>
            {seatsTotal - seated > 0 && <p className="muted small">There {seatsTotal - seated === 1 ? 'is 1 open seat' : `are ${seatsTotal - seated} open seats`}. Pick a name in an open seat to place someone.</p>}
            {seatsTotal - seated < plan.needsRide.length && <p className="warn small">Not enough seats: {plan.needsRide.length - Math.max(0, seatsTotal - seated)} more paddler(s) need a boat. Consider renting (see the River tab for outfitters).</p>}
          </div>
        )}
        {plan.elsewhere.length > 0 && <p className="small">Paddling with someone not listed: {plan.elsewhere.map((e) => `${nameOf(e.id)} (${e.text})`).join(', ')}</p>}
        <Lendable />
        {plan.unanswered.length > 0 && <p className="muted small">Haven't answered the boat questions yet: {plan.unanswered.map((id) => nameOf(id)).join(', ')}</p>}
        <Comments thread="boats" label="Boat plan" />
      </section>

      {repairs.length > 0 && (
        <section className="card">
          <h2>🔧 Repairs before the trip</h2>
          {repairs.map((r) => <RepairRow key={r.id} who={r.who} repair={r} />)}
          <p className="muted small">Each repair is on the to-do list of whoever is doing it, and shows as a reminder at the top of the app for them as the finish-by date gets close.</p>
        </section>
      )}

      <BoatsList />
    </div>
  );
}

/** The boat's real length and width (from the catalog), and how it's laid out on this trip. */
function boatShape(type: BoatType, fb?: FleetBoat, model?: string) {
  const cat = (fb && catalogOf(fb)) || (model ? CANOES.find((c) => model.toLowerCase().includes(c.model.toLowerCase())) : undefined);
  const kayak = type === 'Kayak';
  const L = cat?.lengthCm || (kayak ? 300 : type === 'Solo canoe' ? 440 : 490);
  const W = cat?.widthCm || (kayak ? 70 : type === 'Solo canoe' ? 76 : 88);
  // A tandem hull paddled solo (e.g. a Pocket Canyon) keeps its yoke and front seat as load spaces.
  const tandemHull = cat ? cat.kinds.includes('Tandem canoe') : (fb ? kindOf(fb) === 'Tandem canoe' : false);
  const layout: LayoutKind = kayak ? 'kayak' : type === 'Tandem canoe' ? 'tandem' : tandemHull ? 'soloInTandem' : 'solo';
  return { L, W, layout, measured: !!cat?.lengthCm && !!cat?.widthCm, cat };
}

/** Overhead view of the boat, to scale, with each paddler in their seat and the load laid out. */
export function BoatDiagram({ boat }: { boat: BoatPlan['boats'][0] }) {
  const { people, nameOf, store, prefs, overrides, me } = useBoats();
  const [editLoad, setEditLoad] = useState(false);
  const seats = seatsOf(boat.type);
  const fb = (store.get<{ fleet?: FleetBoat[] }>('person', boat.ownerId)?.fleet || []).find((x) => x.id === store.get<BoatAnswers>('boatAns', boat.ownerId)?.fleetBoatId);
  const tint = fb?.colour ? colourHex(fb.colour, fb.colourOther) : undefined;
  const shape = boatShape(boat.type, fb, boat.model);
  const load = store.get<BoatLoad>('boatLoad', boat.ownerId) || { zones: {} };
  const loadNow: BoatLoad = load.layout && load.layout !== shape.layout ? { zones: {} } : load;
  const dogNames = store.list<{ name: string }>('dog').map((d) => d.name).filter(Boolean);
  const setSeat = (s: Seat, who: string) => {
    const cur = { ...(overrides[boat.ownerId] || {}) } as Record<string, string | undefined>;
    delete cur.id;
    // A person sits in one seat only: take them out of any other boat's manual seat.
    if (who) for (const [owner, o] of Object.entries(overrides)) for (const k of Object.keys(o) as Seat[]) if (k !== ('id' as string) && o[k] === who && !(owner === boat.ownerId && k === s)) {
      if (owner === boat.ownerId) cur[k] = undefined;
      else store.put('boatSeats', owner, { ...o, [k]: undefined });
    }
    cur[s] = who || undefined;
    store.put('boatSeats', boat.ownerId, cur);
  };
  const swap = () => store.put('boatSeats', boat.ownerId, { bow: boat.seats.stern, stern: boat.seats.bow });
  const sides = seats.map((s) => prefs(boat.seats[s] || '').side).filter((x) => x === 'Left' || x === 'Right');
  const paddlers = seats.filter((s) => boat.seats[s]).map((s) => ({ seat: s, name: nameOf(boat.seats[s]).split(' ')[0], side: prefs(boat.seats[s]!).side }));
  const items = Object.values(loadNow.zones).flat().length;
  const [editSeat, setEditSeat] = useState<Seat | null>(null);
  const canoe = shape.layout !== 'kayak';
  const title = boatName(nameOf, boat);
  const photoOf = (id?: string) => (people.find((x) => x.id === id) as { photo?: string } | undefined)?.photo;
  return (
    <div className="boatcard">
      <div className="boatcard-head">
        <h3 className="boatcard-title">{title}</h3>
        <span className="muted small">{shape.measured ? `${Math.round(shape.L)} × ${Math.round(shape.W)} cm` : 'Typical size (no specs for this model yet)'} · {LAYOUTS[shape.layout].label}</span>
      </div>
      {canoe
        ? <PackSpaces ownerId={boat.ownerId} solo={seats.length === 1} />
        : <BoatLayout L={shape.L} W={shape.W} layout={shape.layout} colour={tint} paddlers={[]} load={loadNow} />}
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
      {!canoe && editLoad && <LoadEditor L={shape.L} W={shape.W} layout={shape.layout} load={loadNow} dogNames={dogNames} onChange={(l) => store.put('boatLoad', boat.ownerId, { ...l, by: me })} />}
      <Comments thread={'boat:' + boat.ownerId} label={title} />
    </div>
  );
}

function RepairRow({ who, repair }: { who: string; repair: Repair & { who: string } }) {
  const { nameOf, ans, setAns } = useBoats();
  const due = repair.by ? Math.ceil((new Date(repair.by + 'T23:59').getTime() - Date.now()) / 86400000) : undefined;
  const toggle = () => setAns(who, { repairs: (ans[who].repairs || []).map((r) => (r.id === repair.id ? { ...r, done: !r.done } : r)) });
  return (
    <label className="check repair">
      <input type="checkbox" checked={!!repair.done} onChange={toggle} />
      <span className={repair.done ? 'done' : ''}><strong>{nameOf(who)}'s boat:</strong> {repair.text || 'Repair'} · {repair.doer && repair.doer !== who ? `${nameOf(repair.doer)} is doing it` : `${nameOf(who).split(' ')[0]} is doing it`}{repair.by ? ` · finish by ${repair.by}` : ''}</span>
      {!repair.done && due != null && <span className={'tag' + (due < 0 ? ' bad' : due <= 14 ? ' warn' : '')}>{due < 0 ? `${-due} day(s) overdue` : `${due} day(s) left`}</span>}
    </label>
  );
}

type Draft = {
  editing?: string; owner: string; fleetBoatId: string; model: string; boatType: BoatType | '';
  cages: boolean; floatBags: boolean; kneelingPads: boolean; thighStraps: boolean; inspected: boolean; needRepairs: boolean; repairs: Repair[]; lend: string[];
};
const OUTFIT_CHECKS: { id: 'cages' | 'floatBags' | 'kneelingPads' | 'thighStraps'; label: string }[] = [
  { id: 'cages', label: 'Flotation cages or lacing' }, { id: 'floatBags', label: 'Float bags' }, { id: 'kneelingPads', label: 'Kneeling pads' }, { id: 'thighStraps', label: 'Thigh straps' },
];
const yn = (b: boolean): YN => (b ? 'yes' : 'no');

/** Add a boat (v0.32): who owns it and what it is, then simple checkboxes. Replaces "Are you bringing a boat?". */
function BoatDialog({ draft, setDraft }: { draft: Draft | null; setDraft: (d: Draft | null) => void }) {
  const { people, store, setAns, ans, nameOf } = useBoats();
  if (!draft) return null;
  const d = draft;
  const set = (p: Partial<Draft>) => setDraft({ ...d, ...p });
  const person = d.owner ? store.get<{ name: string; fleet?: FleetBoat[] }>('person', d.owner) : undefined;
  const fleet = person?.fleet || [];
  const tripPaddling = store.get<{ paddling?: string }>('meta', 'trip')?.paddling;
  const chosen = fleet.find((x) => x.id === d.fleetBoatId);
  const taken = (id: string) => id !== d.editing && ans[id]?.bringing === 'yes' && !!ans[id]?.boatType;
  const canoe = isCanoe(d.boatType || undefined);
  const ok = !!d.owner && !!d.boatType;
  const save = () => {
    if (!ok) return;
    if (d.editing && d.editing !== d.owner) setAns(d.editing, { bringing: undefined, boatType: undefined, model: undefined, fleetBoatId: undefined, repairs: [], needRepairs: undefined });
    setAns(d.owner, {
      bringing: 'yes', boatType: d.boatType as BoatType, model: d.model.trim() || undefined, fleetBoatId: d.fleetBoatId || undefined,
      cages: yn(d.cages), floatBags: yn(d.floatBags), kneelingPads: yn(d.kneelingPads), thighStraps: yn(d.thighStraps),
      outfitted: yn(d.cages && d.floatBags && d.kneelingPads && d.thighStraps), inspected: yn(d.inspected),
      needRepairs: yn(d.needRepairs && d.repairs.some((r) => r.text.trim())), repairs: d.needRepairs ? d.repairs.filter((r) => r.text.trim()) : [],
      lend: d.lend, hasSpace: undefined, withPerson: undefined,
    });
    setDraft(null);
  };
  const setRepair = (id: string, p: Partial<Repair>) => set({ repairs: d.repairs.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  return (
    <Dialog open onClose={() => setDraft(null)} title={d.editing ? 'Edit boat' : 'Add a boat'} actionLabel={d.editing ? 'Save' : 'Add boat'} action={save} wide>
      <div className="boatform">
        <label className="field"><span className="field-label">Boat owner</span>
          <select value={d.owner} onChange={(e) => set({ owner: e.target.value, fleetBoatId: '', lend: [] })}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id} disabled={taken(p.id)}>{p.name}{taken(p.id) ? ' (already has a boat listed)' : ''}</option>)}
          </select>
        </label>
        {fleet.length > 0 && (
          <label className="field"><span className="field-label">From {nameOf(d.owner).split(' ')[0]}'s fleet</span>
            <select value={d.fleetBoatId} onChange={(e) => { const fb = fleet.find((x) => x.id === e.target.value); set(fb ? { fleetBoatId: fb.id, boatType: tripKind(fb) as BoatType, model: boatTitle(person?.name || '', fb) } : { fleetBoatId: '' }); }}>
              <option value="">Another boat (not in the fleet)</option>
              {fleet.map((fb) => <option key={fb.id} value={fb.id} disabled={!okForTrip(fb, tripPaddling)}>{boatTitle(person?.name || '', fb)}{!okForTrip(fb, tripPaddling) ? ' (flat water boat)' : ''}</option>)}
            </select>
          </label>
        )}
        <div className="form-row">
          <label className="field grow"><span className="field-label">Make and model</span>
            <input value={d.model} onChange={(e) => set({ model: e.target.value })} placeholder="e.g. Esquif Canyon" maxLength={80} disabled={!!chosen} />
          </label>
          <label className="field"><span className="field-label">Type</span>
            <select value={d.boatType} onChange={(e) => set({ boatType: e.target.value as BoatType })} disabled={!!chosen}>
              <option value="">Choose…</option>
              {BOAT_TYPES.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
            </select>
          </label>
        </div>
        {canoe && (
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
        {fleet.filter((fb) => fb.id !== d.fleetBoatId && okForTrip(fb, tripPaddling)).length > 0 && (
          <fieldset className="checkset">
            <legend>Other boats available to borrow</legend>
            {fleet.filter((fb) => fb.id !== d.fleetBoatId && okForTrip(fb, tripPaddling)).map((fb) => (
              <label key={fb.id} className="check"><input type="checkbox" checked={d.lend.includes(fb.id)} onChange={() => set({ lend: d.lend.includes(fb.id) ? d.lend.filter((x) => x !== fb.id) : [...d.lend, fb.id] })} /> {boatTitle(person?.name || '', fb)}</label>
            ))}
          </fieldset>
        )}
        {!ok && <p className="muted small">Choose the owner and the type of boat to add it.</p>}
      </div>
    </Dialog>
  );
}

function draftFor(id: string, a: BoatAnswers): Draft {
  return {
    editing: id, owner: id, fleetBoatId: a.fleetBoatId || '', model: a.model || '', boatType: a.boatType || '',
    cages: a.cages === 'yes' || a.outfitted === 'yes', floatBags: a.floatBags === 'yes' || a.outfitted === 'yes', kneelingPads: a.kneelingPads === 'yes' || a.outfitted === 'yes', thighStraps: a.thighStraps === 'yes' || a.outfitted === 'yes',
    inspected: a.inspected === 'yes', needRepairs: a.needRepairs === 'yes', repairs: (a.repairs || []).map((r) => ({ ...r, doer: r.doer || id })), lend: a.lend || [],
  };
}
const blankDraft = (owner: string): Draft => ({ owner, fleetBoatId: '', model: '', boatType: '', cages: false, floatBags: false, kneelingPads: false, thighStraps: false, inspected: false, needRepairs: false, repairs: [], lend: [] });

/** The boats on the trip, and "Add a boat". */
function BoatsList() {
  const { people, ans, nameOf, me, setAns, plan } = useBoats();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const owners = people.filter((p) => ans[p.id]?.bringing === 'yes' && ans[p.id]?.boatType);
  const free = people.filter((p) => !owners.some((o) => o.id === p.id));
  return (
    <section className="card">
      <div className="row spread wrap">
        <h2>Boats</h2>
        <button className="filled" onClick={() => setDraft(blankDraft(me && !owners.some((o) => o.id === me) ? me : ''))}>+ Add a boat</button>
      </div>
      {!owners.length && <p className="muted">No boats yet. Add each boat coming on the trip.</p>}
      <ul className="boatlist">
        {owners.map((p) => {
          const a = ans[p.id];
          const b = plan.boats.find((x) => x.ownerId === p.id);
          const outfit = OUTFIT_CHECKS.filter((o) => a[o.id] === 'yes' || a.outfitted === 'yes').length;
          const open = (a.repairs || []).filter((r) => !r.done).length;
          return (
            <li key={p.id} className="boatrow">
              <div className="boatrow-main">
                <strong>{b ? boatName(nameOf, b) : nameOf(p.id)}</strong>
                <span className="muted small">{a.model && !a.fleetBoatId ? `${a.model} · ` : ''}{a.boatType}</span>
              </div>
              <div className="boatrow-tags">
                {isCanoe(a.boatType) && <span className={'tag' + (outfit === 4 ? ' ok' : ' warn')}>{outfit === 4 ? 'Fully outfitted' : `Outfitting ${outfit} of 4`}</span>}
                <span className={'tag' + (a.inspected === 'yes' ? ' ok' : ' warn')}>{a.inspected === 'yes' ? 'Inspected' : 'Not inspected'}</span>
                {open > 0 && <span className="tag warn">{open} repair{open === 1 ? '' : 's'}</span>}
              </div>
              <button className="icon-btn sm" aria-label={`Edit ${nameOf(p.id)}'s boat`} title="Edit" onClick={() => setDraft(draftFor(p.id, a))}><EditIcon /></button>
              <button className="icon-btn sm" aria-label={`Remove ${nameOf(p.id)}'s boat`} title="Remove" onClick={() => setDel(p.id)}>✕</button>
            </li>
          );
        })}
      </ul>
      {free.length > 0 && owners.length > 0 && (
        <>
          <h3 className="page-section">Paddlers without a boat</h3>
          {free.map((p) => <RideRow key={p.id} id={p.id} mine={p.id === me} />)}
        </>
      )}
      <BoatDialog draft={draft} setDraft={setDraft} />
      <Dialog open={!!del} onClose={() => setDel(null)} title="Remove this boat?" actionLabel="Remove" action={() => { if (del) setAns(del, { bringing: 'no', boatType: undefined, model: undefined, fleetBoatId: undefined, repairs: [], needRepairs: undefined }); setDel(null); }}>
        <p>{del ? nameOf(del) : ''}'s boat comes off the boat plan, along with its repairs.</p>
      </Dialog>
    </section>
  );
}

/** Someone without a boat: do they already have a seat, and in whose boat? */
function RideRow({ id, mine }: { id: string; mine?: boolean }) {
  const { ans, setAns, nameOf, plan } = useBoats();
  const a = ans[id] || {};
  const otherBoats = plan.boats.filter((b) => b.ownerId !== id && seatsOf(b.type).length > 1);
  const set = (p: Partial<BoatAnswers>) => setAns(id, { bringing: 'no', ...p });
  return (
    <div className="riderow">
      <strong>{nameOf(id)}{mine ? ' (you)' : ''}</strong>
      <select aria-label={`${nameOf(id)}'s seat`} value={a.hasSpace === 'no' ? 'none' : a.hasSpace === 'yes' ? a.withPerson || '' : ''} onChange={(e) => { const v = e.target.value; set(v === 'none' ? { hasSpace: 'no', withPerson: undefined } : v ? { hasSpace: 'yes', withPerson: v } : { hasSpace: undefined, withPerson: undefined }); }}>
        <option value="">Not answered</option>
        <option value="none">Needs a seat</option>
        {otherBoats.map((b) => <option key={b.ownerId} value={b.ownerId}>In {boatName(nameOf, b)}</option>)}
        <option value="other">In someone else's boat</option>
      </select>
      {a.hasSpace === 'yes' && a.withPerson === 'other' && <Field value={a.withText} placeholder="Whose boat?" onSave={(withText) => set({ withText })} />}
    </div>
  );
}

/** Shown at the top of every page to a boat owner with an unfinished repair due within three weeks (or with no date). */
export function RepairNudge() {
  const { store, me, tripId } = useTripCtx();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('srtp:repairNudge') === tripId);
  if (!me || hidden) return null;
  const open = store.list<BoatAnswers & { id: string }>('boatAns')
    .filter((x) => x.bringing === 'yes' && x.needRepairs === 'yes')
    .flatMap((x) => (x.repairs || []).filter((r) => (r.doer || x.id) === me))
    .filter((r) => !r.done && (!r.by || new Date(r.by + 'T23:59').getTime() - Date.now() < 21 * 86400000));
  if (!open.length) return null;
  const first = open[0];
  return (
    <div className="banner">
      🔧 <strong>Boat repair reminder:</strong> {first.text || 'a repair'}{first.by ? ` (finish by ${first.by})` : ''}{open.length > 1 ? ` and ${open.length - 1} more` : ''}.{' '}
      <button className="small" onClick={() => go(`trip/${tripId}/boats`)}>Open Boats</button>{' '}
      <button className="ghost small" onClick={() => { sessionStorage.setItem('srtp:repairNudge', tripId); setHidden(true); }}>Hide for now</button>
    </div>
  );
}

/** Boats paddlers have offered to lend on this trip (from their My Fleet). */
function Lendable() {
  const { people, store, ans } = useBoats();
  const rows = people.flatMap((p) => {
    const fleet = store.get<{ fleet?: FleetBoat[] }>('person', p.id)?.fleet || [];
    return (ans[p.id]?.lend || []).map((id) => fleet.find((b) => b.id === id)).filter(Boolean).map((b) => ({ owner: p.name, b: b! }));
  });
  if (!rows.length) return null;
  return (
    <div className="lendable small">
      <strong>Available to borrow</strong>
      <ul>{rows.map(({ owner, b }) => <li key={b.id}><strong>{boatTitle(owner, b)}</strong> <span className="muted">({tripKind(b).toLowerCase()} · {boatSummary(b)})</span></li>)}</ul>
    </div>
  );
}

/** Pack spaces for one boat (v0.30): tap a numbered space to say what goes there. */
type PackLabels = { labels: Record<number, string>; merged?: number[] };
const SUGGEST = {
  bag: ['First aid kit', 'Repair kit', 'Throw bag and pin kit', 'Lunch', 'Rain gear', 'Water and snacks', 'Camera and phone'],
  large: ['Food barrel', 'Kitchen barrel', 'Group gear barrel', 'Tent and sleeping bags', 'Personal dry bag', 'Clothing dry bag', 'Water filter and fuel'],
};
function PackSpaces({ ownerId, solo }: { ownerId: string; solo: boolean }) {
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
  const zones = zonesWith(merged);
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
  const kindName = (k: 'bag' | 'large') => (k === 'bag' ? 'Boat bag (20 L)' : 'Large pack');
  return (
    <div className="packspaces" ref={box}>
      <CanyonTop solo={solo} labels={labels} merged={merged} onZone={pick} callouts={wide} pxWidth={pxWidth} />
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
      <p className="muted small pz-keyline"><span className="pz-key bag" /> 20 L boat bags &nbsp; <span className="pz-key large" /> 60 L barrels or 70–115 L dry bags. Tap a space to say what goes there.</p>
      <Dialog open={open != null} onClose={() => setOpen(null)} title={zone?.merged && merge ? `Spaces ${zone.name}` : `Space ${open}`} supporting={zone ? ZONE_KIND_LABEL[zone.kind] : ''} actionLabel="Save" action={() => save(text)}>
        {zone && (
          <div className="mealform">
            <label className="field"><span className="field-label">What goes here</span>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={zone.kind === 'bag' ? 'For example: First aid kit' : 'For example: Food barrel'} maxLength={40} autoFocus onKeyDown={(e) => { if (e.key === 'Enter') save(text); }} />
            </label>
            <div className="chips">{SUGGEST[zone.kind].map((x) => <button key={x} type="button" className={'chip' + (text === x ? ' on' : '')} onClick={() => setText(x)}>{x}</button>)}</div>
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
