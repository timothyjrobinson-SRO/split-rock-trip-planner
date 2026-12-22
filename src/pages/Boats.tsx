import { Avatar } from '../components/Avatar';
import { boatSummary, boatTitle, catalogOf, kindOf, okForTrip, tripKind } from '../components/Fleet';
import { BoatLayout, CanyonTop, LoadEditor, PACK_ZONES, ZONE_KIND_LABEL } from '../components/BoatLayout';
import { Dialog } from '../components/m3';
import { ITEMS, LAYOUTS, LOADOUTS, type BoatLoad, type LayoutKind } from '../data/loadout';
import { CANOES } from '../data/canoes';
import { colourHex } from '../components/BoatSchematic';
import type { FleetBoat } from '../lib/profile';
import { useState } from 'react';
import { Field, Q, YesNo } from '../components/itin';
import { BOAT_TYPES, FULLY_OUTFITTED, OUTFIT_ITEMS, OUTFIT_SHORT, isCanoe, seatsOf, type BoatType } from '../data/boats';
import type { YN } from '../lib/itinerary';
import { positionPrefs, profileStore, type Profile } from '../lib/profile';
import { uid, useTrip } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { More } from '../components/ui';
import { Comments } from '../components/Comments';

export type Repair = { id: string; text: string; by?: string; done?: boolean };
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
          {!plan.boats.length && <p className="muted">No boats yet. Answer "Are you bringing a boat?" below.</p>}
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
          <p className="muted small">Open repairs show as a reminder at the top of the app for the boat's owner as the finish-by date gets close.</p>
        </section>
      )}

      <LoadoutModels />

      <section className="card">
        <h2>Boat questions</h2>
        <p className="muted small">Each paddler answers for themselves. Tap a name to open it.</p>
        {order.map((p) => <BoatCard key={p.id} id={p.id} mine={p.id === me} />)}
      </section>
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
  return (
    <div className="boatcard">
      <div className="row spread wrap">
        <strong className="small">{boatName(nameOf, boat)}</strong>
        <span className="muted small">{shape.measured ? `${Math.round(shape.L)} × ${Math.round(shape.W)} cm` : 'Typical size (no specs for this model yet)'} · {LAYOUTS[shape.layout].label}</span>
      </div>
      {shape.layout === 'kayak'
        ? <BoatLayout L={shape.L} W={shape.W} layout={shape.layout} colour={tint} paddlers={[]} load={loadNow} />
        : <PackSpaces ownerId={boat.ownerId} solo={seats.length === 1} />}
      <div className="seatpick">
        {[...seats].reverse().map((s) => (
          <label key={s}>
            {boat.seats[s] && <Avatar name={nameOf(boat.seats[s])} photo={(people.find((x) => x.id === boat.seats[s]) as { photo?: string } | undefined)?.photo} size={22} />}
            <span>{s === 'solo' ? (boat.type === 'Kayak' ? 'Cockpit' : 'Solo seat') : s === 'bow' ? 'Bow' : 'Stern'}</span>
            <select value={boat.seats[s] || ''} onChange={(e) => setSeat(s, e.target.value)}>
              <option value="">Open seat</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        ))}
        {seats.length === 2 && boat.seats.bow && boat.seats.stern && <button className="ghost small" onClick={swap}>⇄ Swap bow and stern</button>}
        <button className="small" onClick={() => setEditLoad(!editLoad)}>{editLoad ? 'Done packing' : items ? `Packing (${items})` : '+ Plan the packing'}</button>
      </div>
      {sides.length === 2 && sides[0] === sides[1] && <div className="warn small">Both paddlers prefer {sides[0].toLowerCase()} side. One will need to switch.</div>}
      {boat.full.length > 0 && <div className="warn small">Also asked to paddle here (boat full): {boat.full.map((id) => nameOf(id)).join(', ')}</div>}
      {editLoad && <LoadEditor L={shape.L} W={shape.W} layout={shape.layout} load={loadNow} dogNames={dogNames} onChange={(l) => store.put('boatLoad', boat.ownerId, { ...l, by: me })} />}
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
      <span className={repair.done ? 'done' : ''}><strong>{nameOf(who)}:</strong> {repair.text || 'Repair'}{repair.by ? ` · finish by ${repair.by}` : ''}</span>
      {!repair.done && due != null && <span className={'tag' + (due < 0 ? ' bad' : due <= 14 ? ' warn' : '')}>{due < 0 ? `${-due} day(s) overdue` : `${due} day(s) left`}</span>}
    </label>
  );
}

function BoatCard({ id, mine }: { id: string; mine?: boolean }) {
  const { ans, setAns, nameOf, plan, store } = useBoats();
  const a = ans[id] || {};
  const [open, setOpen] = useState(!!mine);
  const set = (p: Partial<BoatAnswers>) => setAns(id, p);
  const missing = OUTFIT_ITEMS.filter((o) => a[o.id] === 'no').map((o) => OUTFIT_SHORT[o.id]);
  const person = store.get<{ name: string; fleet?: FleetBoat[] }>('person', id);
  const fleet = person?.fleet || [];
  const owner = person?.name || nameOf(id);
  const chosen = fleet.find((x) => x.id === a.fleetBoatId);
  const tripPaddling = store.get<{ paddling?: string }>('meta', 'trip')?.paddling;
  const flatTrip = tripPaddling === 'Flat Water';
  const status = a.bringing === 'yes' ? (a.boatType || 'Bringing a boat') : a.bringing === 'no' ? (a.hasSpace === 'yes' ? 'Has a seat' : a.hasSpace === 'no' ? 'Needs a ride' : 'No boat') : 'Not answered';
  const otherBoats = plan.boats.filter((b) => b.ownerId !== id && seatsOf(b.type).length > 1);
  const repairs = a.repairs || [];
  const setRepair = (rid: string, p: Partial<Repair>) => set({ repairs: repairs.map((r) => (r.id === rid ? { ...r, ...p } : r)) });
  return (
    <div className={'travel' + (mine ? ' mine' : '')}>
      <button className="travelhead" onClick={() => setOpen(!open)}>
        <strong>{nameOf(id)}{mine ? ' (you)' : ''}</strong>
        <span className={'tag' + (status === 'Not answered' || status === 'Needs a ride' ? ' warn' : ' ok')}>{status}</span>
        <span className="muted">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="travelbody">
          {!mine && <p className="muted small">These are {nameOf(id)}'s answers. Normally they fill these in themselves.</p>}
          <Q label="Are you bringing a boat?">
            <YesNo value={a.bringing} onChange={(bringing) => set({ bringing })} />
          </Q>
          {a.bringing === 'yes' && (
            <div className="indent">
              {fleet.length > 0 && (
                <Q label="Which boat from your fleet are you bringing?">
                  <select value={a.fleetBoatId ?? ''} onChange={(e) => { const fb = fleet.find((x) => x.id === e.target.value); set(fb ? { fleetBoatId: fb.id, boatType: tripKind(fb) as BoatType, model: boatTitle(owner, fb) } : { fleetBoatId: '' }); }}>
                    <option value="">Another boat (not in my fleet)…</option>
                    {fleet.map((fb) => <option key={fb.id} value={fb.id} disabled={!okForTrip(fb, tripPaddling) && fb.id !== a.fleetBoatId}>{boatTitle(owner, fb)}{!okForTrip(fb, tripPaddling) ? ' (flat water boat: not for whitewater)' : ''}</option>)}
                  </select>
                  {chosen && !okForTrip(chosen, tripPaddling) && <p className="warn small">{boatTitle(owner, chosen)} is a flat water boat, so it can't be used on a whitewater trip. Pick a whitewater boat, or borrow or rent one.</p>}
                  {!flatTrip && fleet.some((fb) => !okForTrip(fb, tripPaddling)) && fleet.every((fb) => !okForTrip(fb, tripPaddling)) && <p className="muted small">Your boats are all flat water boats. For this whitewater trip you'll need to borrow or rent a whitewater boat.</p>}
                  {chosen && <p className="muted small">{boatSummary(chosen)}{tripKind(chosen) !== kindOf(chosen) ? ' · planned as a solo boat (outfitted for solo only)' : ''}</p>}
                </Q>
              )}
              {!chosen && <Q label="What kind of boat?" hint="Add your boats to My Fleet in your profile to pick them here.">
                <select value={a.boatType || ''} onChange={(e) => set({ boatType: (e.target.value || undefined) as BoatType })}>
                  <option value="">Choose…</option>
                  {BOAT_TYPES.map((b) => <option key={b.id} value={b.id}>{b.id}</option>)}
                </select>
                <Field value={a.model} placeholder="Make and model (optional), e.g. Esquif Prospecteur 16" onSave={(model) => set({ model })} />
              </Q>}
              {isCanoe(a.boatType) && (
                <>
                  {!chosen && !flatTrip && <>
                  <Q label="Is your boat fully outfitted?" hint={FULLY_OUTFITTED}>
                    <YesNo value={a.outfitted} onChange={(outfitted) => set({ outfitted })} />
                  </Q>
                  {a.outfitted === 'no' && (
                    <div className="indent">
                      {OUTFIT_ITEMS.map((o) => (
                        <Q key={o.id} label={o.label}><YesNo value={a[o.id]} onChange={(v) => set({ [o.id]: v })} /></Q>
                      ))}
                      {missing.length > 0 && (
                        <Q label={`Would you like to add ${missing.join(', ')}?`}>
                          <YesNo value={a.addFeatures} onChange={(addFeatures) => set({ addFeatures })} />
                          <p className="muted small">Options for adding outfitting (renting, buying, borrowing, help installing) are coming soon.</p>
                        </Q>
                      )}
                    </div>
                  )}
                  </>}
                  <Q label="Have you inspected your hull for damage?">
                    <YesNo value={a.inspected} onChange={(inspected) => set({ inspected })} />
                    {a.inspected === 'no' && <p className="warn small">Check it well before the trip: cracks, soft spots, worn skid plates, loose thwarts or seats.</p>}
                  </Q>
                  <Q label="Do you need to do any repairs before the trip?">
                    <YesNo value={a.needRepairs} onChange={(needRepairs) => set({ needRepairs, ...(needRepairs === 'yes' && !repairs.length ? { repairs: [{ id: uid(), text: '' }] } : {}) })} />
                  </Q>
                  {a.needRepairs === 'yes' && (
                    <div className="indent">
                      {repairs.map((r) => (
                        <div key={r.id} className="row wrap repairedit">
                          <Field value={r.text} placeholder="What needs fixing? e.g. patch the stern skid plate" onSave={(text) => setRepair(r.id, { text })} />
                          <label className="small">Finish by <Field type="date" value={r.by} onSave={(by) => setRepair(r.id, { by })} /></label>
                          <label className="check small"><input type="checkbox" checked={!!r.done} onChange={(e) => setRepair(r.id, { done: e.target.checked })} /> Done</label>
                          <button className="ghost small" onClick={() => set({ repairs: repairs.filter((x) => x.id !== r.id) })}>✕</button>
                        </div>
                      ))}
                      <button className="small" onClick={() => set({ repairs: [...repairs, { id: uid(), text: '' }] })}>+ Add a repair</button>
                      <p className="muted small">You'll get a reminder in the app as the finish-by date gets close.</p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {fleet.filter((fb) => fb.id !== a.fleetBoatId && okForTrip(fb, tripPaddling)).length > 0 && (
            <Q label={a.bringing === 'yes' ? 'Make your other boats available to borrow?' : 'Make any of your boats available to borrow?'} hint="Ticked boats show on the boat plan as available.">
              <div className="checklist">
                {fleet.filter((fb) => fb.id !== a.fleetBoatId && okForTrip(fb, tripPaddling)).map((fb) => (
                  <label key={fb.id} className="check"><input type="checkbox" checked={!!a.lend?.includes(fb.id)} onChange={() => set({ lend: a.lend?.includes(fb.id) ? a.lend.filter((x) => x !== fb.id) : [...(a.lend || []), fb.id] })} /> {boatTitle(owner, fb)} <span className="muted small">({boatSummary(fb)})</span></label>
                ))}
              </div>
            </Q>
          )}
          {a.bringing === 'no' && (
            <div className="indent">
              <Q label="Do you have a space in a boat already?">
                <YesNo value={a.hasSpace} onChange={(hasSpace) => set({ hasSpace })} />
              </Q>
              {a.hasSpace === 'yes' && (
                <Q label="Whose boat are you paddling in?">
                  <select value={a.withPerson || ''} onChange={(e) => set({ withPerson: e.target.value })}>
                    <option value="">Choose…</option>
                    {otherBoats.map((b) => <option key={b.ownerId} value={b.ownerId}>{boatName(nameOf, b)}</option>)}
                    <option value="other">Someone else (type it)</option>
                  </select>
                  {a.withPerson === 'other' && <Field value={a.withText} placeholder="Whose boat, e.g. Sam (not on the app yet)" onSave={(withText) => set({ withText })} />}
                  {!otherBoats.length && <p className="muted small">No tandem boats listed yet. Choose "Someone else", or check back once others answer.</p>}
                </Q>
              )}
              {a.hasSpace === 'no' && <p className="muted small">You'll show as "Needs a ride" on the boat plan until someone with an open seat picks you.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Shown at the top of every page to a boat owner with an unfinished repair due within three weeks (or with no date). */
export function RepairNudge() {
  const { store, me, tripId } = useTripCtx();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('srtp:repairNudge') === tripId);
  if (!me || hidden) return null;
  const a = store.get<BoatAnswers>('boatAns', me);
  if (a?.needRepairs !== 'yes') return null;
  const open = (a.repairs || []).filter((r) => !r.done && (!r.by || new Date(r.by + 'T23:59').getTime() - Date.now() < 21 * 86400000));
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

/** The example load-outs, drawn on typical boats, as a starting point for packing plans. */
function LoadoutModels() {
  const [open, setOpen] = useState(false);
  const sample: Record<LayoutKind, { L: number; W: number; boat: string }> = {
    tandem: { L: 488, W: 89, boat: 'a 16 ft tandem' },
    soloInTandem: { L: 442, W: 87.6, boat: 'a Pocket Canyon (14 ft 6 in)' },
    solo: { L: 411, W: 74, boat: 'a 13 ft 6 in solo whitewater canoe' },
    kayak: { L: 300, W: 70, boat: 'a kayak' },
  };
  return (
    <section className="card">
      <div className="row spread wrap">
        <h2>📦 Load-out models</h2>
        <button className="small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show the models'}</button>
      </div>
      <p className="muted small">Starting points for packing a boat. Pick one under any boat above ("Plan the packing"), then add, move or remove items. A space turns red when what's in it is longer than the space.</p>
      {open && LOADOUTS.map((m) => {
        const sz = sample[m.layout];
        const load: BoatLoad = { layout: m.layout, template: m.id, zones: Object.fromEntries(Object.entries(m.zones).map(([z, ks]) => [z, ks.map((kind) => ({ kind, ...(kind === 'dog' ? { label: 'Dog' } : {}) }))])) };
        const paddlers = m.layout === 'tandem' ? [{ seat: 'stern' as const, name: 'Stern', side: 'Right' }, { seat: 'bow' as const, name: 'Bow', side: 'Left' }] : [{ seat: 'solo' as const, name: 'Paddler', side: 'Right' }];
        return (
          <div key={m.id} className="boatcard">
            <strong>{m.name}</strong> <span className="muted small">drawn on {sz.boat}</span>
            <BoatLayout L={sz.L} W={sz.W} layout={m.layout} paddlers={[]} load={load} />
            <p className="small">{m.note}</p>
            <ol className="zones small">{LAYOUTS[m.layout].zones.map((z) => <li key={z.id}><strong>{z.label}:</strong> {(m.zones[z.id] || []).map((k) => ITEMS[k].label).join(', ') || 'empty'}</li>)}</ol>
          </div>
        );
      })}
    </section>
  );
}

/** Pack spaces for one boat (v0.30): tap a numbered space to say what goes there. */
type PackLabels = { labels: Record<number, string> };
const SUGGEST = {
  bag: ['First aid kit', 'Repair kit', 'Throw bag and pin kit', 'Lunch', 'Rain gear', 'Water and snacks', 'Camera and phone'],
  large: ['Food barrel', 'Kitchen barrel', 'Group gear barrel', 'Tent and sleeping bags', 'Personal dry bag', 'Clothing dry bag', 'Water filter and fuel'],
};
function PackSpaces({ ownerId, solo }: { ownerId: string; solo: boolean }) {
  const { store } = useTripCtx();
  const rec = store.get<PackLabels>('packZones', ownerId) || { labels: {} };
  const labels = rec.labels || {};
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState('');
  const zone = PACK_ZONES.find((z) => z.n === open);
  const pick = (n: number) => { setOpen(n); setText(labels[n] || ''); };
  const save = (v: string) => {
    const cur = store.get<PackLabels>('packZones', ownerId)?.labels || {};
    const next = { ...cur, [open!]: v.trim() };
    if (!v.trim()) delete next[open!];
    store.put('packZones', ownerId, { labels: next });
    setOpen(null);
  };
  return (
    <div className="packspaces">
      <CanyonTop solo={solo} labels={labels} onZone={pick} />
      <ol className="pz-legend">
        {PACK_ZONES.map((z) => (
          <li key={z.n}>
            <button className={'pz-row pz-' + z.kind} onClick={() => pick(z.n)}>
              <span className="pz-badge">{z.n}</span>
              <span className="pz-what">{labels[z.n] || <span className="muted">{z.kind === 'bag' ? 'Boat bag (20 L)' : 'Large pack'}: tap to label</span>}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="muted small"><span className="pz-key bag" /> 20 L boat bags &nbsp; <span className="pz-key large" /> 60 L barrels or 70–115 L dry bags. Tap a space to say what goes there.</p>
      <Dialog open={open != null} onClose={() => setOpen(null)} title={`Space ${open}`} supporting={zone ? ZONE_KIND_LABEL[zone.kind] : ''} actionLabel="Save" action={() => save(text)}>
        {zone && (
          <div className="mealform">
            <label className="field"><span className="field-label">What goes here</span>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={zone.kind === 'bag' ? 'For example: First aid kit' : 'For example: Food barrel'} maxLength={40} autoFocus onKeyDown={(e) => { if (e.key === 'Enter') save(text); }} />
            </label>
            <div className="chips">{SUGGEST[zone.kind].map((x) => <button key={x} type="button" className={'chip' + (text === x ? ' on' : '')} onClick={() => setText(x)}>{x}</button>)}</div>
            {labels[zone.n] && <button type="button" className="text-btn danger" onClick={() => save('')}>Clear this space</button>}
          </div>
        )}
      </Dialog>
    </div>
  );
}
