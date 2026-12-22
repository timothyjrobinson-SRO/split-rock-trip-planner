import { useTripCtx } from '../lib/trip';
import { Timeline } from '../components/Timeline';

/** Trip plan › My itinerary (v0.42): the same timeline as the full one, with only what involves you. */
export default function MyItinerary() {
  const { me, nameOf } = useTripCtx();
  if (!me) {
    return (
      <section className="card empty-start">
        <h2>Whose itinerary?</h2>
        <p className="muted">Pick your name with the "I am…" button at the top to see your own itinerary.</p>
      </section>
    );
  }
  return (
    <div className="stack">
      <section className="card itinerary-doc">
        <h1>My itinerary</h1>
        <p className="muted">{nameOf(me)}'s timeline: your own travel there and back, plus everything the whole group does. Other paddlers' travel is left out.</p>
      </section>
      <Timeline phases={['pre', 'river', 'post']} person={me} addPhase="pre" />
    </div>
  );
}
