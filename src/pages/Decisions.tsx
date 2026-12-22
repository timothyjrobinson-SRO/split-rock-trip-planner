import { useState } from 'react';
import { InfoList } from '../components/ui';
import { useTripSteps } from '../components/TripPrompts';
import { useTripCtx, type Meta } from '../lib/trip';
import { go } from '../lib/useHash';
import { uid } from '../lib/store';
import { CONDITIONAL_SECTIONS } from '../data/template';
import type { DateRange, Rental } from '../lib/newTrip';
import { RentalForm, fmtRange } from './PlanTrip';
import { useOwnTents } from './Tents';

type Vote = 'yes' | 'maybe' | 'no';
export type DatePoll = { ranges: DateRange[]; votes: Record<string, Record<string, Vote>>; confirmed?: string; by?: string };
export type RentalRec = Rental & { need?: 'yes' | 'no' | 'unknown' | ''; booked?: 'yes' | 'no' | '' };

/**
 * Trip Decisions to be Made: the open questions in one place, so the crew can see where to focus.
 * Nothing here is unique: each item is an unanswered question from Plan Your Trip or another tab.
 */
export default function Decisions() {
  const { store, meta, tripId } = useTripCtx();
  const steps = useTripSteps().filter((s) => !s.done);
  const poll = store.get<DatePoll>('poll', 'dates');
  const rental = store.get<RentalRec>('itin', 'rental');
  const dogQ = store.get<{ open: boolean }>('decision', 'dogs');
  const showRental = rental && (rental.need === 'unknown' || (rental.need === 'yes' && rental.booked !== 'yes'));
  const count = (poll && !poll.confirmed ? 1 : 0) + (showRental ? 1 : 0) + (meta.tents === 'shared' ? 1 : 0) + (dogQ?.open ? 1 : 0) + steps.length;
  return (
    <div className="stack">
      <section className="card">
        <h2>🧭 Trip Decisions to be Made</h2>
        <p className="muted">{count ? `${count} open item${count === 1 ? '' : 's'}. ` : 'Nothing waiting on a decision right now. '}Everything the crew still needs to decide, in one place. Each one is also on its own tab.</p>
      </section>
      {poll && <DatePollCard poll={poll} />}
      {dogQ?.open && <DogDecision />}
      {showRental && <RentalDecision rental={rental!} />}
      {meta.tents === 'shared' && <TentDecision />}
      {steps.length > 0 && (
        <section className="card">
          <h3>Still to plan</h3>
          <ol className="promptlist">
            {steps.map((s) => (
              <li key={s.text}><span className="pmark">○</span><span className="ptext"><strong>{s.text}</strong>{s.detail && <span className="muted small"> {s.detail}</span>}</span>{s.tab !== 'decisions' && <button className="small" onClick={() => go(`trip/${tripId}/${s.tab}`)}>{s.button}</button>}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

/** Vote on the suggested date ranges; the planner confirms one and the trip gets its dates. */
export function DatePollCard({ poll }: { poll: DatePoll }) {
  const { store, me, people, meta, nameOf } = useTripCtx();
  const [add, setAdd] = useState({ start: '', end: '' });
  const vote = (rid: string, v: Vote) => me && store.put('poll', 'dates', { ...poll, votes: { ...poll.votes, [me]: { ...(poll.votes[me] || {}), [rid]: v } } });
  const tally = (rid: string, v: Vote) => Object.entries(poll.votes).filter(([, x]) => x[rid] === v).map(([pid]) => pid);
  const confirm = (r: DateRange) => {
    // The suggested range covers travel days too, so the first day on the water comes after them.
    const d = new Date(r.start + 'T12:00:00');
    d.setDate(d.getDate() + (meta.travelBefore || 0));
    store.patch<Meta>('meta', 'trip', { startDate: d.toLocaleDateString('en-CA') });
    store.put('poll', 'dates', { ...poll, confirmed: r.id });
  };
  const confirmed = poll.ranges.find((r) => r.id === poll.confirmed);
  const voted = Object.keys(poll.votes).length;
  return (
    <section className="card decision">
      <h3>📅 When should we go?</h3>
      {confirmed ? (
        <p>Dates confirmed: <strong>{fmtRange(confirmed)}</strong>. The itinerary, calendar and menu now use these dates. <button className="linkish small" onClick={() => { store.put('poll', 'dates', { ...poll, confirmed: undefined }); store.patch('meta', 'trip', { startDate: '' }); }}>Reopen the poll</button></p>
      ) : (
        <p className="muted small">Vote on each suggested date range. {voted} of {people.length} have voted. Once the group agrees, confirm the dates and the plan switches from Day 1, Day 2 to real dates.</p>
      )}
      {!me && <p className="warn small">Pick your name at the top to vote.</p>}
      <ul className="polllist">
        {poll.ranges.map((r) => {
          const mine = me ? poll.votes[me]?.[r.id] : undefined;
          const yes = tally(r.id, 'yes'), maybe = tally(r.id, 'maybe'), no = tally(r.id, 'no');
          return (
            <li key={r.id} className={r.id === poll.confirmed ? 'confirmed' : ''}>
              <div className="row spread wrap">
                <strong>{fmtRange(r)}</strong>
                <span className="small">✓ {yes.length} · ? {maybe.length} · ✗ {no.length}</span>
              </div>
              {(yes.length > 0 || maybe.length > 0 || no.length > 0) && <div className="muted small">{yes.length ? `Works: ${yes.map(nameOf).join(', ')}. ` : ''}{maybe.length ? `Maybe: ${maybe.map(nameOf).join(', ')}. ` : ''}{no.length ? `Can't: ${no.map(nameOf).join(', ')}.` : ''}</div>}
              {!poll.confirmed && (
                <div className="row wrap">
                  {(['yes', 'maybe', 'no'] as Vote[]).map((v) => <button key={v} disabled={!me} className={'small' + (mine === v ? (v === 'yes' ? ' yes' : v === 'no' ? ' no' : ' primary') : '')} onClick={() => vote(r.id, v)}>{v === 'yes' ? '✓ Works for me' : v === 'maybe' ? '? Maybe' : "✗ Can't make it"}</button>)}
                  <button className="small ghost" onClick={() => confirm(r)}>Confirm these dates</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!poll.confirmed && (
        <div className="row wrap small">
          <span>Suggest another range:</span>
          <input type="date" value={add.start} onChange={(e) => setAdd({ ...add, start: e.target.value })} aria-label="From" />
          <input type="date" value={add.end} onChange={(e) => setAdd({ ...add, end: e.target.value })} aria-label="To" />
          <button className="small" disabled={!add.start} onClick={() => { const e = add.end && add.end >= add.start ? add.end : add.start; store.put('poll', 'dates', { ...poll, ranges: [...poll.ranges, { id: uid(), start: add.start, end: e }].sort((x, y) => x.start.localeCompare(y.start)) }); setAdd({ start: '', end: '' }); }}>Add</button>
        </div>
      )}
    </section>
  );
}

function DogDecision() {
  const { store, tripId } = useTripCtx();
  const answer = (yes: boolean) => {
    store.patch('meta', 'trip', { dogs: yes ? 'yes' : 'no' });
    store.put('decision', 'dogs', { text: 'Is anyone bringing a dog?', open: false });
    const c = CONDITIONAL_SECTIONS.find((x) => x.when === 'dogs');
    if (yes && c && !store.get('section', c.key)) store.put('section', c.key, { body: c.body });
  };
  return (
    <section className="card decision">
      <h3>🐕 Is anyone bringing a dog?</h3>
      <div className="row wrap">
        <button className="small" onClick={() => answer(true)}>Yes</button>
        <button className="small" onClick={() => answer(false)}>No</button>
        <button className="linkish small" onClick={() => go(`trip/${tripId}/pretrip`)}>Dog planning on the Prep checklist</button>
      </div>
    </section>
  );
}

/** Canoe rental still to book: outfitters for this river and a form for the reservation. */
export function RentalDecision({ rental }: { rental: RentalRec }) {
  const { store, river } = useTripCtx();
  const [open, setOpen] = useState(false);
  const [r, setR] = useState<Rental>(rental);
  return (
    <section className="card decision">
      <h3>🛶 Canoe Rental</h3>
      <p className="small">{rental.need === 'unknown' ? 'Does anyone need to rent a canoe? Check the boat plan, then book with one of these outfitters.' : 'Canoes still need to be booked.'}</p>
      <InfoList items={[...river.rentals, ...river.outfitters.filter((o) => !river.rentals.some((x) => x.name === o.name))]} />
      {open ? (
        <>
          <RentalForm value={r} onChange={setR} />
          <div className="row wrap">
            <button className="primary small" onClick={() => { store.put('itin', 'rental', { ...rental, ...r, need: 'yes', booked: 'yes' }); setOpen(false); }}>Save the reservation</button>
            <button className="ghost small" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </>
      ) : (
        <div className="row wrap">
          <button className="primary small" onClick={() => setOpen(true)}>Enter reservation details</button>
          {rental.need === 'unknown' && <button className="small" onClick={() => store.put('itin', 'rental', { ...rental, need: 'no' })}>No rentals needed</button>}
        </div>
      )}
      <p className="muted small">Once entered, the pick-up and drop-off go into the pre-trip and post-trip itinerary with map directions.</p>
    </section>
  );
}

export function TentDecision() {
  const { people, tripId, nameOf } = useTripCtx();
  const tents = useOwnTents();
  const placed = new Set(tents.flatMap((t) => t.occupants));
  const left = people.filter((p) => !placed.has(p.id) && !(p as { placeholder?: boolean }).placeholder);
  const spots = tents.reduce((s, t) => s + t.capacity, 0);
  return (
    <section className="card decision">
      <h3>⛺ Tent Discussion</h3>
      <p className="small">{tents.length} tent{tents.length === 1 ? '' : 's'} with {spots} spot{spots === 1 ? '' : 's'} so far{tents.length ? ` (${tents.map((t) => `${nameOf(t.ownerId)}'s sleeps ${t.capacity}`).join(', ')})` : ''}. {left.length ? `Still need a spot: ${left.map((p) => p.name).join(', ')}.` : 'Everyone has a spot.'}</p>
      <button className="small primary" onClick={() => go(`trip/${tripId}/tents`)}>Tent Arrangements</button>
    </section>
  );
}
