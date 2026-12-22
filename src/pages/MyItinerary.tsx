import { useItin } from '../lib/useItin';
import { useTripCtx } from '../lib/trip';
import { Timeline } from '../components/Timeline';
import { personalItinerary } from './Itinerary';
import { buildReturn, type PostTravel } from '../lib/itinerary';
import { directionsUrl } from '../lib/places';
import { safeUrl } from '../lib/safe';
import { go } from '../lib/useHash';
import { RichText } from '../components/RichText';
import type { Tent } from './Tents';

/**
 * Trip plan › My itinerary (v0.28): the whole trip from one paddler's point of view. Pick-ups,
 * who they ride with each way and their own drive home differ from person to person.
 */
export default function MyItinerary() {
  const { me, nameOf, tripId, store, people } = useTripCtx();
  const { plan, travel } = useItin();
  if (!me) {
    return (
      <section className="card empty-start">
        <h2>Whose itinerary?</h2>
        <p className="muted">Pick your name with the "I am…" button at the top to see your own itinerary.</p>
      </section>
    );
  }
  const there = personalItinerary(me, plan, travel, nameOf).split('\n').filter((l) => !l.startsWith('Directions:'));
  const car = plan.cars.find((c) => c.driverId === me);
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const home = buildReturn(plan, travel, post, people);
  const homeCar = home.cars.find((c) => c.driverId === me) || home.cars.find((c) => c.passengers.some((p) => p.id === me));
  const tent = store.list<Tent>('tent').find((t) => t.ownerId === me || t.occupants.includes(me));
  const mates = tent ? [tent.ownerId, ...tent.occupants].filter((x) => x && x !== me).map((x) => nameOf(x).split(' ')[0]) : [];
  return (
    <div className="stack">
      <section className="card myitin">
        <p className="overline">My itinerary</p>
        <h2>{nameOf(me)}</h2>
        <dl className="info-dl">
          <dt>Getting there</dt>
          <dd><RichText text={there.join('\n')} />{car && car.route?.length ? <a className="button small tonal" href={safeUrl(directionsUrl(car.route))} target="_blank" rel="noreferrer">Directions</a> : null}</dd>
          <dt>Getting home</dt>
          <dd>{homeCar ? (homeCar.driverId === me ? `You're driving home${homeCar.passengers.length ? ` with ${homeCar.passengers.map((p) => nameOf(p.id).split(' ')[0]).join(', ')}` : ''}${homeCar.home?.text ? ` to ${homeCar.home.text}` : ''}.` : `Riding home with ${nameOf(homeCar.driverId)}.`) : home.own.includes(me) ? 'Making your own way home.' : <span className="muted">Not worked out yet. Answer the return trip questions on the Travel tab.</span>}</dd>
          <dt>Tent</dt>
          <dd>{tent ? (mates.length ? `Sharing with ${mates.join(', ')}` : 'On your own') : <span className="muted">Not set yet</span>}</dd>
        </dl>
        <div className="row wrap">
          <button className="text-btn" onClick={() => go(`trip/${tripId}/pretrip`)}>Change my travel answers</button>
          <button className="text-btn" onClick={() => go(`trip/${tripId}/itinerary`)}>Everyone's itinerary</button>
        </div>
      </section>
      <Timeline phases={['pre', 'river', 'post']} title="My timeline" person={me} intro="Only what applies to you: your own ride there and back, plus everything the whole group does." />
    </div>
  );
}
