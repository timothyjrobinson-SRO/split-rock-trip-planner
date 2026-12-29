import { SafetyQuizCard } from '../components/SafetyQuiz';
import { Linkify } from '../components/ui';
import { welcomeIfConfirmed } from '../lib/membership';
import { useTravelSentence } from './Itinerary';
import { Welcome } from '../components/Welcome';
import { MyRoles } from '../components/MyRoles';
import { useIsLeader } from './Dashboard';
import { Dialog } from '../components/m3';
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
import { useCrewList } from '../lib/membership';
import { authOn } from '../lib/auth';
import { CalendarList } from './PlanTrip';
import { DatePollCard, RentalDecision, TentDecision, type DatePoll, type RentalRec } from './Decisions';
import { useOwnTents } from './Tents';
import { CONDITIONAL_SECTIONS } from '../data/template';
import { More, Section } from '../components/ui';
import { ListItem } from '../components/m3';
import { Comments, useThreadCount } from '../components/Comments';

/**
 * My Deckplate: the trip dashboard. Your paddler card, then Trip decisions: My Decisions (what's
 * waiting on you) and Group Decisions (who has answered what). Only the decisions defined for the
 * planner are here: Confirmed paddler, trip dates, dogs, canoe rental and the tent discussion.
 */
/** My saved travel itinerary (from Save Pre-trip Itinerary). */
function MyItinerary({ prof }: { prof?: Profile }) {
  const { tripId } = useTripCtx();
  const it = prof?.itineraries?.[tripId];
  if (!it) return null;
  return (
    <section className="card">
      <h3>🚗 My travel itinerary</h3>
      <p className="prewrap small"><Linkify text={it.text} /></p>
      <p className="muted small">Saved {new Date(it.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. <button className="linkish small" onClick={() => go(`trip/${tripId}/pretrip`)}>Pre-trip page</button></p>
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
      <MyTravelCard />
      <MyToDo />
      <SafetyQuizCard />
      <section className="card pointer-card">
        <div><strong><span className="h-ic" aria-hidden="true">🗓</span>My itinerary</strong><span className="muted small"> The Trip itinerary with just your own rides and plans</span></div>
        <button className="tonal" onClick={() => { try { localStorage.setItem(`srtp:itinView:${tripId}`, 'mine'); } catch { /* ignore */ } go(`trip/${tripId}/itinerary`); }}>Open</button>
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
  /** Leaders can record someone's answer for them (v0.29), e.g. after asking in person. */
  record?: (pid: string, v: string, by: string) => void;
  /** Poll choices (v0.110): the answers to pick from instead of Yes / Maybe / No. */
  options?: string[];
  /** Who recorded this answer for the person, if it wasn't them. */
  recordedBy?: (pid: string) => string | undefined;
  /** A decision a leader added; leaders can remove it. */
  custom?: string;
};

/** A decision a trip leader added (v0.29). */
export type CustomDecision = { title: string; ask: string; open: boolean; by: string; created: string; votes: Record<string, { v: string; by?: string; at: string }>;
  /** A poll (v0.110): pick one of these instead of Yes / Maybe / No. Votes hold the option's index. */
  options?: string[] };
const YMN: Record<string, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No' };

const SYM: Record<Mark, string> = { yes: '✓', done: '✓', maybe: '?', no: '✗', '': '' };

/** Leaders: add a Yes / Maybe / No question, or a poll with choices (v0.110), for the whole crew. */
function AddDecision() {
  const { store, me } = useTripCtx();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState('');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'ymn' | 'poll'>('ymn');
  const [opts, setOpts] = useState<string[]>(['', '']);
  const clean = opts.map((o) => o.trim()).filter(Boolean);
  const ok = !!ask.trim() && (kind === 'ymn' || clean.length >= 2);
  const save = () => {
    if (!ok) return;
    store.add<CustomDecision>('customDecision', { ask: ask.trim(), title: title.trim() || ask.trim().replace(/\?$/, '').slice(0, 40), open: true, by: me, created: new Date().toISOString(), votes: {}, ...(kind === 'poll' ? { options: clean } : {}) });
    setAsk(''); setTitle(''); setKind('ymn'); setOpts(['', '']); setOpen(false);
  };
  return (
    <>
      <button className="tonal small" onClick={() => setOpen(true)}>+ Add a decision</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Add a trip decision" supporting="It shows on each paddler's My decisions until they answer. Results show under Previous decisions once you've voted." actionLabel="Add" action={save}>
        <div className="mealform">
          <label className="field"><span className="field-label">Question</span><input value={ask} onChange={(e) => setAsk(e.target.value)} autoFocus /></label>
          <label className="field"><span className="field-label">Short name for the group chart (optional)</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} /></label>
          <div className="field"><span className="field-label">How people answer</span>
            <div className="chips">
              <button type="button" className={'chip' + (kind === 'ymn' ? ' on' : '')} onClick={() => setKind('ymn')}>Yes, Maybe or No</button>
              <button type="button" className={'chip' + (kind === 'poll' ? ' on' : '')} onClick={() => setKind('poll')}>A poll with choices</button>
            </div>
          </div>
          {kind === 'poll' && (
            <div className="field poll-opts"><span className="field-label">Choices (two or more)</span>
              {opts.map((o, i) => (
                <div key={i} className="row nowrap">
                  <input aria-label={`Choice ${i + 1}`} value={o} onChange={(e) => setOpts(opts.map((x, k) => (k === i ? e.target.value : x)))} />
                  {opts.length > 2 && <button type="button" className="icon-btn" aria-label={`Remove choice ${i + 1}`} onClick={() => setOpts(opts.filter((_, k) => k !== i))}>✕</button>}
                </div>
              ))}
              <button type="button" className="text-btn small" onClick={() => setOpts([...opts, ''])}>+ Add a choice</button>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}

/** The old single comment thread for all decisions: still shown if it has comments, so nothing is lost (v0.126). */
function OldDecisionComments() {
  const { count } = useThreadCount('decisions');
  return count ? <Comments thread="decisions" label="Trip decisions (general)" /> : null;
}

/** Delete a leader's decision (v0.110): the person who posted it, or a trip leader. */
function DeleteDecision({ c, title }: { c: CustomDecision & { id: string }; title: string }) {
  const { store, me } = useTripCtx();
  const leader = useIsLeader();
  const [ask, setAsk] = useState(false);
  if (!(leader || (me && c.by === me))) return null;
  return (
    <>
      <button className="text-btn small del-text" onClick={() => setAsk(true)}>Delete</button>
      <Dialog open={ask} onClose={() => setAsk(false)} title="Delete this decision?" supporting={`"${title}" and everyone's answers to it are removed for the whole crew.`} actionLabel="Delete" action={() => { store.remove('customDecision', c.id); setAsk(false); }}>
        <span />
      </Dialog>
    </>
  );
}

/** Previous decisions (v0.110): results of the leaders' questions and polls, once you've answered or it's closed. */
function PreviousDecisions() {
  const { store, me, people, nameOf } = useTripCtx();
  const leader = useIsLeader();
  const all = store.list<CustomDecision>('customDecision').sort((a, b) => b.created.localeCompare(a.created));
  const shown = all.filter((c) => !c.open || (me && c.votes?.[me]));
  if (!all.length) return null;
  const crew = (people as Crew[]).filter((p) => !p.placeholder);
  return (
    <section className="card prev-dec">
      <h3>Previous decisions</h3>
      {!shown.length && <p className="muted">Results show here once you've answered a decision.</p>}
      <ul className="prev-list">
        {shown.map((c) => {
          const choices = c.options ? c.options.map((o, i) => ({ key: String(i), label: o })) : (['yes', 'maybe', 'no'] as const).map((v) => ({ key: v, label: YMN[v] }));
          const votes = Object.entries(c.votes || {});
          const n = votes.length;
          return (
            <li key={c.id}>
              <div className="prev-head">
                <strong>{c.ask}</strong>
                <span className={'tag' + (c.open ? '' : ' ok')}>{c.open ? 'Open' : 'Closed'}</span>
                <span className="spacer" />
                {leader && c.open && <button className="text-btn small" onClick={() => store.patch('customDecision', c.id, { open: false })}>Close</button>}
                {leader && !c.open && <button className="text-btn small" onClick={() => store.patch('customDecision', c.id, { open: true })}>Reopen</button>}
                <DeleteDecision c={c} title={c.title} />
              </div>
              <p className="muted small">{n} of {crew.length} answered · asked by {nameOf(c.by) || 'a leader'}</p>
              <ul className="poll-results">
                {choices.map((ch) => {
                  const who = votes.filter(([, v]) => v.v === ch.key).map(([pid]) => pid);
                  const pct = n ? Math.round((who.length * 100) / n) : 0;
                  const mine = !!me && c.votes?.[me]?.v === ch.key;
                  return (
                    <li key={ch.key} className={mine ? 'mine' : ''}>
                      <div className="pr-row"><span className="pr-label">{ch.label}{mine && <span className="muted small"> (your answer)</span>}</span><span className="pr-n">{who.length} · {pct}%</span></div>
                      <div className="pr-bar" aria-hidden="true"><span style={{ width: pct + '%' }} /></div>
                      {who.length > 0 && <div className="pr-who">{who.map((pid) => { const p = crew.find((x) => x.id === pid); return <span key={pid} title={nameOf(pid)}><Avatar name={nameOf(pid)} photo={p?.photo} size={22} /></span>; })}</div>}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Leaders: record someone's answer for them, after asking in person or by phone. */
function RecordFor({ d, p, onClose }: { d: Decision; p: Crew; onClose: () => void }) {
  const { me } = useTripCtx();
  return (
    <Dialog open onClose={onClose} title={`${p.name.split(' ')[0]}: ${d.title}`} supporting={`Record ${p.name.split(' ')[0]}'s answer for them, for example after asking in person or by phone. It shows as recorded by you.`}>
      <p><strong>{d.ask}</strong></p>
      <div className="row wrap">
        {(d.options ? d.options.map((o, i) => ({ v: String(i), l: o })) : (['yes', 'maybe', 'no'] as const).map((v) => ({ v, l: YMN[v] }))).map(({ v, l }) => <button key={v} className="small" onClick={() => { d.record!(p.id, v, me); onClose(); }}>{l}</button>)}
      </div>
    </Dialog>
  );
}

/** The open decisions for this trip. A decision drops off once everyone has answered (or it's settled). */
export function useDecisions(): { decisions: Decision[]; crew: Crew[] } {
  const { store, meta, people } = useTripCtx();
  const crew = (people as Crew[]).filter((p) => !p.placeholder);
  const planner = meta.plannerId;
  const rsvpOf = (pid: string): Mark => { const p = crew.find((x) => x.id === pid); return p?.rsvp || (pid === planner ? 'yes' : ''); };
  const out: Decision[] = [];
  const everyone = (m: (pid: string) => Mark) => crew.length > 0 && crew.every((p) => m(p.id));

  // Confirmed paddler: Yes, Maybe or No on the invitation. Stays until everyone has replied.
  if (!everyone(rsvpOf)) out.push({
    id: 'rsvp', icon: '🙋', title: 'Confirmed paddler', ask: 'Are you coming on this trip?', mark: rsvpOf, group: true,
    detail: (pid) => <RsvpButtons pid={pid} />,
    record: (pid, v, by) => { store.patch('person', pid, { rsvp: v, committed: v === 'yes', rsvpBy: by }); const p = crew.find((x) => x.id === pid); if (p) welcomeIfConfirmed(store, p, v, by); },
    recordedBy: (pid) => (crew.find((x) => x.id === pid) as { rsvpBy?: string } | undefined)?.rsvpBy,
  });

  // Decisions the trip leaders added: one Yes / Maybe / No question each.
  for (const c of store.list<CustomDecision>('customDecision').filter((x) => x.open).sort((a, b) => a.created.localeCompare(b.created))) {
    const markOf = (pid: string): Mark => { const v = c.votes?.[pid]?.v; return !v ? '' : c.options ? 'done' : (v as Mark); };
    const setVote = (pid: string, v: string, by?: string) => {
      const cur = store.get<CustomDecision>('customDecision', c.id) || c;
      store.patch('customDecision', c.id, { votes: { ...(cur.votes || {}), [pid]: { v, by: by && by !== pid ? by : undefined, at: new Date().toISOString() } } });
    };
    const choices = c.options ? c.options.map((o, i) => ({ v: String(i), l: o })) : (['yes', 'maybe', 'no'] as const).map((v) => ({ v, l: YMN[v] }));
    out.push({
      id: 'c:' + c.id, icon: c.options ? '📊' : '❓', title: c.title, ask: c.ask, mark: markOf, group: true, custom: c.id, options: c.options,
      detail: (pid) => (
        <div className={c.options ? 'poll-pick' : 'row wrap'}>
          {choices.map(({ v, l }) => <button key={v} className={'small' + (c.votes?.[pid]?.v === v ? ' primary' : '')} onClick={() => setVote(pid, v)}>{l}</button>)}
        </div>
      ),
      record: (pid, v, by) => setVote(pid, v, by),
      recordedBy: (pid) => c.votes?.[pid]?.by,
    });
  }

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
    out.push({ id: 'rental', icon: '🛶', title: 'Canoe rental', ask: 'Do you need to rent a canoe?', mark: m, group: true, detail: (pid) => <RentalAnswer pid={pid} /> });
  } else if (rental?.need === 'yes' && rental.booked !== 'yes') {
    out.push({ id: 'rental-book', icon: '🛶', title: 'Canoe rental', ask: 'Book the rental canoes', mark: () => '', who: (pid) => pid === planner, group: false, detail: () => <RentalDecision rental={rental} /> });
  }

  // v0.114: the tent discussion is no longer a decision; it's each paddler's own to-do (lib/tasks).
  return { decisions: out, crew };
}

/** My travel (v0.44): how I'm getting there and home, and my travel answers. */
function MyTravelCard() {
  const { me, people } = useTripCtx();
  const { text } = useTravelSentence();
  const [open, setOpen] = useState(false);
  if (!me || !people.some((p) => p.id === me)) return null;
  return (
    <section className="card mytravel">
      <h3><span className="h-ic" aria-hidden="true">🚗</span>My travel</h3>
      <p>{text(me)}</p>
      <p className="muted small">Your answers about getting there, your boat and getting home. They build the driving plan and the travel summaries on Pre-trip.</p>
      <div className="row card-actions"><button className="tonal" onClick={() => setOpen(true)}>Change my travel answers</button></div>
      {open && <Welcome onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Trip decisions on their own page in Trip plan (v0.39). */
export function DecisionsPage() {
  return <div className="stack"><ProposedDates /><TripDecisions /></div>;
}

function TripDecisions() {
  const { decisions: raw, crew } = useDecisions();
  const tents = useOwnTents();
  const placed = new Set(tents.flatMap((t) => t.occupants));
  // Tents: a check once you have a spot; drops off when everyone does.
  const decisions = raw.map((d) => (d.id === 'tents' ? { ...d, mark: (pid: string): Mark => (placed.has(pid) ? 'done' : '') } : d)).filter((d) => d.id !== 'tents' || crew.some((p) => !placed.has(p.id)));
  const leader = useIsLeader();
  // My and group decisions side by side (v0.42); stacked on phones.
  return (
    <>
      <div className="row spread wrap decisions-head">
        <h2><span className="h-ic" aria-hidden="true">🗳</span>Trip decisions</h2>
        {leader && <AddDecision />}
      </div>
      <div className="decisions-pair">
        <section className="card decisions"><h3>My decisions</h3><MyDecisions decisions={decisions} /></section>
        <section className="card decisions"><h3>Group decisions</h3><GroupDecisions decisions={decisions} crew={crew} /><OldDecisionComments /></section>
      </div>
      <PreviousDecisions />
    </>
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
  const { store, me, meta, tripId, nameOf } = useTripCtx();
  const leader = useIsLeader();
  const planner = (!!me && me === meta.plannerId) || leader;
  const [rec, setRec] = useState<{ d: Decision; p: Crew } | null>(null);
  const list = decisions.filter((d) => d.group);
  const [nudged, setNudged] = useState('');
  // Email: from the trip roster, or else from the person's Google account on the trip's member list (v0.63.1).
  const { members } = useCrewList(tripId, authOn && planner);
  if (!list.length) return <p className="muted">No open group decisions. Each one drops off once every paddler has answered.</p>;
  const nudge = (d: Decision) => {
    const all = store.get<Record<string, unknown>>('nudge', 'all') || {};
    store.put('nudge', 'all', { ...all, [d.id]: { by: me, at: new Date().toISOString(), pids: crew.filter((p) => !d.mark(p.id)).map((p) => p.id) } });
    setNudged(d.id);
  };
  const pending = (pid: string) => list.filter((d) => !d.mark(pid)).map((d) => d.ask);
  const emailOf = (p: Crew) => p.email || members?.find((m) => (m.profileId && m.profileId === (p as { profileId?: string }).profileId) || (!!m.name && m.name.toLowerCase() === p.name.toLowerCase()))?.email || '';
  const mail = (p: Crew) => `mailto:${encodeURIComponent(emailOf(p))}?subject=${encodeURIComponent(`${meta.name}: trip decisions`)}&body=${encodeURIComponent(`Hi ${p.name.split(' ')[0]},\n\nA few trip decisions are waiting on you:\n${pending(p.id).map((x) => `- ${x}`).join('\n')}\n\nOpen the trip: ${location.origin}${location.pathname}#/trip/${tripId}/deckplate\n`)}`;
  // One block per decision with everyone as a pill (v0.60), instead of a wide people-by-decision table.
  const STATUS: Record<string, string> = { done: 'Answered', yes: 'Yes', maybe: 'Maybe', no: 'No', '': 'Waiting' };
  const waiting = crew.filter((p) => pending(p.id).length > 0 && p.id !== me);
  return (
    <div className="gdec">
      {list.map((d) => {
        const answered = crew.filter((p) => d.mark(p.id)).length;
        return (
          <div key={d.id} className="gdec-item">
            <div className="gdec-head">
              <span className="gdec-title">{d.icon} <strong>{d.title}</strong></span>
              <span className="gdec-count">{answered} of {crew.length} answered</span>
              <span className="spacer" />
              {leader && d.custom && <button className="text-btn small" onClick={() => store.patch('customDecision', d.custom!, { open: false })}>Close</button>}
              {d.custom && (() => { const c = store.get<CustomDecision>('customDecision', d.custom); return c ? <DeleteDecision c={{ ...c, id: d.custom }} title={d.title} /> : null; })()}
              <button className="outlined small" onClick={() => nudge(d)} disabled={answered === crew.length}>{nudged === d.id ? '🔔 Nudged' : '🔔 Nudge'}</button>
            </div>
            <ul className="gdec-people">
              {crew.map((p) => {
                const m = d.mark(p.id);
                const by = d.recordedBy?.(p.id);
                const other = !!by && by !== p.id;
                const label = `${p.name}: ${STATUS[m] || m}${other ? `, recorded by ${nameOf(by!)}` : ''}`;
                const inner = (
                  <>
                    <Avatar name={p.name} photo={p.photo} size={24} />
                    <span className="gdec-name">{p.name.split(' ')[0]}</span>
                    <span className="gdec-mark" aria-hidden="true">{m ? SYM[m] || '✓' : ''}{other && <sup>*</sup>}</span>
                  </>
                );
                return (
                  <li key={p.id} className={'gdec-p ' + (m || 'none')} title={label}>
                    {leader && d.record ? <button type="button" aria-label={`${label}. Record an answer for ${p.name}`} onClick={() => setRec({ d, p })}>{inner}</button> : <span className="gdec-pin" aria-label={label}>{inner}</span>}
                  </li>
                );
              })}
            </ul>
            {/* v0.126: each decision has its own comments. */}
            <Comments thread={'decision:' + d.id} label={`Decision: ${d.title}`} />
          </div>
        );
      })}
      {planner && waiting.some((p) => emailOf(p)) && (
        <div className="gdec-mail">
          <span className="small muted">Remind by email:</span>
          {waiting.filter((p) => emailOf(p)).map((p) => <a key={p.id} className="chip small" href={mail(p)} title={`Email ${p.name} about ${pending(p.id).length} decision${pending(p.id).length === 1 ? '' : 's'}`}><span aria-hidden="true" className="chip-ic">✉</span>{p.name.split(' ')[0]}</a>)}
        </div>
      )}
      {planner && waiting.some((p) => !emailOf(p)) && <p className="muted small gdec-legend">No email on file for {waiting.filter((p) => !emailOf(p)).map((p) => p.name.split(' ')[0]).join(', ')}.</p>}
      <p className="muted small gdec-legend">Pink outline: still waiting. * an answer a leader recorded for them. Nudge adds a reminder to the My details page of everyone who hasn't answered.{leader ? ' Tap a name to record their answer, for example after asking in person.' : ''}</p>
      {rec && <RecordFor d={rec.d} p={rec.p} onClose={() => setRec(null)} />}
    </div>
  );
}

function RsvpButtons({ pid }: { pid: string }) {
  const { store, people, me } = useTripCtx();
  const p = people.find((x) => x.id === pid) as Crew | undefined;
  const set = (rsvp: 'yes' | 'maybe' | 'no') => { store.patch('person', pid, { rsvp, committed: rsvp === 'yes', rsvpBy: me || undefined }); if (p) welcomeIfConfirmed(store, p, rsvp, me); };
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
