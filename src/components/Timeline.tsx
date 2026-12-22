import { QuarterTime } from './TimePick';
import { Fragment, useState, type ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { useItin } from '../lib/useItin';
import { tripCalendar, type CalDay } from '../lib/calendar';
import { buildReturn, fmtTime, type PostTravel, type RiverDay, type TravelDayPlan } from '../lib/itinerary';
import { useReservations } from './TripExtras';
import { tripTasks, complete } from '../lib/tasks';
import { useRiverDays } from '../pages/Route';
import { go } from '../lib/useHash';
import { Dialog, TextField } from './m3';
import { EditIcon } from './ui';
import { RichText } from './RichText';

/**
 * Trip timeline (v0.25). Pre-Trip, On the River and the Full itinerary all draw from the same
 * events: the answers on the Itinerary pages, reservations, rides, river days, and anything the
 * crew adds by hand.
 */

export type Phase = 'plan' | 'pre' | 'river' | 'post';
export type TEvent = {
  key: string;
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
  /** A river day; title and text are typed in on On the River. */
  riverDay?: number;
  /** Only these people (person ids); everyone when missing. Used for My itinerary. */
  who?: string[];
};
type Custom = { phase: Phase; date?: string; time?: string; title: string; text?: string };

const TAB_NAMES: Record<string, string> = { travel: 'Travel', pretrip: 'Pre-Trip', onriver: 'On the River', posttrip: 'Post-Trip', route: 'Route Planner', reservations: 'Reservations', debrief: 'Post-Trip' };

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
    push({ phase: 'plan', icon: '📋', title: `${r.kind || 'Reservation'}${r.what ? `: ${r.what}` : ''}`, text: [r.where, r.number && `Booking ${r.number}`, r.sites && `Sites ${r.sites}`].filter(Boolean).join(' · '), tab: 'reservations' });
  }
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre');
  const open = tasks.filter((t) => !complete(store, t, people)).length;
  if (tasks.length) push({ phase: 'plan', icon: '✅', title: open ? `${open} pre-trip task${open === 1 ? '' : 's'} still open` : 'All pre-trip tasks done', tab: 'pretrip', warn: open > 0 });

  // ---- Getting there
  cal.forEach((c: CalDay, k) => {
    if (c.kind !== 'to') return;
    const t = store.get<TravelDayPlan>('travelDay', `before-${k}`) || {};
    push({ phase: 'pre', date: c.iso, time: t.time, sort: sortTime(t.time) || '00:00', icon: '🚗', title: c.label, text: [t.meet && `Meet at ${t.meet}`, t.notes].filter(Boolean).join('. '), tab: 'route' });
  });
  for (const r of resv.filter((x) => x.kind === 'Accommodation' && (!x.start || !start || x.start < start))) {
    push({ phase: 'pre', date: r.start, sort: '21:00', icon: '🛏', title: `Stay: ${r.what || 'accommodation'}`, text: [r.where, r.number && `Booking ${r.number}`].filter(Boolean).join(' · '), tab: 'pretrip' });
  }
  if (setup.accom === 'yes' && setup.accomPlace?.text && !resv.some((r) => r.kind === 'Accommodation')) push({ phase: 'pre', icon: '🛏', sort: '21:00', date: start ? isoDay(new Date(new Date(start + 'T12:00:00').getTime() - 86400000)) : undefined, title: `Stay the night before: ${setup.accomType || 'accommodation'}`, text: setup.accomPlace.text, tab: 'pretrip' });
  for (const c of plan.cars) {
    const pick = c.passengers.map((p) => nameOf(p.id).split(' ')[0]);
    push({
      who: [c.driverId, ...c.passengers.map((p) => p.id)],
      phase: 'pre', date: c.leaveAt ? isoDay(c.leaveAt) : start, time: c.leaveAt ? fmtTime(c.leaveAt) : undefined, sort: c.leaveAt ? hhmm(c.leaveAt) : '05:00', icon: '🚗',
      title: `${nameOf(c.driverId)} leaves${c.start?.text ? ` from ${c.start.text}` : ''}`,
      text: [pick.length ? `Picking up ${pick.join(', ')}` : 'No passengers', c.km ? `${Math.round(c.km)} km` : ''].filter(Boolean).join(' · '), tab: 'pretrip',
    });
  }
  for (const id of people.map((p) => p.id)) {
    const t = travel[id];
    if (t?.pickupTime && !plan.cars.some((c) => c.driverId === id)) {
      const car = plan.cars.find((c) => c.passengers.some((p) => p.id === id));
      if (car) push({ who: [id, car.driverId], phase: 'pre', date: start, time: t.pickupTime, sort: sortTime(t.pickupTime), icon: '👋', title: `${nameOf(id)} picked up by ${nameOf(car.driverId).split(' ')[0]}`, tab: 'pretrip' });
    }
  }
  const meet = fromLocal(setup.meetDateTime);
  if (setup.meet === 'yes' || setup.meetPlace?.text) push({ phase: 'pre', date: meet ? isoDay(meet) : start, time: meet ? fmtTime(meet) : undefined, sort: meet ? hhmm(meet) : '06:00', icon: '📍', title: 'Group meets up', text: setup.meetPlace?.text, tab: 'pretrip' });
  if (setup.shuttle === 'yes' && setup.selfShuttle === 'yes') {
    push({ phase: 'pre', date: start, sort: '07:00', icon: '🚐', title: 'Self shuttle: leave vehicles at the take-out', text: [setup.takeOut?.text, setup.shuttleDriverIds?.length ? `Vehicles: ${setup.shuttleDriverIds.map((x) => nameOf(x).split(' ')[0]).join(', ')}` : '', setup.dropOffDriver ? `${nameOf(setup.dropOffDriver).split(' ')[0]} drives the drivers back` : '', setup.shuttleLength].filter(Boolean).join(' · '), tab: 'pretrip' });
  } else if (setup.shuttle === 'yes') {
    const at = fromLocal(setup.outfitter?.dateTime);
    push({ phase: 'pre', date: at ? isoDay(at) : start, time: at ? fmtTime(at) : undefined, sort: at ? hhmm(at) : '07:00', icon: '🚐', title: `Paid shuttle${setup.outfitter?.name ? ` with ${setup.outfitter.name}` : ''}`, text: [setup.outfitter?.meet?.text && `Meet at ${setup.outfitter.meet.text}`, setup.outfitter?.contact].filter(Boolean).join(' · '), tab: 'pretrip' });
  }
  const d0 = store.get<RiverDay>('riverDay', '0') || {};
  push({ phase: 'pre', date: start, time: d0.meetTime || setup.launchTime, sort: sortTime(d0.meetTime || setup.launchTime) || '09:00', icon: '🛶', title: 'On the water at the put-in', text: setup.putIn?.text || days[0]?.from?.name, tab: 'pretrip', warn: !setup.putIn?.text && !days[0]?.from?.name });

  // ---- On the river
  riverDates.forEach((c, i) => {
    const r = store.get<RiverDay & { dayTitle?: string; dayText?: string }>('riverDay', String(i)) || {};
    const d = days[i];
    const auto = d ? (d.layover ? `Rest day at ${d.from?.name || 'camp'}` : d.from?.name || d.to?.name ? `${d.from?.name ? d.from.name + ' ' : ''}to ${d.open ? 'an open campsite' : d.to?.name || 'camp not chosen'}${d.dist ? ` (${d.dist.toFixed(1)} km)` : ''}` : '') : '';
    push({ key: `river:${i}`, phase: 'river', date: c.iso, sort: '08:00', icon: d?.layover ? '⛺' : '🛶', title: r.dayTitle || `Day ${i + 1}${auto ? `: ${auto}` : ''}`, text: r.dayText || r.notes, riverDay: i, tab: 'onriver' });
  });

  // ---- Coming home
  const last = store.get<RiverDay>('riverDay', String(meta.days - 1)) || {};
  push({ phase: 'post', date: lastRiver, time: last.offRiverTime, sort: sortTime(last.offRiverTime) || '15:00', icon: '🏁', title: 'Off the river at the take-out', text: (setup.shuttle === 'yes' ? setup.takeOut?.text : setup.putIn?.text) || '', tab: 'posttrip' });
  if (last.shuttleWhere) push({ phase: 'post', date: lastRiver, time: last.shuttleTime, sort: sortTime(last.shuttleTime) || '16:00', icon: '🚐', title: 'Shuttle pick-up', text: last.shuttleWhere, tab: 'posttrip' });
  if (setup.postMeal?.text) push({ phase: 'post', date: lastRiver, sort: '18:00', icon: '🍔', title: 'Meal on the way home', text: setup.postMeal.text, tab: 'posttrip' });
  for (const r of resv.filter((x) => x.kind === 'Accommodation' && start && x.start && x.start >= start)) {
    push({ phase: 'post', date: r.start, sort: '21:00', icon: '🛏', title: `Stay: ${r.what || 'accommodation'}`, text: [r.where, r.number && `Booking ${r.number}`].filter(Boolean).join(' · '), tab: 'posttrip' });
  }
  if (setup.postAccom === 'yes' && setup.postAccomPlace?.text && !resv.some((x) => x.kind === 'Accommodation' && start && x.start && x.start >= start)) push({ phase: 'post', date: lastRiver, sort: '21:00', icon: '🛏', title: 'Stay on the way home', text: setup.postAccomPlace.text, tab: 'posttrip' });
  cal.forEach((c, k) => {
    if (c.kind !== 'home') return;
    const t = store.get<TravelDayPlan>('travelDay', `after-${k - tb - meta.days}`) || {};
    push({ phase: 'post', date: c.iso, time: t.time, sort: sortTime(t.time) || '09:00', icon: '🏠', title: c.label, text: [t.meet && `From ${t.meet}`, t.notes].filter(Boolean).join('. '), tab: 'route' });
  });
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const home = buildReturn(plan, travel, post, people);
  for (const c of home.cars) push({ who: [c.driverId, ...c.passengers.map((p) => p.id)], phase: 'post', date: cal[cal.length - 1]?.iso, sort: '19:00', icon: '🏠', title: `${nameOf(c.driverId)} drives home`, text: [c.passengers.length ? `With ${c.passengers.map((p) => nameOf(p.id).split(' ')[0]).join(', ')}` : '', c.home?.text && `to ${c.home.text}`].filter(Boolean).join(' '), tab: 'posttrip' });
  push({ phase: 'post', date: cal[cal.length - 1]?.iso, sort: '23:00', icon: '💵', title: 'Settle costs and fill in the debrief', tab: 'posttrip' });

  // ---- Added by the crew
  for (const c of store.list<Custom>('tlEvent')) push({ key: 'c:' + c.id, phase: c.phase, date: c.date, time: c.time, sort: sortTime(c.time) || '12:00', icon: '📌', title: c.title, text: c.text, custom: c });

  return ev;
}

/** Days in order; undated events last within their phase. */
function grouped(events: TEvent[]) {
  const byDay = new Map<string, TEvent[]>();
  for (const e of events) byDay.set(e.date || '', [...(byDay.get(e.date || '') || []), e]);
  const keys = [...byDay.keys()].sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b)));
  return keys.map((k) => ({ date: k, items: byDay.get(k)!.sort((a, b) => (a.sort || '99').localeCompare(b.sort || '99')) }));
}
const dayHead = (iso: string) => {
  if (!iso) return 'Date to be set';
  const d = new Date(iso + 'T12:00:00');
  return isNaN(+d) ? iso : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};

export function Timeline({ phases, title, intro, addPhase, editRiver, empty, person }: { phases: Phase[]; title?: string; intro?: ReactNode; addPhase?: Phase; editRiver?: boolean; empty?: string; person?: string }) {
  const { tripId } = useTripCtx();
  const here = location.hash.split('?')[0].split('/')[3] || '';
  const all = useTimeline().filter((e) => !person || !e.who || e.who.includes(person));
  const [editing, setEditing] = useState<TEvent | 'new' | null>(null);
  const [riverEdit, setRiverEdit] = useState<number | null>(null);
  const multi = phases.length > 1;
  return (
    <section className="card timeline-card">
      {title && <div className="dc-head"><h2>{title}</h2></div>}
      {intro && <p className="muted small tl-intro">{intro}</p>}
      {phases.map((ph) => {
        const events = all.filter((e) => e.phase === ph);
        return (
          <Fragment key={ph}>
            {multi && <h3 className="tl-phase">{PHASES.find((p) => p.id === ph)!.label}</h3>}
            {!events.length ? <p className="muted small">{empty || 'Nothing here yet.'}</p> : (
              <ol className="timeline">
                {grouped(events).map((g) => (
                  <li key={g.date || 'none'} className="tl-day">
                    {(ph !== 'plan') && <div className="tl-date">{dayHead(g.date)}</div>}
                    <ol>
                      {g.items.map((e) => (
                        <li key={e.key} className={'tl-item' + (e.warn ? ' warn' : '') + (e.custom ? ' custom' : '')}>
                          <span className="tl-dot" aria-hidden="true">{e.icon}</span>
                          <div className="tl-body">
                            <div className="tl-top">
                              {e.time && <span className="tl-time">{prettyTime(e.time)}</span>}
                              <strong className="tl-title">{e.title}</strong>
                              <span className="spacer" />
                              {e.custom && <button className="icon-btn edit-ic" aria-label={`Edit ${e.title}`} onClick={() => setEditing(e)}><EditIcon /></button>}
                              {editRiver && e.riverDay != null && <button className="icon-btn edit-ic" aria-label={`Edit day ${e.riverDay + 1}`} onClick={() => setRiverEdit(e.riverDay!)}><EditIcon /></button>}
                              {!e.custom && e.tab && e.tab !== here && !(editRiver && e.riverDay != null) && <button className="text-btn tl-open" onClick={() => go(`trip/${tripId}/${e.tab}`)}>{TAB_NAMES[e.tab] ? `Edit on ${TAB_NAMES[e.tab]}` : 'Open'}</button>}
                            </div>
                            {e.text && <RichText text={e.text} className="tl-text" />}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            )}
          </Fragment>
        );
      })}
      {addPhase && <button className="text-btn tl-add" onClick={() => setEditing('new')}>+ Add to the timeline</button>}
      <EventDialog ev={editing} phase={addPhase || phases[0]} onClose={() => setEditing(null)} />
      <RiverDayDialog day={riverEdit} onClose={() => setRiverEdit(null)} />
    </section>
  );
}

function EventDialog({ ev, phase, onClose }: { ev: TEvent | 'new' | null; phase: Phase; onClose: () => void }) {
  const { store } = useTripCtx();
  const c = ev && ev !== 'new' ? ev.custom : undefined;
  const [draft, setDraft] = useState<Custom>({ phase, title: '' });
  const [key, setKey] = useState('');
  const k = ev === 'new' ? 'new' : c?.id || '';
  if (ev && k !== key) { setKey(k); setDraft(c ? { phase: c.phase, date: c.date, time: c.time, title: c.title, text: c.text } : { phase, title: '' }); }
  const save = () => {
    if (!draft.title.trim()) return;
    if (c) store.patch('tlEvent', c.id, draft); else store.add('tlEvent', draft);
    onClose();
  };
  return (
    <Dialog open={!!ev} onClose={onClose} title={c ? 'Edit timeline event' : 'Add to the timeline'} actionLabel="Save" action={save}>
      <div className="mealform">
        <TextField label="What" value={draft.title} onSave={(title) => setDraft((d) => ({ ...d, title }))} supporting="For example: Pick up the rental canoes" />
        <div className="grid2">
          <label className="field"><span className="field-label">Date</span><input type="date" value={draft.date || ''} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} /></label>
          <label className="field"><span className="field-label">Time</span><QuarterTime value={draft.time} onChange={(v) => setDraft((d) => ({ ...d, time: v }))} /></label>
        </div>
        <label className="field"><span className="field-label">Part of the trip</span>
          <select value={draft.phase} onChange={(e) => setDraft((d) => ({ ...d, phase: e.target.value as Phase }))}>{PHASES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        </label>
        <TextField label="Details" multiline value={draft.text} onSave={(text) => setDraft((d) => ({ ...d, text }))} />
        {c && <button className="text-btn danger" onClick={() => { store.remove('tlEvent', c.id); onClose(); }}>Delete this event</button>}
      </div>
    </Dialog>
  );
}

function RiverDayDialog({ day, onClose }: { day: number | null; onClose: () => void }) {
  const { store } = useTripCtx();
  const r = day == null ? undefined : store.get<RiverDay & { dayTitle?: string; dayText?: string }>('riverDay', String(day));
  const set = (p: Record<string, string>) => day != null && store.put('riverDay', String(day), { ...(store.get<object>('riverDay', String(day)) || {}), ...p });
  return (
    <Dialog open={day != null} onClose={onClose} title={day != null ? `Day ${day + 1} on the river` : ''}>
      {day != null && (
        <div className="mealform">
          <TextField label="Title" value={r?.dayTitle} onSave={(dayTitle) => set({ dayTitle })} supporting="For example: Big water day: Rollway to Crooked Chute" />
          <TextField label="What's happening" multiline value={r?.dayText ?? r?.notes} onSave={(dayText) => set({ dayText })} supporting={'Plans, rapids to scout, where to camp. Start a line with "-" for a list.'} />
        </div>
      )}
    </Dialog>
  );
}
