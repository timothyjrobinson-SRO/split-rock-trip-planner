/**
 * Trip set-up (v0.40): the trip leader's questions as a step-by-step form in a pop-up, with
 * branching (paid or self shuttle, places to stay, a meeting place). Every answer saves as it is
 * made, so closing part way keeps what's done. Once set up, the Pre-Trip page shows the answers as
 * text with a pencil on each, which reopens the form at that question. The answers fill the
 * pre-trip and post-trip timelines (Timeline.tsx reads the same set-up record).
 */
import { useState, type ReactNode } from 'react';
import { Choice, Field, PlaceField, YesNo } from '../components/itin';
import { PersonSelect, EditIcon } from '../components/ui';
import { Dialog } from '../components/m3';
import { useItin } from '../lib/useItin';
import { fmtTime, type Setup, type Car, type Travel } from '../lib/itinerary';
import type { Place } from '../lib/places';
import { useIsLeader } from './Dashboard';
import { timeLabel } from '../components/TimePick';

type StepId = 'planner' | 'putin' | 'shuttle' | 'paid' | 'self' | 'launch' | 'accom' | 'meet' | 'postAccom' | 'postMeal' | 'done';
const SHUTTLE = ['Paid shuttle', 'Self shuttle', 'No shuttle'];
const shuttleValue = (s: Setup) => (s.shuttle === 'no' ? 'No shuttle' : s.shuttle === 'yes' ? (s.selfShuttle === 'yes' ? 'Self shuttle' : s.selfShuttle === 'no' ? 'Paid shuttle' : '') : '');
const carName = (c: Car, travel: Record<string, Travel>, nameOf: (id?: string) => string) => `${nameOf(c.driverId)}'s ${travel[c.driverId]?.vehicle?.makeModel || 'vehicle'}`;
const when = (v?: string) => (v ? fmtTime(new Date(v)) : '');

/** The steps that apply, given the answers so far. */
function stepsFor(s: Setup): StepId[] {
  const out: StepId[] = ['planner', 'putin', 'shuttle'];
  if (s.shuttle === 'yes' && s.selfShuttle === 'no') out.push('paid');
  if (s.shuttle === 'yes' && s.selfShuttle === 'yes') out.push('self');
  out.push('launch', 'accom', 'meet', 'postAccom', 'postMeal', 'done');
  return out;
}

export function SetupWizard({ open, onClose, startAt }: { open: boolean; onClose: () => void; startAt?: StepId }) {
  const it = useItin();
  const { setup, setSetup, plan, travel, nameOf, people, plannerId, store, river } = it;
  const steps = stepsFor(setup);
  const [at, setAt] = useState<StepId>(startAt || 'planner');
  if (!open) return null;
  const i = Math.max(0, steps.indexOf(at));
  const step = steps[i];
  const go = (d: number) => setAt(steps[Math.min(steps.length - 1, Math.max(0, i + d))]);
  const presets: Place[] = [river.accessPoints.putIn, river.accessPoints.takeOut];
  const toggle = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list || []), id]);
  const finish = () => { setSetup({ setupDone: true }); onClose(); };
  const cars = plan.cars;

  let title = '', body: ReactNode = null;
  if (step === 'planner') {
    title = 'Who is planning the trip?';
    body = <>
      <p className="muted">The planner's answers set the plan for everyone. Anything can be changed later.</p>
      <PersonSelect value={plannerId} people={people} placeholder="Choose the planner" onChange={(v) => store.patch('meta', 'trip', { plannerId: v })} />
    </>;
  } else if (step === 'putin') {
    title = 'Where is the put-in?';
    body = <><p className="muted">Where the group starts paddling.</p><PlaceField value={setup.putIn} presets={presets} onChange={(putIn) => setSetup({ putIn })} /></>;
  } else if (step === 'shuttle') {
    title = 'Is a shuttle needed?';
    body = <>
      <p className="muted">Needed when the take-out is somewhere other than the put-in.</p>
      <Choice value={shuttleValue(setup)} options={SHUTTLE} onChange={(v) => setSetup(v === 'No shuttle' ? { shuttle: 'no', selfShuttle: '' } : v === 'Self shuttle' ? { shuttle: 'yes', selfShuttle: 'yes' } : v ? { shuttle: 'yes', selfShuttle: 'no' } : { shuttle: '', selfShuttle: '' })} />
    </>;
  } else if (step === 'paid') {
    title = 'The paid shuttle';
    body = <div className="wiz-fields">
      <label className="field"><span className="field-label">Where you meet the shuttle</span><PlaceField value={setup.outfitter?.meet} presets={presets} onChange={(meet) => setSetup({ outfitter: { ...setup.outfitter, meet } })} /></label>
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
  } else if (step === 'self') {
    title = 'The self shuttle';
    body = <div className="wiz-fields">
      <label className="field"><span className="field-label">Where is the take-out?</span><PlaceField value={setup.takeOut} presets={presets} onChange={(takeOut) => setSetup({ takeOut })} /></label>
      {cars.length ? <>
        <div className="field"><span className="field-label">Which vehicles are left at the take-out?</span>
          <div className="chips">{cars.map((c) => <button key={c.driverId} className={'chip' + (setup.shuttleDriverIds?.includes(c.driverId) ? ' on' : '')} onClick={() => setSetup({ shuttleDriverIds: toggle(setup.shuttleDriverIds, c.driverId) })}>{carName(c, travel, nameOf)}</button>)}</div>
        </div>
        <div className="field"><span className="field-label">Which vehicle drives the drivers back to the put-in?</span>
          <div className="chips">{cars.filter((c) => !setup.shuttleDriverIds?.includes(c.driverId)).map((c) => <button key={c.driverId} className={'chip' + (setup.dropOffDriver === c.driverId ? ' on' : '')} onClick={() => setSetup({ dropOffDriver: c.driverId })}>{carName(c, travel, nameOf)}</button>)}</div>
        </div>
      </> : <p className="muted small">The vehicle questions open once paddlers say they're driving. You can come back to them from the Pre-Trip page.</p>}
      <label className="field"><span className="field-label">How long is the shuttle drive?</span><Field value={setup.shuttleLength} placeholder="e.g. 1 h 15 min each way" onSave={(shuttleLength) => setSetup({ shuttleLength })} /></label>
    </div>;
  } else if (step === 'launch') {
    title = 'What time do you launch on day 1?';
    body = <><p className="muted">When the group plans to be on the water.</p><Field type="time" value={setup.launchTime} onSave={(launchTime) => setSetup({ launchTime })} /></>;
  } else if (step === 'accom') {
    title = 'Is a place to stay needed before the put-in?';
    body = <>
      <YesNo value={setup.accom} onChange={(accom) => setSetup({ accom })} />
      {setup.accom === 'yes' && <div className="wiz-fields">
        <label className="field"><span className="field-label">Where</span><PlaceField value={setup.accomPlace} onChange={(accomPlace) => setSetup({ accomPlace })} /></label>
        <label className="field"><span className="field-label">What kind (optional)</span><Field value={setup.accomType} placeholder="e.g. motel, campground, cottage" onSave={(accomType) => setSetup({ accomType })} /></label>
        <p className="muted small">Add the booking and its cost under Trip Details › Reservations, and it goes into Costs.</p>
      </div>}
    </>;
  } else if (step === 'meet') {
    title = 'Is the group meeting somewhere before the put-in?';
    body = <>
      <p className="muted">A meeting place lets cars meet up and drive in together. Without one, everyone drives straight to the {setup.shuttle === 'yes' && setup.selfShuttle === 'no' ? 'shuttle' : 'put-in'}.</p>
      <YesNo value={setup.meet} onChange={(meet) => setSetup({ meet })} />
      {setup.meet === 'yes' && <div className="wiz-fields">
        <label className="field"><span className="field-label">Meeting place</span><PlaceField value={setup.meetPlace} onChange={(meetPlace) => setSetup({ meetPlace })} /></label>
        <label className="field"><span className="field-label">Meeting date and time</span><Field type="datetime-local" value={setup.meetDateTime} onSave={(meetDateTime) => setSetup({ meetDateTime })} /></label>
      </div>}
    </>;
  } else if (step === 'postAccom') {
    title = 'Is a place to stay needed on the way home?';
    body = <>
      <YesNo value={setup.postAccom} onChange={(postAccom) => setSetup({ postAccom })} />
      {setup.postAccom === 'yes' && <div className="wiz-fields"><label className="field"><span className="field-label">Where</span><PlaceField value={setup.postAccomPlace} onChange={(postAccomPlace) => setSetup({ postAccomPlace })} /></label></div>}
    </>;
  } else if (step === 'postMeal') {
    title = 'A meal or pie stop on the way home?';
    body = <><p className="muted">Optional. Leave it blank to skip.</p><PlaceField value={setup.postMeal} onChange={(postMeal) => setSetup({ postMeal })} /></>;
  } else {
    title = 'The trip is set up';
    body = <>
      <p>The pre-trip and post-trip timelines are filled in from these answers, along with everyone's own travel answers.</p>
      <SetupList onEdit={(s) => setAt(s)} />
    </>;
  }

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
    <Dialog open onClose={onClose} title="Trip set-up" wide footer={footer}>
      <div className="wiz-progress" aria-hidden="true"><span style={{ width: `${Math.round(((i + 1) / steps.length) * 100)}%` }} /></div>
      <div className="wiz-step" key={step}>
        <h3 className="wiz-title">{title}</h3>
        {body}
      </div>
    </Dialog>
  );
}

/** The set-up answers as plain text, each with a pencil that reopens the form at that question. */
function SetupList({ onEdit }: { onEdit: (s: StepId) => void }) {
  const { setup, nameOf, plannerId } = useItin();
  const sv = shuttleValue(setup);
  const rows: [StepId, string, string][] = [
    ['planner', 'Planner', plannerId ? nameOf(plannerId) : ''],
    ['putin', 'Put-in', setup.putIn?.text || ''],
    ['shuttle', 'Shuttle', sv],
  ];
  if (sv === 'Paid shuttle') rows.push(['paid', 'Shuttle meet', [setup.outfitter?.meet?.text, when(setup.outfitter?.dateTime), setup.outfitter?.name].filter(Boolean).join(' · ')]);
  if (sv === 'Self shuttle') rows.push(['self', 'Take-out', [setup.takeOut?.text, setup.shuttleLength].filter(Boolean).join(' · ')]);
  rows.push(
    ['launch', 'Launch on day 1', setup.launchTime ? timeLabel(setup.launchTime) : ''],
    ['accom', 'Stay before the put-in', setup.accom === 'yes' ? setup.accomPlace?.text || 'Yes' : setup.accom === 'no' ? 'No' : ''],
    ['meet', 'Meeting place', setup.meet === 'yes' ? [setup.meetPlace?.text || 'Yes', when(setup.meetDateTime)].filter(Boolean).join(' · ') : setup.meet === 'no' ? 'No' : ''],
    ['postAccom', 'Stay on the way home', setup.postAccom === 'yes' ? setup.postAccomPlace?.text || 'Yes' : setup.postAccom === 'no' ? 'No' : ''],
    ['postMeal', 'Meal on the way home', setup.postMeal?.text || ''],
  );
  return (
    <dl className="setup-list">
      {rows.map(([id, label, val]) => (
        <div key={id + label} className="setup-row">
          <dt>{label}</dt>
          <dd className={val ? '' : 'muted'}>{val || 'Not set'}</dd>
          <button type="button" className="icon-btn sm" aria-label={`Change ${label.toLowerCase()}`} title="Change" onClick={() => onEdit(id)}><EditIcon /></button>
        </div>
      ))}
    </dl>
  );
}

/** Top of Pre-Trip: start the set-up form, or the answers with a pencil on each. */
export function SetupCard() {
  const { setup } = useItin();
  const leader = useIsLeader();
  const [open, setOpen] = useState(false);
  const [startAt, setStartAt] = useState<StepId | undefined>();
  const [n, setN] = useState(0);
  const openAt = (s?: StepId) => { setStartAt(s); setN((x) => x + 1); setOpen(true); };
  const started = !!(setup.setupDone || setup.putIn?.text || setup.shuttle);
  return (
    <section className="card setup-card">
      <div className="row spread wrap">
        <h2>Trip set-up</h2>
        {started && <button className="tonal" onClick={() => openAt('planner')}>Go through the set-up</button>}
      </div>
      {!started ? (
        <div className="setup-start">
          <p>{leader ? 'Answer a few questions about the put-in, shuttle, places to stay and meeting up. The pre-trip and post-trip timelines fill in from your answers.' : 'The trip leader answers a few questions about the put-in, shuttle, places to stay and meeting up. Anyone can start it.'}</p>
          <button className="filled" onClick={() => openAt('planner')}>Set up the trip</button>
        </div>
      ) : <SetupList onEdit={(s) => openAt(s)} />}
      <SetupWizard key={n} open={open} onClose={() => setOpen(false)} startAt={startAt} />
    </section>
  );
}
