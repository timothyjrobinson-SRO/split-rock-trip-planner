/**
 * Builds the pre-trip / post-trip travel plan from the Planner's answers (trip setup) and each
 * paddler's own answers (start point, driving, needs a ride). Pure functions: no UI here.
 */
import type { LatLng, River } from '../data/rivers';
import type { Vehicle } from './profile';
import { haversine } from './geo';
import { detour, driveEstimate, hasCoords, ll, orderPickups, type Place, type Store } from './places';

export type YN = 'yes' | 'no' | '';

export type Setup = {
  putIn?: Place;
  takeOut?: Place;
  /** The shuttle card's From and To when a leader changes them (v0.114). */
  shuttleFrom?: Place;
  shuttleTo?: Place;
  shuttle?: YN;
  selfShuttle?: YN;
  /** Paid shuttle kind (v0.42): 'relocate' = the company moves your vehicles to the take-out while you paddle (no meeting). */
  shuttleKind?: 'meet' | 'relocate';
  shuttleVehicles?: number;
  shuttleDriverIds?: string[];
  arranged?: YN;
  /** Paid shuttle (v0.16): is one of the group's vehicles used, and whose? */
  shuttleOwnVehicle?: YN;
  shuttleOwnDriver?: string;
  /** Self shuttle (v0.16): the vehicle that drives the drivers back after leaving cars at the take-out, and how long the run takes. */
  dropOffDriver?: string;
  shuttleLength?: string;
  outfitter?: { name?: string; driver?: string; contact?: string; meet?: Place; dateTime?: string; capacity?: string; cost?: string };
  parkAt?: string; // where cars wait when an outfitter runs the shuttle
  accom?: YN;
  accomType?: string;
  accomPlace?: Place;
  accomCost?: string;
  accomRes?: string;
  accomNight?: string;
  meet?: YN;
  meetPlace?: Place;
  meetDateTime?: string;
  launchTime?: string;
  // On the river
  customRiver?: string;
  tripLength?: 'Day paddle' | 'Overnight' | '';
  dayHours?: string;
  nights?: number;
  campsitesDecided?: YN;
  // Post-trip
  postAccomCost?: string;
  postAccomRes?: string;
  gearPlan?: YN;
  gearPlanText?: string;
  // On the river / post-trip planner questions
  homeContact?: string;
  overdue?: string;
  /** Anything else in the safety plan: group rules, signals, who leads and sweeps (v0.51). */
  safetyNotes?: string;
  /** Flatwater trips (v0.127): the group's rules for wind and big-lake crossings. */
  windRules?: string;
  /** When the group checks in with the people at home (v0.127, float plan). */
  checkIns?: string;
  satDevice?: string;
  takeOutTime?: string;
  postAccom?: YN;
  postAccomPlace?: Place;
  postMeal?: Place;
  answeredBy?: Record<string, string>;
  /** The trip set-up form was finished (v0.40). */
  setupDone?: boolean;
  /** Free text about the shuttle: its name, contact and other details (v0.41). */
  shuttleNotes?: string;
  /** Shuttle cost and who paid it (v0.43); it goes into Costs. */
  shuttleCost?: string;
  shuttlePaidBy?: string;
};

/** A borrowed trailer (v0.16): whose, and whether it's picked up in advance or on the way. */
export type TrailerPlan = { ownerId?: string; trailerId?: string; name?: string; boats?: number; pickup?: 'advance' | 'enroute' | ''; where?: string; time?: string };

export type Travel = {
  start?: Place;
  /** The vehicle the driver is bringing (v0.16), picked from their profile or added on the trip. */
  vehicle?: Vehicle;
  /** Their own trailer, or one borrowed from a paddling partner (v0.16). */
  trailerPlan?: TrailerPlan;
  /** Passengers (v0.16): picked up at the driver's house, at a specific location, or at a carpool spot; and when. */
  pickupType?: 'driver' | 'location' | 'carpool' | '';
  pickupTime?: string;
  /** Answered the Welcome to the Trip questionnaire (v0.16). */
  welcomed?: boolean;
  /** Welcome: bringing children / a dog on this trip (v0.17, note 103). */
  bringKids?: 'yes' | 'no';
  bringDogs?: 'yes' | 'no';
  /** Welcome: would rather sleep in a hammock (v0.17, note 96). */
  hammock?: boolean;
  /** Boat (v0.16): bringing my own / in a boat already going / need to rent or borrow. */
  boat?: 'yes' | 'no' | 'rent' | '';
  boatId?: string;
  inBoat?: string;
  borrowFrom?: string;
  /** Base camping: arriving late or leaving early (v0.16), as dates. */
  arriveDate?: string;
  departDate?: string;
  drive?: YN;
  seats?: number; // passengers they can take (not counting the driver)
  gearSpace?: string;
  roofBoats?: number;
  trailer?: YN;
  roughRoads?: YN;
  needRide?: YN;
  pickup?: Place;
  rideWith?: string; // manual choice of driver (or an accepted suggestion, v0.132)
  /** Driving themselves but willing to carpool or meet up on the way (v0.11). */
  carpool?: YN;
  meetPlace?: Place;
  meetTime?: string;
  leaveFrom?: string;
  notes?: string;
};

/** Each paddler's check of the auto-built ride home. */
export type PostTravel = { correct?: YN; rideHomeWith?: string; notGoingHome?: boolean; destination?: Place; note?: string;
  /** Return trip plans (v0.16, Welcome questionnaire). */
  backToStart?: YN;
  /** Drivers not going back: can they take riders or gear? */
  facilitate?: 'no' | 'drops' | 'gear' | 'both' | '';
  returnGear?: string;
  /** Riders: a ride home, a drop-off somewhere, or their own way. */
  homeNeed?: 'ride' | 'dropoff' | 'own' | '';
};

export type StopPick = { type: 'gear' | 'pie'; store: Store; for: 'all' | string[]; addedBy?: string };

export const GEAR_SPACE = ['None', 'Some', 'Lots'];
export const ACCOM_TYPES = ["Staying at a friend's", 'Camping', 'Motel', 'Shuttle yard'];

/** A suggested ride's answers (v0.132), id "rider:driver". Both yes = the ride is set. */
export type RideOffer = { rider: string; driver: string; riderOk?: boolean; driverOk?: boolean; declined?: boolean; declinedBy?: string; acceptedBy?: string };

export type Car = {
  driverId: string;
  start: Place;
  passengers: { id: string; pickup: Place; manual: boolean }[];
  route: Place[]; // start, pick-ups, stops, meeting, destination
  km: number;
  minutes: number;
  leaveAt?: Date;
  seatsLeft: number;
  roofBoats: number;
  /** Boats on the trailer, if it brings one. */
  trailerBoats: number;
  gearSpace?: string;
  warnings: string[];
};

export type Plan = {
  destination: Place | null;
  destinationLabel: string;
  cars: Car[];
  unassigned: { id: string; reason: string }[];
  /**
   * Suggested rides (v0.132): the closest driver for each rider without one. Nothing is assigned
   * until both the driver and the passenger accept (or a leader accepts for them).
   */
  suggestions: { riderId: string; driverId: string; extraKm?: number }[];
  notAnswered: string[];
  paddlers: number;
  boatsNeeded: number;
  roofSpace: number;
  parking: { place: string; vehicles: number; paid: boolean; rule: string }[];
  permits: number;
  shuttleRun: Place[] | null;
  warnings: string[];
};

const where = (t?: Travel) => (t?.needRide === 'yes' && hasCoords(t.pickup) ? t.pickup : t?.start);

/** The place every car is heading to before the put-in (meeting place > accommodation > outfitter > put-in). */
export function destinationOf(s: Setup): { place: Place | null; label: string } {
  if (s.meet === 'yes' && s.meetPlace?.text) return { place: s.meetPlace, label: 'Meeting place' };
  if (s.accom === 'yes' && s.accomPlace?.text) return { place: s.accomPlace, label: 'Accommodation' };
  if (s.shuttle === 'yes' && s.selfShuttle === 'no' && s.shuttleKind !== 'relocate' && s.outfitter?.meet?.text) return { place: s.outfitter.meet, label: 'Shuttle meeting point' };
  if (s.putIn?.text) return { place: s.putIn, label: 'Put-in' };
  return { place: null, label: '' };
}

export function buildPlan(opts: {
  setup: Setup;
  travel: Record<string, Travel>;
  people: { id: string; name: string }[];
  stops: StopPick[];
  river: River;
  /** Boats going on the trip that need carrying (v0.16). */
  boatsGoing?: number;
  /** Rider:driver pairs someone turned down (v0.132), so they aren't suggested again. */
  declined?: Set<string>;
}): Plan {
  const { setup, travel, people, stops, river } = opts;
  const { place: dest, label: destLabel } = destinationOf(setup);
  const destLL = hasCoords(dest) ? ll(dest) : null;
  const warnings: string[] = [];

  const drivers = people.filter((p) => travel[p.id]?.drive === 'yes');
  const riders = people.filter((p) => travel[p.id]?.drive !== 'yes' && travel[p.id]?.needRide === 'yes');
  const notAnswered = people.filter((p) => !travel[p.id]?.drive && !travel[p.id]?.needRide).map((p) => p.id);

  const cars: Car[] = drivers.map((d) => {
    const t = travel[d.id];
    const seats = t.vehicle?.passengers ?? t.seats ?? 0;
    const roof = t.vehicle?.roofBoats ?? t.roofBoats ?? 0;
    return { driverId: d.id, start: t.start || { text: '' }, passengers: [], route: [], km: 0, minutes: 0, seatsLeft: Math.max(0, seats), roofBoats: roof, trailerBoats: t.trailerPlan?.trailerId || t.trailerPlan?.name ? t.trailerPlan.boats || 0 : 0, gearSpace: t.gearSpace, warnings: [] };
  });

  // 1. Manual choices first
  const unassigned: Plan['unassigned'] = [];
  const pending: typeof riders = [];
  for (const r of riders) {
    const t = travel[r.id];
    const car = t.rideWith && cars.find((c) => c.driverId === t.rideWith);
    if (car) {
      car.passengers.push({ id: r.id, pickup: where(t) || { text: '' }, manual: true });
      car.seatsLeft--;
    } else pending.push(r);
  }
  // 2. Then the farthest-away riders pick the car with the smallest detour
  pending.sort((a, b) => {
    const pa = where(travel[a.id]);
    const pb = where(travel[b.id]);
    if (!destLL || !hasCoords(pa) || !hasCoords(pb)) return 0;
    return haversine(ll(pb), destLL) - haversine(ll(pa), destLL);
  });
  // v0.132: suggestions only. Seats are counted as if the suggestions were taken, so two riders
  // aren't both pointed at the last seat; the real cars change only when a ride is accepted.
  const suggestions: Plan['suggestions'] = [];
  const free = new Map(cars.map((c) => [c.driverId, c.seatsLeft]));
  for (const r of pending) {
    const pos = where(travel[r.id]);
    const open = cars.filter((c) => (free.get(c.driverId) || 0) > 0 && !opts.declined?.has(`${r.id}:${c.driverId}`));
    if (!open.length) {
      unassigned.push({ id: r.id, reason: cars.some((c) => (free.get(c.driverId) || 0) > 0) ? 'No other driver to suggest' : 'No seats left in any car' });
      continue;
    }
    let best = open[0];
    let extraKm: number | undefined;
    if (destLL && hasCoords(pos)) {
      const score = (c: Car) => (hasCoords(c.start) ? detour(ll(c.start), ll(pos), destLL) : 9999);
      best = open.sort((a, b) => score(a) - score(b))[0];
      const sc = score(best);
      if (sc < 9999) extraKm = Math.round(sc);
    } else if (!hasCoords(pos)) {
      unassigned.push({ id: r.id, reason: 'Add a pick-up location so a driver can be suggested' });
      continue;
    }
    suggestions.push({ riderId: r.id, driverId: best.driverId, extraKm });
    free.set(best.driverId, (free.get(best.driverId) || 0) - 1);
    unassigned.push({ id: r.id, reason: 'a suggested ride is waiting to be accepted' });
  }
  for (const c of cars) if (c.seatsLeft < 0) c.warnings.push(`${-c.seatsLeft} more passenger(s) than seats`);

  // 3. Route for each car: start, pick-ups in a sensible order, chosen stops, then the destination
  for (const c of cars) {
    const startLL = hasCoords(c.start) ? ll(c.start) : null;
    const withPos = c.passengers.filter((p) => hasCoords(p.pickup) && !samePlace(p.pickup, c.start)).map((p) => ({ ...p, pos: ll(p.pickup as any) }));
    const ordered = startLL ? orderPickups(startLL, withPos) : withPos;
    const myStops = stops.filter((s) => s.for === 'all' || s.for.includes(c.driverId)).map((s) => ({ text: `${s.store.name}`, lat: s.store.pos[0], lng: s.store.pos[1] }));
    const tp = travel[c.driverId]?.trailerPlan;
    const route: Place[] = [c.start, ...(tp?.pickup === 'enroute' && tp.where ? [{ text: `${tp.where} (pick up trailer)` }] : []), ...ordered.map((p) => p.pickup)];
    // Put each stop where it fits best (gear stops on the way, pie stops near the end)
    route.push(...myStops);
    if (dest) route.push(dest);
    c.route = route;
    const pts = route.filter(hasCoords).map(ll);
    const est = driveEstimate(pts);
    c.km = est.km;
    c.minutes = est.minutes + 10 * ordered.length + 20 * myStops.length;
    if (setup.meetDateTime && destLabel === 'Meeting place' && startLL && destLL) {
      const toMeet = driveEstimate([startLL, ...ordered.map((p) => p.pos), ...myStops.filter(hasCoords).map(ll), destLL]);
      c.leaveAt = new Date(new Date(setup.meetDateTime).getTime() - (toMeet.minutes + 10 * ordered.length + 20 * myStops.length + 15) * 60000);
    }
    // v0.164: a start typed in but not found on the map is said so (it used to read as missing).
    if (!hasCoords(c.start)) c.warnings.push(c.start?.text ? `"${c.start.text}" isn't on the map yet, so the route can't be planned. Open the driver's travel answers and pick the place again (adding the town helps).` : 'Add a starting location to plan the route');
  }

  // 4. Boats and gear
  const paddlers = people.length;
  // Only the boats actually going (Boats tab), not a guess from the headcount. Rentals picked up at the river don't count.
  const boatsNeeded = opts.boatsGoing ?? 0;
  const roofSpace = cars.reduce((s, c) => s + c.roofBoats + c.trailerBoats, 0);
  if (cars.length && boatsNeeded && roofSpace < boatsNeeded) warnings.push(`${boatsNeeded} boat(s) are going, but the cars and trailers carry ${roofSpace}. Add a trailer or another roof rack.`);
  if (setup.shuttle === 'yes' && setup.selfShuttle === 'yes') {
    const need = setup.shuttleVehicles || 2;
    if (cars.length && cars.length < need) warnings.push(`The shuttle needs ${need} vehicles, but only ${cars.length} driver(s) so far.`);
  }
  const roughWarn = cars.filter((c) => travel[c.driverId]?.roughRoads === 'no');
  if (roughWarn.length) warnings.push(`${roughWarn.length} vehicle(s) aren't good on rough roads; check the access roads.`);

  // 5. Parking and permits
  const nCars = cars.length;
  const rule = (place: string) => river.parkingRules.find((r) => r.place === place) || { place, paid: false, rule: '' };
  let parking: Plan['parking'] = [];
  let shuttleRun: Place[] | null = null;
  if (nCars) {
    if (setup.shuttle !== 'yes') parking = [{ ...rule('Put-in'), vehicles: nCars }];
    else if (setup.selfShuttle === 'yes') {
      const atTakeOut = Math.min(nCars, setup.shuttleDriverIds?.length || Math.max(1, (setup.shuttleVehicles || 2) - 1));
      parking = [
        { ...rule('Take-out'), vehicles: atTakeOut },
        { ...rule('Put-in'), vehicles: nCars - atTakeOut },
      ].filter((p) => p.vehicles > 0);
      if (setup.putIn && setup.takeOut) shuttleRun = [setup.putIn, setup.takeOut, setup.putIn];
    } else {
      const at = setup.parkAt || 'Put-in';
      parking = [{ ...rule(at), vehicles: nCars }];
    }
  }
  const permits = parking.filter((p) => p.paid).reduce((s, p) => s + p.vehicles, 0);

  return { destination: dest, destinationLabel: destLabel, cars, unassigned, suggestions, notAnswered, paddlers, boatsNeeded, roofSpace, parking, permits, shuttleRun, warnings };
}

function samePlace(a?: Place, b?: Place) {
  if (!hasCoords(a) || !hasCoords(b)) return false;
  return haversine(ll(a), ll(b)) < 0.3;
}

export const fmtTime = (d?: Date) => (d ? d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

/**
 * One day on the water. `open`: no specific campsite, paddle as far (or as little) as you like.
 * `actual`: where the group really camped, picked on the trip; later days start from there.
 */
export type RiverDay = { from?: string; to?: string; layover?: boolean;
  /** A spare day in case the group is wind-bound (v0.127, flatwater trips). Also a layover. */
  spare?: boolean; launch?: string; notes?: string; hours?: number; open?: boolean; actual?: string;
  /** Route planner (v0.15): shuttle details, meet-at-put-in time (day 1), anticipated time off the river (last day). */
  shuttleWhere?: string; shuttleTime?: string; meetTime?: string; offRiverTime?: string;
  /** Day 1 (v0.16): starts at the put-in or with a shuttle, and how long the shuttle takes. */
  startMode?: 'putin' | 'shuttle'; shuttleLength?: string;
  /** Last day ends with the take-out or a shuttle (v0.17, note 111). */
  endMode?: 'takeout' | 'shuttle';
  /** Typed-in plan (v0.51): where the day starts and ends and how far, for rivers with no map in the app. */
  fromText?: string; toText?: string; km?: number };
/** Travel days before or after the paddling (Route planner). */
export type TravelDayPlan = { meet?: string; time?: string; notes?: string };
/** Set when the Route planner adds days or time, until someone confirms the itinerary still works. */
export type RouteChange = { pending?: boolean; summary?: string; by?: string; at?: number };
export const ROUTE_CHANGE_PROMPT = "This may change your overall trip itinerary, so be sure to confirm that these changes will work.";
export type LL = LatLng;

/**
 * Ride home: assumes everyone goes home the way they came (same car, same seats and boat space),
 * then applies each paddler's corrections.
 */
export function buildRideHome(plan: Plan, travel: Record<string, Travel>, post: Record<string, PostTravel>) {
  const cars = plan.cars.map((c) => ({ driverId: c.driverId, home: post[c.driverId]?.notGoingHome && post[c.driverId]?.destination?.text ? post[c.driverId].destination! : travel[c.driverId]?.start, passengers: [] as { id: string; drop: Place | undefined; changed: boolean }[], seats: travel[c.driverId]?.seats ?? 0 }));
  const own: string[] = [];
  const riders = plan.cars.flatMap((c) => c.passengers.map((p) => ({ id: p.id, car: c.driverId, pickup: p.pickup })));
  for (const r of riders) {
    const pt = post[r.id] || {};
    const target = pt.correct === 'no' && pt.rideHomeWith ? pt.rideHomeWith : r.car;
    if (target === 'own') {
      own.push(r.id);
      continue;
    }
    const car = cars.find((c) => c.driverId === target) || cars.find((c) => c.driverId === r.car);
    const drop = pt.notGoingHome && pt.destination?.text ? pt.destination : r.pickup;
    car?.passengers.push({ id: r.id, drop, changed: target !== r.car || !!pt.notGoingHome });
  }
  // People who arrived on their own but asked for a ride home
  for (const [id, pt] of Object.entries(post)) {
    if (riders.some((r) => r.id === id) || cars.some((c) => c.driverId === id)) continue;
    if (pt.correct === 'no' && pt.rideHomeWith && pt.rideHomeWith !== 'own') {
      const car = cars.find((c) => c.driverId === pt.rideHomeWith);
      car?.passengers.push({ id, drop: pt.destination?.text ? pt.destination : travel[id]?.start, changed: true });
    }
  }
  const full = cars.filter((c) => c.passengers.length > c.seats).map((c) => c.driverId);
  return { cars, own, full };
}

/**
 * The way home (v0.16), from each paddler's return trip plans rather than assuming everyone goes
 * home the way they came. A driver going back where they started keeps their riders; a driver
 * headed elsewhere takes riders only if they said drop-offs are fine. Riders who make their own
 * way are left out; anyone else without a car is listed as needing a ride home.
 */
export function buildReturn(plan: Plan, travel: Record<string, Travel>, post: Record<string, PostTravel>, people: { id: string }[]) {
  const cars = plan.cars.map((c) => {
    const pt = post[c.driverId] || {};
    const away = pt.backToStart === 'no' || pt.notGoingHome;
    return { driverId: c.driverId, home: away && pt.destination?.text ? pt.destination : travel[c.driverId]?.start, away: !!away, takes: !away || pt.facilitate === 'drops' || pt.facilitate === 'both', gear: pt.facilitate === 'gear' || pt.facilitate === 'both' ? pt.returnGear || 'gear they brought' : '', passengers: [] as { id: string; drop: Place | undefined; changed: boolean }[], seats: travel[c.driverId]?.vehicle?.passengers ?? travel[c.driverId]?.seats ?? 0 };
  });
  const own: string[] = [];
  const needRide: string[] = [];
  const upWith = (id: string) => plan.cars.find((c) => c.passengers.some((p) => p.id === id));
  for (const p of people) {
    if (cars.some((c) => c.driverId === p.id)) continue;
    const pt = post[p.id] || {};
    if (pt.homeNeed === 'own' || pt.rideHomeWith === 'own') { own.push(p.id); continue; }
    const up = upWith(p.id);
    if (!up && !pt.rideHomeWith && !pt.homeNeed) continue; // came on their own and hasn't asked for a ride
    const drop = (pt.backToStart === 'no' || pt.notGoingHome) && pt.destination?.text ? pt.destination : up?.passengers.find((x) => x.id === p.id)?.pickup || travel[p.id]?.start;
    const chosen = pt.rideHomeWith && cars.find((c) => c.driverId === pt.rideHomeWith);
    const car = chosen || (up && cars.find((c) => c.driverId === up.driverId && c.takes));
    if (car) car.passengers.push({ id: p.id, drop, changed: !!chosen && chosen.driverId !== up?.driverId });
    else needRide.push(p.id);
  }
  const full = cars.filter((c) => c.passengers.length > c.seats).map((c) => c.driverId);
  return { cars, own, needRide, full };
}
