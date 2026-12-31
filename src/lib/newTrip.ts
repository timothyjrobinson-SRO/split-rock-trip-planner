import { markCreated } from './membership';
/**
 * Plan a Trip: turns the wizard's answers into a new, independent trip (its own record set),
 * adds the crew (your profile, your connections, named people, or open places), and records
 * an invitation for everyone who was invited.
 */
import { CONDITIONAL_SECTIONS, newTripRecords, starterRecords } from '../data/template';
import { customRiver, riverById } from '../data/rivers';
import { getStore, rememberTrip, uid } from './store';
import { importProfileIntoTrip, myProfileId, profileStore, type Child, type Dog, type Profile } from './profile';
import { childSummary, dogSummary } from '../components/Family';
import { okForTrip } from '../components/Fleet';
import type { Meta } from './trip';
import type { RiverDay, Setup } from './itinerary';

export type YN = 'yes' | 'no' | '';

/**
 * One participant. A profile (yours or a connection's) brings in their details; anyone else is filled in
 * by hand ('manual') or invited by email to make a profile ('invite').
 */
export type CrewRow = {
  mode: 'me' | 'connection' | 'person'; profileId?: string; name?: string; email?: string; phone?: string;
  how?: 'manual' | 'invite';
  /** A boat from their My fleet, as a starting point for the boat plan ('' = leave blank). */
  boatId?: string;
  /** Children this person is responsible for, and dogs they're bringing. */
  kids?: Child[]; dogs?: Dog[];
  /** Different travel plans: calendar day they arrive and leave (index into the trip calendar), plus notes. */
  diff?: boolean; arriveCal?: number; leaveCal?: number; altStart?: string; altEnd?: string;
};
export type DateRange = { id: string; start: string; end: string };
export type Attachment = { name: string; type: string; url: string };
/** A reservation: campsite, permit, lodge, hotel, shuttle. Older trips may still have what/where/dates/notes. */
export type Reservation = { id: string; number?: string; start?: string; end?: string; sites?: string; file?: Attachment; what?: string; where?: string; dates?: string; notes?: string;
  /** v0.16: what kind of reservation, its cost (or "No cost") and who paid. Costs flow into Logistics › Costs. */
  kind?: string; cost?: number; noCost?: boolean; paidBy?: string };
export const RESV_KINDS = ['Campsite', 'Accommodation', 'Permit', 'Parking', 'Shuttle', 'Travel', 'Other'];

/**
 * Possible conflicts between reservations: an end before its start, two reservations that cover the
 * same night, or dates outside the trip (when the trip has dates).
 */
export function resvConflicts(list: Reservation[], cal?: { iso?: string }[]): string[] {
  const out: string[] = [];
  const n = (i: number) => `Reservation ${i + 1}`;
  list.forEach((r, i) => { if (r.start && r.end && r.end < r.start) out.push(`${n(i)} ends before it starts`); });
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (!a.start || !b.start) continue;
    const ae = a.end || a.start, be = b.end || b.start;
    // Nights overlap when one starts before the other ends (a check-out day can be the next check-in).
    if (a.start < be && b.start < ae) out.push(`${n(i)} and ${n(j)} overlap`);
    else if (a.start === b.start) out.push(`${n(i)} and ${n(j)} start the same day`);
  }
  const isos = (cal || []).map((c) => c.iso).filter(Boolean) as string[];
  if (isos.length) {
    const first = isos[0], last = isos[isos.length - 1];
    list.forEach((r, i) => { if ((r.start && r.start < first) || (r.end && r.end > last)) out.push(`${n(i)} is outside the trip dates`); });
  }
  return out;
}
export type Rental = { file?: { name: string; type: string; url: string }; boats?: number; company?: string; pickup?: string; dropoff?: string; cost?: number; pickupTime?: string; dropoffTime?: string };
export type PlanTent = { owner: number; capacity: number; occupants: number[] };

export type PlanAnswers = {
  paddling?: 'Flat Water' | 'Whitewater';
  tripType?: 'Day Trip' | 'Base Camping' | 'Expedition';
  hasDate?: YN; // day trip: "Do you have a date?" / multi-day: "Do you have dates in mind?"
  date?: string; // the day trip date, or the first day on the water
  nights?: number;
  riverId?: string;
  /** Somewhere not in the list (riverId 'custom'): typed in by hand (v0.42). */
  customRiver?: string;
  customPutIn?: string;
  customTakeOut?: string;
  putInId?: string;
  takeOutId?: string;
  travel?: YN;
  travelBefore?: number;
  travelAfter?: number;
  headcount?: number;
  crew: CrewRow[];
  children?: YN;
  dogs?: YN | 'unknown';
  /** No dates yet: suggested date ranges for the crew to vote on. */
  dateRanges?: DateRange[];
  diffTravel?: YN;
  reservation?: YN;
  /** Older single reservation (kept for drafts saved before v0.15). */
  resv?: Omit<Reservation, 'id'> & { id?: string };
  resvList?: Reservation[];
  rentCanoes?: YN | 'unknown';
  rentBooked?: YN;
  rental?: Rental;
  tents?: 'shared' | 'individual';
  tentList?: PlanTent[];
  restDay?: YN;
  restDayIdx?: number;
  /** Children and dogs: ids picked from the profile; the lists are filled in when the trip is created. */
  kidIds?: string[];
  dogIds?: string[];
  kidList?: Child[];
  dogList?: Dog[];
  name?: string;
};

export type Invite = { personId: string; name: string; email?: string; profileId?: string; status: 'pending' | 'joined'; created: string; joinedAt?: string };

export const tripLink = (tripId: string) => `${location.origin}${location.pathname}#/trip/${tripId}/home`;

export function defaultTripName(a: PlanAnswers) {
  const river = (a.riverId === 'custom' ? a.customRiver || 'Canoe' : riverById(a.riverId || 'petawawa').name).replace(/ River$/, '');
  const year = (a.date || '').slice(0, 4) || String(new Date().getFullYear() + (new Date().getMonth() > 8 ? 1 : 0));
  return `${river} ${a.tripType === 'Day Trip' ? 'day trip' : a.tripType === 'Base Camping' ? 'base camp' : 'trip'} ${year}`;
}

/** Which route record best matches the chosen put-in and take-out. */
function routeFor(riverId: string, putInId?: string) {
  const river = riverById(riverId);
  const byId: Record<string, string> = { travers: 'travers-mcmanus', cedar: 'cedar-mcmanus' };
  return river.routes.find((r) => r.id === byId[putInId || '']) || river.routes[0];
}

export function createPlannedTrip(a: PlanAnswers) {
  const tripId = uid().replace(/-/g, '').slice(0, 20);
  const riverId = a.riverId || 'petawawa';
  const custom = riverId === 'custom';
  const river = custom ? customRiver(a.customRiver, a.customPutIn, a.customTakeOut) : riverById(riverId);
  const route = custom ? river.routes[0] : routeFor(riverId, a.putInId);
  const dayTrip = a.tripType === 'Day Trip';
  const days = dayTrip ? 1 : Math.max(1, (a.nights || 1) + 1);
  const name = a.name?.trim() || defaultTripName(a);
  const recs = newTripRecords({ name, riverId, routeId: route.id, start: a.hasDate === 'yes' ? a.date : '', days, sample: false });

  const metaRec = recs.find((r) => r.kind === 'meta')!;
  const extra: Partial<Meta> = {
    paddling: a.paddling, tripType: a.tripType, hasDate: a.hasDate,
    putInId: a.putInId, takeOutId: a.takeOutId,
    ...(custom ? { customRiver: a.customRiver?.trim(), customPutIn: a.customPutIn?.trim(), customTakeOut: a.customTakeOut?.trim() } : {}),
    travelBefore: a.travel === 'yes' ? a.travelBefore || 0 : 0,
    travelAfter: a.travel === 'yes' ? a.travelAfter || 0 : 0,
    headcount: a.headcount, children: a.children, dogs: a.dogs === 'unknown' ? '' : a.dogs, draft: true,
  };
  // The look the planner chose for their new trips (v0.202), e.g. their club's colours and logo.
  try {
    const me = profileStore().get<Profile>('profile', myProfileId());
    const look = me?.themes?.find((t) => t.id === me.newTripTheme);
    if (look) extra.theme = { ...look.theme };
  } catch { /* no profile yet: the SRO look */ }
  Object.assign(metaRec.data, extra);

  const putIn = custom ? (a.customPutIn?.trim() ? { name: a.customPutIn.trim(), place: { text: a.customPutIn.trim() } } : undefined) : river.accessOptions.putIns.find((o) => o.id === a.putInId);
  const takeOut = custom ? (a.customTakeOut?.trim() ? { name: a.customTakeOut.trim(), place: { text: a.customTakeOut.trim() } } : undefined) : river.accessOptions.takeOuts.find((o) => o.id === a.takeOutId);
  const setup: Setup = {
    putIn: putIn?.place, takeOut: takeOut?.place,
    shuttle: putIn && takeOut && putIn.place.text !== takeOut.place.text ? 'yes' : '',
    tripLength: dayTrip ? 'Day paddle' : 'Overnight',
    nights: dayTrip ? undefined : a.nights,
    answeredBy: {},
  };
  recs.push({ kind: 'itin', id: 'setup', data: setup });
  // The starter plan: menu for each day, prep tasks, info sections (replaces the empty template sections).
  const starter = starterRecords({ days, dayTrip, shuttle: setup.shuttle === 'yes', routeUrl: river.routeUrl, handbookUrl: river.handbookUrl });
  for (const r of starter) {
    const i = r.id ? recs.findIndex((x) => x.kind === r.kind && x.id === r.id) : -1;
    if (i >= 0) recs[i] = r; else recs.push(r);
  }
  recs.find((r) => r.kind === 'section' && r.id === 'route')!.data.body = [`${route.name}.`, putIn && `Put in: ${putIn.name}.`, takeOut && `Take out: ${takeOut.name}.`].filter(Boolean).join('\n');

  // Children and dogs: a plan section each, with gear and prep tasks.
  let order = 1000;
  let taskOrder = 0;
  // Children and dogs come nested under the person responsible for them.
  const allKids = a.children === 'yes' ? [...(a.kidList || []), ...a.crew.flatMap((r) => r.kids || [])] : [];
  const allDogs = a.dogs === 'yes' ? [...(a.dogList || []), ...a.crew.flatMap((r) => r.dogs || [])] : [];
  a = { ...a, kidList: allKids, dogList: allDogs };
  for (const c of CONDITIONAL_SECTIONS) {
    if (a[c.when] !== 'yes') continue;
    const who = c.when === 'children' ? (a.kidList || []).map((k) => `${k.name}: ${childSummary(k) || 'details to add'}`) : (a.dogList || []).map((d) => `${d.name}: ${dogSummary(d) || 'details to add'}`);
    const body = (who.length ? `Coming on this trip:\n${who.map((w) => '- ' + w).join('\n')}\n\nThings to plan:\n` : '') + c.body;
    recs.push({ kind: 'section', id: c.key, data: { body } });
    c.gear.forEach((g) => recs.push({ kind: 'gear', data: { name: g, group: 'communal', category: c.category, order: order++ } }));
    c.tasks.forEach((t) => recs.push({ kind: 'task', data: { text: t, assignee: '', done: false, order: taskOrder++ } }));
    // Gear they still need, by name, so it shows up on the gear list and can be borrowed.
    if (c.when === 'children') for (const k of a.kidList || []) {
      if (k.pfd === 'no') recs.push({ kind: 'gear', data: { name: `PFD for ${k.name}${k.age ? ` (age ${k.age})` : ''}: needs one`, group: 'communal', category: c.category, order: order++ } });
      if (k.helmet === 'no') recs.push({ kind: 'gear', data: { name: `Helmet for ${k.name}: needs one`, group: 'communal', category: c.category, order: order++ } });
      recs.push({ kind: 'child', id: k.id, data: k });
    }
    if (c.when === 'dogs') for (const d of a.dogList || []) {
      if (d.pfd === 'no') recs.push({ kind: 'gear', data: { name: `Dog PFD for ${d.name}: needs one`, group: 'communal', category: c.category, order: order++ } });
      recs.push({ kind: 'dog', id: d.id, data: d });
    }
  }

  markCreated(tripId);
  const store = getStore(tripId);
  store.bulk(recs);

  // Crew
  const ps = profileStore();
  const trip = { id: tripId, name, river: river.name, dates: a.hasDate === 'yes' ? a.date : '' };
  const myId = myProfileId();
  const now = new Date().toISOString();
  const invites: Invite[] = [];
  let plannerId = '';
  const count = Math.max(a.headcount || 1, a.crew.length);
  const rowPerson: string[] = [];
  const tb = a.travel === 'yes' ? a.travelBefore || 0 : 0;
  for (let i = 0; i < count; i++) {
    const row = a.crew[i] || { mode: 'person' };
    let personId = '';
    if (row.mode === 'me') {
      const prof = myId ? ps.get<Profile>('profile', myId) : undefined;
      plannerId = personId = prof ? importProfileIntoTrip(store, myId, prof, trip) : store.add('person', { name: row.name?.trim() || 'Trip planner', committed: true });
    } else if (row.mode === 'connection' && row.profileId && ps.get<Profile>('profile', row.profileId)) {
      const prof = ps.get<Profile>('profile', row.profileId)!;
      personId = importProfileIntoTrip(store, row.profileId, prof, trip, { invited: true });
      invites.push({ personId, name: prof.name, email: prof.email, profileId: row.profileId, status: 'pending', created: now });
    } else {
      const nm = row.name?.trim() || row.email?.trim().split('@')[0] || '';
      const invite = row.how !== 'manual' && !!row.email?.trim();
      personId = store.add('person', { name: nm || `Paddler ${i + 1}`, email: row.email?.trim() || '', phone: row.phone?.trim() || '', committed: false, invited: invite, placeholder: !nm, manual: row.how === 'manual' });
      if (invite) invites.push({ personId, name: nm, email: row.email!.trim(), status: 'pending', created: now });
    }
    rowPerson[i] = personId;
    // Boat from their fleet: a starting point for the boat plan they can change.
    if (row.boatId) {
      const fb = (store.get<{ fleet?: { id: string; kind?: string; type?: string; outfitted?: string; outfitFor?: string[]; name?: string; model?: string }[] }>('person', personId)?.fleet || []).find((b) => b.id === row.boatId);
      if (fb && okForTrip(fb as any, a.paddling)) store.put('boatAns', personId, { bringing: 'yes', fleetBoatId: fb.id, boatType: fb.outfitted === 'yes' && fb.outfitFor?.length === 1 && fb.outfitFor[0] === 'solo' ? 'Solo canoe' : fb.kind || fb.type || 'Tandem canoe', model: fb.name || fb.model, suggestedBy: 'planner' });
    }
    // Different travel plans: when they arrive and leave (in river days), for the itinerary and the menu headcount.
    if (row.diff && (row.arriveCal != null || row.leaveCal != null || row.altStart || row.altEnd)) {
      store.patch('person', personId, { arriveDay: row.arriveCal != null ? row.arriveCal - tb : undefined, leaveDay: row.leaveCal != null ? row.leaveCal - tb : undefined, altStart: row.altStart || '', altEnd: row.altEnd || '' });
    }
    if (a.children === 'yes') (row.kids || []).forEach((k) => store.patch('child', k.id, { guardian: personId }));
    if (a.dogs === 'yes') (row.dogs || []).forEach((d) => store.patch('dog', d.id, { owner: personId }));
  }
  if (plannerId) {
    store.patch('meta', 'trip', { plannerId });
    store.me = plannerId;
    localStorage.setItem('srtp:me:' + tripId, plannerId);
  }
  for (const inv of invites) {
    store.put('invite', inv.personId, inv);
    // For connections, the invitation also goes to their inbox (it reaches them once shared hosting is on).
    if (inv.profileId) ps.put('invite', `${tripId}:${inv.profileId}`, { tripId, tripName: name, river: river.name, from: plannerId ? store.get<any>('person', plannerId)?.name : '', profileId: inv.profileId, link: tripLink(tripId), created: now, status: 'pending' });
  }

  // Dates still to decide: the suggested ranges become a poll on Trip decisions.
  if (a.hasDate === 'no' && a.dateRanges?.length) store.put('poll', 'dates', { ranges: a.dateRanges, votes: {}, created: now, by: plannerId });
  if (a.dogs === 'unknown') store.put('decision', 'dogs', { text: 'Is anyone bringing a dog?', open: true });

  // Trip Logistics
  if (a.reservation === 'yes') {
    const list = a.resvList || (a.resv ? [{ id: 'r1', ...a.resv }] : []);
    for (const r of list) if (r.number || r.start || r.end || r.sites || r.file || r.what) store.put('reservation', r.id, r);
  }
  if (a.rentCanoes) store.put('itin', 'rental', { need: a.rentCanoes, booked: a.rentCanoes === 'yes' ? a.rentBooked || 'no' : undefined, ...(a.rentCanoes === 'yes' && a.rentBooked === 'yes' ? a.rental : {}) });
  if (a.tents) {
    store.patch('meta', 'trip', { tents: a.tents });
    if (a.tents === 'individual') {
      const g = store.list<{ name: string }>('gear').find((x) => x.name === 'Tent or a place in a tent');
      if (g) store.patch('gear', g.id, { name: 'Tent (everyone brings their own)' });
      const grp = store.list<{ name: string }>('gear').find((x) => x.name === 'Group tent');
      if (grp) store.remove('gear', grp.id);
    }
    if (a.tents === 'shared') for (const t of a.tentList || []) if (rowPerson[t.owner]) store.add('tent', { ownerId: rowPerson[t.owner], capacity: t.capacity, occupants: [rowPerson[t.owner], ...t.occupants.map((o) => rowPerson[o]).filter((x) => x && x !== rowPerson[t.owner])] });
  }
  if (a.tripType === 'Expedition' && a.restDay === 'yes' && a.restDayIdx != null) store.put('riverDay', String(a.restDayIdx), { ...(store.get<RiverDay>('riverDay', String(a.restDayIdx)) || {}), layover: true, notes: 'Rest day' });
  rememberTrip({ id: tripId, name, river: river.name, dates: a.hasDate === 'yes' ? a.date || '' : '' });
  // The trip goes on the planner's profile too.
  const myPid = myProfileId();
  const myProf = myPid ? ps.get<Profile>('profile', myPid) : undefined;
  if (myPid && myProf && !(myProf.trips || []).some((t) => t.tripId === tripId)) ps.put('profile', myPid, { ...myProf, trips: [...(myProf.trips || []), { tripId, name, river: river.name, dates: a.hasDate === 'yes' ? a.date || '' : '' }], updated: now });
  const all = store.list<any>('meal').length;
  return { tripId, name, invites, filled: { meals: all, gear: store.list<any>('gear').length, tasks: store.list<any>('task').length, days: tripCalendarDays(store) } };
}

/** A ready-to-send invitation email for everyone with an email address. */
export function inviteMailto(trip: { name: string; id: string; from?: string; dates?: string; river?: string }, emails: string[], to?: string) {
  const { subject, body } = inviteEmail(trip, to);
  return `mailto:${emails.length === 1 ? encodeURIComponent(emails[0]) : `?bcc=${encodeURIComponent(emails.join(','))}`}${emails.length === 1 ? '?' : '&'}subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function tripCalendarDays(store: ReturnType<typeof getStore>) {
  const m = store.get<any>('meta', 'trip') || {};
  return (m.days || 1) + (m.travelBefore || 0) + (m.travelAfter || 0);
}

/**
 * Paddling partners: how many trips you've shared with each connected paddler, counted from the trips
 * in your profile history. The Plan Your Trip name picker suggests the most frequent partners first.
 */
export function paddlingPartners(myId: string): Record<string, number> {
  const me = profileStore().get<Profile>('profile', myId);
  const out: Record<string, number> = {};
  for (const t of me?.trips || []) {
    if (!t.tripId) continue;
    for (const p of getStore(t.tripId).list<{ profileId?: string }>('person')) if (p.profileId && p.profileId !== myId) out[p.profileId] = (out[p.profileId] || 0) + 1;
  }
  return out;
}

/** The invitation email (draft template; wording to be refined, see To do). */
export function inviteEmail(trip: { name: string; id: string; from?: string; dates?: string; river?: string }, _to?: string) {
  const route = trip.river ? (/^the /i.test(trip.river) || !/river|canyon|gorge/i.test(trip.river) ? trip.river : `the ${trip.river}`) : trip.name;
  const subject = `You're invited: ${trip.name}`;
  const body = [
    `You've been invited to join a Trip on ${route} by ${trip.from || 'a fellow paddler'}.`,
    ``,
    `To join this trip, please accept this invitation: ${tripLink(trip.id)}`,
    ``,
    `If you have a profile already on Split Rock Outdoors Trip planner, your details will automatically be added. If you don't have a profile, you'll be asked to create one.`,
    ``,
    `Happy paddling!`,
  ].join('\n');
  return { subject, body };
}
