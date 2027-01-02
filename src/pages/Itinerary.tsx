import { SafetyQuizCard } from '../components/SafetyQuiz';
import { fmtDistRound } from '../lib/units';
import { useEffect, useState } from 'react';
import { Choice, Field, PlaceField, Q, YesNo } from '../components/itin';
import { PersonSelect } from '../components/ui';
import { fmtKm } from '../lib/geo';
import { buildReturn, fmtTime, type Car, type Plan, type PostTravel, type RideOffer, type RiverDay, type Setup, type Travel } from '../lib/itinerary';
import { uid } from '../lib/store';
import { directionsUrl, findStores, geocode, hasCoords, ll, placeUrl, samplesAlong, type Place, type Store } from '../lib/places';
import { profileIdFor, profileStore, type Profile } from '../lib/profile';
import { useItin } from '../lib/useItin';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { ComingAndGoing, ProposedDates, ReservationCard, useReservations } from '../components/TripExtras';
import { RouteTop, RouteBottom, useRiverPlaces } from './Route';
import { ReservationForm } from './PlanTrip';
import { useTripSteps, type Step } from '../components/TripPrompts';
import { VehiclePicker, vehicleLabel } from '../components/Vehicles';
import { Welcome, WelcomePrompt, useTrailerOptions } from '../components/Welcome';
import type { RentalRec } from './Decisions';
import { Section } from '../components/ui';
import { Comments } from '../components/Comments';
import { Timeline } from '../components/Timeline';
import { DogsCard, PlanNotes, SkillsReview } from './Plan';
import { Dialog } from '../components/m3';
import { Avatar } from '../components/Avatar';
import { EditIcon } from '../components/ui';
import { DebriefPage, SafetyPage, TripDebrief } from './Logistics';
import { SetupCard, ShuttleCard } from './TripSetup';
import { StageChecklist } from '../components/Tasks';
import { TaskBoard } from '../components/TaskBoard';
import { PhotoAlbums } from '../components/PhotoAlbums';
import { useIsLeader } from './Dashboard';
import { VehiclesView } from '../components/VehicleLoad';

/** The same steps, as lines at the top of the Prep to-do list (v0.44). */
function PrepPrompts({ match }: { match: RegExp }) {
  const { tripId } = useTripCtx();
  const steps = useTripSteps().filter((s: Step) => match.test(s.text) && !s.done);
  if (!steps.length) return null;
  // Same row layout as the tasks below (v0.62). "Planner:" / "Everyone:" become the who label.
  return (
    <>
      {steps.map((s) => {
        const m = /^(Planner|Everyone|Leader):\s*/i.exec(s.text);
        const title = m ? s.text.slice(m[0].length) : s.text;
        return (
          <li key={s.text} className="t2 prompt">
            <div className="t2-tick"><span className="t2-ring" aria-hidden="true" /></div>
            <div className="t2-main">
              <div className="t2-title">{title.charAt(0).toUpperCase() + title.slice(1)}</div>
              {s.detail && <div className="t2-detail">{s.detail}</div>}
            </div>
            <div className="t2-side">
              {m && <span className="t2-who">{m[1] === 'Everyone' ? 'Everyone' : 'Trip leader'}</span>}
              <button className="outlined small t2-go" onClick={() => go(`trip/${tripId}/${s.tab}`)}>{s.button} ›</button>
            </div>
          </li>
        );
      })}
    </>
  );
}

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

const SHUTTLE_CHOICES = ['Yes (paid shuttle)', 'Yes, but Self shuttle', 'No'];
const shuttleChoice = (s: Setup) => (s.shuttle === 'no' ? 'No' : s.shuttle === 'yes' ? (s.selfShuttle === 'yes' ? 'Yes, but Self shuttle' : s.selfShuttle === 'no' ? 'Yes (paid shuttle)' : '') : '');
const PICKUP_LABEL: Record<string, string> = { driver: "at the driver's house", location: 'at a pick-up spot', carpool: 'at a carpool spot' };

// ======================================================================= PRE-TRIP
/**
 * Pre-trip (v0.40): two ways in. The trip set-up form (a step-by-step pop-up) and everyone's own
 * travel answers fill the page; every answer also shows here as text with a pencil to change it.
 * Holds what used to be the Travel tab: set-up, drivers and passengers, schedule, travel, stops.
 */
/** To do (v0.134): the pre-trip to do list on its own tab in Trip plan. */
export function GroupTodoPage() {
  return (
    <div className="stack">
      {/* v0.203: the to-do board (Waiting, Started, Needs review, Done), with cards and list views. */}
      <TaskBoard steps={/dates|crew|Pre-trip|getting there|boats/i} />
    </div>
  );
}

export function PreTripPage() {
  return (
    <div className="stack">
      <WelcomePrompt />
      {/* v0.114: the Trip set-up card is gone; its answers live in the Shuttle and Accommodations cards. */}
      <ShuttleCard />
      <AccomCard when="before" />
      <PreTrip />
      <DogsCard />
      <SafetyQuizCard />
      <SkillsReview />
      {/* v0.164: the Reservations card left Pre-trip; reservations live in Trip details › Reservations. */}
    </div>
  );
}

/** The old Travel tab's address now opens Pre-trip (App.tsx MOVED); kept for old imports. */
export const TravelPage = PreTripPage;

function PreTrip() {
  const it = useItin();
  const { setup, setSetup, by, river, people, me, nameOf, plannerId, store, travel, plan } = it;
  const presets: Place[] = [river.accessPoints.putIn, river.accessPoints.takeOut];
  const leader = useIsLeader();
  const isPlanner = (!!me && me === plannerId) || leader;
  const [welcome, setWelcome] = useState(false);
  // Cards stay on screen for this visit once shown, so a card doesn't vanish while someone is finishing it.
  const [shown, setShown] = useState<string[]>([]);
  const nowMissing = people.filter((p) => travelMissing(travel[p.id]).length).map((p) => p.id);
  useEffect(() => { if (nowMissing.some((id) => !shown.includes(id))) setShown((s) => [...s, ...nowMissing.filter((id) => !s.includes(id))]); }, [nowMissing.join(), shown]);
  const missing = people.filter((p) => nowMissing.includes(p.id) || shown.includes(p.id));
  const toggle = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list || []), id]);

  return (
    <>
      {/* v0.101: the travel schedule sits in each driver's card, and the summaries in Transportation. */}
      <PlanSummary plan={plan} />
      {welcome && <Welcome onClose={() => setWelcome(false)} />}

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

/** Who's driving, and how many passengers each can take (v0.44). Changes the same travel answers. */
function DriversDialog({ onClose }: { onClose: () => void }) {
  const { people, travel, setTravel } = useItin();
  return (
    <Dialog open onClose={onClose} title="Drivers" supporting="Tick everyone who's driving. The plan matches passengers to drivers from these and everyone's travel answers.">
      <ul className="driver-edit">
        {people.map((p) => {
          const t = travel[p.id] || {};
          const on = t.drive === 'yes';
          return (
            <li key={p.id}>
              <label className="check"><input type="checkbox" checked={on} onChange={(e) => setTravel(p.id, e.target.checked ? { drive: 'yes', needRide: '' } : { drive: 'no' })} /> {p.name}</label>
              {on && <label className="small seats">Passenger seats <input className="tiny" type="number" min={0} max={8} value={t.seats ?? ''} onChange={(e) => setTravel(p.id, { seats: e.target.value === '' ? undefined : Math.max(0, Math.min(8, +e.target.value)) })} /></label>}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/**
 * Individual travel summaries (v0.44): one plain sentence per paddler on how they get to the trip
 * and home again, built from their travel answers and the driving plan. Anyone can rewrite a
 * sentence with its pencil; "Back to automatic" returns to the worked-out one.
 */
/** One sentence on how a paddler gets to the trip and home (v0.44), or what someone typed over it. */
export function useTravelSentence() {
  const { people, plan, travel, nameOf, store } = useItin();
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const home = buildReturn(plan, travel, post, people);
  const first = (id?: string) => nameOf(id).split(' ')[0];
  const auto = (id: string) => {
    const n = first(id);
    const t = travel[id] || {};
    const car = plan.cars.find((c) => c.driverId === id);
    const ride = plan.cars.find((c) => c.passengers.some((p) => p.id === id));
    let there = '';
    if (car) there = `${n} is driving${car.start?.text ? ` from ${car.start.text}` : ''}${car.passengers.length ? `, picking up ${car.passengers.map((p) => first(p.id)).join(' and ')}` : ''}`;
    else if (ride) { const p = ride.passengers.find((x) => x.id === id)!; const at = t.pickupType === 'driver' ? ` at ${first(ride.driverId)}'s place` : p.pickup?.text ? ` at ${p.pickup.text}` : ''; there = `${n} is being picked up${at} by ${first(ride.driverId)}`; }
    else if (t.drive === 'no' && t.needRide === 'no') there = `${n} is making their own way there`;
    else if (t.drive || t.needRide) there = `${n} still needs a ride there`;
    else there = `${n} hasn't said how they're getting there yet`;
    const hc = home.cars.find((c) => c.driverId === id);
    const hr = home.cars.find((c) => c.passengers.some((p) => p.id === id));
    let back = '';
    if (hc) back = `drives home${hc.home?.text ? ` to ${hc.home.text}` : ''}${hc.passengers.length ? ` with ${hc.passengers.map((p) => first(p.id)).join(' and ')}` : ''}`;
    else if (hr) { const p = hr.passengers.find((x) => x.id === id)!; back = `will be dropped off${p.drop?.text ? ` at ${p.drop.text}` : ''} by ${first(hr.driverId)} at the end of the trip`; }
    else if (home.own.includes(id)) back = 'is making their own way home';
    else if (home.needRide.includes(id)) back = 'still needs a ride home';
    return back ? `${there}, and ${back}.` : `${there}.`;
  };
  const own = (id: string) => store.get<{ text?: string }>('travelSummary', id)?.text;
  return { auto, own, text: (id: string) => own(id) || auto(id) };
}

function TravelSummaries() {
  const { people, store, me } = useItin();
  const { auto } = useTravelSentence();
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [answers, setAnswers] = useState(false);
  return (
    <div className="travelsums-part">
      <div className="row spread wrap">
        <h3>Individual travel summaries</h3>
        {me && people.some((p) => p.id === me) && <button className="text-btn small" onClick={() => setAnswers(true)}>My travel answers</button>}
      </div>
      <p className="muted small">Built from everyone's travel answers (in My details) and the driving plan. Use the pencil to change a summary.</p>
      <ul className="travel-sums">
        {people.map((p) => {
          const own = store.get<{ text?: string }>('travelSummary', p.id)?.text;
          return (
            <li key={p.id}>
              <Avatar name={p.name} photo={(p as { photo?: string }).photo} size={30} />
              {edit === p.id ? (
                <span className="ts-edit">
                  <textarea rows={2} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} />
                  <span className="row">
                    <button className="filled small" onClick={() => { if (draft.trim()) store.put('travelSummary', p.id, { text: draft.trim() }); setEdit(null); }}>Save</button>
                    {own && <button className="text-btn small" onClick={() => { store.remove('travelSummary', p.id); setEdit(null); }}>Back to automatic</button>}
                    <button className="text-btn small" onClick={() => setEdit(null)}>Cancel</button>
                  </span>
                </span>
              ) : (
                <>
                  <span className="ts-text">{own || auto(p.id)}</span>
                  <button className="icon-btn sm" aria-label={`Edit ${p.name}'s travel summary`} title="Edit" onClick={() => { setDraft(own || auto(p.id)); setEdit(p.id); }}><EditIcon /></button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {answers && <Welcome onClose={() => setAnswers(false)} />}
    </div>
  );
}

/** Drivers and passengers, side by side: driver, starting point, passengers, gear, and a trailer tab under each vehicle. */
function PlanSummary({ plan }: { plan: Plan }) {
  const { setup, setSetup, nameOf, travel, setTravel, me, plannerId } = useItin();
  const o = setup.outfitter || {};
  const groupLeg: Place[] = [plan.destination, setup.shuttle === 'yes' && setup.selfShuttle === 'no' && plan.destinationLabel !== 'Shuttle meeting point' ? o.meet : null, plan.destination !== setup.putIn ? setup.putIn : null].filter((x): x is Place => !!x?.text);
  const [copied, setCopied] = useState(false);
  const [editDrivers, setEditDrivers] = useState(false);
  const [travelFor, setTravelFor] = useState<string | null>(null);
  // v0.164: a driver's start that was saved as text only (offline, or the lookup failed) is looked up
  // again here and saved with its map point, so the route and leave time can be worked out.
  useEffect(() => {
    let off = false;
    for (const c of plan.cars) {
      const st = travel[c.driverId]?.start;
      if (!st?.text || hasCoords(st)) continue;
      geocode(st.text).then((pos) => { if (pos && !off) setTravel(c.driverId, { start: { ...st, lat: pos[0], lng: pos[1] } }); }).catch(() => { /* stays as text */ });
    }
    return () => { off = true; };
  }, [plan.cars.map((c) => `${c.driverId}:${travel[c.driverId]?.start?.text || ''}`).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = planText(plan, setup, nameOf);
  const self = setup.shuttle === 'yes' && setup.selfShuttle === 'yes';

  return (
    <section className="card planout">
      <div className="row spread wrap">
        <h2><span className="h-ic" aria-hidden="true">🚗</span>Transportation</h2>
        <button className="small" onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Copied' : 'Copy plan as text'}</button>
      </div>
      {!plan.destination && <p className="muted">Go through the trip set-up above to build the plan.</p>}
      {plan.warnings.map((w) => <div key={w} className="banner">⚠ {w}</div>)}
      <RideSuggestions plan={plan} />

      {/*
        v0.160: one list of drivers and vehicles (the vehicle cards), at the top. Each card's Travel plan
        button opens the driving details that used to fill the separate driver cards: starting point,
        pick-ups, trailer, leave time, route and schedule. Names, vehicle, seats and boat counts are on
        the card itself, so they aren't repeated in the window.
      */}
      <div className="row spread wrap"><h3>Drivers and vehicles</h3><button className="icon-btn sm" aria-label="Edit the drivers" title="Edit the drivers" onClick={() => setEditDrivers(true)}><EditIcon /></button></div>
      {editDrivers && <DriversDialog onClose={() => setEditDrivers(false)} />}
      {plan.cars.length === 0 ? <p className="muted">No drivers yet.</p> : <p className="muted small">Who rides in each vehicle, and which canoe goes on which roof rack or trailer. Boats can also be loaded from each boat's card on the Boats page.</p>}
      <VehiclesView bare cardExtra={(id) => { const c = plan.cars.find((x) => x.driverId === id); return c ? (
        <button type="button" className="outlined small vl-travelbtn" onClick={() => setTravelFor(id)}>
          🧭 Travel plan{c.warnings.length ? <span className="vl-warnpip" title={c.warnings.join(' ')}> ⚠</span> : null}
        </button>
      ) : null; }} />
      {(() => { const c = plan.cars.find((x) => x.driverId === travelFor); if (!c) return null; const t = travel[c.driverId] || {}; return (
        <Dialog open closeX wide onClose={() => setTravelFor(null)} title={`${nameOf(c.driverId).split(' ')[0]}'s travel plan`}
          supporting={t.vehicle ? vehicleLabel(t.vehicle) : undefined}
          footer={<><span className="spacer" /><a className="button outlined" href={directionsUrl(c.route)} target="_blank" rel="noreferrer">🧭 Open in Google Maps</a><button type="button" className="filled" onClick={() => setTravelFor(null)}>Done</button></>}>
          <div className="car travelplan">
            {c.warnings.map((w) => <div key={w} className="warn small">{w}</div>)}
            <div className="carrow"><span className="muted small">Starting point</span>{c.start.text ? (hasCoords(c.start) ? <a href={placeUrl(c.start)} target="_blank" rel="noreferrer">{c.start.text}</a> : c.start.text) : <span className="warn">not set</span>}</div>
            {c.passengers.length > 0 && (
              <div className="carrow"><span className="muted small">Pick-ups</span>
                <ul className="small">{c.passengers.map((p) => { const pt = travel[p.id] || {}; return <li key={p.id}>{nameOf(p.id)} <span className="muted">{pt.pickupType ? PICKUP_LABEL[pt.pickupType] : 'pick-up type not set'}{pt.pickupType !== 'driver' && p.pickup.text ? ` (${p.pickup.text})` : ''}{pt.pickupTime ? `, ${pt.pickupTime}` : ''}</span></li>; })}</ul>
              </div>
            )}
            {c.gearSpace ? <div className="carrow"><span className="muted small">Gear space</span><span className="small">{c.gearSpace}</span></div> : null}
            <TrailerTab driverId={c.driverId} canEdit={c.driverId === me || me === plannerId} t={t} onChange={(trailerPlan) => setTravel(c.driverId, { trailerPlan })} />
            {c.leaveAt && <div className="small"><strong>Leave by {fmtTime(c.leaveAt)}</strong> <span className="muted">(estimate)</span></div>}
            <div className="carrow"><span className="muted small">Route</span>
              <ol className="routelist">
                {c.route.map((p, i) => (
                  <li key={i}>{i === 0 ? 'Start: ' : i === c.route.length - 1 ? `${plan.destinationLabel}: ` : ''}{hasCoords(p) ? <a href={placeUrl(p)} target="_blank" rel="noreferrer">{p.text}</a> : p.text || '?'}</li>
                ))}
              </ol>
            </div>
            <CarSchedule c={c} />
          </div>
        </Dialog>
      ); })()}
      {/* Moved into the Pending issues box with the unloaded boats (v0.163). */}

      <TravelSummaries />
      <Comments thread="pretrip-plan" label="Transportation" />
    </section>
  );
}

/**
 * Suggested rides (v0.132). The planner suggests the driver with the smallest detour for each
 * paddler who needs a ride, but nobody is put in a car until the driver and the passenger both
 * accept. Leaders can accept for both. "No thanks" from either side drops that pairing, and the
 * next-best driver is suggested instead.
 */
function RideSuggestions({ plan }: { plan: Plan }) {
  const { store, me, nameOf, travel, setTravel } = useItin();
  const leader = useIsLeader();
  if (!plan.suggestions.length) return null;
  const idOf = (r: string, d: string) => `${r}:${d}`;
  const offer = (r: string, d: string) => store.get<RideOffer>('rideOffer', idOf(r, d)) || { rider: r, driver: d };
  const answer = (r: string, d: string, patch: Partial<RideOffer>) => {
    const next = { ...offer(r, d), ...patch };
    if (next.riderOk && next.driverOk) {
      setTravel(r, { rideWith: d });
      next.acceptedBy = me || undefined;
    }
    store.put('rideOffer', idOf(r, d), next);
  };
  const first = (id: string) => nameOf(id).split(' ')[0];
  return (
    <div className="ride-sugs">
      <h3>Suggested rides</h3>
      <p className="muted small">Matched by the smallest detour for the driver. A ride is set once the driver and the passenger both accept.</p>
      <ul>
        {plan.suggestions.map(({ riderId: r, driverId: d, extraKm }) => {
          const o = offer(r, d);
          const pick = travel[r]?.pickupType === 'driver' ? 'from the driver\'s place' : travel[r]?.pickup?.text ? `from ${travel[r]!.pickup!.text}` : '';
          const mine = me === r ? 'riderOk' : me === d ? 'driverOk' : null;
          return (
            <li key={r} className="ride-sug">
              <div className="ride-sug-main">
                <strong>{first(r)} rides with {first(d)}</strong>
                <span className="muted small">{[pick, extraKm != null ? `about ${fmtDistRound(extraKm)} out of ${first(d)}'s way` : ''].filter(Boolean).join(' · ')}</span>
                <span className="ride-sug-st small">
                  <span className={o.driverOk ? 'ok' : 'wait'}>{o.driverOk ? '✓' : '…'} {first(d)} {o.driverOk ? 'accepted' : 'hasn\'t answered'}</span>
                  <span className={o.riderOk ? 'ok' : 'wait'}>{o.riderOk ? '✓' : '…'} {first(r)} {o.riderOk ? 'accepted' : 'hasn\'t answered'}</span>
                </span>
              </div>
              <div className="row wrap ride-sug-act">
                {mine && !o[mine] && <button className="filled small" onClick={() => answer(r, d, { [mine]: true })}>Accept</button>}
                {leader && (
                  <button className={mine ? 'text-btn small' : 'outlined small'} onClick={() => answer(r, d, { riderOk: true, driverOk: true })}>Accept for both</button>
                )}
                {(mine || leader) && <button className="text-btn small" onClick={() => store.put('rideOffer', idOf(r, d), { ...o, declined: true, declinedBy: me || undefined })}>No thanks</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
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
function CarSchedule({ c }: { c: Car }) {
  const { plan, travel, setTravel, setup, setSetup, nameOf } = useItin();
  const arrive = plan.destinationLabel === 'Meeting place' ? setup.meetDateTime : plan.destinationLabel === 'Shuttle meeting point' ? setup.outfitter?.dateTime : undefined;
  const t = travel[c.driverId] || {};
  return (
    <div className="schedule carrow">
      <span className="muted small">🕒 Travel schedule</span>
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

/** Save Pre-trip Itinerary (v0.16): saves the settings, the master driving itinerary, and each paddler's own itinerary on their profile. */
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
      <GettingHome />
      <DebriefPage />
      <PhotoAlbums />
      <TripDebrief />
      {/* v0.101: the two shortcuts go last. */}
      <section className="card pointer-card">
        <div><strong>Settle up</strong><span className="muted small"> Who owes whom is worked out on the Costs page</span></div>
        <button className="tonal" onClick={() => go(`trip/${tripId}/costs`)}>Go to Costs</button>
      </section>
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
  const returnShuttle = ((setup as Setup & { returnShuttle?: string }).returnShuttle || '').replace('Self Shuttle', 'Self shuttle') || (setup.shuttle === 'yes' ? (setup.selfShuttle === 'yes' ? 'Self shuttle' : 'Paid shuttle') : 'No shuttle');
  const drivers = home.cars.map((c) => ({ id: c.driverId, name: nameOf(c.driverId) }));
  const rentalStop: Place | undefined = hasRental && rental?.returnHow === 'outfitter' && (rental.returnAt || rental.dropoff) ? { text: rental.returnAt || rental.dropoff || '' } : undefined;

  return (
    <>
      {hasRental && (
        <section className="card">
          <h2>Rental boats</h2>
        {hasRental && <button className="small" onClick={() => setShowRental(!showRental)}>Return rentals</button>}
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
      <section className="card planout">
        <h2><span className="h-ic" aria-hidden="true">🏠</span>The ride home</h2>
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
        {!home.cars.length && <p className="muted small">No drivers yet. Paddlers answer the travel questions on the Pre-trip page.</p>}
        {home.needRide.length > 0 && <p className="warn small">Still need a ride home: {home.needRide.map(nameOf).join(', ')}</p>}
        {home.own.length > 0 && <p className="small">Making their own way: {home.own.map(nameOf).join(', ')}</p>}
        {me && people.some((p) => p.id === me) && !plan.cars.some((c) => c.driverId === me) && (
          <div className="ride-pick">
            {/* v0.109: chosen with SRO pill buttons instead of a plain drop-down. */}
            <p className="field-label">I'm riding home with</p>
            <div className="ride-chips" role="radiogroup" aria-label="Riding home with">
              {[...drivers, { id: 'own', name: 'Making my own way' }].map((d) => {
                const on = (post[me].rideHomeWith || '') === d.id;
                const person = d.id && d.id !== 'own' ? people.find((p) => p.id === d.id) as { photo?: string } | undefined : undefined;
                return (
                  <button key={d.id || 'auto'} type="button" role="radio" aria-checked={on} className={'ride-chip' + (on ? ' on' : '')} title={on ? 'Tap again to clear' : undefined} onClick={() => setPost(me, { rideHomeWith: on ? '' : d.id })}>
                    {d.id && d.id !== 'own' ? <Avatar name={d.name} photo={person?.photo} size={26} /> : <span className="rc-ic" aria-hidden="true">{d.id === 'own' ? '🚶' : '🔄'}</span>}
                    {d.name}
                  </button>
                );
              })}
            </div>
            {/* v0.166: nothing picked is the default, said in a quiet line rather than a big selected button. */}
            {!post[me].rideHomeWith && <p className="muted small ride-auto">Not picked, so it's worked out from the return plans.</p>}
          </div>
        )}
        <Comments thread="post:rideHome" label="Ride home" />
      </section>

      <AccomCard when="after" />
    </>
  );
}

/**
 * Accommodations before or after the trip (v0.114): the same card on Pre-trip and Post-trip. Places
 * added here are reservations (so they show in Reservations too), marked for before or after.
 * Older ones with no mark go by their date: before the trip starts, or not.
 */
function AccomCard({ when }: { when: 'before' | 'after' }) {
  const { store, people, me, meta, setup } = useItin();
  const start = meta.startDate as string | undefined;
  // A place named in the old Trip set-up form still shows until it's added here properly.
  const old = when === 'before' ? (setup.accom === 'yes' ? setup.accomPlace?.text : '') : (setup.postAccom === 'yes' ? setup.postAccomPlace?.text : '');
  const side = (r: { when?: string; start?: string }) => r.when || (r.start && start && r.start < start ? 'before' : 'after');
  // v0.163: a blank one (opened, then closed without filling in) doesn't count; it showed as a bare "Accommodation".
  const filled = (r: { what?: string; where?: string; start?: string; end?: string; cost?: unknown; notes?: string; conf?: string }) => !!(r.what || r.where || r.start || r.end || r.cost || r.notes || r.conf);
  const accoms = useReservations().filter((r) => r.kind === 'Accommodation' && side(r as { when?: string; start?: string }) === when && filled(r as never));
  const [addAccom, setAddAccom] = useState('');
  // v0.131: the crew can say no accommodations are needed, so the card reads as settled.
  const none = !!store.get<{ none?: boolean }>('itin', `accomNone-${when}`)?.none;
  const setNone = (v: boolean) => store.put('itin', `accomNone-${when}`, { none: v });
  return (
    <section className="card accomcard">
      <h2><span className="h-ic" aria-hidden="true">🛏</span>Accommodations {when} the trip</h2>
      {accoms.length || old ? <ul className="info small">{!accoms.length && old && <li>🛏 {old}</li>}{accoms.map((r) => <li key={r.id}>🛏 {r.what || 'Accommodation'}{r.where ? `, ${r.where}` : ''}{r.start ? ` · ${r.start}` : ''}</li>)}</ul>
        : !addAccom && (none
          ? <div className="accom-none">{/* v0.205.18: plain text and a pencil to change it. */}<span>No accommodations needed.</span><button type="button" className="icon-btn sm" aria-label={`Change: accommodations ${when} the trip`} title="Change" onClick={() => setNone(false)}><EditIcon /></button></div>
          : <p className="muted">No {when === 'before' ? 'pre' : 'post'}-trip accommodations added yet.</p>)}
      {addAccom ? (
        <div className="resvcard accom-form">
          <ReservationForm value={store.get('reservation', addAccom) || { id: addAccom, kind: 'Accommodation' }} people={people} onChange={(r) => store.put('reservation', addAccom, { ...r, when })} />
          <div className="row card-actions"><button className="filled small" onClick={() => { const r = store.get('reservation', addAccom); if (!r || !filled(r as never)) store.remove('reservation', addAccom); setAddAccom(''); }}>Done</button></div>
        </div>
      ) : !none && (
        <div className="row wrap card-actions">
          <button className="tonal small" onClick={() => { const id = uid(); store.put('reservation', id, { id, kind: 'Accommodation', paidBy: me, when }); setAddAccom(id); }}>+ Add accommodation details</button>
          {!accoms.length && !old && !none && <button className="text-btn small" onClick={() => setNone(true)}>Not needed for this trip</button>}
        </div>
      )}
      <Comments thread={`accom:${when}`} label={`Accommodations ${when} the trip`} />
    </section>
  );
}

export default PreTripPage;
