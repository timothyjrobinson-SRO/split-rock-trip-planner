import { IconPicker } from '../components/Timeline';
import { fmtAt, fmtDist } from '../lib/units';
import { Dialog, TextField } from '../components/m3';
import { QuarterTime, timeLabel } from '../components/TimePick';
import { useEffect, useMemo, useState } from 'react';
import { stretchBetween, type Stretch } from '../lib/obstacles';
import { Field } from '../components/itin';
import { dayLabel } from '../components/ui';
import { locate } from '../lib/geo';
import { ROUTE_CHANGE_PROMPT, fmtTime, type RiverDay, type RouteChange, type Setup, type TravelDayPlan } from '../lib/itinerary';
import { placeUrl } from '../lib/places';
import { useItin } from '../lib/useItin';
import { useAtCamp } from './Menu';
import { isFlat, useTripCtx } from '../lib/trip';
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
  const kmOf = (p: [number, number]) => locate(route.line, p).km;
  const rapids = riverStore.list<{ name: string; difficulty: string; pos: [number, number]; portage?: string }>('rapid').sort((a, b) => (route.line.length > 1 ? kmOf(a.pos) - kmOf(b.pos) : 0));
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
  const { store, meta, route } = useTripCtx();
  const { places, rapids, kmOf } = useRiverPlaces();
  const setup = store.get<Setup>('itin', 'setup') || {};
  // A map is "installed" for this river when the app has its route line or campsites (v0.51).
  const mapped = route.line.length > 1 || places.length > 2;
  const raw = Array.from({ length: meta.days }, (_, i) => store.get<RiverDay>('riverDay', String(i)) || {});
  const takeout = places[places.length - 1];
  const putInText = shortName(setup.putIn?.text);
  const takeOutText = shortName(setup.takeOut?.text);
  let prevEnd = 'putin';
  let prevName = '';
  const days = raw.map((d, i) => {
    const last = i === raw.length - 1;
    const fromId = (i > 0 && raw[i - 1].actual) || d.from || (i === 0 ? 'putin' : prevEnd);
    const toId = d.layover ? fromId : d.actual || (d.open ? '' : d.to) || (last ? 'takeout' : '');
    prevEnd = toId;
    const mapFrom = mapped ? places.find((p) => p.id === fromId) : undefined;
    const mapTo = mapped ? places.find((p) => p.id === toId) : undefined;
    // Typed-in names win; a day starts where the one before ended; day 1 and the last day fall back
    // to the put-in and take-out from Trip set-up.
    const fromName = d.fromText?.trim() || (i > 0 ? prevName : '') || (i === 0 ? putInText : '') || mapFrom?.name || '';
    const toName = d.layover ? fromName : d.toText?.trim() || (d.open ? '' : mapTo?.name) || (last ? takeOutText || mapTo?.name || '' : '');
    prevName = toName;
    const from = fromName ? (mapFrom && mapFrom.name === fromName ? mapFrom : { id: 'manual', name: fromName, km: NaN }) : undefined;
    const to = toName ? (mapTo && mapTo.name === toName ? mapTo : { id: 'manual', name: toName, km: NaN }) : undefined;
    const onMap = !!from && !!to && Number.isFinite(from.km) && Number.isFinite(to.km);
    const dist = d.layover ? 0 : d.km ?? (onMap ? Math.max(0, to!.km - from!.km) : 0);
    const todays = onMap && !d.layover ? rapids.filter((r) => { const k = kmOf(r.pos); return k >= from!.km - 0.05 && k <= to!.km + 0.05; }).sort((a, b) => kmOf(a.pos) - kmOf(b.pos)) : [];
    const estimate = dist / speed + todays.length * 0.33;
    const hours = d.layover ? 0 : d.hours ?? (to ? estimate : 0);
    // No specific campsite: what's left to the take-out, spread over the paddling days left.
    const daysLeft = raw.slice(i).filter((x) => !x.layover).length;
    const remaining = onMap && from && takeout ? Math.max(0, takeout.km - from.km) : 0;
    const open = !!d.open && !d.layover && !last ? { remaining, daysLeft, perDay: daysLeft ? remaining / daysLeft : remaining } : null;
    return { ...d, planTo: d.to, planned: d.hours, i, last, fromId, toId, from, to, onMap, dist, rapids: todays, estimate, hours, openInfo: open };
  });
  // Once every day has a plan, later route changes ask the crew to check the itinerary.
  const complete = days.every((d) => d.layover || d.to || d.toText || d.open);
  const filled = !!store.get('itin', 'routeFilled');
  useEffect(() => {
    if (complete && !filled) store.put('itin', 'routeFilled', { at: Date.now() });
  }, [complete, filled, store]);
  return { days, places, mapped };
}

export type PlannedDay = ReturnType<typeof useRiverDays>['days'][number];

/** Start and end of one day, with the "no specific campsite" choice and "where we actually camped". */
export function DayPlaces({ d, places, setDay, planner, reserved }: { d: PlannedDay; places: RiverPlace[]; setDay: (i: number, p: Partial<RiverDay>) => void; planner?: boolean; reserved?: (name: string) => boolean }) {
  const camps = places.filter((p) => p.id !== 'putin');
  const lbl = (p: RiverPlace) => `${p.name} (km ${p.km.toFixed(1)})${reserved?.(p.name) ? ' 📋 reserved' : ''}`;
  return (
    <>
      <div className="row wrap">
        <span className="small">{planner ? 'Starting point' : 'From'}</span>
        <select value={d.fromId} aria-label="Starting point" onChange={(e) => setDay(d.i, { from: e.target.value })}><option value="">Where you start…</option>{places.map((p) => <option key={p.id} value={p.id}>{lbl(p)}</option>)}</select>
        <span className="small">{planner ? 'End Point' : 'to'}</span>
        <select value={d.open ? OPEN : d.planTo || (d.last ? 'takeout' : '')} onChange={(e) => setDay(d.i, e.target.value === OPEN ? { open: true, to: '' } : { open: false, to: e.target.value })}>
          <option value="">Choose tonight's camp…</option>
          {!d.last && <option value={OPEN}>No specific campsite (paddle as far as we like)</option>}
          {places.map((p) => <option key={p.id} value={p.id}>{lbl(p)}</option>)}
        </select>
      </div>
      {d.openInfo && !d.actual && (
        <p className="small openday">🏕 No specific campsite: paddle as far or as little as you like. {fmtDist(d.openInfo.remaining)} left to the take-out over {d.openInfo.daysLeft} paddling day{d.openInfo.daysLeft === 1 ? '' : 's'} (about {d.openInfo.perDay.toFixed(1)} km a day). {planner ? '' : 'Pick where you camp below and the next days recalculate.'}</p>
      )}
      {!d.last && !planner && (
        <label className="row wrap small actualcamp">
          <span>{d.open ? 'Where did you camp?' : 'Didn\'t make it, or went further? Where you actually camped:'}</span>
          <select value={d.actual || ''} onChange={(e) => setDay(d.i, { actual: e.target.value || undefined })}>
            <option value="">{d.open ? 'Not yet' : 'As planned'}</option>
            {camps.map((p) => <option key={p.id} value={p.id}>{p.name} ({fmtAt(p.km)})</option>)}
          </select>
        </label>
      )}
    </>
  );
}
const OPEN = '__open';

/**
 * Route planner: each day's Starting point and End Point (a day starts where the one before ended),
 * rest days, the rapids, portages and km in between, how day 1 starts (put in or shuttle) and the
 * last day's time off the river, and the travel days around the paddling. It edits the same day
 * records the Itinerary's On the river page reads (that page shows the same days, editable).
 */
/** The Route planner tab now lives on On the river (v0.57); this stays for old links. */
export default function RoutePage() {
  return <RouteBar />;
}

/**
 * Route editing (v0.57): the logic the Route planner used, shared by the On the river page's summary
 * bar and its day pop-ups. Same records as before: riverDay/<n>, meta.days, itin/setup, itin/routeChange.
 */
function useRouteEditing() {
  const { store, meta, tripId, river, me, nameOf } = useTripCtx();
  const { days, places, mapped } = useRiverDays(4);
  const atCamp = useAtCamp();
  const launchTime = (store.get<Setup>('itin', 'setup') || {}).launchTime;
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
    // A day always starts where the day before ended: changing a Starting point moves the previous
    // day's End Point, and a new End Point carries to the next day's start.
    if ('from' in p && i > 0) {
      const prev = days[i - 1];
      if (prev.layover && i > 1) { put(i - 2, { to: p.from, open: false }); put(i - 1, { from: undefined }); } else put(i - 1, { to: p.from, open: false });
      put(i, { from: undefined });
    } else put(i, p);
    if ('to' in p && i + 1 < days.length) put(i + 1, { from: undefined });
    if ('toText' in p && i + 1 < days.length) put(i + 1, { fromText: undefined });
    if (!store.get('itin', 'routeFilled')) return;
    if (p.layover && !d.layover) return addedTime(`${dayLabel(meta.startDate, i)} is now a rest day, which pushes the paddling to later days.`, undo);
    if ('to' in p || 'from' in p) {
      const to = places.find((x) => x.id === (p.to ?? d.toId));
      const from = places.find((x) => x.id === (p.from ?? d.fromId));
      const dist = to && from ? Math.max(0, to.km - from.km) : 0;
      if (dist > d.dist + 0.5) addedTime(`${dayLabel(meta.startDate, i)} is now ${fmtDist(dist)} (was ${fmtDist(d.dist)}), so it's a longer day.`, undo);
    }
  };
  /** Day 1 shuttle details also feed the Pre-trip driving plan (the shuttle meeting point and time). */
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
  /**
   * Wind-bound spare day (v0.127, flatwater trips): one more day on the water, held as a stay-put day
   * just before the last day. If the wind never pins the group down, they come out a day early.
   */
  const spareAt = Array.from({ length: meta.days }, (_, i) => store.get<RiverDay>('riverDay', String(i))).findIndex((r) => r?.spare);
  const addSpareDay = () => {
    if (spareAt >= 0) return;
    const undo = snapshot();
    const n = meta.days + 1;
    const lastRec = store.get<RiverDay>('riverDay', String(meta.days - 1)) || {};
    store.put('riverDay', String(meta.days), lastRec);
    store.put('riverDay', String(meta.days - 1), { layover: true, spare: true, dayTitle: 'Spare day if wind-bound', notes: 'Spare day in case the wind keeps us off the water.' } as RiverDay);
    store.patch('meta', 'trip', { days: n });
    syncLength(n);
    addedTime(`Added a wind-bound spare day. The trip is now ${n} days (${n - 1} night${n - 1 === 1 ? '' : 's'}).`, undo);
  };
  const removeSpareDay = () => {
    if (spareAt < 0) return;
    for (let i = spareAt; i < meta.days - 1; i++) {
      const next = store.get<RiverDay>('riverDay', String(i + 1));
      if (next) store.put('riverDay', String(i), next); else store.remove('riverDay', String(i));
    }
    store.remove('riverDay', String(meta.days - 1));
    const n = Math.max(1, meta.days - 1);
    store.patch('meta', 'trip', { days: n });
    syncLength(n);
  };
  const confirm = () => {
    store.put('itin', 'routeChange', { pending: false, summary: change?.summary, by: me, at: Date.now() });
    setPrompt(null);
  };
  return { days, places, mapped, atCamp, launchTime, prompt, setPrompt, change, stretch, reserved, setDay, addDay, removeDay, addSpareDay, removeSpareDay, spareAt, confirm, meta, tripId, nameOf };
}

function RoutePrompt({ ed }: { ed: ReturnType<typeof useRouteEditing> }) {
  const { prompt, setPrompt, confirm } = ed;
  return (
    <>
      {prompt && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal card">
            <h3>⚠ Check your itinerary</h3>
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

/** On the river (v0.57): the route totals, the "check your itinerary" prompt, and adding or removing days. */
export function RouteBar() {
  return (
    <section className="card route-bar">
      <div className="dc-head"><h2>Route</h2></div>
      <RouteTop />
      <RouteBottom />
    </section>
  );
}

/** The route summary shown at the top of Day by day (v0.59). */
export function RouteTop() {
  const ed = useRouteEditing();
  const { days, meta, change, prompt, nameOf } = ed;
  const { river } = useTripCtx();
  const km = days.reduce((t, d) => t + d.dist, 0);
  const rest = days.filter((d) => d.layover && !d.spare).length;
  const spare = days.some((d) => d.spare);
  return (
    <div className="route-top">
      <p className="small route-sum"><strong>{river.name}</strong> · {meta.days} day{meta.days === 1 ? '' : 's'} on the water{km ? ` · ${fmtDist(km)}` : ''}{rest ? ` · ${rest} rest day${rest === 1 ? '' : 's'}` : ''}{spare ? ' · 1 spare day for wind' : ''}</p>
      {change?.pending && !prompt && <RouteChangeBanner />}
      {change && !change.pending && change.by && <p className="muted small">Last route change confirmed by {nameOf(change.by)}.</p>}
    </div>
  );
}

/** Add or remove river days and the route-change prompt (v0.66: under On the river in the Trip itinerary). */
export function RouteDayButtons() {
  const ed = useRouteEditing();
  const { meta, addDay, removeDay, addSpareDay, removeSpareDay, spareAt } = ed;
  const flat = isFlat(meta);
  return (
    <>
      <div className="row wrap route-days-btns">
        <button className="tonal small" onClick={addDay}>+ Add a day on the {flat ? 'water' : 'river'}</button>
        {flat && spareAt < 0 && <button className="tonal small" onClick={addSpareDay}>+ Add a wind-bound spare day</button>}
        {flat && spareAt >= 0 && <button className="text-btn small" onClick={removeSpareDay}>Remove the spare day</button>}
        {meta.days > 1 && <button className="text-btn small" onClick={removeDay}>Remove the last day</button>}
      </div>
      {flat && spareAt < 0 && <p className="muted small">Big lakes can keep a group on shore for a day. A spare day sits just before the last day; if you don't need it, you come out a day early.</p>}
      <RoutePrompt ed={ed} />
    </>
  );
}

/** Add or remove river days, the route-change prompt and the route comments (v0.59). */
export function RouteBottom() {
  return (
    <>
      <RouteDayButtons />
      <Comments thread="route" label="Route plan" />
    </>
  );
}

/** A plain text box that saves when you leave it (Enter too). Always a box, even once filled. */
function BlurInput({ value, placeholder, onSave, inputMode }: { value?: string; placeholder?: string; onSave: (v: string) => void; inputMode?: 'decimal' }) {
  const [v, setV] = useState(value || '');
  useEffect(() => setV(value || ''), [value]);
  return <input value={v} placeholder={placeholder} inputMode={inputMode} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value || '') && onSave(v)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

/** One day on the river, edited in a pop-up from the timeline's pencil (v0.57). Saves as you go. */
export function RiverDayEditor({ day, onClose }: { day: number | null; onClose: () => void }) {
  const ed = useRouteEditing();
  const { days, places, mapped, atCamp, launchTime, setDay, reserved, stretch, meta } = ed;
  const { store } = useTripCtx();
  const d = day == null ? undefined : days[day];
  const r = day == null ? undefined : store.get<RiverDay & { dayTitle?: string; dayText?: string }>('riverDay', String(day));
  const setText = (p: Record<string, string>) => day != null && store.put('riverDay', String(day), { ...(store.get<object>('riverDay', String(day)) || {}), ...p });
  return (
    <>
      <Dialog open={day != null && !!d} onClose={onClose} title={d ? `${dayLabel(meta.startDate, d.i)} on the river` : ''} wide footer={<button className="filled" onClick={onClose}>Done</button>}>
        {d && (
          <div className="stack-s river-day-form">
            <TextField label="Title" value={r?.dayTitle} onSave={(dayTitle) => setText({ dayTitle })} supporting="For example: Big water day: Rollway to Crooked Chute. Leave it blank to use the start and end." />
            <IconPicker value={store.get<{ icon?: string }>('tlIcon', 'river:' + d.i)?.icon} auto={d.layover ? 'hammock' : '🛶'} note="automatic" onChange={(icon) => icon ? store.put('tlIcon', 'river:' + d.i, { icon }) : store.remove('tlIcon', 'river:' + d.i)} />
            {!d.last && d.i > 0 && (
              <label className="check"><input type="checkbox" checked={!!d.layover} onChange={(e) => setDay(d.i, { layover: e.target.checked, ...(e.target.checked ? {} : { spare: false }) })} /> {d.spare ? 'Spare day if wind-bound (stay at camp)' : 'Rest day (stay at camp)'}</label>
            )}
            {d.layover ? <p className="muted small">{d.spare ? `Spare day at ${d.from?.name || 'camp'}, used only if the wind keeps the group off the water.` : `Rest day at ${d.from?.name || 'camp'}.`}</p> : (
              <>
                <div className="route-manual">
                  <label className="field"><span className="field-label">{d.i === 0 ? 'Start (put-in)' : 'Start'}</span>
                    <BlurInput value={d.fromText} placeholder={d.from?.name || (d.i === 0 ? 'Put-in' : 'Where the day starts')} onSave={(fromText) => setDay(d.i, { fromText: fromText.trim() || undefined })} />
                  </label>
                  <label className="field"><span className="field-label">{d.last ? 'End (take-out)' : 'End (camp)'}</span>
                    <BlurInput value={d.toText} placeholder={d.to?.name || (d.last ? 'Take-out' : "Tonight's camp")} onSave={(toText) => setDay(d.i, { toText: toText.trim() || undefined })} />
                  </label>
                  <label className="field route-km"><span className="field-label">Distance (km)</span>
                    <BlurInput inputMode="decimal" value={d.km != null ? String(d.km) : ''} placeholder={d.dist ? d.dist.toFixed(1) : 'km'} onSave={(v) => { const n = parseFloat(v.replace(',', '.')); setDay(d.i, { km: Number.isFinite(n) ? n : undefined }); }} />
                  </label>
                </div>
                {d.last && <label className="field"><span className="field-label">ETA off the river</span><QuarterTime value={d.offRiverTime} onChange={(v) => setDay(d.i, { offRiverTime: v })} /></label>}
                {mapped && (
                  <details className="route-map-pick" open={!!d.planTo}>
                    <summary className="small">Pick places from the river map instead</summary>
                    <DayPlaces d={d} places={places} setDay={(i, p) => setDay(i, { ...p, ...('to' in p || 'open' in p ? { toText: undefined, km: undefined } : {}), ...('from' in p ? { fromText: undefined, km: undefined } : {}) })} planner reserved={reserved} />
                    {d.to && reserved(d.to.name) && <p className="small">📋 Reserved site tonight (from Reservations).</p>}
                  </details>
                )}
                {d.onMap && d.from && d.to && <DayObstacles stretch={stretch} fromKm={d.from.km} toKm={d.to.km} />}
              </>
            )}
            {atCamp.notes(d.i).length > 0 && <p className="small">🚶 {atCamp.notes(d.i).join(' ')}</p>}
            <TextField label="What's happening" multiline value={r?.dayText ?? r?.notes} onSave={(dayText) => setText({ dayText })} supporting={'Plans, rapids to scout, lunch spot. Start a line with "-" for a list.'} />
          </div>
        )}
      </Dialog>
      <RoutePrompt ed={ed} />
    </>
  );
}

/** A travel day before or after the paddling. Before: meeting place and time, plus pick-ups and carpools from the Pre-trip plan. After: the take-out and the anticipated time. */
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
          <label className="field"><span className="field-label">Take-out</span><input value={t.meet ?? (dropoff ? places[places.length - 1]?.name : '') ?? ''} placeholder="Where the trip ends" onChange={(e) => set({ meet: e.target.value })} /></label>
        ) : <label className="field"><span className="field-label">Meeting Place</span><input value={t.meet || ''} placeholder="Where the group meets" onChange={(e) => set({ meet: e.target.value })} /></label>}
        <label className="field"><span className="field-label">{home ? 'ETA' : 'Time'}</span><QuarterTime value={t.time} onChange={(v) => set({ time: v })} /></label>
      </div>
      {pickup && <PickupAndCarpool />}
      {showRental && pickup && <p className="small">🛶 Rental pick-up: {rental!.booked === 'yes' ? `${rental!.company || 'outfitter'}${rental!.pickup ? `, ${rental!.pickup}` : ''}${rental!.pickupTime ? `, ${new Date(rental!.pickupTime).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}` : 'still to book'}</p>}
      {showRental && dropoff && rental!.booked === 'yes' && <p className="small">🛶 Rental drop-off: {rental!.company || 'outfitter'}{rental!.dropoff ? `, ${rental!.dropoff}` : ''}</p>}
    </div>
  );
}

/** Pick-up and carpool (v0.16): each car's pick-ups and the carpool spots, from the Pre-trip itinerary. */
function PickupAndCarpool() {
  const { plan, travel, nameOf, tripId } = useItin();
  const carpools = Object.entries(travel).filter(([, t]) => t.drive === 'yes' && t.carpool === 'yes' && t.meetPlace?.text);
  return (
    <details className="pickups small">
      <summary><strong>Pick-up and carpool</strong> <span className="muted">({plan.cars.length} car{plan.cars.length === 1 ? '' : 's'})</span></summary>
      {!plan.cars.length && <p className="muted">No drivers yet. Paddlers answer the travel questions on Trip plan › Travel.</p>}
      <ul className="info">
        {plan.cars.map((c) => (
          <li key={c.driverId}>
            <strong>{nameOf(c.driverId)}</strong> from {c.start.text || <span className="warn">starting point not set</span>}
            {c.passengers.length > 0 && <div>Picks up {c.passengers.map((p) => `${nameOf(p.id)} (${p.pickup.text || 'pick-up spot not set'}${travel[p.id]?.pickupTime ? `, ${travel[p.id].pickupTime}` : ''})`).join('; ')}</div>}
          </li>
        ))}
        {carpools.map(([pid, t]) => <li key={'cp' + pid}>Carpool spot: {t.meetPlace!.text}{t.meetTime ? `, ${fmtTime(new Date(t.meetTime))}` : ''} ({nameOf(pid)})</li>)}
      </ul>
      <button className="linkish" onClick={() => go(`trip/${tripId}/pretrip`)}>Change on the Pre-trip page</button>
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
      <summary className="small"><strong>{fmtDist(km)}</strong> · {rapids.length} rapid{rapids.length === 1 ? '' : 's'} · {portages.length} portage{portages.length === 1 ? '' : 's'}</summary>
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
      <strong>⚠ The route changed{c.by ? ` (${nameOf(c.by)})` : ''}.</strong> {ROUTE_CHANGE_PROMPT}
      {c.summary && <div className="small">{c.summary}</div>}
      <div className="row wrap" style={{ marginTop: 6 }}>
        <button className="small primary" onClick={() => store.put('itin', 'routeChange', { ...c, pending: false, by: me, at: Date.now() })}>Confirm, these changes work</button>
      </div>
    </div>
  );
}
