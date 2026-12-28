import { Linkify } from './ui';
import { useState } from 'react';
import { Field } from './itin';
import { uid } from '../lib/store';
import { dayLabel, EditIcon } from './ui';
import { RichText } from './RichText';
import { Dialog, TextField } from './m3';
import { tripCalendar } from '../lib/calendar';
import { placeUrl } from '../lib/places';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { resvConflicts, type Reservation } from '../lib/newTrip';
import type { DatePoll, RentalRec } from '../pages/Decisions';
import { ReservationForm, fmtRange } from '../pages/PlanTrip';
import { safeUrl } from '../lib/safe';

const when = (t?: string) => (t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const mapLink = (text?: string) => (text ? <a href={placeUrl({ text })} target="_blank" rel="noreferrer">🗺 Map</a> : null);

/** Dates still being voted on: the plan uses day numbers until one is confirmed. */
export function ProposedDates() {
  const { store, meta, tripId } = useTripCtx();
  const poll = store.get<DatePoll>('poll', 'dates');
  if (!poll || poll.confirmed || meta.startDate || !poll.ranges.length) return null;
  return (
    <div className="banner">
      📅 <strong>Proposed dates:</strong> {poll.ranges.map(fmtRange).join('; ')}. Days are numbered until the crew confirms one. <button className="linkish small" onClick={() => go(`trip/${tripId}/decisions`)}>Vote</button>
    </div>
  );
}

/** Every reservation on the trip, oldest format included (a single 'itin' reservation from before v0.15). */
export function useReservations(): Reservation[] {
  const { store } = useTripCtx();
  const list = store.list<Reservation>('reservation');
  const legacy = store.get<Reservation>('itin', 'reservation');
  return [...(legacy && (legacy.what || legacy.number || legacy.file) && !list.some((r) => r.id === 'legacy') ? [{ ...legacy, id: 'legacy' }] : []), ...list].sort((x, y) => (x.start || '9').localeCompare(y.start || '9'));
}

const fmtDay = (d?: string) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '');
export const resvDates = (r: Reservation) => (r.start ? (r.end && r.end !== r.start ? `${fmtDay(r.start)} to ${fmtDay(r.end)}` : fmtDay(r.start)) : r.dates || '');

function ResvFacts({ r }: { r: Reservation }) {
  return (
    <dl className="facts">
      {r.kind && <><dt>Type</dt><dd>{r.kind}</dd></>}
      {r.what && <><dt>What</dt><dd>{r.what}</dd></>}
      {r.where && <><dt>Where</dt><dd>{r.where} {mapLink(r.where)}</dd></>}
      {r.number && <><dt>Reservation number</dt><dd>{r.number}</dd></>}
      {resvDates(r) && <><dt>Dates</dt><dd>{resvDates(r)}</dd></>}
      {r.sites && <><dt>Site number(s)</dt><dd>{r.sites}</dd></>}
      {(r.noCost || r.cost != null) && <><dt>Cost</dt><dd>{r.noCost ? 'No cost' : `$${r.cost}`}</dd></>}
      {r.notes && <><dt>Notes</dt><dd className="prewrap"><Linkify text={r.notes} /></dd></>}
      {r.file && <><dt>Confirmation</dt><dd><a href={safeUrl(r.file.url)} download={r.file.name} target="_blank" rel="noreferrer">📎 {r.file.name}</a></dd></>}
    </dl>
  );
}

/** The reservations the itinerary is built around (Itinerary, pre-trip). */
export function ReservationCard() {
  const { tripId } = useTripCtx();
  const list = useReservations();
  if (!list.length) return null;
  return (
    <section className="card">
      <h2>Reservations <span className="muted small">({list.length})</span></h2>
      {list.map((r, i) => <div key={r.id}>{list.length > 1 && <h4>Reservation {i + 1}</h4>}<ResvFacts r={r} /></div>)}
      <button className="linkish small" onClick={() => go(`trip/${tripId}/reservations`)}>All reservations in Trip details</button>
    </section>
  );
}

/** Trip details › Reservations: campsites, permits, lodging, travel and the canoe rental, with confirmations. */
export function Reservations() {
  const { store, meta, people } = useTripCtx();
  const list = useReservations();
  const [edit, setEdit] = useState('');
  const rental = store.get<RentalRec>('itin', 'rental');
  const conflicts = resvConflicts(list, tripCalendar(meta));
  // v0.101: a note above the list, e.g. what still needs booking.
  const note = store.get<{ text?: string }>('itin', 'resvNote')?.text || '';
  const [noteOpen, setNoteOpen] = useState(false);
  const save = (r: Reservation) => (r.id === 'legacy' ? store.put('itin', 'reservation', r) : store.put('reservation', r.id, r));
  return (
    <div className="stack">
      <section className="card">
        <h2><span className="h-ic" aria-hidden="true">📋</span>Reservations and permits</h2>
        <p className="muted small">Every trip-related reservation in one place: campsites, permits, accommodation, travel and rentals. Keep it simple: the type, a number, the dates, site numbers, the cost and the confirmation. Costs go into Trip details › Costs automatically.</p>
        <div className="resv-note">
          {note.trim() ? (
            <>
              <div className="resv-note-head"><strong>Note</strong><button className="icon-btn sm" aria-label="Edit the note" title="Edit" onClick={() => setNoteOpen(true)}><EditIcon /></button></div>
              <RichText text={note} />
            </>
          ) : <button className="tonal small" onClick={() => setNoteOpen(true)}>+ Add a note</button>}
        </div>
        <Dialog open={noteOpen} onClose={() => setNoteOpen(false)} title="Reservations note" supporting="For example, the reservations and permits that are needed but not booked yet.">
          <TextField label="Note" multiline value={note} onSave={(text) => store.put('itin', 'resvNote', { text })} />
        </Dialog>
        {conflicts.length > 0 && <p className="warn small">Looks like you may have a conflict here. Please ensure all reservation details are correct. <span className="muted">({conflicts.join('; ')})</span></p>}
        {!list.length && <p className="muted">No reservations yet.</p>}
        {list.map((r, i) => (
          <div key={r.id} className="resvcard">
            <div className="row spread"><strong>Reservation {i + 1}</strong>
              <span className="row">
                <button className="ghost small" onClick={() => setEdit(edit === r.id ? '' : r.id)}>{edit === r.id ? 'Done' : 'Edit'}</button>
                {r.id !== 'legacy' && <button className="ghost small" onClick={() => store.remove('reservation', r.id)}>Remove</button>}
              </span>
            </div>
            {edit === r.id ? <ReservationForm value={r} onChange={save} people={people} /> : <ResvFacts r={r} />}
          </div>
        ))}
        <button className="small" onClick={() => { const id = uid(); store.put('reservation', id, { id }); setEdit(id); }}>+ Add a reservation</button>
      </section>
      {rental && rental.need === 'yes' && (
        <section className="card">
          <h3>🛶 Canoe rental</h3>
          {rental.booked === 'yes' ? (
            <dl className="facts">
              {rental.company && <><dt>Company</dt><dd>{rental.company}</dd></>}
              {rental.boats != null && <><dt>Boats</dt><dd>{rental.boats}</dd></>}
              {rental.pickup && <><dt>Pick-up</dt><dd>{rental.pickup}{rental.pickupTime ? `, ${when(rental.pickupTime)}` : ''}</dd></>}
              {rental.dropoff && <><dt>Drop-off</dt><dd>{rental.dropoff}{rental.dropoffTime ? `, ${when(rental.dropoffTime)}` : ''}</dd></>}
              {rental.cost != null && <><dt>Cost</dt><dd>${rental.cost}</dd></>}
              {rental.file && <><dt>Confirmation</dt><dd><a href={safeUrl(rental.file.url)} download={rental.file.name} target="_blank" rel="noreferrer">📎 {rental.file.name}</a></dd></>}
            </dl>
          ) : <p className="small">Still to book. It's on the planner's Trip decisions.</p>}
        </section>
      )}
    </div>
  );
}

/** Rented canoes: pick-up before the trip, drop-off after, with map links for Start my Trip. */
export function RentalCard({ phase }: { phase: 'pickup' | 'dropoff' }) {
  const { store, tripId } = useTripCtx();
  const r = store.get<RentalRec>('itin', 'rental');
  if (!r || r.need === 'no') return null;
  if (r.booked !== 'yes') return phase === 'pickup' ? <div className="banner">🛶 Canoe rental still to book. <button className="linkish small" onClick={() => go(`trip/${tripId}/decisions`)}>Trip decisions</button></div> : null;
  const place = phase === 'pickup' ? r.pickup : r.dropoff;
  const time = phase === 'pickup' ? r.pickupTime : r.dropoffTime;
  return (
    <section className="card">
      <h3>🛶 {phase === 'pickup' ? 'Pick up the rental canoes' : 'Return the rental canoes'}</h3>
      <p>{r.boats ? `${r.boats} boat${r.boats === 1 ? '' : 's'}` : 'Rental boats'}{r.company ? ` from ${r.company}` : ''}{place ? `: ${phase === 'pickup' ? 'pick up at' : 'drop off at'} ${place}` : ''}{time ? `, ${when(time)}` : ''}. {mapLink(place)}</p>
      {phase === 'pickup' && r.cost != null && <p className="muted small">Rental cost: ${r.cost}. It's in the shared costs (Trip details › Costs).</p>}
    </section>
  );
}

/**
 * Coming and going: who arrives late or leaves early or stays on, with an additional itinerary
 * for anyone staying after the group leaves.
 */
export function ComingAndGoing() {
  const { people, store, meta } = useTripCtx();
  const crew = people as { id: string; name: string; arriveDay?: number; leaveDay?: number; altStart?: string; altEnd?: string; extraItin?: string }[];
  const diff = crew.filter((p) => p.arriveDay != null || p.leaveDay != null || p.altStart || p.altEnd);
  if (!diff.length) return null;
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const label = (d: number) => (d >= 0 && d < meta.days ? dayLabel(meta.startDate, d) : cal[d + tb] ? `${cal[d + tb].date || `Day ${d + tb + 1}`} (${cal[d + tb].label.toLowerCase()})` : `day ${d + 1}`);
  return (
    <section className="card">
      <h3>🚶 Coming and going</h3>
      <ul className="info">
        {diff.map((p) => {
          const staysOn = p.leaveDay != null && p.leaveDay > meta.days - 1;
          return (
            <li key={p.id}>
              <strong>{p.name}</strong>: {p.arriveDay != null ? `arrives ${label(p.arriveDay)}` : 'arrives with the group'}, {p.leaveDay != null ? `leaves ${label(p.leaveDay)}` : 'leaves with the group'}.
              {(p.altStart || p.altEnd) && <div className="muted small">{[p.altStart && `Start: ${p.altStart}`, p.altEnd && `End: ${p.altEnd}`].filter(Boolean).join(' · ')}</div>}
              {(staysOn || p.altEnd) && (
                <div className="subitin">
                  <span className="small"><strong>Additional itinerary</strong> for {p.name.split(' ')[0]}</span>
                  <Field value={p.extraItin} placeholder="Plans after the group leaves: extra nights, campsite, ride home…" onSave={(extraItin) => store.patch('person', p.id, { extraItin })} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted small">The menu cooks for the people at camp each day. Change these on the Crew tab.</p>
    </section>
  );
}
