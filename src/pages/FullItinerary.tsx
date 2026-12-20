import { useState } from 'react';
import { dayLabel } from '../components/ui';
import { buildReturn, fmtTime, type PostTravel, type Travel, type TravelDayPlan } from '../lib/itinerary';
import { directionsUrl, hasCoords, placeUrl, type Place } from '../lib/places';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { useTripCtx } from '../lib/trip';
import { calendarRange, tripCalendar } from '../lib/calendar';
import { useItin } from '../lib/useItin';
import { useReservations, resvDates } from '../components/TripExtras';
import { vehicleLabel } from '../components/Vehicles';
import { useRiverDays } from './Route';
import { BoatDiagram, boatName } from './Boats';
import { safeUrl } from '../lib/safe';
import { Timeline } from '../components/Timeline';

/**
 * Trip Itinerary (v0.16): a high-level overview with the key details. The trip calendar (dates,
 * start and stop points) is the main content; travel plans, accommodations, shuttle and parking,
 * and the boats sit in their own sections below. The same content is used for the email.
 */
type Line = { label?: string; text: string; url?: string; warn?: boolean };
type Sec = { title: string; lines: Line[]; closed?: boolean };

const where = (p?: Place) => (p?.text ? p.text : '');
const mapUrl = (p?: Place) => (p && (p.text || hasCoords(p)) ? placeUrl(p) : undefined);

export function useFullItinerary(): { title: string; key: string; sections: Sec[] } {
  const { store, people, meta, river, route, nameOf, setup, plan, travel, boatPlan } = useItin();
  const { days } = useRiverDays(4);
  const resv = useReservations();
  const post: Record<string, PostTravel> = Object.fromEntries(people.map((p) => [p.id, store.get<PostTravel>('postTravel', p.id) || {}]));
  const home = buildReturn(plan, travel, post, people);
  const plannerId = (meta as { plannerId?: string }).plannerId;
  const cal = tripCalendar(meta);
  const baseCamp = meta.tripType === 'Base Camping';
  const key = [setup.customRiver?.trim() || `${river.name}: ${route.name}`, calendarRange(cal) || 'dates not set', `${people.length} paddler${people.length === 1 ? '' : 's'}`, plannerId ? `Planner ${nameOf(plannerId)}` : ''].filter(Boolean).join(' · ');

  const S: Sec[] = [];
  // 1. The calendar: every day with its start and stop points.
  const tb = meta.travelBefore || 0;
  const calLines: Line[] = cal.map((c, k) => {
    const label = c.date || `Day ${k + 1}`;
    if (c.kind === 'river') {
      const d = days[k - tb];
      if (!d) return { label, text: c.label };
      if (d.layover) return { label, text: `Rest Day at ${d.from?.name || 'camp'}` };
      const extra = [d.i === 0 && d.startMode === 'shuttle' && d.shuttleWhere ? `shuttle from ${d.shuttleWhere}${d.shuttleTime ? ` at ${d.shuttleTime}` : ''}` : '', d.i === 0 && d.meetTime ? `on the water ${d.meetTime}` : '', d.last && d.offRiverTime ? `off the river around ${d.offRiverTime}` : ''].filter(Boolean).join(', ');
      return { label, text: `${d.from?.name || '?'} to ${d.open ? 'no set campsite' : d.to?.name || 'camp not chosen'}${d.dist ? ` (${d.dist.toFixed(1)} km)` : ''}${extra ? `; ${extra}` : ''}`, warn: !d.to && !d.open };
    }
    const id = c.kind === 'to' ? `before-${k}` : `after-${k - tb - meta.days}`;
    const t = store.get<TravelDayPlan>('travelDay', id) || {};
    return { label, text: `${c.label}${t.meet ? `: ${c.kind === 'home' ? 'from' : 'meet at'} ${t.meet}` : ''}${t.time ? `, ${t.time}` : ''}` };
  });
  if (baseCamp) {
    for (const p of people) {
      const t = travel[p.id] || {};
      if (t.arriveDate) calLines.push({ label: 'Late arrival', text: `${p.name} arrives ${t.arriveDate}` });
      if (t.departDate) calLines.push({ label: 'Early departure', text: `${p.name} leaves ${t.departDate}` });
    }
  }
  S.push({ title: 'Trip calendar', lines: calLines });

  // 2. Travel plans: how everyone gets to and from the river, with the gaps flagged.
  const tp: Line[] = [];
  for (const p of people) {
    const car = plan.cars.find((c) => c.driverId === p.id);
    const ride = plan.cars.find((c) => c.passengers.some((x) => x.id === p.id));
    const t: Travel = travel[p.id] || {};
    let there: Line;
    if (car) there = { label: p.name, text: `Drives${t.vehicle ? ` the ${vehicleLabel(t.vehicle)}` : ''} from ${where(t.start) || '?'}${car.passengers.length ? `, picking up ${car.passengers.map((x) => nameOf(x.id)).join(', ')}` : ''}${car.leaveAt ? `. Leave by ${fmtTime(car.leaveAt)}` : ''}`, url: directionsUrl(car.route), warn: !t.start?.text };
    else if (ride) there = { label: p.name, text: `Rides with ${nameOf(ride.driverId)}, picked up at ${where(ride.passengers.find((x) => x.id === p.id)!.pickup) || 'home'}` };
    else if (plan.unassigned.some((u) => u.id === p.id)) there = { label: p.name, text: 'Needs a ride there (not matched yet)', warn: true };
    else if (t.drive === 'no' && t.needRide === 'no') there = { label: p.name, text: 'Makes their own way there' };
    else there = { label: p.name, text: "Getting there: hasn't answered yet", warn: true };
    const hc = home.cars.find((c) => c.driverId === p.id);
    const hr = home.cars.find((c) => c.passengers.some((x) => x.id === p.id));
    const back = hc ? `drives home to ${where(hc.home) || '?'}` : hr ? `rides home with ${nameOf(hr.driverId)}` : home.own.includes(p.id) ? 'makes their own way home' : home.needRide.includes(p.id) ? 'needs a ride home' : 'way home not answered';
    tp.push({ ...there, text: `${there.text}. Home: ${back}.`, warn: there.warn || home.needRide.includes(p.id) || back.includes('not answered') });
  }
  S.push({ title: 'Travel Plans', lines: tp, closed: true });

  // 3. Accommodations
  const accom = resv.filter((r) => r.kind === 'Accommodation');
  S.push({ title: 'Accommodations', lines: accom.length ? accom.map((r) => ({ label: resvDates(r) || 'Dates not set', text: `${r.what || 'Accommodation'}${r.where ? `, ${r.where}` : ''}${r.number ? ` (#${r.number})` : ''}${r.noCost ? ', no cost' : r.cost != null ? `, $${r.cost}` : ''}`, url: r.where ? placeUrl({ text: r.where }) : undefined })) : [{ text: setup.accom === 'yes' || setup.postAccom === 'yes' ? 'Accommodation needed but no reservation added yet' : 'None planned', warn: setup.accom === 'yes' || setup.postAccom === 'yes' }], closed: true });

  // 4. Shuttle & Parking
  const sp: Line[] = [];
  if (setup.shuttle !== 'yes') sp.push({ label: 'Shuttle', text: setup.shuttle === 'no' ? 'No shuttle' : 'Not decided yet', warn: !setup.shuttle });
  else if (setup.selfShuttle === 'yes') sp.push({ label: 'Self Shuttle', text: `Left at the take-out: ${setup.shuttleDriverIds?.map(nameOf).join(', ') || 'not picked'}; drop-off vehicle: ${setup.dropOffDriver ? nameOf(setup.dropOffDriver) : 'not picked'}${setup.shuttleLength ? `; about ${setup.shuttleLength}` : ''}`, url: plan.shuttleRun ? directionsUrl(plan.shuttleRun) : undefined });
  else { const o = setup.outfitter || {}; sp.push({ label: 'Paid shuttle', text: `${o.name || 'Shuttle'}${o.meet?.text ? ` at ${o.meet.text}` : ''}${o.dateTime ? `, ${fmtTime(new Date(o.dateTime))}` : ''}${o.contact ? ` (${o.contact})` : ''}`, url: mapUrl(o.meet) }); }
  for (const p of plan.parking) sp.push({ label: `Parking: ${p.place}`, text: `${p.vehicles} vehicle(s)${p.paid ? `, paid parking${p.rule ? ` (${p.rule})` : ''}` : ', free'}` });
  if (plan.permits) sp.push({ label: 'Parking permits', text: `${plan.permits} vehicle permit(s) needed` });
  for (const c of plan.cars) sp.push({ label: 'Vehicle', text: `${nameOf(c.driverId)}: ${travel[c.driverId]?.vehicle ? vehicleLabel(travel[c.driverId].vehicle) : 'vehicle not set'}${travel[c.driverId]?.trailerPlan?.name ? ` with ${travel[c.driverId].trailerPlan!.name}` : ''}` });
  S.push({ title: 'Shuttle & Parking', lines: sp, closed: true });

  // 5. Boats (drawn on the page; listed in the email)
  const boatLines: Line[] = boatPlan.boats.map((b) => ({ label: boatName(nameOf, b), text: Object.entries(b.seats).map(([seat, id]) => `${nameOf(id)} (${seat})`).join(', ') || 'No one placed yet' }));
  if (boatPlan.needsRide.length) boatLines.push({ label: 'Needs a seat', text: boatPlan.needsRide.map((n) => nameOf(n.id)).join(', '), warn: true });
  S.push({ title: 'Boats', lines: boatLines.length ? boatLines : [{ text: 'No boats yet' }] });

  return { title: `${meta.name}: Full itinerary`, key, sections: S };
}

export function itineraryText(it: { title: string; key: string; sections: Sec[] }) {
  const L = [it.title, '='.repeat(Math.min(60, it.title.length)), it.key, ''];
  for (const s of it.sections) {
    L.push(s.title.toUpperCase());
    for (const l of s.lines) L.push(`- ${l.label ? l.label + ': ' : ''}${l.text}${l.url ? `\n    ${l.url}` : ''}`);
    L.push('');
  }
  L.push('Made with the Split Rock Outdoors trip planner.');
  return L.join('\n');
}

export default function FullItinerary() {
  const it = useFullItinerary();
  const { people, meta } = useTripCtx();
  const { boatPlan } = useItin();
  const [copied, setCopied] = useState(false);
  const text = itineraryText(it);
  const ps = profileStore();
  const emails = people.map((p: any) => (p.profileId ? ps.get<Profile>('profile', p.profileId)?.email : '')).filter(Boolean) as string[];
  const mine = ps.get<Profile>('profile', myProfileId())?.email;
  const [to, setTo] = useState(emails.filter((e) => e !== mine).join(', '));
  const mailto = `mailto:${encodeURIComponent(to).replace(/%2C/g, ',').replace(/%40/g, '@')}?subject=${encodeURIComponent(it.title)}&body=${encodeURIComponent(text)}`;
  const warnings = it.sections.flatMap((s) => s.lines.filter((l) => l.warn).map((l) => `${s.title}: ${l.label ? l.label + ' ' : ''}${l.text}`));
  const Lines = ({ s }: { s: Sec }) => (
    <dl>
      {s.lines.map((l, i) => (
        <div key={i} className={'iline' + (l.warn ? ' warnline' : '')}>
          {l.label && <dt>{l.label}</dt>}
          <dd>{l.text}{l.url && <> <a href={safeUrl(l.url)} target="_blank" rel="noreferrer" className="noprint">{l.url.includes('/dir/') ? 'Directions' : 'Map'}</a></>}</dd>
        </div>
      ))}
    </dl>
  );
  const [cal, ...rest] = it.sections;

  return (
    <div className="stack">
      <section className="card itinerary-doc">
        <h1>Full itinerary</h1>
        <p className="muted">{meta.name} · {it.key}</p>
      </section>
      <Timeline phases={['plan', 'pre', 'river', 'post']} title="Timeline" addPhase="pre" intro="Everything from planning to getting home, built from the Itinerary pages. Tap Open to change something." />
      <section className="card itinerary-doc">
        <div className="printonly isec"><h2>{cal.title}</h2><Lines s={cal} /></div>
        {rest.map((s) => s.title === 'Boats' ? (
          <details key={s.title} className="isec" open>
            <summary><h2>Boats</h2></summary>
            <div className="boats scaled">{boatPlan.boats.map((b) => <BoatDiagram key={b.ownerId} boat={b} />)}</div>
            {!boatPlan.boats.length && <p className="muted small">No boats yet (Trip Details › Boats and seats).</p>}
            <div className="printonly"><Lines s={s} /></div>
          </details>
        ) : (
          <details key={s.title} className="isec" open={!s.closed}>
            <summary><h2>{s.title}{s.lines.some((l) => l.warn) ? ' ⚠' : ''}</h2></summary>
            <Lines s={s} />
          </details>
        ))}
      </section>

      <section className="card noprint">
        <h2>Share the itinerary</h2>
        <p className="muted small">Send it to the crew and to whoever's keeping an eye on the trip from home. Emergency information is in Trip Details › Trip Info › Emergency services.</p>
        <label className="small">To (comma-separated)<input value={to} placeholder="friend@example.com, home.contact@example.com" onChange={(e) => setTo(e.target.value)} /></label>
        <div className="row wrap" style={{ marginTop: 8 }}>
          <a className="button primary" href={mailto}>✉ Email itinerary</a>
          <button onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Copied' : 'Copy as text'}</button>
          {'share' in navigator && <button onClick={() => navigator.share({ title: it.title, text }).catch(() => {})}>📲 Share</button>}
          <button onClick={() => window.print()}>🖨 Print / PDF</button>
        </div>
        {warnings.length > 0 && (
          <details>
            <summary className="warn small">{warnings.length} thing(s) still to fill in</summary>
            <ul className="small">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </details>
        )}
      </section>
    </div>
  );
}

export { dayLabel };
