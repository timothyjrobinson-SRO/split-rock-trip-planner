import { MyRoles } from '../components/MyRoles';
import { MyToDo } from '../components/Tasks';
import { WelcomePrompt } from '../components/Welcome';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ProposedDates } from '../components/TripExtras';
import { ProfileCard } from '../components/ProfileCard';
import { useTripCtx, type Meta } from '../lib/trip';
import { tripCalendar } from '../lib/calendar';
import { missingCore, myProfileId, profileStore, type Profile } from '../lib/profile';
import { go } from '../lib/useHash';
import { CalendarList } from './PlanTrip';
import { DatePollCard, RentalDecision, TentDecision, type DatePoll, type RentalRec } from './Decisions';
import { useOwnTents } from './Tents';
import { CONDITIONAL_SECTIONS } from '../data/template';
import { More, Section } from '../components/ui';
import { ListItem } from '../components/m3';
import { Comments } from '../components/Comments';

/**
 * My Deckplate: the trip dashboard. Your paddler card, then Trip Decisions: My Decisions (what's
 * waiting on you) and Group Decisions (who has answered what). Only the decisions defined for the
 * planner are here: Confirmed Paddler, trip dates, dogs, canoe rental and the tent discussion.
 */
/** My saved travel itinerary (from Save Pre-Trip Itinerary). */
function MyItinerary({ prof }: { prof?: Profile }) {
  const { tripId } = useTripCtx();
  const it = prof?.itineraries?.[tripId];
  if (!it) return null;
  return (
    <section className="card">
      <h3>🚗 My travel itinerary</h3>
      <p className="prewrap small">{it.text}</p>
      <p className="muted small">Saved {new Date(it.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. <button className="linkish small" onClick={() => go(`trip/${tripId}/pretrip`)}>Pre-Trip page</button></p>
    </section>
  );
}

export default function Deckplate() {
  const { meta, store, river, tripId } = useTripCtx();
  const set = (p: Partial<Meta>) => store.patch<Meta>('meta', 'trip', p);
  const pid = myProfileId();
  const prof = pid ? profileStore().get<Profile>('profile', pid) : undefined;
  return (
    <div className="stack">
      <WelcomePrompt big />
      <MyRoles />
      <ProposedDates />
      <TripDecisions />
      <MyToDo />
      <section className="card pointer-card">
        <div><strong>My itinerary</strong><span className="muted small"> Your own rides there and back, and the trip day by day</span></div>
        <button className="tonal" onClick={() => go(`trip/${tripId}/myitinerary`)}>Open</button>
      </section>
      <section className="card list-card">
        <ListItem
          icon={prof ? <Avatar name={prof.name} photo={prof.photo} size={40} /> : '🪪'}
          headline={prof ? (missingCore(prof).length ? 'Finish my paddler profile' : prof.name) : 'Create my paddler profile'}
          supporting={prof ? (missingCore(prof).length ? `${missingCore(prof).length} answers left before you can join trips` : 'Paddler profile up to date') : 'Needed to join a trip. About five minutes.'}
          trailing={prof && !missingCore(prof).length ? <span className="tag ok">✓</span> : <span className="tag warn">To do</span>}
          onClick={() => go('profile')}
        />
      </section>
      <Section title="Trip basics" icon="📅" thread={['basics', 'Trip basics']}>
        <dl className="facts">
          <dt>Dates</dt><dd>{meta.startDate ? new Date(meta.startDate + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Not set yet'} · {meta.days} day{meta.days === 1 ? '' : 's'} on the water</dd>
          <dt>Route</dt><dd>{river.routes.find((r) => r.id === meta.routeId)?.name || 'Not chosen'}</dd>
          {(meta.travelBefore || meta.travelAfter) ? <><dt>Travel</dt><dd>{meta.travelBefore || 0} day{meta.travelBefore === 1 ? '' : 's'} before, {meta.travelAfter || 0} after</dd></> : null}
          {meta.tripType && <><dt>Type</dt><dd>{meta.paddling || 'Whitewater'} · {meta.tripType}{meta.draft ? ' · draft plan' : ''}</dd></>}
        </dl>
        <More label={meta.startDate ? 'Change dates or route' : 'Set the dates'}>
          <div className="form">
            <div className="row">
              <label>First river day<input type="date" value={meta.startDate} onChange={(e) => set({ startDate: e.target.value })} /></label>
              <label>Days on the water<input type="number" min={1} max={21} value={meta.days} onChange={(e) => set({ days: +e.target.value })} /></label>
            </div>
            <div className="row">
              <label>Travel days before<input type="number" min={0} max={7} value={meta.travelBefore ?? 0} onChange={(e) => set({ travelBefore: Math.max(0, +e.target.value) })} /></label>
              <label>Travel days after<input type="number" min={0} max={7} value={meta.travelAfter ?? 0} onChange={(e) => set({ travelAfter: Math.max(0, +e.target.value) })} /></label>
            </div>
            <label>Route
              <select value={meta.routeId} onChange={(e) => set({ routeId: e.target.value })}>{river.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </label>
          </div>
        </More>
        <More label="Trip calendar" hint={meta.startDate ? undefined : '(fills in once dates are set)'}>
          <CalendarList days={tripCalendar(meta)} />
        </More>
      </Section>
    </div>
  );
}

type Mark = 'yes' | 'maybe' | 'no' | 'done' | '';
type Crew = { id: string; name: string; photo?: string; email?: string; rsvp?: 'yes' | 'maybe' | 'no'; placeholder?: boolean };
export type Decision = {
  id: string; icon: string; title: string;
  /** What it asks of one paddler, shown on their My Decisions. */
  ask: string;
  /** Each paddler's answer, for the Group Decisions chart. Empty when they haven't answered. */
  mark: (pid: string) => Mark;
  /** Only some people need to act (e.g. the planner books the rental). */
  who?: (pid: string) => boolean;
  /** In the Group Decisions chart (false for planner-only tasks). */
  group: boolean;
  detail: (pid: string) => React.ReactNode;
};

const SYM: Record<Mark, string> = { yes: '✓', done: '✓', maybe: '?', no: '✗', '': '' };

/** The open decisions for this trip. A decision drops off once everyone has answered (or it's settled). */
export function useDecisions(): { decisions: Decision[]; crew: Crew[] } {
  const { store, meta, people } = useTripCtx();
  const crew = (people as Crew[]).filter((p) => !p.placeholder);
  const planner = meta.plannerId;
  const rsvpOf = (pid: string): Mark => { const p = crew.find((x) => x.id === pid); return p?.rsvp || (pid === planner ? 'yes' : ''); };
  const out: Decision[] = [];
  const everyone = (m: (pid: string) => Mark) => crew.length > 0 && crew.every((p) => m(p.id));

  // Confirmed Paddler: Yes, Maybe or No on the invitation. Stays until everyone has replied.
  if (!everyone(rsvpOf)) out.push({
    id: 'rsvp', icon: '🙋', title: 'Confirmed Paddler', ask: 'Are you coming on this trip?', mark: rsvpOf, group: true,
    detail: (pid) => <RsvpButtons pid={pid} />,
  });

  const poll = store.get<DatePoll>('poll', 'dates');
  if (poll && !poll.confirmed && poll.ranges.length) {
    const voted = (pid: string): Mark => (poll.ranges.every((r) => poll.votes[pid]?.[r.id]) ? 'done' : '');
    out.push({ id: 'dates', icon: '📅', title: 'Trip dates', ask: 'Vote on the suggested dates', mark: voted, group: true, detail: () => <DatePollCard poll={poll} /> });
  }

  const dogQ = store.get<{ open: boolean; answers?: Record<string, 'yes' | 'no'> }>('decision', 'dogs');
  if (dogQ?.open) {
    const m = (pid: string): Mark => dogQ.answers?.[pid] || '';
    out.push({ id: 'dogs', icon: '🐕', title: 'Dogs', ask: 'Are you bringing a dog?', mark: m, group: true, detail: (pid) => <DogAnswer pid={pid} /> });
  }

  const rental = store.get<RentalRec & { answers?: Record<string, 'yes' | 'no'> }>('itin', 'rental');
  if (rental?.need === 'unknown') {
    const m = (pid: string): Mark => rental.answers?.[pid] || '';
    out.push({ id: 'rental', icon: '🛶', title: 'Canoe Rental', ask: 'Do you need to rent a canoe?', mark: m, group: true, detail: (pid) => <RentalAnswer pid={pid} /> });
  } else if (rental?.need === 'yes' && rental.booked !== 'yes') {
    out.push({ id: 'rental-book', icon: '🛶', title: 'Canoe Rental', ask: 'Book the rental canoes', mark: () => '', who: (pid) => pid === planner, group: false, detail: () => <RentalDecision rental={rental} /> });
  }

  if (meta.tents === 'shared') out.push({ id: 'tents', icon: '⛺', title: 'Tent Discussion', ask: 'Find a spot in a tent', mark: () => '', group: true, detail: () => <TentDecision /> });
  return { decisions: out, crew };
}

function TripDecisions() {
  const { decisions: raw, crew } = useDecisions();
  const tents = useOwnTents();
  const placed = new Set(tents.flatMap((t) => t.occupants));
  // Tents: a check once you have a spot; drops off when everyone does.
  const decisions = raw.map((d) => (d.id === 'tents' ? { ...d, mark: (pid: string): Mark => (placed.has(pid) ? 'done' : '') } : d)).filter((d) => d.id !== 'tents' || crew.some((p) => !placed.has(p.id)));
  const [tab, setTab] = useState<'mine' | 'group'>('mine');
  return (
    <section className="card decisions">
      <h2>🧭 Trip Decisions</h2>
      <div className="segtabs" role="tablist">
        <button role="tab" className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>My Decisions</button>
        <button role="tab" className={tab === 'group' ? 'active' : ''} onClick={() => setTab('group')}>Group Decisions</button>
      </div>
      {tab === 'mine' ? <MyDecisions decisions={decisions} /> : <GroupDecisions decisions={decisions} crew={crew} />}
      <Comments thread="decisions" label="Trip decisions" />
    </section>
  );
}

function MyDecisions({ decisions }: { decisions: Decision[] }) {
  const { me, store, nameOf } = useTripCtx();
  const [open, setOpen] = useState('');
  if (!me) return <p className="warn small">Pick your name at the top to see your decisions.</p>;
  const nudges = store.get<Record<string, { by?: string; at: string; pids: string[] }>>('nudge', 'all') || {};
  const mine = decisions.filter((d) => (d.who ? d.who(me) : true) && !d.mark(me));
  if (!mine.length) return <p className="muted">Nothing waiting on you right now.</p>;
  return (
    <ul className="mydecisions">
      {mine.map((d) => {
        const n = nudges[d.id]?.pids.includes(me) ? nudges[d.id] : undefined;
        return (
          <li key={d.id} className={open === d.id ? 'open' : ''}>
            <button className="linkish decisionhead" onClick={() => setOpen(open === d.id ? '' : d.id)}>
              <span>{d.icon} <strong>{d.ask}</strong> <span className="muted small">· {d.title}</span></span>
              {n && <span className="tag warn">🔔 Reminder{n.by ? ` from ${nameOf(n.by).split(' ')[0]}` : ''}</span>}
              <span className="muted">{open === d.id ? '▴' : '▾'}</span>
            </button>
            {open === d.id && <div className="decisiondetail">{d.detail(me)}</div>}
          </li>
        );
      })}
    </ul>
  );
}

function GroupDecisions({ decisions, crew }: { decisions: Decision[]; crew: Crew[] }) {
  const { store, me, meta, tripId } = useTripCtx();
  const planner = !!me && me === meta.plannerId;
  const list = decisions.filter((d) => d.group);
  const [nudged, setNudged] = useState('');
  if (!list.length) return <p className="muted">No open group decisions. Each one drops off once every paddler has answered.</p>;
  const nudge = (d: Decision) => {
    const all = store.get<Record<string, unknown>>('nudge', 'all') || {};
    store.put('nudge', 'all', { ...all, [d.id]: { by: me, at: new Date().toISOString(), pids: crew.filter((p) => !d.mark(p.id)).map((p) => p.id) } });
    setNudged(d.id);
  };
  const pending = (pid: string) => list.filter((d) => !d.mark(pid)).map((d) => d.ask);
  const mail = (p: Crew) => `mailto:${encodeURIComponent(p.email || '')}?subject=${encodeURIComponent(`${meta.name}: trip decisions`)}&body=${encodeURIComponent(`Hi ${p.name.split(' ')[0]},\n\nA few trip decisions are waiting on you:\n${pending(p.id).map((x) => `- ${x}`).join('\n')}\n\nOpen the trip: ${location.origin}${location.pathname}#/trip/${tripId}/deckplate\n`)}`;
  return (
    <div className="gridscroll">
      <table className="decisiongrid">
        <thead>
          <tr>
            <th />
            {crew.map((p) => (
              <th key={p.id} title={p.name}>
                <Avatar name={p.name} photo={p.photo} size={30} />
                <div className="small">{p.name.split(' ')[0]}</div>
                {planner && p.id !== me && (p.email ? <a className="small" href={mail(p)} title={`Email ${p.name}`}>✉ Email</a> : <span className="muted small" title="No email on file">no email</span>)}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((d) => (
            <tr key={d.id}>
              <th scope="row">{d.icon} {d.title}</th>
              {crew.map((p) => { const m = d.mark(p.id); return <td key={p.id} className={'mk ' + (m || 'none')} aria-label={`${p.name}: ${m || 'not answered'}`}>{SYM[m]}</td>; })}
              <td><button className="small" onClick={() => nudge(d)} disabled={crew.every((p) => d.mark(p.id))}>{nudged === d.id ? '🔔 Nudged' : '🔔 Nudge'}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">✓ answered · ? maybe · ✗ no · blank: not yet. Nudge adds a reminder to the My Decisions of everyone who hasn't answered.{planner ? ' Email is for the planner only.' : ''}</p>
    </div>
  );
}

function RsvpButtons({ pid }: { pid: string }) {
  const { store, people } = useTripCtx();
  const p = people.find((x) => x.id === pid) as Crew | undefined;
  const set = (rsvp: 'yes' | 'maybe' | 'no') => store.patch('person', pid, { rsvp, committed: rsvp === 'yes' });
  return (
    <div className="row wrap">
      {(['yes', 'maybe', 'no'] as const).map((v) => <button key={v} className={'small' + (p?.rsvp === v ? ' primary' : '')} onClick={() => set(v)}>{v === 'yes' ? 'Yes' : v === 'maybe' ? 'Maybe' : 'No'}</button>)}
    </div>
  );
}

function DogAnswer({ pid }: { pid: string }) {
  const { store, people } = useTripCtx();
  const answer = (v: 'yes' | 'no') => {
    const q = store.get<{ open: boolean; answers?: Record<string, 'yes' | 'no'> }>('decision', 'dogs') || { open: true };
    const answers = { ...(q.answers || {}), [pid]: v };
    const crew = (people as Crew[]).filter((p) => !p.placeholder);
    const all = crew.every((p) => answers[p.id]);
    const any = Object.values(answers).includes('yes');
    store.put('decision', 'dogs', { ...q, text: 'Is anyone bringing a dog?', answers, open: !all });
    if (any || all) store.patch('meta', 'trip', { dogs: any ? 'yes' : 'no' });
    const c = CONDITIONAL_SECTIONS.find((x) => x.when === 'dogs');
    if (any && c && !store.get('section', c.key)) store.put('section', c.key, { body: c.body });
  };
  return <div className="row wrap"><button className="small" onClick={() => answer('yes')}>Yes</button><button className="small" onClick={() => answer('no')}>No</button></div>;
}

function RentalAnswer({ pid }: { pid: string }) {
  const { store, people } = useTripCtx();
  const answer = (v: 'yes' | 'no') => {
    const r = store.get<RentalRec & { answers?: Record<string, 'yes' | 'no'> }>('itin', 'rental') || { need: 'unknown' };
    const answers = { ...(r.answers || {}), [pid]: v };
    const crew = (people as Crew[]).filter((p) => !p.placeholder);
    const any = Object.values(answers).includes('yes');
    const all = crew.every((p) => answers[p.id]);
    store.put('itin', 'rental', { ...r, answers, need: any ? 'yes' : all ? 'no' : 'unknown', boats: any ? Object.values(answers).filter((x) => x === 'yes').length : r.boats });
  };
  return <div className="row wrap"><button className="small" onClick={() => answer('yes')}>Yes</button><button className="small" onClick={() => answer('no')}>No</button></div>;
}
