/**
 * Trip checklists (v0.16). One list of tasks in three stages (Pre-trip, On the river, Post-trip).
 * A task is for everyone (each paddler ticks their own), for named paddlers, or for the group
 * (one tick). Some tasks are made by the app from the trip itself (emergency contacts, trailer
 * pick-ups, shuttle keys), so they appear and go away on their own.
 */
import { fmtDay, liveLibLoans } from './library';
import type { TripStore } from './store';
import type { Setup, Travel } from './itinerary';
import { CONDITIONAL_SECTIONS } from '../data/template';
import { defaultsStore, type Seed } from './defaults';
import { quizNeeded, quizStatus } from './quiz';
import { myProfileId } from './profile';

export type Stage = 'pre' | 'river' | 'post';
export const STAGES: { id: Stage; label: string; icon: string }[] = [
  { id: 'pre', label: 'Pre-trip to do list', icon: '🚗' },
  { id: 'river', label: 'On the river', icon: '🛶' },
  { id: 'post', label: 'Post-trip to do list', icon: '🏠' },
];

/** Stored task ('task' records; older ones have only text, assignee and done). */
export type StoredTask = { text: string; assignee?: string; done: boolean; order: number; stage?: Stage; everyone?: boolean;
  /** v0.203.2: several named people (each ticks their own part). Older tasks have one `assignee`. */
  assignees?: string[] };
/** The named people on a stored task (the newer list, or the single older one). */
export const namedOn = (t: StoredTask) => (t.assignees?.length ? t.assignees : t.assignee ? [t.assignee] : []);
export type GroupTask = { id: string; text: string; stage: Stage; who: 'all' | 'group' | string[]; auto?: boolean; detail?: string; order: number;
  /** Only for the people in `who` (children and dogs, v0.52): left off everyone else's lists. */
  personal?: boolean;
  /** v0.165: ticked by the app only (e.g. the safety quiz), never by hand. */
  locked?: boolean;
  /** v0.165: a button on the task that opens the place to do it (page path and the card's id). */
  link?: { path: string; anchor: string; label: string } };
/** Whether a task shows on this person's lists: personal tasks only for the people they're for. */
export const visibleTo = (t: GroupTask, me?: string) => !t.personal || (!!me && Array.isArray(t.who) && t.who.includes(me));

/** Starter task wording for flatwater trips (v0.127). Only the untouched starter text is swapped. */
export const FLAT_SWAPS: Record<string, string> = {
  'Check water level the week before': 'Check the wind forecast the week before',
  'Everyone: review the Whitewater Handbook and the safety skills list': 'Everyone: review the Split Rock Handbook and the group\'s wind and crossing rules',
  'Upload campsite photos and rapid notes': 'Upload campsite photos and portage notes',
};
export const POST_TASKS = ['Tell the home contact we are off the river safely', 'Retrieve shuttle vehicles', 'Return rentals and borrowed gear', 'Dry and clean tents, tarps and barrels', 'Enter final receipts and settle costs', 'Upload campsite photos and rapid notes'];

export function tripTasks(store: TripStore, people: { id: string; name: string }[], nameOf: (id?: string) => string): GroupTask[] {
  // Children and dogs (v0.52): their tasks only exist while the box is ticked, and they belong to
  // whoever is bringing the child or dog (or whoever ticked the box), not to the group.
  const meta = store.get<{ children?: string; dogs?: string; childrenBy?: string; dogsBy?: string; tents?: string; paddling?: string }>('meta', 'trip') || {};
  // v0.127: on flatwater trips the whitewater-minded starter tasks read for lakes and wind instead.
  const flatText = (t: string) => (meta.paddling === 'Flat Water' ? FLAT_SWAPS[t] || t : t);
  const kidTexts = CONDITIONAL_SECTIONS.find((c) => c.when === 'children')!.tasks;
  const dogTexts = CONDITIONAL_SECTIONS.find((c) => c.when === 'dogs')!.tasks;
  const guardians = [...new Set(store.list<{ guardian?: string }>('child').map((c) => c.guardian).filter((g): g is string => !!g))];
  const dogOwners = [...new Set(store.list<{ owner?: string }>('dog').map((d) => d.owner).filter((g): g is string => !!g))];
  const kidWho = guardians.length ? guardians : meta.childrenBy ? [meta.childrenBy] : [];
  const dogWho = dogOwners.length ? dogOwners : meta.dogsBy ? [meta.dogsBy] : [];
  const stored: GroupTask[] = store.list<StoredTask>('task').flatMap((t): GroupTask[] => {
    const named = namedOn(t);
    const base: GroupTask = { id: t.id, text: flatText(t.text), stage: t.stage || 'pre', who: t.everyone ? 'all' : named.length ? named : 'group', order: t.order ?? 0 };
    if (kidTexts.includes(t.text)) return meta.children === 'yes' ? [{ ...base, who: named.length ? named : kidWho, personal: true }] : [];
    if (dogTexts.includes(t.text)) return meta.dogs === 'yes' ? [{ ...base, who: named.length ? named : dogWho, personal: true }] : [];
    return [base];
  });
  const auto: GroupTask[] = [{ id: 'auto:emergency', text: 'Confirm Emergency Contact Details', detail: 'Check your emergency contact on your profile is current.', stage: 'pre', who: 'all', auto: true, order: -10 }];
  // v0.114: finding a tent spot is each paddler's own to-do (it used to be a group decision). It stays
  // on their list until they're in a tent.
  if (meta.tents === 'shared') {
    const placed = new Set(store.list<{ occupants?: string[] }>('tent').flatMap((t) => t.occupants || []));
    const homeless = (people as { id: string; rsvp?: string }[]).filter((p) => p.rsvp !== 'no' && !placed.has(p.id)).map((p) => p.id);
    if (homeless.length) auto.push({ id: 'auto:tent', text: 'Find a spot in a tent', detail: 'Ask to stay in someone\'s tent in Trip details › Tents, or add your own.', stage: 'pre', who: homeless, auto: true, personal: true, order: -8, link: { path: 'tents', anchor: '', label: 'Go to Tents' } });
  }
  // v0.196: someone asked to stay in your tent: answer them (until accepted or declined).
  {
    const tents = store.list<{ ownerId: string; occupants?: string[] }>('tent');
    const housed = new Set(tents.flatMap((t) => t.occupants || []));
    const waiting = store.list<{ tent: string; who: string; declined?: boolean }>('tentReq').filter((r) => !r.declined && !housed.has(r.who) && tents.some((t) => t.id === r.tent));
    const owners = [...new Set(waiting.map((r) => tents.find((t) => t.id === r.tent)!.ownerId))].filter((o) => people.some((p: { id: string }) => p.id === o));
    if (owners.length) auto.push({ id: 'auto:tentreq', text: 'Answer a request to stay in your tent', detail: 'Accept or say no thanks in Trip details › Tents.', stage: 'pre', who: owners, auto: true, locked: true, personal: true, order: -8, link: { path: 'tents', anchor: '', label: 'Go to Tents' } });
  }
  // v0.184: SRO Gear Lending Library bookings for this trip: pick it up (once approved), then return it.
  // Ticked off by the library itself (checked out, then checked back in by the owner).
  for (const l of liveLibLoans(store)) {
    if (l.status === 'Pending') continue;
    if (!people.some((p: { id: string }) => p.id === l.personId)) continue;
    const what = `${l.qty > 1 ? `${l.qty} × ` : ''}${l.item}`;
    if (l.status === 'Approved') auto.push({ id: `auto:libpick:${l.id}`, text: `Pick up ${what} from ${l.owner || 'its owner'} (SRO library)`, detail: `Booked from ${fmtDay(l.start)}. Arrange the pick-up in the library.`, stage: 'pre', who: [l.personId], auto: true, locked: true, personal: true, order: -4 });
    auto.push({ id: `auto:libret:${l.id}`, text: `Return ${what} to ${l.owner || 'its owner'} by ${fmtDay(l.end)} (SRO library)`, detail: 'Ticked off when the owner checks it back in, in the library.', stage: 'post', who: [l.personId], auto: true, locked: true, personal: true, order: -4 });
  }
  // v0.164/0.165: the SRO Whitewater safety quiz. It stays on everyone's list (like the emergency
  // contact task) so the crew can see who still needs it; a pass or a leader's waiver ticks each person.
  if (quizNeeded(meta)) {
    const crew = (people as { id: string; rsvp?: string }[]).filter((p) => p.rsvp !== 'no').map((p) => p.id);
    if (crew.length) auto.push({ id: 'auto:quiz', text: 'Pass the SRO Whitewater safety quiz', detail: '80% passes. Your name is filled in, and your score comes back here by itself.', stage: 'pre', who: crew, auto: true, locked: true, link: { path: 'pretrip', anchor: 'safety-quiz', label: 'Go to the quiz' }, order: -9.5 });
  }
  // v0.196: everyone is listed (with a tick once they've answered), like the other everyone-tasks; it used to list only those still to answer.
  if (people.length) auto.push({ id: 'auto:welcome', text: 'Answer the Welcome to the Trip questions (travel, boat, return trip)', stage: 'pre', who: (people as { id: string; rsvp?: string }[]).filter((p) => p.rsvp !== 'no').map((p) => p.id), auto: true, locked: true, order: -9 });
  for (const p of people) {
    const tp = store.get<Travel>('travel', p.id)?.trailerPlan;
    if (tp?.ownerId && tp.ownerId !== p.id && tp.pickup === 'advance') auto.push({ id: `auto:trailer:${p.id}`, text: `Pick up ${tp.name || 'the trailer'} from ${nameOf(tp.ownerId)}${tp.where ? ` at ${tp.where}` : ''}${tp.time ? ` (${new Date(tp.time).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })})` : ''}`, stage: 'pre', who: [p.id], auto: true, order: -8 });
  }
  const s = store.get<Setup>('itin', 'setup') || {};
  if (s.shuttle === 'yes' && s.selfShuttle === 'yes') {
    const drivers = [...new Set([...(s.shuttleDriverIds || []), ...(s.dropOffDriver ? [s.dropOffDriver] : [])])];
    if (drivers.length) auto.push({ id: 'auto:keys', text: 'Shuttle drivers: take your keys with you (and leave a spare with the group)', stage: 'river', who: drivers, auto: true, order: -7 });
  }
  const menu = store.get<{ resp?: string; person?: string; done?: boolean }>('itin', 'menuSurvey');
  if (menu?.done && menu.resp === 'one' && menu.person) auto.push({ id: 'auto:menu', text: 'Plan, shop and pack the whole menu', detail: 'You are doing the food for this trip (Menu).', stage: 'pre', who: [menu.person], auto: true, order: -6 });
  // Children (note 118): the adult responsible packs the children's medication.
  if (meta.children === 'yes' && kidWho.length) auto.push({ id: 'auto:kidsmeds', text: "Ensure you have children's medication (Tylenol, Benadryl, etc.)", detail: 'Doses by weight. Pack it with the first aid kit.', stage: 'pre', who: kidWho, auto: true, personal: true, order: -5 });
  // Meal planners (note 113): one task each, listing the meals they plan, prep and buy.
  if (!(menu?.resp === 'one')) {
    const mine = new Map<string, string[]>();
    for (const m of store.list<{ day: number; slot: string; planner?: string; skip?: string }>('meal')) {
      if (!m.planner || m.skip) continue;
      mine.set(m.planner, [...(mine.get(m.planner) || []), `${m.day >= 0 ? `Day ${m.day + 1}` : 'Travel day'} ${m.slot === 'Supper' ? 'Dinner' : m.slot}`]);
    }
    for (const [pid, meals] of mine) auto.push({ id: `auto:mealplan:${pid}`, text: `Plan, prep and buy your meals (${meals.length})`, detail: meals.join(', '), stage: 'pre', who: [pid], auto: true, order: -6 });
  }
  // Boat repairs (v0.32): each one goes on the to-do list of whoever is doing it.
  for (const b of [...store.list<RepairAns>('boatAns'), ...store.list<RepairAns>('boat')]) {
    if (b.bringing !== 'yes' || b.needRepairs !== 'yes') continue;
    const owner = b.ownerId || b.id;
    for (const r of b.repairs || []) {
      if (!r.text) continue;
      const doer = r.doer || owner;
      const whose = doer === owner ? 'your boat' : `${nameOf(owner).split(' ')[0]}'s boat`;
      auto.push({ id: `auto:repair:${b.id}:${r.id}`, text: `Repair ${whose}: ${r.text}`, detail: r.by ? `Finish by ${r.by}` : undefined, stage: 'pre', who: [doer], auto: true, order: -4 });
    }
  }
  if (meta.dogs === 'yes') for (const d of store.list<{ name?: string; owner?: string }>('dog')) if (d.owner) auto.push({ id: `auto:dogfood:${d.id}`, text: `Pack ${d.name || 'your dog'}'s food`, stage: 'pre', who: [d.owner], auto: true, personal: true, order: -5 });
  // Leaders can reword or remove the standard post-trip tasks (v0.102): a removed one is listed here.
  const hiddenPost = new Set(store.list<{ id: string }>('postTaskHide').map((x) => x.id));
  // The app owner can reword or drop the standard ones for every trip (v0.104); ids keep the original wording.
  const postBy = new Map(defaultsStore().list<Seed>('seed').filter((s) => s.list === 'post').map((s) => [s.key, s]));
  const post: GroupTask[] = [
    ...POST_TASKS.filter((t) => !hiddenPost.has(t) && !postBy.get(t.toLowerCase())?.removed).map((t) => ({ base: t, text: postBy.get(t.toLowerCase())?.text || flatText(t) })),
    ...[...postBy.values()].filter((s) => s.key.startsWith('+') && !s.removed && s.text && !hiddenPost.has(s.text)).map((s) => ({ base: s.text!, text: s.text! })),
  ].map((t, i) => ({ id: `post:${t.base}`, text: t.text, stage: 'post', who: 'group', order: 100 + i }));
  return [...auto, ...stored, ...post.filter((p) => !stored.some((x) => x.text === p.text))].sort((a, b) => a.order - b.order);
}

/** Who has to tick it. */
export const assignees = (t: GroupTask, people: { id: string }[]) => (t.who === 'all' ? people.map((p) => p.id) : t.who === 'group' ? [] : t.who);

type RepairAns = { ownerId?: string; bringing?: string; needRepairs?: string; repairs?: { id: string; text: string; by?: string; done?: boolean; doer?: string }[] };
/** A repair task is done when the repair is ticked done on the boat (either place). */
const repairOf = (store: TripStore, t: GroupTask) => {
  if (!t.id.startsWith('auto:repair:')) return null;
  const [, , owner, rid] = t.id.split(':');
  const extra = store.get<RepairAns>('boat', owner);
  const a = extra || store.get<RepairAns>('boatAns', owner);
  return a ? { owner, rid, a, kind: extra ? 'boat' : 'boatAns' } : null;
};

export function isDone(store: TripStore, t: GroupTask, personId?: string) {
  if (t.id.startsWith('auto:libpick:')) return ['Checked out', 'Return pending', 'Returned'].includes(store.get<{ status: string }>('libLoan', t.id.slice(13))?.status || '');
  if (t.id.startsWith('auto:libret:')) return store.get<{ status: string }>('libLoan', t.id.slice(12))?.status === 'Returned';
  if (t.id === 'auto:tentreq') {
    // Done for an owner once none of their tents has an unanswered request.
    const mine = new Set(store.list<{ ownerId: string }>('tent').filter((x) => x.ownerId === personId).map((x) => x.id));
    const housed = new Set(store.list<{ occupants?: string[] }>('tent').flatMap((x) => x.occupants || []));
    return !store.list<{ tent: string; who: string; declined?: boolean }>('tentReq').some((r) => !r.declined && mine.has(r.tent) && !housed.has(r.who));
  }
  if (t.id === 'auto:welcome') return !!personId && !!store.get<Travel>('travel', personId)?.welcomed;
  if (t.id === 'auto:quiz') return !!personId && ['passed', 'waived'].includes(quizStatus(store, personId, quizProfileOf(store, personId)).state);
  const rep = repairOf(store, t);
  if (rep) return !!rep.a.repairs?.find((r) => r.id === rep.rid)?.done;
  if (t.who === 'group') return t.id.startsWith('post:') ? !!store.get<{ done: boolean }>('postTask', t.id.slice(5))?.done : !!store.get<StoredTask>('task', t.id)?.done;
  return !!personId && !!store.get<{ done: boolean }>('taskDone', `${t.id}|${personId}`)?.done;
}

/** The profile a paddler's quiz pass is kept on: their trip record's link, or this device's own profile for me. */
function quizProfileOf(store: TripStore, personId: string) {
  const pr = store.get<{ profileId?: string }>('person', personId)?.profileId;
  if (pr) return pr;
  try { return personId === localStorage.getItem('srtp:me:' + store.tripId) ? myProfileId() || undefined : undefined; } catch { return undefined; }
}

export function setDone(store: TripStore, t: GroupTask, personId: string | undefined, done: boolean) {
  const rep = repairOf(store, t);
  if (rep) { store.put(rep.kind, rep.owner, { ...rep.a, repairs: (rep.a.repairs || []).map((r) => (r.id === rep.rid ? { ...r, done } : r)) }); return; }
  if (t.who === 'group') {
    if (t.id.startsWith('post:')) store.put('postTask', t.id.slice(5), { done });
    else store.patch('task', t.id, { done });
    return;
  }
  if (personId) store.put('taskDone', `${t.id}|${personId}`, { done });
}

/** Paddlers who still have to do it. */
export const waitingOn = (store: TripStore, t: GroupTask, people: { id: string }[]) => assignees(t, people).filter((id) => !isDone(store, t, id));
export const complete = (store: TripStore, t: GroupTask, people: { id: string }[]) => (t.who === 'group' ? isDone(store, t) : waitingOn(store, t, people).length === 0);
