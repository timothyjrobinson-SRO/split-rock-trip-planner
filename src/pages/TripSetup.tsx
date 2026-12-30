/**
 * Trip set-up (v0.40): the trip leader's questions as a step-by-step form in a pop-up, with
 * branching (paid or self shuttle, places to stay, a meeting place). Every answer saves as it is
 * made, so closing part way keeps what's done. Once set up, the Pre-trip page shows the answers as
 * text with a pencil on each, which reopens the form at that question. The answers fill the
 * pre-trip and post-trip timelines (Timeline.tsx reads the same set-up record).
 */
import { fmtDistRound } from '../lib/units';
import { Linkify } from '../components/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { Choice, Field, PlaceField, YesNo } from '../components/itin';
import { EditIcon } from '../components/ui';
import { Dialog } from '../components/m3';
import { Comments } from '../components/Comments';
import { useItin } from '../lib/useItin';
import { fmtTime, type Setup, type Car, type Travel } from '../lib/itinerary';
import { directionsUrl, driveEstimate, hasCoords, placeUrl, type Place } from '../lib/places';
import { useIsLeader } from './Dashboard';
import { timeLabel } from '../components/TimePick';

type StepId = 'putin' | 'shuttle' | 'paid' | 'relocate' | 'self' | 'launch' | 'accom' | 'meet' | 'postAccom' | 'postMeal' | 'done';
const SHUTTLE = ['Paid shuttle (meet them)', 'Vehicle shuttle (they move your vehicles)', 'Self shuttle', 'No shuttle'];
const shuttleValue = (s: Setup) => (s.shuttle === 'no' ? 'No shuttle' : s.shuttle === 'yes' ? (s.selfShuttle === 'yes' ? 'Self shuttle' : s.selfShuttle === 'no' ? (s.shuttleKind === 'relocate' ? 'Vehicle shuttle (they move your vehicles)' : 'Paid shuttle (meet them)') : '') : '');
const carName = (c: Car, travel: Record<string, Travel>, nameOf: (id?: string) => string) => `${nameOf(c.driverId)}'s ${travel[c.driverId]?.vehicle?.makeModel || 'vehicle'}`;
const when = (v?: string) => (v ? fmtTime(new Date(v)) : '');

/** The steps that apply, given the answers so far. */
function stepsFor(s: Setup): StepId[] {
  const out: StepId[] = ['putin', 'shuttle'];
  if (s.shuttle === 'yes' && s.selfShuttle === 'no') out.push(s.shuttleKind === 'relocate' ? 'relocate' : 'paid');
  if (s.shuttle === 'yes' && s.selfShuttle === 'yes') out.push('self');
  out.push('accom', 'postAccom', 'done'); // v0.68: launch time, meeting place and the meal home are set in the Trip itinerary
  return out;
}

/**
 * One question: its title and its fields. The set-up form and the single-question pop-ups both use
 * this, so both change the same answers. `withBranch` adds the shuttle's follow-up fields when the
 * shuttle question is edited on its own.
 */
function useStep(step: StepId, withBranch = false): { title: string; body: ReactNode } {
  const { setup, setSetup, plan, travel, nameOf, river } = useItin();
  const presets: Place[] = [river.accessPoints.putIn, river.accessPoints.takeOut];
  const toggle = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list || []), id]);
  const cars = plan.cars;
  const paid = () => <div className="wiz-fields">
    <label className="field"><span className="field-label">Where you meet the shuttle</span><PlaceField noLocate value={setup.outfitter?.meet} presets={presets} onChange={(meet) => setSetup({ outfitter: { ...setup.outfitter, meet } })} /></label>
    <label className="field"><span className="field-label">Meet date and time</span><Field type="datetime-local" value={setup.outfitter?.dateTime} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, dateTime: v } })} /></label>
    <div className="grid2">
      <label className="field"><span className="field-label">Shuttle company (optional)</span><Field value={setup.outfitter?.name} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, name: v } })} /></label>
      <label className="field"><span className="field-label">Phone or email (optional)</span><Field value={setup.outfitter?.contact} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, contact: v } })} /></label>
    </div>
    <div className="field"><span className="field-label">Is one of the group's vehicles used for the shuttle?</span>
      <YesNo value={setup.shuttleOwnVehicle} onChange={(shuttleOwnVehicle) => setSetup({ shuttleOwnVehicle })} />
      {setup.shuttleOwnVehicle === 'yes' && (cars.length
        ? <div className="chips">{cars.map((c) => <button key={c.driverId} className={'chip' + (setup.shuttleOwnDriver === c.driverId ? ' on' : '')} onClick={() => setSetup({ shuttleOwnDriver: c.driverId })}>{carName(c, travel, nameOf)}</button>)}</div>
        : <p className="muted small">Pick the vehicle once drivers have answered their travel questions.</p>)}
    </div>
  </div>;
  const relocate = () => <div className="wiz-fields">
    <p className="muted">The company moves your vehicles to the take-out while you're on the river, so there's no meeting. They'll be waiting when you finish.</p>
    <div className="grid2">
      <label className="field"><span className="field-label">Shuttle company</span><Field value={setup.outfitter?.name} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, name: v } })} /></label>
      <label className="field"><span className="field-label">Phone or email (optional)</span><Field value={setup.outfitter?.contact} onSave={(v) => setSetup({ outfitter: { ...setup.outfitter, contact: v } })} /></label>
    </div>
    <label className="field"><span className="field-label">Where the vehicles end up (the take-out)</span><PlaceField noLocate value={setup.takeOut} presets={presets} onChange={(takeOut) => setSetup({ takeOut })} /></label>
    <label className="field"><span className="field-label">Keys and other details (optional)</span><Field value={setup.shuttleNotes} placeholder="e.g. keys in the lockbox, pay on pick-up" onSave={(shuttleNotes) => setSetup({ shuttleNotes })} /></label>
  </div>;
  const self = () => <div className="wiz-fields">
    <label className="field"><span className="field-label">Where is the take-out?</span><PlaceField noLocate value={setup.takeOut} presets={presets} onChange={(takeOut) => setSetup({ takeOut })} /></label>
    {cars.length ? <>
      <div className="field"><span className="field-label">Which vehicles are left at the take-out?</span>
        <div className="chips">{cars.map((c) => <button key={c.driverId} className={'chip' + (setup.shuttleDriverIds?.includes(c.driverId) ? ' on' : '')} onClick={() => setSetup({ shuttleDriverIds: toggle(setup.shuttleDriverIds, c.driverId) })}>{carName(c, travel, nameOf)}</button>)}</div>
      </div>
      <div className="field"><span className="field-label">Which vehicle drives the drivers back to the put-in?</span>
        <div className="chips">{cars.filter((c) => !setup.shuttleDriverIds?.includes(c.driverId)).map((c) => <button key={c.driverId} className={'chip' + (setup.dropOffDriver === c.driverId ? ' on' : '')} onClick={() => setSetup({ dropOffDriver: c.driverId })}>{carName(c, travel, nameOf)}</button>)}</div>
      </div>
    </> : <p className="muted small">The vehicle questions open once paddlers say they're driving.</p>}
    <label className="field"><span className="field-label">How long is the shuttle drive?</span><Field value={setup.shuttleLength} placeholder="e.g. 1 h 15 min each way" onSave={(shuttleLength) => setSetup({ shuttleLength })} /></label>
  </div>;
  switch (step) {
    case 'putin': return { title: 'Where is the put-in?', body: <><p className="muted">Where the group starts paddling.</p><PlaceField noLocate value={setup.putIn} presets={presets} onChange={(putIn) => setSetup({ putIn })} /></> };
    case 'shuttle': {
      const sv = shuttleValue(setup);
      return { title: 'Is a shuttle needed?', body: <>
        <p className="muted">Needed when the take-out is somewhere other than the put-in.</p>
        <Choice value={sv} options={SHUTTLE} onChange={(v) => setSetup(v === 'No shuttle' ? { shuttle: 'no', selfShuttle: '' } : v === 'Self shuttle' ? { shuttle: 'yes', selfShuttle: 'yes' } : v.startsWith('Vehicle') ? { shuttle: 'yes', selfShuttle: 'no', shuttleKind: 'relocate' } : v ? { shuttle: 'yes', selfShuttle: 'no', shuttleKind: 'meet' } : { shuttle: '', selfShuttle: '' })} />
        {withBranch && sv.startsWith('Paid') && paid()}
        {withBranch && sv.startsWith('Vehicle') && relocate()}
        {withBranch && sv === 'Self shuttle' && self()}
      </> };
    }
    case 'paid': return { title: 'The paid shuttle', body: paid() };
    case 'relocate': return { title: 'The vehicle shuttle', body: relocate() };
    case 'self': return { title: 'The self shuttle', body: self() };
    case 'launch': return { title: 'Time to launch on the river', body: <><p className="muted">When the group plans to be on the water.</p><Field type="time" value={setup.launchTime} onSave={(launchTime) => setSetup({ launchTime })} /></> };
    case 'accom': return { title: 'Is a place to stay needed before the put-in?', body: <>
      <YesNo value={setup.accom} onChange={(accom) => setSetup({ accom })} />
      {setup.accom === 'yes' && <div className="wiz-fields">
        <label className="field"><span className="field-label">Where</span><PlaceField value={setup.accomPlace} onChange={(accomPlace) => setSetup({ accomPlace })} /></label>
        <label className="field"><span className="field-label">What kind (optional)</span><Field value={setup.accomType} placeholder="e.g. motel, campground, cottage" onSave={(accomType) => setSetup({ accomType })} /></label>
        <p className="muted small">Add the booking and its cost under Trip details › Reservations, and it goes into Costs.</p>
      </div>}
    </> };
    case 'meet': return { title: 'Is the group meeting somewhere before the put-in?', body: <>
      <p className="muted">A meeting place lets cars meet up and drive in together. Without one, everyone drives straight to the {setup.shuttle === 'yes' && setup.selfShuttle === 'no' ? 'shuttle' : 'put-in'}.</p>
      <YesNo value={setup.meet} onChange={(meet) => setSetup({ meet })} />
      {setup.meet === 'yes' && <div className="wiz-fields">
        <label className="field"><span className="field-label">Meeting place</span><PlaceField value={setup.meetPlace} onChange={(meetPlace) => setSetup({ meetPlace })} /></label>
        <label className="field"><span className="field-label">Meeting date and time</span><Field type="datetime-local" value={setup.meetDateTime} onSave={(meetDateTime) => setSetup({ meetDateTime })} /></label>
      </div>}
    </> };
    case 'postAccom': return { title: 'Is a place to stay needed on the way home?', body: <>
      <YesNo value={setup.postAccom} onChange={(postAccom) => setSetup({ postAccom })} />
      {setup.postAccom === 'yes' && <div className="wiz-fields"><label className="field"><span className="field-label">Where</span><PlaceField value={setup.postAccomPlace} onChange={(postAccomPlace) => setSetup({ postAccomPlace })} /></label></div>}
    </> };
    case 'postMeal': return { title: 'A meal or pie stop on the way home?', body: <><p className="muted">Optional. Leave it blank to skip.</p><PlaceField value={setup.postMeal} onChange={(postMeal) => setSetup({ postMeal })} /></> };
    default: return { title: 'The trip is set up', body: <>
      <p>The pre-trip and post-trip timelines are filled in from these answers, along with everyone's own travel answers.</p>
      <SetupList />
    </> };
  }
}

/** The whole set-up, one question at a time. Closing it early (✕) keeps every answer given so far. */
export function SetupWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setup, setSetup } = useItin();
  const steps = stepsFor(setup);
  const [at, setAt] = useState<StepId>('putin');
  const i = Math.max(0, steps.indexOf(at));
  const step = steps[i];
  const { title, body } = useStep(step);
  if (!open) return null;
  const go = (d: number) => {
    (document.activeElement as HTMLElement | null)?.blur(); // save the field being typed in
    setAt(steps[Math.min(steps.length - 1, Math.max(0, i + d))]);
  };
  const finish = () => { setSetup({ setupDone: true }); onClose(); };
  const footer = (
    <div className="wiz-foot">
      <span className="muted small">{step === 'done' ? 'All done' : `Step ${i + 1} of ${steps.length - 1}`}</span>
      <span className="spacer" />
      {i > 0 && <button type="button" className="text-btn" onClick={() => go(-1)}>Back</button>}
      {step === 'done'
        ? <button type="button" className="filled" onClick={finish}>Finish</button>
        : <button type="button" className="filled" onClick={() => go(1)}>Next</button>}
    </div>
  );
  return (
    <Dialog open onClose={() => { (document.activeElement as HTMLElement | null)?.blur(); onClose(); }} title="Trip set-up" wide footer={footer}>
      <div className="wiz-progress" aria-hidden="true"><span style={{ width: `${Math.round(((i + 1) / steps.length) * 100)}%` }} /></div>
      {i === 0 && <p className="wiz-note">You can answer everything here, or close this and fill things in later with the pencils on the Pre-trip page. Both save the same answers, so use whichever is easier. Skip anything you don't know yet.</p>}
      <div className="wiz-step" key={step}>
        <h3 className="wiz-title">{title}</h3>
        {body}
      </div>
    </Dialog>
  );
}

/** One answer on its own, in a pop-up. Changes the same data as the set-up form. */
function EditOne({ step, onClose }: { step: StepId; onClose: () => void }) {
  const { title, body } = useStep(step, true);
  return (
    <Dialog open onClose={onClose} title={title} wide>
      <div className="wiz-step single">{body}</div>
    </Dialog>
  );
}

/** The set-up answers as plain text; with `onEdit`, each has a pencil that edits just that answer. */
function SetupList({ onEdit }: { onEdit?: (s: StepId) => void }) {
  const { setup } = useItin();
  const sv = shuttleValue(setup);
  const rows: [StepId, string, string][] = [
    ['putin', 'Put-in', setup.putIn?.text || ''],
    ['shuttle', 'Shuttle', sv],
  ];
  if (sv.startsWith('Vehicle')) rows.push(['relocate', 'Vehicles moved to', [setup.takeOut?.text, setup.outfitter?.name].filter(Boolean).join(' · ')]);
  if (sv.startsWith('Paid')) rows.push(['paid', 'Shuttle meet', [setup.outfitter?.meet?.text, when(setup.outfitter?.dateTime), setup.outfitter?.name].filter(Boolean).join(' · ')]);
  if (sv === 'Self shuttle') rows.push(['self', 'Take-out', [setup.takeOut?.text, setup.shuttleLength].filter(Boolean).join(' · ')]);
  rows.push(
    ['accom', 'Stay before the put-in', setup.accom === 'yes' ? setup.accomPlace?.text || 'Yes' : setup.accom === 'no' ? 'No' : ''],
    ['postAccom', 'Stay on the way home', setup.postAccom === 'yes' ? setup.postAccomPlace?.text || 'Yes' : setup.postAccom === 'no' ? 'No' : ''],
  );
  return (
    <dl className="setup-list">
      {rows.map(([id, label, val]) => (
        <div key={id + label} className={'setup-row' + (onEdit ? '' : ' ro')}>
          <dt>{label}</dt>
          <dd className={val ? '' : 'muted'}>{val || 'Not set'}</dd>
          {onEdit && <button type="button" className="icon-btn sm" aria-label={`Change ${label.toLowerCase()}`} title="Change" onClick={() => onEdit(id)}><EditIcon /></button>}
        </div>
      ))}
    </dl>
  );
}

/**
 * Top of Pre-trip. Trip leaders run the set-up form, then change any single answer with its
 * pencil. Everyone else sees the answers.
 */
export function SetupCard() {
  const { setup, plannerId } = useItin();
  const leader = useIsLeader();
  const canEdit = leader || !plannerId;
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const [one, setOne] = useState<StepId | null>(null);
  const started = !!(setup.setupDone || setup.putIn?.text || setup.shuttle);
  return (
    <section className="card setup-card">
      <div className="row spread wrap">
        <h2>Trip set-up</h2>
      </div>
      {!started ? (
        <div className="setup-start">
          {canEdit ? <>
            <p>Answer a few questions about the put-in, shuttle, places to stay and meeting up. The pre-trip and post-trip timelines fill in from your answers.</p>
            <p className="muted small">Prefer to fill things in as you go? Every answer can also be added or changed right on this page with its pencil. It's the same result either way.</p>
            <button className="filled" onClick={() => { setN((x) => x + 1); setOpen(true); }}>Set up the trip</button>
          </> : <p className="muted">The trip leaders set up the put-in, shuttle, places to stay and meeting up. Their answers show here.</p>}
        </div>
      ) : <SetupList onEdit={canEdit ? (s) => setOne(s) : undefined} />}
      {started && canEdit && <div className="setup-redo"><button className="text-btn small" onClick={() => { setN((x) => x + 1); setOpen(true); }}>Redo trip set-up form</button></div>}
      <SetupWizard key={n} open={open} onClose={() => setOpen(false)} />
      {one && <EditOne step={one} onClose={() => setOne(null)} />}
    </section>
  );
}

/**
 * Pre-trip › Shuttle (v0.43): the shuttle at a glance. Trip leaders change the kind of shuttle and
 * its details (the same answers as the set-up form), and add notes and the cost, which goes into
 * Costs and is split with everyone.
 */
/**
 * Road distance between two places (v0.162), worked out by the free OSRM road router from their map
 * points and kept on the device so it's only asked once. Until it answers (or if it can't be reached)
 * it shows a rough estimate (straight line x 1.3), marked "about".
 */
function useRoadKm(a?: Place, b?: Place): string {
  const ok = hasCoords(a) && hasCoords(b);
  const key = ok ? `srtp:roadkm:${a!.lat!.toFixed(4)},${a!.lng!.toFixed(4)};${b!.lat!.toFixed(4)},${b!.lng!.toFixed(4)}` : '';
  const cached = () => { try { return key ? Number(localStorage.getItem(key)) || 0 : 0; } catch { return 0; } };
  const [km, setKm] = useState<number>(cached);
  useEffect(() => {
    setKm(cached());
    if (!ok || cached() || !navigator.onLine) return;
    let off = false;
    fetch(`https://router.project-osrm.org/route/v1/driving/${a!.lng},${a!.lat};${b!.lng},${b!.lat}?overview=false`)
      .then((r) => r.json())
      .then((j) => { const m = j?.routes?.[0]?.distance; if (m && !off) { const v = Math.round(m / 1000); try { localStorage.setItem(key, String(v)); } catch { /* fine */ } setKm(v); } })
      .catch(() => { /* keep the estimate */ });
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ok) return '';
  if (km) return `${fmtDistRound(km)} by road`;
  return `about ${fmtDistRound(driveEstimate([[a!.lat!, a!.lng!], [b!.lat!, b!.lng!]]).km)}`;
}

export function ShuttleCard() {
  const { setup, setSetup, plannerId, people, nameOf, river, meta } = useItin();
  // v0.112: where the shuttle drives from and to, each a map link, and the drive itself.
  // The trip's route: the one chosen, or the one whose put-in matches (e.g. the Peterbell train start).
  const putText = (setup.putIn?.text || '').toLowerCase();
  const route = river.routes.find((r) => r.id === meta.routeId)
    || river.routes.find((r) => putText && r.putIn && putText.includes(r.putIn.toLowerCase().split(' ')[0]))
    || river.routes[0];
  // v0.114: a route can name its own shuttle ends (Missinaibi from Peterbell: Foleyet train station to Mattice).
  const from: (Place & { url?: string }) | undefined = setup.shuttleFrom?.text ? setup.shuttleFrom : route?.shuttleFrom || (setup.takeOut?.text ? setup.takeOut : route?.takeOutPlace);
  const to: (Place & { url?: string }) | undefined = setup.shuttleTo?.text ? setup.shuttleTo : route?.shuttleTo || (setup.putIn?.text ? setup.putIn : route?.putInPlace);
  const driveUrl = route?.shuttleUrl || (from && to ? directionsUrl([from, to]) : '');
  const drive = setup.shuttleLength || route?.shuttle || '';
  /*
   * v0.161: Google's own map of the shuttle drive, beside the details: from the shuttle start (the
   * take-out, or the route's own start such as Foleyet for the Missinaibi) to its end (the put-in or
   * drop-off). Google's plain embed needs no key; it uses the places' map points when set.
   */
  const km = useRoadKm(from, to);
  const pt = (p: Place) => (hasCoords(p) ? `${p.lat},${p.lng}` : p.text);
  const mapSrc = from?.text && to?.text && shuttleValue(setup) && shuttleValue(setup) !== 'No shuttle'
    ? `https://maps.google.com/maps?saddr=${encodeURIComponent(pt(from))}&daddr=${encodeURIComponent(pt(to))}&output=embed`
    : '';
  const leader = useIsLeader();
  const canEdit = leader || !plannerId;
  const [one, setOne] = useState<StepId | null>(null);
  const [extra, setExtra] = useState(false);
  const [fromEdit, setFromEdit] = useState(false);
  const [toEdit, setToEdit] = useState(false);
  const sv = shuttleValue(setup);
  const o = setup.outfitter || {};
  const detail = sv.startsWith('Paid') ? [o.name, o.meet?.text && `Meet at ${o.meet.text}`, when(o.dateTime), o.contact].filter(Boolean).join(' · ')
    : sv.startsWith('Vehicle') ? [o.name, setup.takeOut?.text && `Vehicles moved to ${setup.takeOut.text}`, o.contact].filter(Boolean).join(' · ')
    : sv === 'Self shuttle' ? [setup.takeOut?.text && `Take-out: ${setup.takeOut.text}`, setup.shuttleDriverIds?.length ? `Left at the take-out: ${setup.shuttleDriverIds.map((x) => nameOf(x).split(' ')[0]).join(', ')}` : '', setup.dropOffDriver ? `${nameOf(setup.dropOffDriver).split(' ')[0]} drives the drivers back` : '', setup.shuttleLength].filter(Boolean).join(' · ')
    : '';
  return (
    <section className={'card shuttle-card' + (mapSrc ? ' has-map' : '')}>
      <h2><span className="h-ic" aria-hidden="true">🚐</span>Shuttle</h2>
      <div className="shuttle-cols"><div className="shuttle-main">
      <dl className="setup-list">
        <div className={'setup-row' + (canEdit ? '' : ' ro')}>
          <dt>Type</dt><dd className={sv ? '' : 'muted'}>{sv || 'Not decided yet'}</dd>
          {canEdit && <button type="button" className="icon-btn sm" aria-label="Change the type of shuttle" title="Change" onClick={() => setOne('shuttle')}><EditIcon /></button>}
        </div>
        {sv && sv !== 'No shuttle' && (<>
          <div className={'setup-row' + (canEdit ? '' : ' ro')}><dt>From</dt><dd>{from ? <><span className="pin-ic" aria-hidden="true">📍</span><a href={from.url || placeUrl(from)} target="_blank" rel="noreferrer">{from.text}</a></> : <span className="muted">Take-out not set</span>}</dd>
            {canEdit && <button type="button" className="icon-btn sm" aria-label="Change where the shuttle starts" title="Change" onClick={() => setFromEdit(true)}><EditIcon /></button>}</div>
          <div className={'setup-row' + (canEdit ? '' : ' ro')}><dt>To</dt><dd>{to ? <><span className="pin-ic" aria-hidden="true">📍</span><a href={to.url || placeUrl(to)} target="_blank" rel="noreferrer">{to.text}</a></> : <span className="muted">Put-in not set</span>}</dd>
            {canEdit && <button type="button" className="icon-btn sm" aria-label="Change where the shuttle ends" title="Change" onClick={() => setToEdit(true)}><EditIcon /></button>}</div>
          {/* The rough estimate only shows when there's no drive length from the route or set-up to go on. */}
          {km && (!km.startsWith('about') || !drive) && <div className="setup-row ro"><dt>Distance</dt><dd>{km}</dd></div>}
          {(drive || driveUrl) && <div className="setup-row ro"><dt>Drive</dt><dd>{drive}{drive && driveUrl ? ' · ' : ''}{driveUrl && <a href={driveUrl} target="_blank" rel="noreferrer">Directions in Google Maps</a>}</dd></div>}
        </>)}
        {sv && sv !== 'No shuttle' && (
          <div className={'setup-row' + (canEdit ? '' : ' ro')}>
            <dt>Details</dt><dd className={detail ? '' : 'muted'}>{detail || 'Not filled in yet'}</dd>
            {canEdit && <button type="button" className="icon-btn sm" aria-label="Change the shuttle details" title="Change" onClick={() => setOne(sv.startsWith('Paid') ? 'paid' : sv.startsWith('Vehicle') ? 'relocate' : 'self')}><EditIcon /></button>}
          </div>
        )}
      </dl>
      {sv && sv !== 'No shuttle' && (
        <dl className="setup-list shuttle-extra">
          <div className={'setup-row' + (canEdit ? '' : ' ro')}>
            <dt>Notes</dt><dd className={setup.shuttleNotes ? 'prewrap' : 'muted'}>{setup.shuttleNotes ? <Linkify text={setup.shuttleNotes} /> : 'None'}</dd>
            {canEdit && <button type="button" className="icon-btn sm" aria-label="Edit the shuttle notes, cost and who paid" title="Edit" onClick={() => setExtra(true)}><EditIcon /></button>}
          </div>
          {Number(setup.shuttleCost) > 0 && (
            <div className="setup-row ro">
              <dt>Cost</dt><dd>${setup.shuttleCost}{` · paid by ${nameOf(setup.shuttlePaidBy || plannerId) || 'not set'}`}</dd>
            </div>
          )}
        </dl>
      )}
      {Number(setup.shuttleCost) > 0 && <p className="muted small">The cost is in Trip details › Costs, split with everyone.</p>}
      </div>
      {mapSrc && (
        <figure className="shuttle-map">
          <iframe title={`Shuttle drive from ${from!.text} to ${to!.text}`} src={mapSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
          <figcaption>Shuttle route</figcaption>
        </figure>
      )}
      </div>
      <ShuttleExtraDialog open={extra} onClose={() => setExtra(false)} />
      <Dialog open={fromEdit} onClose={() => setFromEdit(false)} title="Where does the shuttle start?">
        <PlaceField noLocate value={from} onChange={(shuttleFrom) => setSetup({ shuttleFrom })} />
      </Dialog>
      <Dialog open={toEdit} onClose={() => setToEdit(false)} title="Where does the shuttle end?">
        <PlaceField noLocate value={to} onChange={(shuttleTo) => setSetup({ shuttleTo })} />
      </Dialog>
      {one && <EditOne step={one} onClose={() => setOne(null)} />}
      <Comments thread="shuttle" label="Shuttle" />
    </section>
  );
}

/** The shuttle's notes, cost and who paid, edited in a pop-up from the card's pencil (v0.49). */
function ShuttleExtraDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setup, setSetup, plannerId, people } = useItin();
  const [notes, setNotes] = useState('');
  const [cost, setCost] = useState('');
  const [paidBy, setPaidBy] = useState('');
  useEffect(() => {
    if (!open) return;
    setNotes(setup.shuttleNotes || '');
    setCost(setup.shuttleCost || '');
    setPaidBy(setup.shuttlePaidBy || plannerId || '');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    setSetup({ shuttleNotes: notes.trim() || undefined, shuttleCost: cost.replace(/[^0-9.]/g, '') || undefined, shuttlePaidBy: paidBy || undefined });
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Shuttle notes and cost" actionLabel="Save" action={save}>
      <div className="stack-s">
        <label className="field"><span className="field-label">Notes</span>
          <textarea rows={3} value={notes} placeholder="e.g. keys in the lockbox, call the day before" onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="grid2">
          <label className="field"><span className="field-label">Cost ($)</span>
            <input inputMode="decimal" value={cost} placeholder="e.g. 450" onChange={(e) => setCost(e.target.value)} />
          </label>
          <label className="field"><span className="field-label">Paid by</span>
            <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              <option value="">Choose…</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
      </div>
    </Dialog>
  );
}
