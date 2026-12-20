import { useEffect, useMemo, useState } from 'react';
import { stretchBetween, type Stretch } from '../lib/obstacles';
import { Field } from '../components/itin';
import { dayLabel } from '../components/ui';
import { locate } from '../lib/geo';
import { ROUTE_CHANGE_PROMPT, fmtTime, type RiverDay, type RouteChange, type Setup, type TravelDayPlan } from '../lib/itinerary';
import { placeUrl } from '../lib/places';
import { useItin } from '../lib/useItin';
import { useAtCamp } from './Menu';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { Comments } from '../components/Comments';

export type RiverPlace = { id: string; name: string; km: number };
/** "Lake Travers (Access Point 23), reached through…" becomes "Lake Travers (Access Point 23)". */
const shortName = (t?: string) => (t || '').split(/,|;| - /)[0].trim();

/** Put-in, campsites (in river order) and take-out, with their distance down the route. */
export function useRiverPlaces() {
  const { riverStore, route, river, meta } = useTripCtx();
  // The real put-in and take-out names (e.g. "Aumonds Bay"), not "Put-in" and "Take-out".
  const putInName = river.accessOptions?.putIns.find((o) => o.id === meta.putInId)?.name || river.accessOptions?.putIns.find((o) => o.typical)?.name || shortName(route.putIn) || 'Put-in';
  const takeOutName = river.accessOptions?.takeOuts.find((o) => o.id === meta.takeOutId)?.name || river.accessOptions?.takeOuts.find((o) => o.typical)?.name || shortName(route.takeOut) || 'Take-out';
  const camps = riverStore.list<{ name: string; pos: [number, number] }>('campsite');
  const rapids = riverStore.list<{ name: string; difficulty: string; pos: [number, number]; portage?: string }>('rapid');
  const kmOf = (p: [number, number]) => locate(route.line, p).km;
  const places: RiverPlace[] = [
    { id: 'putin', name: putInName, km: 0 },
    ...camps.map((c) => ({ id: c.id, name: c.name, km: kmOf(c.pos) })).sort((a, b) => a.km - b.km),
    { id: 'takeout', name: takeOutName, km: route.line.length ? kmOf(route.line[route.line.length - 1]) : route.paddleKm },
  ];
  return { places, rapids, kmOf };
}

/**
 * Each day's start, end, distance, rapids and time on the water (planned hours win over the estimate).
 * Everything comes from the river data saved on the device, so it recalculates offline: pick where
 * you actually camped and the next days start from there.
 */
export function useRiverDays(speed = 4) {
  const { store, meta } = useTripCtx();
  const { places, rapids, kmOf } = useRiverPlaces();
  const raw = Array.from({ length: meta.days }, (_, i) => store.get<RiverDay>('riverDay', String(i)) || {});
  const takeout = places[places.length - 1];
  let prevEnd = 'putin';
  const days = raw.map((d, i) => {
    const last = i === raw.length - 1;
    const fromId = (i > 0 && raw[i - 1].actual) || d.from || (i === 0 ? 'putin' : prevEnd);
    const toId = d.layover ? fromId : d.actual || (d.open ? '' : d.to) || (last ? 'takeout' : '');
    prevEnd = toId;
    const from = places.find((p) => p.id === fromId);
    const to = places.find((p) => p.id === toId);
    const dist = from && to && !d.layover ? Math.max(0, to.km - from.km) : 0;
    const todays = from && to && !d.layover ? rapids.filter((r) => { const k = kmOf(r.pos); return k >= from.km - 0.05 && k <= to.km + 0.05; }).sort((a, b) => kmOf(a.pos) - kmOf(b.pos)) : [];
    const estimate = dist / speed + todays.length * 0.33;
    const hours = d.layover ? 0 : d.hours ?? (to ? estimate : 0);
    // No specific campsite: what's left to the take-out, spread over the paddling days left.
    const daysLeft = raw.slice(i).filter((x) => !x.layover).length;
    const remaining = from && takeout ? Math.max(0, takeout.km - from.km) : 0;
    const open = !!d.open && !d.layover && !last ? { remaining, daysLeft, perDay: daysLeft ? remaining / daysLeft : remaining } : null;
    return { ...d, planTo: d.to, planned: d.hours, i, last, fromId, toId, from, to, dist, rapids: todays, estimate, hours, openInfo: open };
  });
  // Once every day has a plan, later route changes ask the crew to check the itinerary.
  const complete = days.every((d) => d.layover || d.to || d.open);
  const filled = !!store.get('itin', 'routeFilled');
  useEffect(() => {
    if (complete && !filled) store.put('itin', 'routeFilled', { at: Date.now() });
  }, [complete, filled, store]);
  return { days, places };
}

export type PlannedDay = ReturnType<typeof useRiverDays>['days'][number];

/** Start and end of one day, with the "no specific campsite" choice and "where we actually camped". */
export function DayPlaces({ d, places, setDay, planner, reserved }: { d: PlannedDay; places: RiverPlace[]; setDay: (i: number, p: Partial<RiverDay>) => void; planner?: boolean; reserved?: (name: string) => boolean }) {
  const camps = places.filter((p) => p.id !== 'putin');
  const lbl = (p: RiverPlace) => `${p.name} (km ${p.km.toFixed(1)})${reserved?.(p.name) ? ' 📋 reserved' : ''}`;
  return (
    <>
      <div className="row wrap">
        <span className="small">{planner ? 'Starting Point' : 'From'}</span>
        <select value={d.fromId} aria-label="Starting Point" onChange={(e) => setDay(d.i, { from: e.target.value })}><option value="">Where you start…</option>{places.map((p) => <option key={p.id} value={p.id}>{lbl(p)}</option>)}</select>
        <span className="small">{planner ? 'End Point' : 'to'}</span>
        <select value={d.open ? OPEN : d.planTo || (d.last ? 'takeout' : '')} onChange={(e) => setDay(d.i, e.target.value === OPEN ? { open: true, to: '' } : { open: false, to: e.target.value })}>
          <option value="">Choose tonight's camp…</option>
          {!d.last && <option value={OPEN}>No specific campsite (paddle as far as we like)</option>}
          {places.map((p) => <option key={p.id} value={p.id}>{lbl(p)}</option>)}
        </select>
      </div>
      {d.openInfo && !d.actual && (
        <p className="small openday">🏕️ No specific campsite: paddle as far or as little as you like. {d.openInfo.remaining.toFixed(1)} km left to the take-out over {d.openInfo.daysLeft} paddling day{d.openInfo.daysLeft === 1 ? '' : 's'} (about {d.openInfo.perDay.toFixed(1)} km a day). {planner ? '' : 'Pick where you camp below and the next days recalculate.'}</p>
      )}
      {!d.last && !planner && (
        <label className="row wrap small actualcamp">
          <span>{d.open ? 'Where did you camp?' : 'Didn\'t make it, or went further? Where you actually camped:'}</span>
          <select value={d.actual || ''} onChange={(e) => setDay(d.i, { actual: e.target.value || undefined })}>
            <option value="">{d.open ? 'Not yet' : 'As planned'}</option>
            {camps.map((p) => <option key={p.id} value={p.id}>{p.name} (km {p.km.toFixed(1)})</option>)}
          </select>
        </label>
      )}
    </>
  );
}
const OPEN = '__open';

/**
 * Route Planner: each day's Starting Point and End Point (a day starts where the one before ended),
 * rest days, the rapids, portages and km in between, how day 1 starts (put in or shuttle) and the
 * last day's time off the river, and the travel days around the paddling. It edits the same day
 * records the Itinerary's On the River page reads (that page shows the same days, editable).
 */
export default function RoutePage() {
  const { meta, river } = useTripCtx();
  const { days } = useRiverDays(4);
  const tb = meta.travelBefore || 0, ta = meta.travelAfter || 0;
  return (
    <div className="stack">
      <section className="card">
        <h2>Route Planner</h2>
        <p className="muted small">{river.name} · {meta.days} day{meta.days === 1 ? '' : 's'} on the water · {days.reduce((s, d) => s + d.dist, 0).toFixed(1)} km</p>
      </section>
      <section className="card">
        {Array.from({ length: tb }, (_, k) => <TravelDay key={'b' + k} id={'before-' + k} n={k + 1} pickup={k === tb - 1} />)}
        <RouteDays />
        {Array.from({ length: ta }, (_, k) => <TravelDay key={'a' + k} id={'after-' + k} n={tb + k + 1} home dropoff={k === 0} />)}
        <Comments thread="route" label="Route plan" />
      </section>
    </div>
  );
}

/** The days on the water, editable: used by the Route Planner and the Itinerary's On the River page. */
export function RouteDays({ onRiver }: { onRiver?: boolean }) {
  const { store, meta, tripId, river, me, nameOf } = useTripCtx();
  const { days, places } = useRiverDays(4);
  const atCamp = useAtCamp();
  const [prompt, setPrompt] = useState<null | { summary: string; undo: () => void }>(null);
  const change = store.get<RouteChange>('itin', 'routeChange');
  const stretch = useRouteStretch();
  const reservations = store.list<{ sites?: string }>('reservation');
  const siteTokens = reservations.flatMap((r) => (r.sites || '').split(/[,;/\s]+/).map((x) => x.replace(/^#/, '').trim().toLowerCase()).filter(Boolean));
  const reserved = (name: string) => siteTokens.length > 0 && (name.toLowerCase().match(/[a-z]*\d+[a-z]?/g) || []).some((t) => siteTokens.includes(t));

  const snapshot = () => {
    const daysNow = meta.days;
    const recs = Array.from({ length: daysNow + 1 }, (_, i) => store.get<RiverDay>('riverDay', String(i)));
    const setup = store.get<Setup>('itin', 'setup');
    const prev = store.get<RouteChange>('itin', 'routeChange');
    return () => {
      recs.forEach((r, i) => (r ? store.put('riverDay', String(i), r) : store.get('riverDay', String(i)) && store.remove('riverDay', String(i))));
      store.patch('meta', 'trip', { days: daysNow });
      if (setup) store.put('itin', 'setup', setup);
      store.put('itin', 'routeChange', prev || {});
    };
  };
  const addedTime = (summary: string, undo: () => void) => {
    if (!store.get('itin', 'routeFilled')) return;
    store.put('itin', 'routeChange', { pending: true, summary, by: me, at: Date.now() });
    setPrompt({ summary, undo });
  };
  const syncLength = (n: number) => {
    const setup = store.get<Setup>('itin', 'setup') || {};
    store.put('itin', 'setup', { ...setup, tripLength: n > 1 ? 'Overnight' : 'Day paddle', nights: n > 1 ? n - 1 : setup.nights });
  };
  const put = (i: number, p: Partial<RiverDay>) => store.put('riverDay', String(i), { ...(store.get<RiverDay>('riverDay', String(i)) || {}), ...p });
  const setSetup = (p: Partial<Setup>) => store.put('itin', 'setup', { ...(store.get<Setup>('itin', 'setup') || {}), ...p });

  const setDay = (i: number, p: Partial<RiverDay>) => {
    const d = days[i];
    const undo = snapshot();
    // A day always starts where the day before ended: changing a Starting Point moves the previous
    // day's End Point, and a new End Point carries to the next day's start.
    if ('from' in p && i > 0) {
      const prev = days[i - 1];
      if (prev.layover && i > 1) { put(i - 2, { to: p.from, open: false }); put(i - 1, { from: undefined }); } else put(i - 1, { to: p.from, open: false });
      put(i, { from: undefined });
    } else put(i, p);
    if ('to' in p && i + 1 < days.length) put(i + 1, { from: undefined });
    if (!store.get('itin', 'routeFilled')) return;
    if (p.layover && !d.layover) return addedTime(`${dayLabel(meta.startDate, i)} is now a rest day, which pushes the paddling to later days.`, undo);
    if ('to' in p || 'from' in p) {
      const to = places.find((x) => x.id === (p.to ?? d.toId));
      const from = places.find((x) => x.id === (p.from ?? d.fromId));
      const dist = to && from ? Math.max(0, to.km - from.km) : 0;
      if (dist > d.dist + 0.5) addedTime(`${dayLabel(meta.startDate, i)} is now ${dist.toFixed(1)} km (was ${d.dist.toFixed(1)} km), so it's a longer day.`, undo);
    }
  };
  /** Day 1 shuttle details also feed the Pre-Trip driving plan (the shuttle meeting point and time). */
  const setShuttle = (p: Partial<RiverDay>) => {
    setDay(0, p);
    const s = store.get<Setup>('itin', 'setup') || {};
    const d0 = { ...days[0], ...p };
    const date = meta.startDate || '';
    setSetup({ shuttle: 'yes', selfShuttle: s.selfShuttle === 'yes' ? 'yes' : 'no', outfitter: { ...s.outfitter, ...(d0.shuttleWhere ? { meet: { text: d0.shuttleWhere } } : {}), ...(d0.shuttleTime && date ? { dateTime: `${date}T${d0.shuttleTime}` } : {}) } });
  };
  const addDay = () => {
    const undo = snapshot();
    const n = meta.days + 1;
    store.put('riverDay', String(meta.days), {});
    store.patch('meta', 'trip', { days: n });
    syncLength(n);
    addedTime(`Added ${dayLabel(meta.startDate, n - 1)}. The trip is now ${n} days (${n - 1} night${n - 1 === 1 ? '' : 's'}).`, undo);
  };
  const removeDay = () => {
    if (meta.days <= 1) return;
    const n = meta.days - 1;
    store.remove('riverDay', String(n));
    store.patch('meta', 'trip', { days: n });
    syncLength(n);
  };
  const confirm = () => {
    store.put('itin', 'routeChange', { pending: false, summary: change?.summary, by: me, at: Date.now() });
    setPrompt(null);
  };
  const putIns = river.accessOptions?.putIns || [];
  const takeOuts = river.accessOptions?.takeOuts || [];

  return (
    <>
      {change?.pending && !prompt && <RouteChangeBanner />}
      {days.map((d) => (
        <div className={'day' + (d.layover ? ' restday' : '')} key={d.i}>
          <div className="row spread wrap">
            <strong>{dayLabel(meta.startDate, d.i)}{d.layover ? ' · Rest Day' : ''}</strong>
            {!d.last && d.i > 0 && (d.layover
              ? <button className="small" onClick={() => setDay(d.i, { layover: false })}>Make a paddling day</button>
              : <button className="small ghost" onClick={() => setDay(d.i, { layover: true })}>Make this a rest day</button>)}
          </div>
          {d.layover ? <p className="muted small">Rest Day at {d.from?.name || 'camp'}.</p> : (
            <>
              {d.i === 0 && (
                <div className="daystart">
                  <div className="row wrap small">
                    <span>Day 1 starts with</span>
                    <div className="chips">
                      {(['putin', 'shuttle'] as const).map((m) => <button key={m} className={'chip' + ((d.startMode || 'putin') === m ? ' on' : '')} onClick={() => setDay(0, { startMode: m })}>{m === 'putin' ? 'Put In' : 'Shuttle'}</button>)}
                    </div>
                  </div>
                  {(d.startMode || 'putin') === 'putin' ? (
                    <div className="row wrap small dayextra">
                      {putIns.length > 1 ? (
                        <label>Put In <select value={meta.putInId || putIns.find((o) => o.typical)?.id || ''} onChange={(e) => store.patch('meta', 'trip', { putInId: e.target.value })}>
                          {!meta.putInId && !putIns.some((o) => o.typical) && <option value="">Choose the put-in…</option>}
                          {putIns.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select></label>
                      ) : <span>Put In: <strong>{places[0]?.name}</strong></span>}
                      <label>Time <input type="time" value={d.meetTime || ''} onChange={(e) => setDay(0, { meetTime: e.target.value })} /></label>
                    </div>
                  ) : (
                    <div className="row wrap small dayextra">
                      <label>Shuttle Meeting Location <input value={d.shuttleWhere || ''} placeholder="Address or place name" onChange={(e) => setShuttle({ shuttleWhere: e.target.value })} /></label>
                      {d.shuttleWhere && <a href={placeUrl({ text: d.shuttleWhere })} target="_blank" rel="noreferrer">🗺️ Map</a>}
                      <label>Meet Time <input type="time" value={d.shuttleTime || ''} onChange={(e) => setShuttle({ shuttleTime: e.target.value })} /></label>
                      <label>Shuttle length <input className="short" value={d.shuttleLength || ''} placeholder="e.g. 1 h 15 min" onChange={(e) => setDay(0, { shuttleLength: e.target.value })} /></label>
                    </div>
                  )}
                </div>
              )}
              <DayPlaces d={d} places={places} setDay={setDay} planner reserved={reserved} />
              {d.to && reserved(d.to.name) && <p className="small">📋 Reserved site tonight (from Reservations).</p>}
              {d.from && d.to && <DayObstacles stretch={stretch} fromKm={d.from.km} toKm={d.to.km} />}
              {d.last && d.i > 0 && (
                <div className="daystart dayend">
                  <div className="row wrap small">
                    <span>Day {d.i + 1} ends with</span>
                    <div className="chips">
                      {(['takeout', 'shuttle'] as const).map((m) => <button key={m} className={'chip' + ((d.endMode || 'takeout') === m ? ' on' : '')} onClick={() => setDay(d.i, { endMode: m })}>{m === 'takeout' ? 'Take Out' : 'Shuttle'}</button>)}
                    </div>
                  </div>
                  {(d.endMode || 'takeout') === 'takeout' ? (
                    <div className="row wrap small dayextra">
                      {takeOuts.length > 1 ? (
                        <label>Take Out <select value={meta.takeOutId || takeOuts.find((o) => o.typical)?.id || ''} onChange={(e) => store.patch('meta', 'trip', { takeOutId: e.target.value })}>
                          {!meta.takeOutId && !takeOuts.some((o) => o.typical) && <option value="">Choose the take-out…</option>}
                          {takeOuts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select></label>
                      ) : <span>Take Out: <strong>{places[places.length - 1]?.name}</strong></span>}
                      <label>ETA off the river <input type="time" value={d.offRiverTime || ''} onChange={(e) => setDay(d.i, { offRiverTime: e.target.value })} /></label>
                    </div>
                  ) : (
                    <div className="row wrap small dayextra">
                      <label>Shuttle Meeting Location <input value={d.shuttleWhere || ''} placeholder="Address or place name" onChange={(e) => setDay(d.i, { shuttleWhere: e.target.value })} /></label>
                      {d.shuttleWhere && <a href={placeUrl({ text: d.shuttleWhere })} target="_blank" rel="noreferrer">🗺️ Map</a>}
                      <label>Meet Time <input type="time" value={d.shuttleTime || ''} onChange={(e) => setDay(d.i, { shuttleTime: e.target.value })} /></label>
                      <label>Shuttle length <input className="short" value={d.shuttleLength || ''} placeholder="e.g. 1 h 15 min" onChange={(e) => setDay(d.i, { shuttleLength: e.target.value })} /></label>
                      <label>ETA off the river <input type="time" value={d.offRiverTime || ''} onChange={(e) => setDay(d.i, { offRiverTime: e.target.value })} /></label>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {onRiver && atCamp.notes(d.i).length > 0 && <p className="small">🚶 {atCamp.notes(d.i).join(' ')}</p>}
          {onRiver && <Field value={d.notes} placeholder="Notes for the day (lunch spot, hike to The Natch…)" onSave={(notes) => setDay(d.i, { notes })} />}
        </div>
      ))}
      <div className="row wrap">
        <button onClick={addDay}>+ Add a day</button>
        {meta.days > 1 && <button className="small" onClick={removeDay}>Remove last day</button>}
        {!onRiver && <button className="small" onClick={() => go(`trip/${tripId}/itinerary`)}>See the itinerary</button>}
      </div>
      {change && !change.pending && change.by && <p className="muted small">Last route change confirmed by {nameOf(change.by)}.</p>}

      {prompt && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal card">
            <h3>⚠️ Check your itinerary</h3>
            <p><strong>{ROUTE_CHANGE_PROMPT}</strong></p>
            <p className="small">{prompt.summary}</p>
            <p className="muted small">Things to check: dates and the shuttle pick-up time, food for any extra day, the overdue time on your float plan, and campsite permits.</p>
            <div className="row wrap">
              <button className="primary" onClick={confirm}>These changes work</button>
              <button onClick={() => setPrompt(null)}>I'll check later</button>
              <button onClick={() => { prompt.undo(); setPrompt(null); }}>Undo the change</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** A travel day before or after the paddling. Before: meeting place and time, plus pick-ups and carpools from the Pre-Trip plan. After: the take-out and the anticipated time. */
function TravelDay({ id, n, pickup, dropoff, home }: { id: string; n: number; pickup?: boolean; dropoff?: boolean; home?: boolean }) {
  const { store } = useTripCtx();
  const { places } = useRiverPlaces();
  const t = store.get<TravelDayPlan>('travelDay', id) || {};
  const set = (p: Partial<TravelDayPlan>) => store.put('travelDay', id, { ...t, ...p });
  const rental = store.get<{ need?: string; booked?: string; company?: string; pickup?: string; pickupTime?: string; dropoff?: string; dropoffTime?: string }>('itin', 'rental');
  const showRental = rental?.need === 'yes';
  return (
    <div className="day travelday">
      <strong>Travel Day {n}{home ? ' (home)' : ''}</strong>
      <div className="row wrap small dayextra">
        {home ? (
          <label>Take Out <input value={t.meet ?? (dropoff ? places[places.length - 1]?.name : '') ?? ''} placeholder="Where the trip ends" onChange={(e) => set({ meet: e.target.value })} /></label>
        ) : <label>Meeting Place <input value={t.meet || ''} placeholder="Where the group meets" onChange={(e) => set({ meet: e.target.value })} /></label>}
        <label>{home ? 'ETA' : 'Time'} <input type="time" value={t.time || ''} onChange={(e) => set({ time: e.target.value })} /></label>
      </div>
      {pickup && <PickupAndCarpool />}
      {showRental && pickup && <p className="small">🛶 Rental pick-up: {rental!.booked === 'yes' ? `${rental!.company || 'outfitter'}${rental!.pickup ? `, ${rental!.pickup}` : ''}${rental!.pickupTime ? `, ${new Date(rental!.pickupTime).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}` : 'still to book'}</p>}
      {showRental && dropoff && rental!.booked === 'yes' && <p className="small">🛶 Rental drop-off: {rental!.company || 'outfitter'}{rental!.dropoff ? `, ${rental!.dropoff}` : ''}</p>}
    </div>
  );
}

/** Pick up and Carpool (v0.16): each car's pick-ups and the carpool spots, from the Pre-Trip itinerary. */
function PickupAndCarpool() {
  const { plan, travel, nameOf, tripId } = useItin();
  const carpools = Object.entries(travel).filter(([, t]) => t.drive === 'yes' && t.carpool === 'yes' && t.meetPlace?.text);
  return (
    <details className="pickups small">
      <summary><strong>Pick up and Carpool</strong> <span className="muted">({plan.cars.length} car{plan.cars.length === 1 ? '' : 's'})</span></summary>
      {!plan.cars.length && <p className="muted">No drivers yet. Paddlers answer the travel questions on the Itinerary's Pre-Trip page.</p>}
      <ul className="info">
        {plan.cars.map((c) => (
          <li key={c.driverId}>
            <strong>{nameOf(c.driverId)}</strong> from {c.start.text || <span className="warn">starting point not set</span>}
            {c.passengers.length > 0 && <div>Picks up {c.passengers.map((p) => `${nameOf(p.id)} (${p.pickup.text || 'pick-up spot not set'}${travel[p.id]?.pickupTime ? `, ${travel[p.id].pickupTime}` : ''})`).join('; ')}</div>}
          </li>
        ))}
        {carpools.map(([pid, t]) => <li key={'cp' + pid}>Carpool spot: {t.meetPlace!.text}{t.meetTime ? `, ${fmtTime(new Date(t.meetTime))}` : ''} ({nameOf(pid)})</li>)}
      </ul>
      <button className="linkish" onClick={() => go(`trip/${tripId}/pretrip`)}>Change on the Pre-Trip page</button>
    </details>
  );
}

/** Rapids and portages along the whole trip route, measured from its start (km matches the day places). */
export function useRouteStretch() {
  const { river, route } = useTripCtx();
  return useMemo(() => (route.line.length > 1 ? stretchBetween(river.id, route.line[0], route.line[route.line.length - 1]) : null), [river.id, route]);
}

/** One day's rapids (with class), portages (with length) and km, closed by default. */
export function DayObstacles({ stretch, fromKm, toKm }: { stretch: Stretch | null; fromKm: number; toKm: number }) {
  const lo = Math.min(fromKm, toKm) - 0.05, hi = Math.max(fromKm, toKm) + 0.05;
  const rapids = (stretch?.rapids || []).filter((r) => r.km >= lo && r.km <= hi);
  const portages = (stretch?.portages || []).filter((r) => r.km >= lo && r.km <= hi);
  const km = Math.abs(toKm - fromKm);
  return (
    <details className="dayobs">
      <summary className="small"><strong>{km.toFixed(1)} km</strong> · {rapids.length} rapid{rapids.length === 1 ? '' : 's'} · {portages.length} portage{portages.length === 1 ? '' : 's'}</summary>
      {rapids.length > 0 && <><div className="small"><strong>Rapids</strong></div><ul className="small">{rapids.map((r) => <li key={r.id}>{r.name} <span className="muted">({r.difficulty && r.difficulty !== 'Unrated' ? r.difficulty : 'not yet rated'}{r.lengthM ? `, portage ${r.lengthM} m` : ''})</span></li>)}</ul></>}
      {portages.length > 0 && <><div className="small"><strong>Portages</strong></div><ul className="small">{portages.map((r) => <li key={r.id}>{r.name} <span className="muted">({[r.reason, r.lengthM ? `${r.lengthM} m` : 'length not known'].filter(Boolean).join(', ')})</span></li>)}</ul></>}
      {!rapids.length && !portages.length && <p className="muted small">No rapids or portages mapped on this stretch.</p>}
    </details>
  );
}

/** Shown in the Itinerary (to everyone) until someone confirms a route change that added days or time. */
export function RouteChangeBanner() {
  const { store, me, nameOf } = useTripCtx();
  const c = store.get<RouteChange>('itin', 'routeChange');
  if (!c?.pending) return null;
  return (
    <div className="banner">
      <strong>⚠️ The route changed{c.by ? ` (${nameOf(c.by)})` : ''}.</strong> {ROUTE_CHANGE_PROMPT}
      {c.summary && <div className="small">{c.summary}</div>}
      <div className="row wrap" style={{ marginTop: 6 }}>
        <button className="small primary" onClick={() => store.put('itin', 'routeChange', { ...c, pending: false, by: me, at: Date.now() })}>Confirm, these changes work</button>
      </div>
    </div>
  );
}
