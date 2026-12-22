import { useEffect, useState } from 'react';
import { Choice, Field, PlaceField, Q, YesNo } from '../components/itin';
import { PersonSelect } from '../components/ui';
import { fmtKm } from '../lib/geo';
import { buildReturn, fmtTime, type Car, type Plan, type PostTravel, type RiverDay, type Setup, type Travel } from '../lib/itinerary';
import { uid } from '../lib/store';
import { directionsUrl, findStores, hasCoords, ll, placeUrl, samplesAlong, type Place, type Store } from '../lib/places';
import { profileIdFor, profileStore, type Profile } from '../lib/profile';
import { useItin } from '../lib/useItin';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { ComingAndGoing, ProposedDates, ReservationCard, useReservations } from '../components/TripExtras';
import { RouteDays, useRiverPlaces } from './Route';
import { ReservationForm } from './PlanTrip';
import { useTripSteps, type Step } from '../components/TripPrompts';
import { VehiclePicker, vehicleLabel } from '../components/Vehicles';
import { Welcome, WelcomePrompt, useTrailerOptions } from '../components/Welcome';
import type { RentalRec } from './Decisions';
import { Section } from '../components/ui';
import { Comments } from '../components/Comments';
import { Timeline } from '../components/Timeline';
import { PlanNotes, SkillsReview, WhoComing } from './Plan';
import { DebriefPage, SafetyPage } from './Logistics';
import { StageChecklist } from '../components/Tasks';
import { useIsLeader } from './Dashboard';

/** The steps from "Finish your trip plan" that belong on this page, still to do (v0.16: embedded, not a separate card). */
function StillToDo({ match }: { match: RegExp }) {
  const { tripId } = useTripCtx();
  const steps = useTripSteps().filter((s: Step) => match.test(s.text) && !s.done);
  if (!steps.length) return null;
  return (
    <section className="card stilltodo">
      <h3>Still to do</h3>
      <ul className="promptlist">
        {steps.map((s) => (
          <li key={s.text}><span className="pmark">○</span><span className="ptext"><strong>{s.text}</strong>{s.detail && <span className="muted small"> {s.detail}</span>}</span>
            <button className="small" onClick={() => go(`trip/${tripId}/${s.tab}`)}>{s.button}</button></li>
        ))}
      </ul>
    </section>
  );
}

const SHUTTLE_CHOICES = ['Yes (paid shuttle)', 'Yes, but Self Shuttle', 'No'];
const shuttleChoice = (s: Setup) => (s.shuttle === 'no' ? 'No' : s.shuttle === 'yes' ? (s.selfShuttle === 'yes' ? 'Yes, but Self Shuttle' : s.selfShuttle === 'no' ? 'Yes (paid shuttle)' : '') : '');
const PICKUP_LABEL: Record<string, string> = { driver: "at the driver's house", location: 'at a pick-up spot', carpool: 'at a carpool spot' };

// ======================================================================= PRE-TRIP
export function PreTripPage() {
  const { tripId } = useItin();
  return (
    <div className="stack">
      <WelcomePrompt />
      <Timeline phases={['pre']} title="Pre-trip timeline" addPhase="pre" intro="Built from the Travel tab, reservations and rides. Add anything else that applies." />
      <ProposedDates />
      <StillToDo match={/dates|crew|Pre-Trip|getting there|boats/i} />
      <section className="card pointer-card">
        <div><strong>Rides, shuttle and trip set-up</strong><span className="muted small"> Put-in, shuttle, places to stay, meet-up, carpools and stops</span></div>
        <button className="tonal" onClick={() => go(`trip/${tripId}/travel`)}>Open Travel</button>
      </section>
      <StageChecklist stage="pre" title="Pre-trip checklist" />
      <PlanNotes keys={['prep', 'resources']} />
      <WhoComing />
      <SkillsReview />
      <ReservationCard />
    </div>
  );
}

/** Trip plan › Travel (v0.28): trip set-up, getting there and getting home. */
export function TravelPage() {
  return (
    <div className="stack">
      <PreTrip />
      <h2 className="page-section">Getting home</h2>
      <GettingHome />
    </div>
  );
}

function PreTrip() {
  const it = useItin();
  const { setup, setSetup, by, river, people, me, nameOf, plannerId, store, travel, plan } = it;
  const presets: Place[] = [river.accessPoints.putIn, river.accessPoints.takeOut];
  const leader = useIsLeader();
  const isPlanner = (!!me && me === plannerId) || leader;
  const accoms = useReservations().filter((r) => r.kind === 'Accommodation');
  const [addAccom, setAddAccom] = useState('');
  const [welcome, setWelcome] = useState(false);
  // Cards stay on screen for this visit once shown, so a card doesn't vanish while someone is finishing it.
  const [shown, setShown] = useState<string[]>([]);
  const nowMissing = people.filter((p) => travelMissing(travel[p.id]).length).map((p) => p.id);
  useEffect(() => { if (nowMissing.some((id) => !shown.includes(id))) setShown((s) => [...s, ...nowMissing.filter((id) => !s.includes(id))]); }, [nowMissing.join(), shown]);
  const missing = people.filter((p) => nowMissing.includes(p.id) || shown.includes(p.id));
  const toggle = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list || []), id]);

  return (
    <>
      <PlanSummary plan={plan} />
      <TravelSchedule />

      <Section collapsible thread={['pretrip-setup', 'Pre-Trip · Trip set-up']} icon="🧭" title="Trip set-up" defaultOpen={isPlanner} summary={<span className="muted">Put-in, shuttle, take-out, stays and meeting place · Planner: {plannerId ? nameOf(plannerId) : 'not chosen'}</span>}>
        <label className="row small plannerpick">
          Planner
          <PersonSelect value={plannerId} people={people} placeholder="Choose the Planner" onChange={(v) => store.patch('meta', 'trip', { plannerId: v })} />
        </label>
        <p className="muted small">
          {isPlanner
            ? 'You are the Planner. Your answers set the plan for everyone who joins. Leave anything blank that you want the group to fill in.'
            : `Questions marked Planner are set by ${plannerId ? nameOf(plannerId) : 'the Planner'}. If one is still blank, anyone can fill it in. Everything can be changed later.`}
        </p>

        <Q pq label="Where is the put-in?" by={by('putIn')}>
          <PlaceField value={setup.putIn} presets={presets} onChange={(putIn) => setSetup({ putIn })} />
        </Q>

        <Q pq label="Is a shuttle required?" by={by('shuttle')} hint="Needed when the take-out is somewhere other than the put-in.">
          <Choice value={shuttleChoice(setup)} options={SHUTTLE_CHOICES} onChange={(v) => setSetup(v === 'No' ? { shuttle: 'no' } : v === 'Yes, but Self Shuttle' ? { shuttle: 'yes', selfShuttle: 'yes' } : v ? { shuttle: 'yes', selfShuttle: 'no' } : { shuttle: '', selfShuttle: '' })} />
        </Q>
        {setup.shuttle === 'yes' && setup.selfShuttle === 'no' && (
          <div className="indent">
            <Q label="Shuttle location" by={by('outfitter')} hint="Where you meet the shuttle. This becomes the drivers' destination.">
              <PlaceField value={setup.outfitter?.meet} presets={presets} onChange={(meet) => setSetup({ outfitter: { ...setup.outfitter, meet } })} />
            </Q>
            <Q label="Meet time"><Field type="datetime-local" value={setup.outfitter?.dateTime} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, dateTime: v } })} /></Q>
            <Q label="Will one of your own vehicles be used for the shuttle?">
              <YesNo value={setup.shuttleOwnVehicle} onChange={(shuttleOwnVehicle) => setSetup({ shuttleOwnVehicle })} />
              {setup.shuttleOwnVehicle === 'yes' && (plan.cars.length ? (
                <div className="chips">{plan.cars.map((c) => <button key={c.driverId} className={'chip' + (setup.shuttleOwnDriver === c.driverId ? ' on' : '')} onClick={() => setSetup({ shuttleOwnDriver: c.driverId })}>{carName(c, travel, nameOf)}</button>)}</div>
              ) : <p className="muted small">Pick the vehicle once drivers have answered.</p>)}
            </Q>
            <details className="small">
              <summary>Shuttle company details (optional)</summary>
              <div className="grid2 tight">
                <Q label="Shuttle company"><Field value={setup.outfitter?.name} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, name: v } })} /></Q>
                <Q label="Contact (phone or email)"><Field value={setup.outfitter?.contact} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, contact: v } })} /></Q>
              </div>
              {!setup.outfitter?.name && river.outfitters.length > 0 && (
                <div className="hint">Shuttle services for the {river.name}:<ul>{river.outfitters.map((o) => <li key={o.name}>{o.url ? <a href={o.url} target="_blank" rel="noreferrer">{o.name}</a> : o.name}{o.detail ? `: ${o.detail}` : ''}</li>)}</ul></div>
              )}
              <p className="muted">Add the shuttle booking and its cost under Reservations so it goes into Costs.</p>
            </details>
          </div>
        )}
        {setup.shuttle === 'yes' && setup.selfShuttle === 'yes' && (
          <div className="indent">
            <Q label="Where is the take-out?" by={by('takeOut')}>
              <PlaceField value={setup.takeOut} presets={presets} onChange={(takeOut) => setSetup({ takeOut })} />
            </Q>
            {plan.cars.length ? (
              <>
                <Q label="How many vehicles need to be left at the take-out?" by={by('shuttleDriverIds')} hint="Pick the vehicles that stay at the take-out.">
                  <div className="chips">{plan.cars.map((c) => <button key={c.driverId} className={'chip' + (setup.shuttleDriverIds?.includes(c.driverId) ? ' on' : '')} onClick={() => setSetup({ shuttleDriverIds: toggle(setup.shuttleDriverIds, c.driverId) })}>{carName(c, travel, nameOf)}</button>)}</div>
                  <p className="muted small">{setup.shuttleDriverIds?.length || 0} vehicle(s) left at the take-out.</p>
                </Q>
                <Q label="Which vehicle will be facilitating the shuttle drop off?" by={by('dropOffDriver')} hint="It drives the drivers back to the put-in.">
                  <div className="chips">{plan.cars.filter((c) => !setup.shuttleDriverIds?.includes(c.driverId)).map((c) => <button key={c.driverId} className={'chip' + (setup.dropOffDriver === c.driverId ? ' on' : '')} onClick={() => setSetup({ dropOffDriver: c.driverId })}>{carName(c, travel, nameOf)}</button>)}</div>
                </Q>
              </>
            ) : <p className="muted small">The vehicle questions open once paddlers say they're driving.</p>}
            <Q label="Self Shuttle length (time)" by={by('shuttleLength')}><Field value={setup.shuttleLength} placeholder="e.g. 1 h 15 min each way" onSave={(shuttleLength) => setSetup({ shuttleLength })} /></Q>
          </div>
        )}

        <Q pq label="Will accommodations be required before the put-in?" by={by('accom')}>
          <YesNo value={setup.accom} onChange={(accom) => setSetup({ accom })} />
        </Q>
        {setup.accom === 'yes' && (
          <div className="indent">
            {accoms.length ? <ul className="info small">{accoms.map((r) => <li key={r.id}>🛏 {r.what || 'Accommodation'}{r.where ? `, ${r.where}` : ''}{r.start ? ` · ${r.start}` : ''}{r.file ? ' · 📎 confirmation' : ''}</li>)}</ul> : <p className="muted small">No accommodation reservation yet.</p>}
            {addAccom ? (
              <div className="resvcard">
                <ReservationForm value={store.get('reservation', addAccom) || { id: addAccom, kind: 'Accommodation' }} people={people} onChange={(r) => store.put('reservation', addAccom, r)} />
                <button className="small primary" onClick={() => setAddAccom('')}>Done</button>
              </div>
            ) : <button className="small" onClick={() => { const id = uid(); store.put('reservation', id, { id, kind: 'Accommodation', paidBy: me }); setAddAccom(id); }}>+ Add the accommodation reservation (upload the confirmation)</button>}
            <p className="muted small">Saved with the other Reservations for this Trip in Trip Details. The cost goes into Costs.</p>
          </div>
        )}

        <Q pq label="Is the group meeting up somewhere before the put-in?" by={by('meet')} hint="A meeting place lets cars converge and convoy in. Without one, everyone drives to the first stop above.">
          <YesNo value={setup.meet} onChange={(meet) => setSetup({ meet })} />
        </Q>
        {setup.meet === 'yes' && (
          <div className="indent">
            <Q label="Meeting place" by={by('meetPlace')}><PlaceField value={setup.meetPlace} onChange={(meetPlace) => setSetup({ meetPlace })} /></Q>
            <Q label="Meeting date and time" by={by('meetDateTime')}><Field type="datetime-local" value={setup.meetDateTime} onSave={(meetDateTime) => setSetup({ meetDateTime })} /></Q>
          </div>
        )}
      </Section>

      <section className="card">
        <div className="row spread wrap">
          <h2>Paddlers' travel</h2>
          {me && people.some((p) => p.id === me) && <button className="small" onClick={() => setWelcome(true)}>My travel, boat and return trip answers</button>}
        </div>
        {missing.length ? (
          <>
            <p className="muted small">Only paddlers with something missing are shown. {nowMissing.length} of {people.length} still to fill in.</p>
            {missing.map((p) => <TravelCard key={p.id} id={p.id} mine={p.id === me} />)}
          </>
        ) : <p className="small">✓ Everyone's travel details are in.</p>}
        <p className="muted small">The Planner can add people on the <button className="linkish" onClick={() => go(`trip/${it.tripId}/roster`)}>Crew tab</button>.</p>
        <Comments thread="travel" label="Paddlers' travel" />
      </section>
      {welcome && <Welcome onClose={() => setWelcome(false)} />}

      <StopsCard />
      <SavePreTrip />
    </>
  );
}

const carName = (c: Car, travel: Record<string, Travel>, nameOf: (id?: string) => string) => `${nameOf(c.driverId)}'s ${travel[c.driverId]?.vehicle?.makeModel || 'vehicle'}`;

/** What's still missing from a paddler's travel answers. */
export function travelMissing(t?: Travel): string[] {
  const m: string[] = [];
  if (!t || (!t.drive && !t.needRide)) return ['whether they are driving'];
  if (!t.start?.text) m.push('starting point');
  if (t.drive === 'yes' && !t.vehicle && t.seats == null) m.push('vehicle');
  if (t.drive === 'no' && !t.needRide) m.push('whether they need a ride');
  if (t.needRide === 'yes' && !t.pickupType && !t.pickup?.text) m.push('pick-up');
  return m;
}

function TravelCard({ id, mine }: { id: string; mine?: boolean }) {
  const { travel, setTravel, nameOf, plan, store, meta } = useItin();
  const t = travel[id] || {};
  const [open, setOpen] = useState(!!mine);
  const set = (p: Partial<Travel>) => setTravel(id, p);
  const missing = travelMissing(t);
  const drivers = plan.cars.map((c) => ({ id: c.driverId, name: nameOf(c.driverId) }));
  const profileId = profileIdFor(store.get<{ profileId?: string; name?: string }>('person', id));
  return (
    <div className={'travel' + (mine ? ' mine' : '')}>
      <button className="travelhead" onClick={() => setOpen(!open)}>
        <strong>{nameOf(id)}{mine ? ' (you)' : ''}</strong>
        <span className="tag warn">Missing: {missing.join(', ')}</span>
        <span className="muted">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="travelbody">
          {!mine && <p className="muted small">These are {nameOf(id)}'s answers. Normally they fill these in themselves.</p>}
          <Q label="Where are you starting from?"><PlaceField value={t.start} onChange={(start) => set({ start })} placeholder="Home address or town" /></Q>
          <Q label="Are you able to drive?"><YesNo value={t.drive} onChange={(drive) => set({ drive, ...(drive === 'yes' ? { needRide: 'no' as const } : {}) })} /></Q>
          {t.drive === 'yes' && (
            <div className="indent">
              <Q label="Vehicle"><VehiclePicker profileId={mine ? profileId : undefined} value={t.vehicle} onPick={(vehicle) => set({ vehicle })} /></Q>
              <Q label="Room for gear?"><Choice value={t.gearSpace} options={['None', 'Some', 'Lots']} onChange={(gearSpace) => set({ gearSpace })} /></Q>
            </div>
          )}
          {t.drive === 'no' && (
            <div className="indent">
              <Q label="Do you need a ride?"><YesNo value={t.needRide} onChange={(needRide) => set({ needRide })} /></Q>
              {t.needRide === 'yes' && (
                <>
                  <Q label="Pick-up"><Choice value={t.pickupType ? PICKUP_LABEL[t.pickupType] : ''} options={Object.values(PICKUP_LABEL)} onChange={(v) => set({ pickupType: (Object.entries(PICKUP_LABEL).find(([, l]) => l === v)?.[0] || '') as Travel['pickupType'] })} /></Q>
                  {t.pickupType && t.pickupType !== 'driver' && <Q label="Where"><PlaceField value={t.pickup} onChange={(pickup) => set({ pickup })} placeholder="e.g. Kanata Park & Ride" /></Q>}
                  <Q label="Time"><Field type="time" value={t.pickupTime} onSave={(pickupTime) => set({ pickupTime })} /></Q>
                  <Q label="Ride with (optional)" hint="Leave on automatic to let the app pick the driver with the shortest detour."><PersonSelect value={t.rideWith} people={drivers} placeholder="Automatic" onChange={(rideWith) => set({ rideWith })} /></Q>
                </>
              )}
            </div>
          )}
          {meta.tripType === 'Base Camping' && (
            <Q label="Arriving late or leaving early? (base camping)">
              <div className="row wrap">
                <label className="small">Arrive <input type="date" value={t.arriveDate || ''} onChange={(e) => set({ arriveDate: e.target.value })} /></label>
                <label className="small">Leave <input type="date" value={t.departDate || ''} onChange={(e) => set({ departDate: e.target.value })} /></label>
              </div>
            </Q>
          )}
        </div>
      )}
    </div>
  );
}

/** Drivers and passengers, side by side: driver, starting point, passengers, gear, and a trailer tab under each vehicle. */
function PlanSummary({ plan }: { plan: Plan }) {
  const { setup, nameOf, travel, setTravel, me, plannerId } = useItin();
  const o = setup.outfitter || {};
  const groupLeg: Place[] = [plan.destination, setup.shuttle === 'yes' && setup.selfShuttle === 'no' && plan.destinationLabel !== 'Shuttle meeting point' ? o.meet : null, plan.destination !== setup.putIn ? setup.putIn : null].filter((x): x is Place => !!x?.text);
  const [copied, setCopied] = useState(false);
  const text = planText(plan, setup, nameOf);
  const self = setup.shuttle === 'yes' && setup.selfShuttle === 'yes';

  return (
    <section className="card planout">
      <div className="row spread wrap">
        <h2>Pre-trip plan</h2>
        <button className="small" onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Copied' : 'Copy plan as text'}</button>
      </div>
      {!plan.destination && <p className="muted">Answer the trip set-up questions below to build the plan.</p>}
      {self && <p className="tag selfshuttle">🔁 Self Shuttle: {(setup.shuttleDriverIds?.length || 0) + (setup.dropOffDriver ? 1 : 0) || '?'} car(s){setup.shuttleLength ? ` · ${setup.shuttleLength}` : ''}</p>}
      {plan.warnings.map((w) => <div key={w} className="banner">⚠ {w}</div>)}

      <h3>🚗 Drivers and passengers</h3>
      {plan.cars.length === 0 && <p className="muted">No drivers yet.</p>}
      <div className="cars horizontal">
        {plan.cars.map((c) => {
          const t = travel[c.driverId] || {};
          return (
            <div className="car" key={c.driverId}>
              <div className="carrow"><span className="muted small">Driver</span><strong>{nameOf(c.driverId)}</strong>{t.vehicle && <span className="small muted"> {vehicleLabel(t.vehicle)}</span>}</div>
              <div className="carrow"><span className="muted small">Starting Point</span>{c.start.text ? (hasCoords(c.start) ? <a href={placeUrl(c.start)} target="_blank" rel="noreferrer">{c.start.text}</a> : c.start.text) : <span className="warn">not set</span>}</div>
              <div className="carrow"><span className="muted small">Passengers</span>
                {c.passengers.length ? (
                  <ul className="small">{c.passengers.map((p) => { const pt = travel[p.id] || {}; return <li key={p.id}>{nameOf(p.id)}{p.manual ? '' : '*'} <span className="muted">{pt.pickupType ? PICKUP_LABEL[pt.pickupType] : 'pick-up type not set'}{pt.pickupType !== 'driver' && p.pickup.text ? ` (${p.pickup.text})` : ''}{pt.pickupTime ? `, ${pt.pickupTime}` : ''}</span></li>; })}</ul>
                ) : <span className="small muted">none yet</span>}
                {c.seatsLeft > 0 && <span className="muted small">{c.seatsLeft} seat(s) free</span>}
              </div>
              <div className="carrow"><span className="muted small">Gear</span><span className="small">Boats: {c.roofBoats + c.trailerBoats} ({c.roofBoats} on the roof{c.trailerBoats ? `, ${c.trailerBoats} on the trailer` : ''}) · Gear space: {c.gearSpace || '?'}</span></div>
              <TrailerTab driverId={c.driverId} canEdit={c.driverId === me || me === plannerId} t={t} onChange={(trailerPlan) => setTravel(c.driverId, { trailerPlan })} />
              {c.leaveAt && <div className="small"><strong>Leave by {fmtTime(c.leaveAt)}</strong> <span className="muted">(estimate)</span></div>}
              <ol className="routelist">
                {c.route.map((p, i) => (
                  <li key={i}>{i === 0 ? 'Start: ' : i === c.route.length - 1 ? `${plan.destinationLabel}: ` : ''}{hasCoords(p) ? <a href={placeUrl(p)} target="_blank" rel="noreferrer">{p.text}</a> : p.text || '?'}</li>
                ))}
              </ol>
              {c.warnings.map((w) => <div key={w} className="warn small">{w}</div>)}
              <a className="button small primary" href={directionsUrl(c.route)} target="_blank" rel="noreferrer">🧭 Open in Google Maps</a>
            </div>
          );
        })}
      </div>
      {plan.cars.some((c) => c.passengers.some((p) => !p.manual)) && <p className="muted small">* matched automatically to the driver with the smallest detour.</p>}
      {plan.unassigned.length > 0 && <p className="warn">Still need a ride: {plan.unassigned.map((u) => `${nameOf(u.id)} (${u.reason})`).join('; ')}</p>}

      {groupLeg.length > 1 && (
        <>
          <h3>👥 Together from the {plan.destinationLabel.toLowerCase()}</h3>
          <ol className="routelist">{groupLeg.map((p, i) => <li key={i}>{p.text}</li>)}</ol>
          <a className="button small" href={directionsUrl(groupLeg)} target="_blank" rel="noreferrer">🧭 Group route</a>
        </>
      )}

      <h3>🚐 Shuttle</h3>
      {setup.shuttle !== 'yes' ? (
        <p className="small">{setup.shuttle === 'no' ? 'No shuttle: the trip ends where it starts.' : 'Not decided yet.'}</p>
      ) : self ? (
        <p className="small">Self Shuttle. Vehicles left at the take-out: {setup.shuttleDriverIds?.length ? setup.shuttleDriverIds.map(nameOf).join(', ') : 'not picked yet'}. Drop-off vehicle: {setup.dropOffDriver ? nameOf(setup.dropOffDriver) : 'not picked yet'}.{setup.shuttleLength ? ` About ${setup.shuttleLength}.` : ''}</p>
      ) : (
        <p className="small">Paid shuttle{o.name ? ` with ${o.name}` : ''}{o.meet?.text ? ` at ${o.meet.text}` : ''}{o.dateTime ? `, ${fmtTime(new Date(o.dateTime))}` : ''}.{setup.shuttleOwnVehicle === 'yes' && setup.shuttleOwnDriver ? ` Using ${nameOf(setup.shuttleOwnDriver)}'s vehicle.` : ''}</p>
      )}
      <Comments thread="pretrip-plan" label="Pre-trip plan" />
    </section>
  );
}

/** The trailer tab under a vehicle: its trailer, or "Add Trailer" when the vehicle can tow. */
function TrailerTab({ driverId, canEdit, t, onChange }: { driverId: string; canEdit: boolean; t: Travel; onChange: (tp: Travel['trailerPlan']) => void }) {
  const { nameOf } = useItin();
  const { trailers } = useTrailerOptions(driverId);
  const tp = t.trailerPlan;
  const [adding, setAdding] = useState(false);
  if (tp?.trailerId) {
    return (
      <details className="trailertab small">
        <summary>🛻 Trailer: {tp.name || 'trailer'}{tp.boats ? ` (${tp.boats} boats)` : ''}</summary>
        {tp.ownerId && tp.ownerId !== driverId && <div>Borrowed from {nameOf(tp.ownerId)}. {tp.pickup === 'advance' ? 'Picked up in advance' : tp.pickup === 'enroute' ? 'Picked up on the way' : 'Pick-up not planned yet'}{tp.where ? ` at ${tp.where}` : ''}{tp.time ? `, ${fmtTime(new Date(tp.time))}` : ''}.</div>}
        {canEdit && <button className="ghost small" onClick={() => onChange(undefined)}>No trailer</button>}
      </details>
    );
  }
  if (t.vehicle?.canTow !== 'yes' || !canEdit) return null;
  return adding ? (
    <select className="small" value="" onChange={(e) => { const x = trailers.find((y) => y.trailerId === e.target.value); if (x) onChange({ ownerId: x.ownerId, trailerId: x.trailerId, name: x.name, boats: x.boats }); setAdding(false); }}>
      <option value="">Pick a trailer…</option>
      {trailers.map((x) => <option key={x.trailerId} value={x.trailerId}>{x.label}</option>)}
    </select>
  ) : <button className="small" onClick={() => setAdding(true)}>+ Add Trailer</button>;
}

/**
 * Travel schedule (v0.16): who leaves when, the pick-ups and carpool spots, ending at the final
 * destination. Kept simple, with a box to fill any missing time right in the list.
 */
function TravelSchedule() {
  const { plan, travel, setTravel, nameOf, setup, setSetup } = useItin();
  if (!plan.cars.length) return null;
  const arrive = plan.destinationLabel === 'Meeting place' ? setup.meetDateTime : plan.destinationLabel === 'Shuttle meeting point' ? setup.outfitter?.dateTime : undefined;
  return (
    <section className="card">
      <h3>🕒 Travel schedule</h3>
      {plan.cars.map((c) => {
        const t = travel[c.driverId] || {};
        return (
          <div key={c.driverId} className="schedule">
            <strong className="small">{nameOf(c.driverId)}'s {t.vehicle?.makeModel || 'vehicle'}</strong>
            <ol className="small">
              <li>{c.leaveAt ? fmtTime(c.leaveAt) : <span className="muted">time to be worked out</span>}: leave {c.start.text || 'home'}</li>
              {t.trailerPlan?.pickup === 'enroute' && <li>Pick up the trailer{t.trailerPlan.where ? ` at ${t.trailerPlan.where}` : ''}{t.trailerPlan.time ? `, ${fmtTime(new Date(t.trailerPlan.time))}` : ''}</li>}
              {c.passengers.map((p) => (
                <li key={p.id}>
                  {travel[p.id]?.pickupTime || <Field type="time" className="tiny" value="" onSave={(pickupTime) => setTravel(p.id, { pickupTime })} />}: pick up {nameOf(p.id)} {travel[p.id]?.pickupType === 'driver' ? "at the driver's house" : `at ${p.pickup.text || 'their pick-up spot'}`}
                </li>
              ))}
              {t.carpool === 'yes' && t.meetPlace?.text && <li>{t.meetTime ? fmtTime(new Date(t.meetTime)) : <span className="muted">time?</span>}: carpool spot, {t.meetPlace.text}</li>}
              <li>{arrive ? fmtTime(new Date(arrive)) : plan.destinationLabel === 'Meeting place' ? <Field type="datetime-local" className="short" value="" onSave={(meetDateTime) => setSetup({ meetDateTime })} /> : ''} arrive at the {plan.destinationLabel.toLowerCase() || 'destination'}: {plan.destination?.text || <span className="warn">not set</span>}</li>
            </ol>
          </div>
        );
      })}
    </section>
  );
}

function planText(plan: Plan, setup: Setup, nameOf: (id?: string) => string) {
  const L = ['Pre-trip driving plan', ''];
  for (const c of plan.cars) {
    L.push(`${nameOf(c.driverId)} driving${c.passengers.length ? ` with ${c.passengers.map((p) => nameOf(p.id)).join(', ')}` : ''}${c.leaveAt ? `, leave by ${fmtTime(c.leaveAt)}` : ''}`);
    L.push(`  Route: ${c.route.map((p) => p.text).filter(Boolean).join(' > ')}`);
    L.push(`  Directions: ${directionsUrl(c.route)}`);
  }
  if (setup.meet === 'yes') L.push('', `Meet: ${setup.meetPlace?.text || '?'} ${setup.meetDateTime ? fmtTime(new Date(setup.meetDateTime)) : ''}`);
  return L.join('\n');
}

/** One paddler's own itinerary to the river. */
export function personalItinerary(id: string, plan: Plan, travel: Record<string, Travel>, nameOf: (id?: string) => string) {
  const car = plan.cars.find((c) => c.driverId === id);
  const ride = plan.cars.find((c) => c.passengers.some((p) => p.id === id));
  const t = travel[id] || {};
  const dest = `${plan.destinationLabel.toLowerCase() || 'destination'}: ${plan.destination?.text || 'not set yet'}`;
  const L: string[] = [];
  if (car) {
    L.push(`You're driving${t.vehicle ? ` the ${vehicleLabel(t.vehicle)}` : ''} from ${car.start.text || 'home'}${car.leaveAt ? `. Leave by ${fmtTime(car.leaveAt)}` : ''}.`);
    if (t.trailerPlan?.trailerId) L.push(`Trailer: ${t.trailerPlan.name}${t.trailerPlan.pickup === 'advance' ? ', picked up in advance' : t.trailerPlan.pickup === 'enroute' ? ', picked up on the way' : ''}${t.trailerPlan.where ? ` at ${t.trailerPlan.where}` : ''}.`);
    car.passengers.forEach((p) => L.push(`Pick up ${nameOf(p.id)} ${travel[p.id]?.pickupType === 'driver' ? 'at your house' : `at ${p.pickup.text || 'their pick-up spot'}`}${travel[p.id]?.pickupTime ? ` (${travel[p.id].pickupTime})` : ''}.`));
    L.push(`Then on to the ${dest}.`);
    L.push(`Directions: ${directionsUrl(car.route)}`);
  } else if (ride) {
    const p = ride.passengers.find((x) => x.id === id)!;
    L.push(`${nameOf(ride.driverId)} picks you up ${t.pickupType === 'driver' ? 'at their house' : `at ${p.pickup.text || 'your pick-up spot'}`}${t.pickupTime ? ` (${t.pickupTime})` : ''}, then on to the ${dest}.`);
  } else L.push(`Make your own way to the ${dest}.`);
  return L.join('\n');
}

/** Save Pre-Trip Itinerary (v0.16): saves the settings, the master driving itinerary, and each paddler's own itinerary on their profile. */
/**
 * Keeps the master driving itinerary and each paddler's own itinerary up to date by itself
 * (v0.29: no Save button). It writes only when something changed, a moment after the last edit,
 * and copies your own itinerary to your profile.
 */
function SavePreTrip() {
  const { store, plan, travel, people, nameOf, setup, me, meta, tripId } = useItin();
  const per: Record<string, string> = {};
  for (const p of people) per[p.id] = personalItinerary(p.id, plan, travel, nameOf);
  const master = planText(plan, setup, nameOf);
  const sig = JSON.stringify([master, per]);
  useEffect(() => {
    const saved = store.get<{ master?: string; perPaddler?: Record<string, string> }>('itin', 'preSaved');
    if (saved && JSON.stringify([saved.master, saved.perPaddler]) === sig) return;
    const t = setTimeout(() => {
      const at = new Date().toISOString();
      store.put('itin', 'preSaved', { at, by: me, master, perPaddler: per, setup });
      const myPid = me ? store.get<{ profileId?: string }>('person', me)?.profileId : undefined;
      const ps = profileStore();
      const prof = myPid ? ps.get<Profile>('profile', myPid) : undefined;
      if (prof && myPid && prof.itineraries?.[tripId]?.text !== per[me]) ps.put('profile', myPid, { ...prof, itineraries: { ...(prof.itineraries || {}), [tripId]: { trip: meta.name, text: per[me], at } } });
    }, 2500);
    return () => clearTimeout(t);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// ---------------------------------------------------------------- gear and pie stops
function StopsCard() {
  const { setup, plan, store, me, nameOf, stops, river } = useItin();
  const [found, setFound] = useState<{ type: 'gear' | 'pie'; list: Store[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<{ msg: string; near: Place; type: 'gear' | 'pie' } | null>(null);

  const search = async (type: 'gear' | 'pie') => {
    setBusy(type);
    setErr(null);
    // Fall back to the river's own put-in when nobody's route is mapped yet.
    const fallback: Place = hasCoords(plan.destination) ? plan.destination! : hasCoords(setup.putIn) ? setup.putIn! : river.accessPoints.putIn;
    let points: { pos: [number, number]; label: string }[] = [];
    if (type === 'gear') {
      for (const c of plan.cars) {
        const pts = c.route.filter(hasCoords).map(ll);
        samplesAlong(pts, 40).forEach((p) => points.push({ pos: p, label: `${nameOf(c.driverId)}'s route` }));
      }
      points = points.filter((_, i) => i % Math.max(1, Math.ceil(points.length / 14)) === 0);
    } else {
      const spots: [Place | undefined, string][] = [[setup.meetPlace, 'meeting place'], [setup.outfitter?.meet, 'shuttle'], [setup.putIn, 'put-in']];
      points = spots.filter(([p]) => hasCoords(p)).map(([p, l]) => ({ pos: ll(p as any), label: l }));
    }
    if (!points.length) points.push({ pos: ll(fallback as any), label: plan.destinationLabel || 'put-in' });
    try {
      const list = await findStores(type === 'gear' ? 'gear' : 'food', points, type === 'gear' ? 8 : 20);
      setFound({ type, list: list.slice(0, 40) });
    } catch {
      setErr({ type, near: fallback, msg: "The store search (OpenStreetMap) couldn't be reached from here." });
    }
    setBusy('');
  };
  const add = (type: 'gear' | 'pie', s: Store, forWho: 'all' | string[]) => store.add('stop', { type, store: s, for: forWho, addedBy: me });
  const gmaps = (type: 'gear' | 'pie', near: Place) => `https://www.google.com/maps/search/${encodeURIComponent(type === 'gear' ? 'outdoor gear store' : 'bakery')}/@${near.lat},${near.lng},11z`;

  return (
    <section className="card">
      <h2>Stops on the way</h2>
      <p className="muted small">Add stops and they're built into each driver's directions.</p>
      <div className="row wrap">
        <button onClick={() => search('gear')} disabled={!!busy}>{busy === 'gear' ? 'Searching…' : '🎒 Find Gear Stops'}</button>
        <button onClick={() => search('pie')} disabled={!!busy}>{busy === 'pie' ? 'Searching…' : '🥧 Find Pie Stops'}</button>
      </div>
      <p className="muted small"><strong>Gear Stop:</strong> paddling, outdoor and camping stores along the drivers' routes. <strong>Pie Stop:</strong> grocery stores, bakeries and markets near the meeting place, shuttle and put-in.</p>
      {err && <p className="warn small">{err.msg} <a href={gmaps(err.type, err.near)} target="_blank" rel="noreferrer">Search Google Maps instead</a></p>}

      {stops.length > 0 && (
        <>
          <h3>Planned stops</h3>
          <ul className="info">
            {stops.map((s) => (
              <li key={s.id} className="row spread wrap">
                <span>{s.type === 'gear' ? '🎒' : '🥧'} <a href={placeUrl({ text: s.store.name, lat: s.store.pos[0], lng: s.store.pos[1] })} target="_blank" rel="noreferrer">{s.store.name}</a> <span className="muted small">{s.store.address} · {s.for === 'all' ? 'all cars' : s.for.map(nameOf).join(', ')}</span></span>
                <button className="ghost small" onClick={() => store.remove('stop', s.id)}>Remove</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {found && (
        <>
          <h3>{found.type === 'gear' ? 'Gear Stops found' : 'Pie Stops found'} ({found.list.length})</h3>
          {!found.list.length && <p className="muted">Nothing found nearby on OpenStreetMap.</p>}
          <ul className="info stores">
            {found.list.map((s) => (
              <li key={s.id}>
                <div className="row spread wrap">
                  <div>
                    <strong>{s.name}</strong> <span className="tag">{s.kind}</span>
                    <div className="muted small">{s.address || ''}{s.near ? ` · ${fmtKm(s.km || 0)} from ${s.near}` : ''}{s.hours ? ` · ${s.hours}` : ''}</div>
                    <div className="small">{s.website && <a href={s.website} target="_blank" rel="noreferrer">Website</a>} {s.phone && <span>{s.phone}</span>}</div>
                  </div>
                  <div className="row">
                    <button className="small primary" onClick={() => add(found.type, s, 'all')}>Add for all cars</button>
                    {me && plan.cars.some((c) => c.driverId === me) && <button className="small" onClick={() => add(found.type, s, [me])}>Just my car</button>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">Store data from OpenStreetMap. Check hours before you go.</p>
        </>
      )}
      <Comments thread="stops" label="Stops on the way" />
    </section>
  );
}

// ======================================================================= ON THE RIVER
/** On the River: the Route Planner's days, filled in from it and editable here. */
export function OnRiverPage() {
  return (
    <div className="stack">
      <Timeline phases={['river']} title="On the river" addPhase="river" editRiver intro="Each day on the water. Tap the pencil to give a day its title and plans." empty="Set the trip dates and number of days first." />
      <PlanNotes keys={['route']} />
      <SafetyPage />
      <details className="card advanced-route">
        <summary><span><strong>Advanced: route, campsites and map</strong><span className="muted small"> Distances, put-in and take-out times, late arrivals and early departures</span></span></summary>
        <StillToDo match={/each day on the water/i} />
        <ComingAndGoing />
        <RouteDays onRiver />
      </details>
    </div>
  );
}

// ======================================================================= POST-TRIP
export function PostTripPage() {
  const it = useItin();
  const { setup, store, river, meta, tripId } = it;
  const { places } = useRiverPlaces();
  const last = store.get<RiverDay>('riverDay', String(meta.days - 1)) || {};
  const takeOut: Place = (setup.shuttle === 'yes' ? setup.takeOut : setup.putIn) || river.accessPoints.takeOut;
  const takeOutName = places[places.length - 1]?.name;
  return (
    <div className="stack">
      <section className="card">
        <h2>Take Out</h2>
        <dl className="facts">
          <dt>Where</dt><dd>{takeOutName || takeOut.text} <a href={placeUrl(takeOut)} target="_blank" rel="noreferrer">Map</a></dd>
          <dt>ETA off the river</dt><dd>{last.offRiverTime || <span className="muted">Set it on the last day under On the River › Advanced</span>}</dd>
          {last.shuttleWhere && <><dt>Shuttle pick-up</dt><dd>{last.shuttleWhere}{last.shuttleTime ? `, ${last.shuttleTime}` : ''}</dd></>}
        </dl>
        <p className="muted small">Shuttle back, rides home and places to stay on the way home are on the <button className="linkish" onClick={() => go(`trip/${tripId}/travel`)}>Travel tab</button>.</p>
      </section>
      <DebriefPage />
      <section className="card pointer-card">
        <div><strong>Trip report</strong><span className="muted small"> Write up the trip with photos and share it</span></div>
        <button className="tonal" onClick={() => go(`trip/${tripId}/report`)}>Open the trip report</button>
      </section>
    </div>
  );
}

function GettingHome() {
  const it = useItin();
  const { setup, setSetup, plan, nameOf, store, people, travel, me, river, meta } = it;
  const { places } = useRiverPlaces();
  const last = store.get<RiverDay>('riverDay', String(meta.days - 1)) || {};
  const takeOut: Place = (setup.shuttle === 'yes' ? setup.takeOut : setup.putIn) || river.accessPoints.takeOut;
  const takeOutName = places[places.length - 1]?.name;
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const setPost = (id: string, p: Partial<PostTravel>) => store.put('postTravel', id, { ...post[id], ...p });
  const home = buildReturn(plan, travel, post, people);
  const rental = store.get<RentalRec & { returnHow?: string; returnAt?: string }>('itin', 'rental');
  const hasRental = rental?.need === 'yes';
  const [showRental, setShowRental] = useState(false);
  const returnShuttle = (setup as Setup & { returnShuttle?: string }).returnShuttle || (setup.shuttle === 'yes' ? (setup.selfShuttle === 'yes' ? 'Self Shuttle' : 'Paid shuttle') : 'No shuttle');
  const accoms = useReservations().filter((r) => r.kind === 'Accommodation' && (!r.start || !meta.startDate || r.start >= meta.startDate));
  const [addAccom, setAddAccom] = useState('');
  const drivers = home.cars.map((c) => ({ id: c.driverId, name: nameOf(c.driverId) }));
  const rentalStop: Place | undefined = hasRental && rental?.returnHow === 'outfitter' && (rental.returnAt || rental.dropoff) ? { text: rental.returnAt || rental.dropoff || '' } : undefined;

  return (
    <>
      {hasRental && (
        <section className="card">
          <h3>Rental boats</h3>
        {hasRental && <button className="small" onClick={() => setShowRental(!showRental)}>🛶 Return Rentals</button>}
        {hasRental && (showRental || rental?.returnHow) && (
          <div className="indent">
            <Q label="Rental boats">
              <div className="chips">
                {([['takeout', 'Leave boats at take out'], ['outfitter', 'Return boats to outfitter']] as const).map(([v, l]) => <button key={v} className={'chip' + (rental?.returnHow === v ? ' on' : '')} onClick={() => store.put('itin', 'rental', { ...rental, returnHow: v })}>{l}</button>)}
              </div>
              {rental?.returnHow === 'outfitter' && <Field value={rental.returnAt ?? rental.dropoff} placeholder="Outfitter address" onSave={(returnAt) => store.put('itin', 'rental', { ...rental, returnAt })} />}
              {rental?.returnHow === 'outfitter' && <p className="muted small">The outfitter's address goes into the drive home.</p>}
            </Q>
          </div>
        )}
        </section>
      )}
      <section className="card">
        <h3>🚐 Shuttle</h3>
        <Choice value={returnShuttle} options={['Paid shuttle', 'Self Shuttle', 'No shuttle']} onChange={(v) => setSetup({ returnShuttle: v } as Partial<Setup>)} />
        {returnShuttle === 'Self Shuttle' && setup.putIn && setup.takeOut && (
          <p className="small">The vehicles left at the take-out{setup.shuttleDriverIds?.length ? ` (${setup.shuttleDriverIds.map(nameOf).join(', ')})` : ''} take the other drivers back to the put-in. <a href={directionsUrl([setup.takeOut, setup.putIn])} target="_blank" rel="noreferrer">Take-out to put-in</a></p>
        )}
        {returnShuttle === 'Paid shuttle' && <p className="small">Shuttle{setup.outfitter?.name ? ` with ${setup.outfitter.name}` : ''}{setup.outfitter?.contact ? ` (${setup.outfitter.contact})` : ''}. Vehicles wait at the {(setup.parkAt || 'take-out').toLowerCase()}.</p>}
        {returnShuttle === 'No shuttle' && <p className="small">No shuttle: the vehicles are at the put-in.</p>}
      </section>

      <section className="card planout">
        <h2>Ride home</h2>
        <p className="muted small">Built from everyone's return trip plans (Welcome questions), not assumed to match the trip up.</p>
        <div className="cars horizontal">
          {home.cars.map((c) => {
            const leg: Place[] = [takeOut, ...(rentalStop ? [rentalStop] : []), setup.postMeal, ...c.passengers.map((p) => p.drop), c.home].filter((x): x is Place => !!x?.text);
            return (
              <div className="car" key={c.driverId}>
                <div className="carrow"><span className="muted small">Driver</span><strong>{nameOf(c.driverId)}</strong></div>
                <div className="carrow"><span className="muted small">Headed to</span>{c.home?.text || <span className="warn">not set</span>}{c.away ? ' (not where they started)' : ''}</div>
                <div className="carrow"><span className="muted small">Passengers</span><span className="small">{c.takes ? (c.passengers.length ? c.passengers.map((p) => nameOf(p.id) + (p.changed ? ' (changed)' : '')).join(', ') : 'none') : 'No passengers or gear'}</span></div>
                {c.gear && <div className="carrow"><span className="muted small">Gear</span><span className="small">{c.gear}</span></div>}
                {home.full.includes(c.driverId) && <div className="warn small">More passengers than seats</div>}
                <ol className="routelist">{leg.map((p, i) => <li key={i}>{p.text}</li>)}</ol>
                <a className="button small primary" href={directionsUrl(leg)} target="_blank" rel="noreferrer">🧭 Drive home</a>
              </div>
            );
          })}
        </div>
        {!home.cars.length && <p className="muted small">No drivers yet. Paddlers answer the travel questions on the Pre-Trip page.</p>}
        {home.needRide.length > 0 && <p className="warn small">Still need a ride home: {home.needRide.map(nameOf).join(', ')}</p>}
        {home.own.length > 0 && <p className="small">Making their own way: {home.own.map(nameOf).join(', ')}</p>}
        {me && people.some((p) => p.id === me) && !plan.cars.some((c) => c.driverId === me) && (
          <Q label="Riding home with">
            <select value={post[me].rideHomeWith || ''} onChange={(e) => setPost(me, { rideHomeWith: e.target.value })}>
              <option value="">Worked out from the return plans</option>
              {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              <option value="own">Making my own way</option>
            </select>
          </Q>
        )}
      </section>

      <section className="card">
        <h3>🛏 Accommodations after the trip</h3>
        <Q label="Will you need accommodations on the way home?" by={it.by('postAccom')}>
          <YesNo value={setup.postAccom} onChange={(postAccom) => setSetup({ postAccom })} />
        </Q>
        {setup.postAccom === 'yes' && (
          <div className="indent">
            {accoms.length ? <ul className="info small">{accoms.map((r) => <li key={r.id}>🛏 {r.what || 'Accommodation'}{r.where ? `, ${r.where}` : ''}{r.start ? ` · ${r.start}` : ''}</li>)}</ul> : <p className="muted small">No accommodation reservation yet.</p>}
            {addAccom ? (
              <div className="resvcard">
                <ReservationForm value={store.get('reservation', addAccom) || { id: addAccom, kind: 'Accommodation' }} people={people} onChange={(r) => store.put('reservation', addAccom, r)} />
                <button className="small primary" onClick={() => setAddAccom('')}>Done</button>
              </div>
            ) : <button className="small" onClick={() => { const id = uid(); store.put('reservation', id, { id, kind: 'Accommodation', paidBy: me }); setAddAccom(id); }}>+ Add the accommodation reservation</button>}
          </div>
        )}
      </section>
    </>
  );
}


export default PreTripPage;
