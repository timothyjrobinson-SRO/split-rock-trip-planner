import { QuarterTime } from './TimePick';
import { fmtDist, fmtDistRound } from '../lib/units';
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { useItin } from '../lib/useItin';
import { tripCalendar, type CalDay } from '../lib/calendar';
import { buildReturn, fmtTime, type PostTravel, type RiverDay, type TravelDayPlan } from '../lib/itinerary';
import { useReservations } from './TripExtras';
import { tripTasks, complete } from '../lib/tasks';
import { RiverDayEditor, useRiverDays } from '../pages/Route';
import { go } from '../lib/useHash';
import { Dialog, TextField } from './m3';
import { EditIcon } from './ui';
import { RichText } from './RichText';
import { useIsLeader } from '../pages/Dashboard';

/**
 * Trip timeline (v0.25). On the river, My itinerary and the Trip itinerary all draw from the same
 * events: the answers on the Itinerary pages, reservations, rides, river days, and anything the
 * crew adds by hand.
 */

export type Phase = 'plan' | 'pre' | 'river' | 'post';
export type TEvent = {
  key: string;
  /** The icon the app would use, before anyone picked another (v0.61.2). */
  autoIcon?: string;
  phase: Phase;
  date?: string; // YYYY-MM-DD
  time?: string; // shown as-is
  sort?: string; // HH:MM for ordering within a day
  title: string;
  text?: string;
  icon: string;
  tab?: string;
  warn?: boolean;
  /** A custom event the crew added; editable. */
  custom?: Custom & { id: string };
  /** A river day; title and text are typed in on On the river. */
  riverDay?: number;
  /** Only these people (person ids); everyone when missing. Used for My itinerary. */
  who?: string[];
  /** What the app worked out, before anyone changed it (v0.42). */
  auto?: { title: string; text?: string; time?: string; date?: string; who?: string[] };
  edited?: boolean;
};
/** A change typed over an automatic item, kept by the item's key. */
type Override = { title?: string; text?: string; time?: string; date?: string; hidden?: boolean; /** Who it's for, changed by hand (v0.84); 'all' = everyone. */ who?: string[] | 'all' };
type Custom = { phase: Phase; date?: string; time?: string; title: string; text?: string; icon?: string; /** Only for these people (v0.66); none = everyone. */ who?: string[] };

/** Icons for hand-added timeline items (v0.61): a guess from the words, or the one picked. First match wins. */
export const TL_ICONS: { icon: string; label: string; words: RegExp }[] = [
  { icon: '🚐', label: 'Shuttle', words: /shuttle|outfitter|\bvan\b/i },
  { icon: '🚆', label: 'Train', words: /train|\brail|via rail|ontario northland|polar bear express|station/i },
  { icon: 'hammock', label: 'Rest day', words: /rest day|layover|day off|relax|chill|hammock|lay[- ]?over/i },
  { icon: '🛶', label: 'Paddling', words: /canoe|kayak|boat|paddl|put[- ]?in|take[- ]?out|launch|river|rapid|portage/i },
  { icon: '⛽', label: 'Fuel', words: /\bgas\b|fuel|fill up/i },
  { icon: '☕', label: 'Coffee', words: /coffee|tim hortons|timmies|\btims\b|caf[eé]/i },
  { icon: '🍽', label: 'Food', words: /dinner|lunch|breakfast|supper|brunch|meal|\beat\b|restaurant|pizza|burger|poutine|snack/i },
  { icon: '🛒', label: 'Shopping', words: /grocer|shop|\bbuy\b|store|costco|walmart|\blcbo\b|\bbeer\b|ice\b/i },
  { icon: '🔥', label: 'Campfire', words: /campfire|\bfire\b|firewood/i },
  { icon: '⛺', label: 'Camp', words: /camp|tent|\bsite\b/i },
  { icon: '🛏', label: 'Sleep', words: /hotel|motel|sleep|\bstay|cabin|lodge|airbnb|cottage|bed\b|night/i },
  { icon: '🎒', label: 'Packing', words: /pack|load|gear|barrel|unload/i },
  { icon: '📞', label: 'Call', words: /\bcall|phone|\btext\b|check[- ]?in|satellite|inreach/i },
  { icon: '📄', label: 'Paperwork', words: /permit|form|waiver|book|reserv|\bpay|ticket|licen[cs]e/i },
  { icon: '📍', label: 'Meet up', words: /\bmeet|rendezvous|gather|arrive/i },
  { icon: '🚗', label: 'Driving', words: /drive|driving|\bcar\b|leave|depart|head (out|home)|pick ?up|drop ?off|road/i },
  { icon: '⏰', label: 'Wake up', words: /alarm|wake|early start/i },
  { icon: '📌', label: 'Other', words: /$^/ },
];
/** Draws a timeline icon: an emoji, or one of our own line drawings where there is no emoji (a hammock). */
export function TlIcon({ icon }: { icon: string }) {
  if (icon === 'hammock') return (
    <svg className="tl-svg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 22V6.5M21 22V6.5" />
      <path d="M3 6.5C2.2 4.6.9 4.2.5 5M3 6.5c.8-1.9 2.1-2.3 2.5-1.5M3 6.5C3 4.4 2.4 3 1.6 2.6M3 6.5c0-2.1.6-3.5 1.4-3.9" />
      <path d="M21 6.5c-.8-1.9-2.1-2.3-2.5-1.5M21 6.5c.8-1.9 2.1-2.3 2.5-1.5M21 6.5c0-2.1-.6-3.5-1.4-3.9M21 6.5c0-2.1.6-3.5 1.4-3.9" />
      <path d="M3 10l3 3M21 10l-3 3" />
      <path d="M6 13c2.5 5 9.5 5 12 0c-3 1.8-9 1.8-12 0z" fill="currentColor" />
    </svg>
  );
  return <>{icon}</>;
}
/** The row of icons to pick from. `auto` is the icon used when nothing is picked. */
export function IconPicker({ value, auto, note, onChange }: { value?: string; auto: string; note?: string; onChange: (icon: string | undefined) => void }) {
  const shown = value || auto;
  const list = TL_ICONS.some((x) => x.icon === auto) ? TL_ICONS : [{ icon: auto, label: 'Automatic', words: /$^/ }, ...TL_ICONS];
  return (
    <div className="field tl-iconpick"><span className="field-label">Icon{!value && note ? ` (${note})` : ''}</span>
      <div className="tl-icons" role="radiogroup" aria-label="Icon">
        {list.map((x) => (
          <button key={x.icon} type="button" role="radio" aria-checked={shown === x.icon} title={x.label} aria-label={x.label} className={'tl-ic' + (shown === x.icon ? ' on' : '')}
            onClick={() => onChange(x.icon === auto ? undefined : x.icon)}><TlIcon icon={x.icon} /></button>
        ))}
      </div>
    </div>
  );
}
export const guessIcon = (title: string) => TL_ICONS.find((x) => x.words.test(title || ''))?.icon || '📌';

const TAB_NAMES: Record<string, string> = { itinerary: 'Trip itinerary', travel: 'Travel', pretrip: 'Pre-trip', onriver: 'Trip itinerary', posttrip: 'Post-trip', route: 'Route planner', reservations: 'Reservations', debrief: 'Post-trip' };

export const PHASES: { id: Phase; label: string }[] = [
  { id: 'plan', label: 'Planning' },
  { id: 'pre', label: 'Getting there' },
  { id: 'river', label: 'On the river' },
  { id: 'post', label: 'Going home' },
];

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** "8:30", "08:30", "8:30 am" → "08:30" for sorting. */
function sortTime(t?: string) {
  if (!t) return '';
  const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return '';
  let h = Number(m[1]);
  if (m[3]?.toLowerCase() === 'pm' && h < 12) h += 12;
  if (m[3]?.toLowerCase() === 'am' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}`;
}
const fromLocal = (v?: string) => { if (!v) return null; const d = new Date(v); return isNaN(+d) ? null : d; };
const prettyTime = (t?: string) => { const s = sortTime(t); if (!s) return t; const d = new Date(); const [h, m] = s.split(':').map(Number); d.setHours(h, m); return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

export function useTimeline(): TEvent[] {
  const { store, people, meta, nameOf, setup, plan, travel } = useItin();
  const { days } = useRiverDays(4);
  const resv = useReservations();
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const start = cal.find((c) => c.kind === 'river')?.iso;
  const riverDates = cal.filter((c) => c.kind === 'river');
  const lastRiver = riverDates[riverDates.length - 1]?.iso;
  const ev: TEvent[] = [];
  const push = (e: Omit<TEvent, 'key'> & { key?: string }) => ev.push({ key: e.key || `${e.phase}:${ev.length}`, ...e });

  // ---- Planning
  for (const r of resv) {
    if (r.kind === 'Accommodation') continue;
    push({ key: 'resv:' + r.id, phase: 'plan', icon: '📋', title: `${r.kind || 'Reservation'}${r.what ? `: ${r.what}` : ''}`, text: [r.where, r.number && `Booking ${r.number}`, r.sites && `Sites ${r.sites}`].filter(Boolean).join(' · '), tab: 'reservations' });
  }
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre');
  const open = tasks.filter((t) => !complete(store, t, people)).length;
  if (tasks.length) push({ key: 'tasks', phase: 'plan', icon: '☑', title: open ? `${open} pre-trip task${open === 1 ? '' : 's'} still open` : 'All pre-trip tasks done', tab: 'todo', warn: open > 0 });

  // ---- Getting there
  cal.forEach((c: CalDay, k) => {
    if (c.kind !== 'to') return;
    const t = store.get<TravelDayPlan>('travelDay', `before-${k}`) || {};
    push({ key: 'to:' + k, phase: 'pre', date: c.iso, time: t.time, sort: sortTime(t.time) || '00:00', icon: '🚗', title: c.label, text: [t.meet && `Meet at ${t.meet}`, t.notes].filter(Boolean).join('. '), tab: 'pretrip' });
  });
  for (const r of resv.filter((x) => x.kind === 'Accommodation' && (!x.start || !start || x.start < start))) {
    push({ key: 'stay:' + r.id, phase: 'pre', date: r.start, sort: '21:00', icon: '🛏', title: `Stay: ${r.what || 'accommodation'}`, text: [r.where, r.number && `Booking ${r.number}`].filter(Boolean).join(' · '), tab: 'pretrip' });
  }
  if (setup.accom === 'yes' && setup.accomPlace?.text && !resv.some((r) => r.kind === 'Accommodation')) push({ key: 'stay-before', phase: 'pre', icon: '🛏', sort: '21:00', date: start ? isoDay(new Date(new Date(start + 'T12:00:00').getTime() - 86400000)) : undefined, title: `Stay the night before: ${setup.accomType || 'accommodation'}`, text: setup.accomPlace.text, tab: 'pretrip' });
  for (const c of plan.cars) {
    const pick = c.passengers.map((p) => nameOf(p.id).split(' ')[0]);
    push({
      key: 'car:' + c.driverId,
      who: [c.driverId, ...c.passengers.map((p) => p.id)],
      phase: 'pre', date: c.leaveAt ? isoDay(c.leaveAt) : start, time: c.leaveAt ? fmtTime(c.leaveAt) : undefined, sort: c.leaveAt ? hhmm(c.leaveAt) : '05:00', icon: '🚗',
      title: `${nameOf(c.driverId)} leaves${c.start?.text ? ` from ${c.start.text}` : ''}`,
      text: [pick.length ? `Picking up ${pick.join(', ')}` : 'No passengers', c.km ? fmtDistRound(c.km) : ''].filter(Boolean).join(' · '), tab: 'pretrip',
    });
  }
  for (const id of people.map((p) => p.id)) {
    const t = travel[id];
    if (t?.pickupTime && !plan.cars.some((c) => c.driverId === id)) {
      const car = plan.cars.find((c) => c.passengers.some((p) => p.id === id));
      if (car) push({ key: 'pickup:' + id, who: [id, car.driverId], phase: 'pre', date: start, time: t.pickupTime, sort: sortTime(t.pickupTime), icon: '👋', title: `${nameOf(id)} picked up by ${nameOf(car.driverId).split(' ')[0]}`, tab: 'pretrip' });
    }
  }
  const meet = fromLocal(setup.meetDateTime);
  if (setup.meet === 'yes' || setup.meetPlace?.text) push({ key: 'meet', phase: 'pre', date: meet ? isoDay(meet) : start, time: meet ? fmtTime(meet) : undefined, sort: meet ? hhmm(meet) : '06:00', icon: '📍', title: 'Group meets up', text: setup.meetPlace?.text, tab: 'pretrip' });
  if (setup.shuttle === 'yes' && setup.selfShuttle === 'yes') {
    push({ key: 'shuttle', phase: 'pre', date: start, sort: '07:00', icon: '🚐', title: 'Self shuttle: leave vehicles at the take-out', text: [setup.takeOut?.text, setup.shuttleDriverIds?.length ? `Vehicles: ${setup.shuttleDriverIds.map((x) => nameOf(x).split(' ')[0]).join(', ')}` : '', setup.dropOffDriver ? `${nameOf(setup.dropOffDriver).split(' ')[0]} drives the drivers back` : '', setup.shuttleLength].filter(Boolean).join(' · '), tab: 'pretrip' });
  } else if (setup.shuttle === 'yes' && setup.shuttleKind === 'relocate') {
    push({ key: 'shuttle', phase: 'pre', date: start, sort: '08:30', icon: '🚐', title: `Vehicle shuttle${setup.outfitter?.name ? ` by ${setup.outfitter.name}` : ''}: vehicles moved to the take-out while you paddle`, text: [setup.takeOut?.text, setup.outfitter?.contact, setup.shuttleNotes].filter(Boolean).join(' · '), tab: 'pretrip' });
  } else if (setup.shuttle === 'yes') {
    const at = fromLocal(setup.outfitter?.dateTime);
    push({ key: 'shuttle', phase: 'pre', date: at ? isoDay(at) : start, time: at ? fmtTime(at) : undefined, sort: at ? hhmm(at) : '07:00', icon: '🚐', title: `Paid shuttle${setup.outfitter?.name ? ` with ${setup.outfitter.name}` : ''}`, text: [setup.outfitter?.meet?.text && `Meet at ${setup.outfitter.meet.text}`, setup.outfitter?.contact].filter(Boolean).join(' · '), tab: 'pretrip' });
  }
  const d0 = store.get<RiverDay>('riverDay', '0') || {};
  push({ key: 'launch', phase: 'pre', date: start, time: setup.launchTime, sort: sortTime(setup.launchTime) || '09:00', icon: '🛶', title: 'On the water at the put-in', text: setup.putIn?.text || days[0]?.from?.name, tab: 'pretrip', warn: !setup.putIn?.text && !days[0]?.from?.name });

  // ---- On the river
  riverDates.forEach((c, i) => {
    const r = store.get<RiverDay & { dayTitle?: string; dayText?: string }>('riverDay', String(i)) || {};
    const d = days[i];
    const auto = d ? (d.layover ? `Rest day at ${d.from?.name || 'camp'}` : d.from?.name || d.to?.name ? `${d.from?.name ? d.from.name + ' ' : ''}to ${d.open ? 'an open campsite' : d.to?.name || 'camp not chosen'}${d.dist ? ` (${fmtDist(d.dist)})` : ''}` : '') : '';
    push({ key: `river:${i}`, phase: 'river', date: c.iso, sort: '08:00', icon: d?.layover ? 'hammock' : '🛶', title: r.dayTitle || `Day ${i + 1}${auto ? `: ${auto}` : ''}`, text: r.dayText || r.notes, riverDay: i, tab: 'itinerary' });
  });

  // ---- Coming home
  const last = store.get<RiverDay>('riverDay', String(meta.days - 1)) || {};
  push({ key: 'offriver', phase: 'post', date: lastRiver, time: last.offRiverTime, sort: sortTime(last.offRiverTime) || '15:00', icon: '🏁', title: 'Off the river at the take-out', text: (setup.shuttle === 'yes' ? setup.takeOut?.text : setup.putIn?.text) || '', tab: 'posttrip' });
  if (last.shuttleWhere) push({ key: 'shuttle-pickup', phase: 'post', date: lastRiver, time: last.shuttleTime, sort: sortTime(last.shuttleTime) || '16:00', icon: '🚐', title: 'Shuttle pick-up', text: last.shuttleWhere, tab: 'posttrip' });
  if (setup.postMeal?.text) push({ key: 'postmeal', phase: 'post', date: lastRiver, sort: '18:00', icon: '🍔', title: 'Meal on the way home', text: setup.postMeal.text, tab: 'posttrip' });
  for (const r of resv.filter((x) => x.kind === 'Accommodation' && start && x.start && x.start >= start)) {
    push({ key: 'stay:' + r.id, phase: 'post', date: r.start, sort: '21:00', icon: '🛏', title: `Stay: ${r.what || 'accommodation'}`, text: [r.where, r.number && `Booking ${r.number}`].filter(Boolean).join(' · '), tab: 'posttrip' });
  }
  if (setup.postAccom === 'yes' && setup.postAccomPlace?.text && !resv.some((x) => x.kind === 'Accommodation' && start && x.start && x.start >= start)) push({ key: 'stay-after', phase: 'post', date: lastRiver, sort: '21:00', icon: '🛏', title: 'Stay on the way home', text: setup.postAccomPlace.text, tab: 'posttrip' });
  cal.forEach((c, k) => {
    if (c.kind !== 'home') return;
    const t = store.get<TravelDayPlan>('travelDay', `after-${k - tb - meta.days}`) || {};
    push({ key: 'home-day:' + k, phase: 'post', date: c.iso, time: t.time, sort: sortTime(t.time) || '09:00', icon: '🏠', title: c.label, text: [t.meet && `From ${t.meet}`, t.notes].filter(Boolean).join('. '), tab: 'posttrip' });
  });
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const home = buildReturn(plan, travel, post, people);
  for (const c of home.cars) push({ key: 'home:' + c.driverId, who: [c.driverId, ...c.passengers.map((p) => p.id)], phase: 'post', date: cal[cal.length - 1]?.iso, sort: '19:00', icon: '🏠', title: `${nameOf(c.driverId)} drives home`, text: [c.passengers.length ? `With ${c.passengers.map((p) => nameOf(p.id).split(' ')[0]).join(', ')}` : '', c.home?.text && `to ${c.home.text}`].filter(Boolean).join(' '), tab: 'posttrip' });
  push({ key: 'settle', phase: 'post', date: cal[cal.length - 1]?.iso, sort: '23:00', icon: '💵', title: 'Settle costs and fill in the debrief', tab: 'posttrip' });

  // ---- Added by the crew
  for (const c of store.list<Custom>('tlEvent')) push({ key: 'c:' + c.id, phase: c.phase, date: c.date, time: c.time, sort: sortTime(c.time) || '12:00', icon: c.icon || guessIcon(c.title), title: c.title, text: c.text, custom: c, ...(c.who?.length ? { who: c.who } : {}) });

  // ---- Changes typed over the automatic items (v0.42): a pencil on every item.
  const out: TEvent[] = [];
  for (const e of ev) {
    if (e.custom) { out.push(e); continue; }
    const o = store.get<Override>('tlEdit', e.key);
    if (o?.hidden) continue;
    const ic = store.get<{ icon?: string }>('tlIcon', e.key)?.icon;
    if (ic) { e.autoIcon = e.icon; e.icon = ic; } else e.autoIcon = e.icon;
    const auto = { title: e.title, text: e.text, time: e.time, date: e.date, who: e.who };
    if (!o) { out.push({ ...e, auto }); continue; }
    const who = o.who === 'all' ? undefined : o.who?.length ? o.who : e.who;
    const { who: _w, ...rest } = e;
    out.push({ ...rest, ...(who ? { who } : {}), auto, title: o.title || e.title, text: o.text ?? e.text, time: o.time ?? e.time, date: o.date ?? e.date, sort: o.time ? sortTime(o.time) : e.sort, edited: true });
  }
  return out;
}

/** Days in order; undated events last within their phase. Within a day: the crew's own order, then by time. */
function grouped(events: TEvent[], orderOf: (date: string) => string[] | undefined) {
  const byDay = new Map<string, TEvent[]>();
  for (const e of events) byDay.set(e.date || '', [...(byDay.get(e.date || '') || []), e]);
  const keys = [...byDay.keys()].sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b)));
  return keys.map((k) => {
    const items = byDay.get(k)!.sort((a, b) => (a.sort || '99').localeCompare(b.sort || '99'));
    const order = orderOf(k);
    if (order?.length) {
      // Items placed by hand keep their place; new items slot in by time after them.
      const pos = (e: TEvent) => { const i = order.indexOf(e.key); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
      items.sort((a, b) => pos(a) - pos(b) || (a.sort || '99').localeCompare(b.sort || '99'));
    }
    return { date: k, items };
  });
}
const dayHead = (iso: string) => {
  if (!iso) return 'Date to be set';
  const d = new Date(iso + 'T12:00:00');
  return isNaN(+d) ? iso : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};

export function Timeline({ phases, title, intro, addPhase, empty, person, top, bottom, filterable, phaseFoot }: {
  phases: Phase[]; title?: string; intro?: ReactNode; addPhase?: Phase; editRiver?: boolean; empty?: string; person?: string; top?: ReactNode; bottom?: ReactNode;
  /** Whole crew / Just me switch (v0.66). */ filterable?: boolean;
  /** Extra controls after one part of the trip (Add a day after On the river). */ phaseFoot?: Partial<Record<Phase, ReactNode>>;
}) {
  const { tripId, store, me, nameOf } = useTripCtx();
  const here = location.hash.split('?')[0].split('/')[3] || '';
  const viewKey = `srtp:itinView:${tripId}`;
  const [view, setViewState] = useState<'all' | 'mine'>(() => { try { return localStorage.getItem(viewKey) === 'mine' ? 'mine' : 'all'; } catch { return 'all'; } });
  const setView = (v: 'all' | 'mine') => { setViewState(v); try { localStorage.setItem(viewKey, v); } catch { /* ignore */ } };
  const who = person || (filterable && view === 'mine' && me ? me : '');
  const all = useTimeline().filter((e) => !who || !e.who || e.who.includes(who));
  const [editing, setEditing] = useState<TEvent | 'new' | null>(null);
  const [riverEdit, setRiverEdit] = useState<number | null>(null);
  const multi = phases.length > 1;
  const orderKey = (ph: Phase, date: string) => `${ph}|${date || 'none'}`;
  const pencil = (e: TEvent) => (e.riverDay != null && !e.edited ? setRiverEdit(e.riverDay) : setEditing(e));
  return (
    <section className="card timeline-card">
      {title && (
        <div className="dc-head tl-head">
          <h2><span className="h-ic" aria-hidden="true">🗺</span>{title}</h2>
          {filterable && me && (
            <div className="seg" role="radiogroup" aria-label="Whose plans to show">
              <button type="button" role="radio" aria-checked={view === 'all'} className={view === 'all' ? 'on' : ''} onClick={() => setView('all')}>Whole crew</button>
              <button type="button" role="radio" aria-checked={view === 'mine'} className={view === 'mine' ? 'on' : ''} onClick={() => setView('mine')}>Just me</button>
            </div>
          )}
        </div>
      )}
      {filterable && view === 'mine' && me && <p className="muted small tl-intro">Showing what the whole group does plus {nameOf(me).split(' ')[0]}'s own plans. Other paddlers' rides and meet-ups are hidden.</p>}
      {top}
      {intro && <p className="muted small tl-intro">{intro}</p>}
      {phases.map((ph) => {
        const events = all.filter((e) => e.phase === ph);
        return (
          <Fragment key={ph}>
            {multi && <h3 className="tl-phase">{PHASES.find((p) => p.id === ph)!.label}</h3>}
            {!events.length ? <p className="muted small">{empty || 'Nothing here yet.'}</p> : (
              <ol className="timeline">
                {grouped(events, (d) => store.get<{ keys: string[] }>('tlOrder', orderKey(ph, d))?.keys).map((g) => (
                  <li key={g.date || 'none'} className="tl-day">
                    {(ph !== 'plan') && <div className="tl-date">{dayHead(g.date)}</div>}
                    <DayList items={g.items} onOrder={(keys) => store.put('tlOrder', orderKey(ph, g.date), { keys })} render={(e) => (
                      <div className="tl-body">
                        <div className="tl-top">
                          {/* v0.86: time, title and names flow as one line of text, so a long title wraps
                              back under the time instead of making a narrow column beside it. */}
                          <p className="tl-heading">
                            {e.time && <span className="tl-time">{prettyTime(e.time)}</span>}
                            <strong className="tl-title">{e.title}</strong>
                            {e.who?.length ? <span className="tl-who" title="Only for these people">👥 {e.who.map((x) => nameOf(x).split(' ')[0]).join(', ')}</span> : null}
                          </p>
                          <button className="icon-btn edit-ic" aria-label={`Edit ${e.title}`} title="Edit" onClick={() => pencil(e)}><EditIcon /></button>
                        </div>
                        {e.text && <RichText text={e.text} className="tl-text" />}
                      </div>
                    )} />
                  </li>
                ))}
              </ol>
            )}
            {phaseFoot?.[ph]}
          </Fragment>
        );
      })}
      {addPhase && <button className="text-btn tl-add" onClick={() => setEditing('new')}>+ Add to the timeline</button>}
      {bottom}
      <EventDialog ev={editing} phase={addPhase || phases[0]} onClose={() => setEditing(null)} />
      <RiverDayEditor day={riverEdit} onClose={() => setRiverEdit(null)} />
    </section>
  );
}

/**
 * One day's items, in order, with a grip on each to drag it up or down (mouse or finger).
 * Dropping saves the new order for everyone.
 */
function DayList({ items, render, onOrder }: { items: TEvent[]; render: (e: TEvent) => ReactNode; onOrder: (keys: string[]) => void }) {
  const [drag, setDrag] = useState<{ key: string; order: string[] } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const order = drag ? drag.order : items.map((e) => e.key);
  const byKey = new Map(items.map((e) => [e.key, e]));
  const start = (e: React.PointerEvent, key: string) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ key, order: items.map((x) => x.key) });
  };
  const move = (e: React.PointerEvent) => {
    if (!drag || !list.current) return;
    const rows = [...list.current.querySelectorAll<HTMLElement>(':scope > li[data-key]')];
    let to = rows.length - 1;
    for (let i = 0; i < rows.length; i++) { const r = rows[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { to = i; break; } }
    const next = drag.order.filter((k) => k !== drag.key);
    const target = rows[to]?.dataset.key;
    let idx = target && target !== drag.key ? next.indexOf(target) : drag.order.indexOf(drag.key);
    if (to === rows.length - 1 && e.clientY > rows[to].getBoundingClientRect().top + rows[to].getBoundingClientRect().height / 2) idx = next.length;
    if (idx < 0) idx = next.length;
    next.splice(idx, 0, drag.key);
    if (next.join() !== drag.order.join()) setDrag({ ...drag, order: next });
  };
  const end = () => {
    if (!drag) return;
    if (drag.order.join() !== items.map((x) => x.key).join()) onOrder(drag.order);
    setDrag(null);
  };
  const nudge = (key: string, d: number) => {
    const o = items.map((x) => x.key); const i = o.indexOf(key); const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    onOrder(o);
  };
  return (
    <ol ref={list} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {order.map((k) => {
        const e = byKey.get(k)!;
        if (!e) return null;
        return (
          <li key={k} data-key={k} className={'tl-item' + (e.warn ? ' warn' : '') + (e.custom ? ' custom' : '') + (drag?.key === k ? ' dragging' : '')}>
            {items.length > 1 && (
              <button type="button" className="tl-grip" aria-label={`Move ${e.title}. Use the up and down arrow keys.`} title="Drag to reorder"
                onPointerDown={(ev) => start(ev, k)}
                onKeyDown={(ev) => { if (ev.key === 'ArrowUp') { ev.preventDefault(); nudge(k, -1); } if (ev.key === 'ArrowDown') { ev.preventDefault(); nudge(k, 1); } }}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M9 5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm0 7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm-1.5 8.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM18 5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm-1.5 8.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM18 19a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" /></svg>
              </button>
            )}
            <span className="tl-dot" aria-hidden="true"><TlIcon icon={e.icon} /></span>
            {render(e)}
          </li>
        );
      })}
    </ol>
  );
}

/** Change an item the app made: its wording, date and time. Changes stick (no way back to the automatic version, v0.61.3). */
function AutoDialog({ ev, onClose }: { ev: TEvent; onClose: () => void }) {
  const { store } = useTripCtx();
  const leader = useIsLeader(); // only trip leaders (and editors) can delete items (v0.66.1)
  const cur = store.get<Override>('tlEdit', ev.key) || {};
  const [d, setD] = useState<Override>({ title: ev.title, text: ev.text, time: ev.time, date: ev.date });
  const [who, setWho] = useState<string[]>(ev.who || []);
  const auto = ev.autoIcon || ev.icon;
  const [icon, setIcon] = useState<string | undefined>(ev.icon !== auto ? ev.icon : undefined);
  const save = () => {
    if (icon) store.put('tlIcon', ev.key, { icon }); else if (store.get('tlIcon', ev.key)) store.remove('tlIcon', ev.key);
    const a = ev.auto || { title: ev.title };
    const o: Override = {};
    if (d.title && d.title !== a.title) o.title = d.title;
    if ((d.text || '') !== (a.text || '')) o.text = d.text || '';
    if ((d.time || '') !== (a.time || '')) o.time = d.time || '';
    if ((d.date || '') !== (a.date || '')) o.date = d.date || '';
    const same = (x: string[] = [], y: string[] = []) => x.length === y.length && x.every((v) => y.includes(v));
    if (!same(who, a.who)) o.who = who.length ? who : 'all';
    if (Object.keys(o).length) store.put('tlEdit', ev.key, o); else if (store.get('tlEdit', ev.key)) store.remove('tlEdit', ev.key);
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title="Edit timeline item" actionLabel="Save" action={save}>
      <div className="mealform">
        <TextField label="What" value={d.title} onSave={(title) => setD((x) => ({ ...x, title }))} />
        <IconPicker value={icon} auto={auto} note="automatic" onChange={setIcon} />
        <div className="grid2">
          <label className="field"><span className="field-label">Date</span><input type="date" value={d.date || ''} onChange={(e) => setD((x) => ({ ...x, date: e.target.value }))} /></label>
          <label className="field"><span className="field-label">Time</span><QuarterTime value={sortTime(d.time)} onChange={(v) => setD((x) => ({ ...x, time: v }))} /></label>
        </div>
        <TextField label="Details" multiline value={d.text} onSave={(text) => setD((x) => ({ ...x, text }))} />
        <WhoPicker value={who} onChange={setWho} />
        <div className="row wrap">
          {leader && <button className="text-btn danger" onClick={() => { if (confirm(`Delete "${ev.title}" from the itinerary for everyone?`)) { store.put('tlEdit', ev.key, { ...cur, hidden: true }); onClose(); } }}>Delete from the itinerary</button>}
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Who an itinerary item is for (v0.84), as checkboxes. Everyone ticked (or nobody) means the whole
 * group; ticking some people makes it theirs alone, and "Just me" hides it from everyone else.
 */
function WhoPicker({ value, onChange }: { value: string[]; onChange: (who: string[]) => void }) {
  const { people } = useTripCtx();
  const all = !value.length;
  const toggle = (id: string) => {
    const base = all ? people.map((p) => p.id) : value;
    const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    onChange(next.length === people.length ? [] : next);
  };
  return (
    <fieldset className="whopick">
      <legend className="field-label">Who this is for</legend>
      <label className="check"><input type="checkbox" checked={all} onChange={() => onChange([])} /> <strong>Everyone</strong></label>
      <div className="whopick-people">
        {people.map((p) => (
          <label key={p.id} className="check"><input type="checkbox" checked={all || value.includes(p.id)} onChange={() => toggle(p.id)} /> {p.name}</label>
        ))}
      </div>
      <p className="muted small">Untick people it doesn't apply to, like a pick-up or a separate meeting time. With "Just me" on, it only shows for the people ticked.</p>
    </fieldset>
  );
}

function EventDialog({ ev, phase, onClose }: { ev: TEvent | 'new' | null; phase: Phase; onClose: () => void }) {
  if (ev && ev !== 'new' && !ev.custom) return <AutoDialog key={ev.key} ev={ev} onClose={onClose} />;
  return <CustomDialog ev={ev} phase={phase} onClose={onClose} />;
}

function CustomDialog({ ev, phase, onClose }: { ev: TEvent | 'new' | null; phase: Phase; onClose: () => void }) {
  const { store } = useTripCtx();
  const leader = useIsLeader();
  const c = ev && ev !== 'new' ? ev.custom : undefined;
  const [draft, setDraft] = useState<Custom>({ phase, title: '' });
  const [key, setKey] = useState('');
  const [typed, setTyped] = useState('');
  const { people, nameOf } = useTripCtx();
  const k = ev === 'new' ? 'new' : c?.id || '';
  if (ev && k !== key) { setKey(k); setTyped(c?.title || ''); setDraft(c ? { phase: c.phase, date: c.date, time: c.time, title: c.title, text: c.text, icon: c.icon, who: c.who } : { phase, title: '' }); }
  const whoList = draft.who || [];
  const guess = guessIcon(typed || draft.title);
  const save = () => {
    if (!draft.title.trim()) return;
    const rec = { ...draft, icon: draft.icon && draft.icon !== guessIcon(draft.title) ? draft.icon : undefined };
    if (c) store.patch('tlEvent', c.id, rec); else store.add('tlEvent', rec);
    onClose();
  };
  return (
    <Dialog open={!!ev} onClose={onClose} title={c ? 'Edit timeline event' : 'Add to the timeline'} actionLabel="Save" action={save}>
      <div className="mealform">
        <TextField label="What" value={draft.title} onInput={setTyped} onSave={(title) => setDraft((d) => ({ ...d, title }))} supporting="For example: Pick up the rental canoes" />
        <IconPicker value={draft.icon} auto={guess} note="guessed from what you typed" onChange={(icon) => setDraft((d) => ({ ...d, icon }))} />
        <div className="grid2">
          <label className="field"><span className="field-label">Date</span><input type="date" value={draft.date || ''} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} /></label>
          <label className="field"><span className="field-label">Time</span><QuarterTime value={draft.time} onChange={(v) => setDraft((d) => ({ ...d, time: v }))} /></label>
        </div>
        <label className="field"><span className="field-label">Part of the trip</span>
          <select value={draft.phase} onChange={(e) => setDraft((d) => ({ ...d, phase: e.target.value as Phase }))}>{PHASES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        </label>
        <TextField label="Details" multiline value={draft.text} onSave={(text) => setDraft((d) => ({ ...d, text }))} />
        <WhoPicker value={whoList} onChange={(w) => setDraft((d) => ({ ...d, who: w.length ? w : undefined }))} />
        {c && leader && <button className="text-btn danger" onClick={() => { if (confirm(`Delete "${c.title}" from the itinerary for everyone?`)) { store.remove('tlEvent', c.id); onClose(); } }}>Delete from the itinerary</button>}
      </div>
    </Dialog>
  );
}

