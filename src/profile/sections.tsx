/**
 * The paddler profile, split into topics. Each topic is one screen of the setup wizard and one
 * row of the profile overview, where it opens in a dialog. Required topics are the ones a
 * paddler needs before joining a trip (missingCore); the rest are optional extras.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  CANOE_COURSES, CRAFTS, DIETS, DIET_ALLERGY, DIET_RELIGIOUS, EXPERT, FIRST_AID_CERTS, RESCUE_CERTS, SIDE_OPTIONS, SKILL_OPTIONS,
  SWIM_CERTS, TANDEM_EXP, TRIP_OPTIONS, hasBackcountry, type Craft,
} from '../data/profileQuestions';
import { OWNED_GEAR, INTERESTS, ROLES, SAT_KINDS, TRIP_PREFS } from '../data/profile';
import { MY_GEAR } from '../data/myGear';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { kitItems, missingCore, profileKey, skillSummary, trainingList, type NotifySettings, type Profile } from '../lib/profile';
import { account } from '../lib/auth';
import { callSheet, isShared } from '../lib/store';
import { Choice, YesNo, emailError, phoneError } from '../components/itin';
import { CertPicker, MyGear, Radios } from '../components/ProfileCore';
import { PhotoPicker } from '../components/Avatar';
import { MyFleet } from '../components/Fleet';
import { FamilyEditor } from '../components/Family';
import { PaddlerSurvey } from '../components/PaddlerSurvey';
import { Lending, MyVehicles } from '../components/Vehicles';
import { TextField } from '../components/m3';
import { Connections, MyTents, TripHistory } from './extras';
import { GearLibrary } from './GearLibrary';
import { Stages, type Stage } from './Stages';

export type SetProfile = (part: Partial<Profile>) => void;
type FormProps = { id: string; p: Profile; set: SetProfile };

export type Topic = {
  id: string;
  title: string;
  icon: string;
  /** One line under the title in the wizard: why we ask. */
  intro: string;
  required?: boolean;
  group: 'required' | 'gear' | 'trips' | 'people';
  /** Required items still unanswered in this topic (labels from missingCore). */
  missing?: (p: Profile) => string[];
  /** Short supporting text for the overview row. */
  summary: (p: Profile) => string;
  Form: (props: FormProps) => ReactNode;
};

const toggle = <T,>(list: T[] | undefined, v: T) => ((list || []).includes(v) ? (list || []).filter((x) => x !== v) : [...(list || []), v]);

/** A question: label, optional help, the control. Used inside every topic. */
function Ask({ label, help, children, optional }: { label: string; help?: ReactNode; children: ReactNode; optional?: boolean }) {
  return (
    <fieldset className="ask">
      <legend className="ask-label">{label}{optional && <span className="opt"> · optional</span>}</legend>
      {help && <p className="ask-help">{help}</p>}
      <div className="ask-body">{children}</div>
    </fieldset>
  );
}

const inTopic = (re: RegExp) => (p: Profile) => missingCore(p).filter((m) => re.test(m));

// ---------- Required topics ----------

function ContactForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      <div className="photo-row">
        <PhotoPicker name={p.name} photo={p.photo} onChange={(photo) => set({ photo })} />
        <p className="ask-help">A photo is optional. It shows next to your name on trips, the crew list and boat seats.</p>
      </div>
      <TextField label="Full name" required autoComplete="name" value={p.name} onSave={(name) => set({ name })} />
      <div className="field-pair">
        <TextField label="Email" required type="email" inputMode="email" autoComplete="email" validate={emailError} value={p.email} onSave={(email) => set({ email })} />
        <TextField label="Mobile phone" required type="tel" inputMode="tel" autoComplete="tel" validate={phoneError} value={p.phone} onSave={(phone) => set({ phone })} supporting="We format it as 613-555-0100." />
      </div>
      <TextField label="Home address" required autoComplete="street-address" value={p.address ?? p.town} onSave={(address) => set({ address })} supporting="Used to plan rides to the river. Only your trip crews and connections see it." />
      <h3 className="form-sub">Emergency contact</h3>
      <p className="ask-help">Who to call if something happens to you on a trip. Only your trip crews see this.</p>
      <div className="field-pair">
        <TextField label="Their name" required autoComplete="off" value={p.emergencyName ?? (p.emergency && !p.emergencyPhone ? p.emergency : '')} onSave={(emergencyName) => set({ emergencyName, emergency: undefined })} />
        <TextField label="Relationship" autoComplete="off" value={p.emergencyRelation} onSave={(emergencyRelation) => set({ emergencyRelation })} supporting="e.g. partner, parent" />
      </div>
      <div className="field-pair">
        <TextField label="Their phone" required type="tel" inputMode="tel" autoComplete="off" validate={phoneError} value={p.emergencyPhone} onSave={(emergencyPhone) => set({ emergencyPhone })} />
        <TextField label="Their email" type="email" inputMode="email" autoComplete="off" validate={emailError} value={p.emergencyEmail} onSave={(emergencyEmail) => set({ emergencyEmail })} supporting="Optional" />
      </div>
    </div>
  );
}

function PaddlingForm({ p, set }: FormProps) {
  const crafts = p.crafts || [];
  const usesCanoe = crafts.includes('Canoe') || crafts.includes('Solo Canoe');
  const stages: Stage[] = [{
    key: 'crafts', title: 'What do you paddle?', help: 'Choose all that apply.',
    body: <div className="chips">{CRAFTS.map((c) => <button type="button" key={c} aria-pressed={crafts.includes(c)} className={'chip filter' + (crafts.includes(c) ? ' on' : '')} onClick={() => set({ crafts: toggle(crafts, c) })}>{crafts.includes(c) && '✓ '}{c}</button>)}</div>,
  }];
  for (const c of crafts as Craft[]) {
    stages.push({ key: 'skill:' + c, title: `${c}: your skill`, body: <Radios options={SKILL_OPTIONS} value={p.craftSkill?.[c]} onChange={(v) => set({ craftSkill: { ...(p.craftSkill || {}), [c]: v } })} /> });
    stages.push({
      key: 'trips:' + c, title: `${c}: your trip experience`,
      body: <>
        <Radios options={TRIP_OPTIONS} value={p.tripExp?.[c]} onChange={(v) => set({ tripExp: { ...(p.tripExp || {}), [c]: v } })} />
        {c === 'Canoe' && hasBackcountry(p.tripExp?.Canoe) && (
          <Ask label="Tandem canoe trips" help="Choose all that apply.">
            <div className="chips">{TANDEM_EXP.map((t) => <button type="button" key={t} aria-pressed={!!p.tandemExp?.includes(t)} className={'chip filter' + (p.tandemExp?.includes(t) ? ' on' : '')} onClick={() => set({ tandemExp: toggle(p.tandemExp, t) })}>{p.tandemExp?.includes(t) && '✓ '}{t}</button>)}</div>
          </Ask>
        )}
      </>,
    });
  }
  if (crafts.some((c) => p.craftSkill?.[c] === EXPERT)) stages.push({
    key: 'expert', title: 'Your formal training', help: 'Needed for Expert. Courses, certifications, guiding or professional experience, with dates.',
    body: <TextField label="Your formal training" required multiline value={p.expertTraining} onSave={(expertTraining) => set({ expertTraining })} />,
  });
  if (usesCanoe || !crafts.length) stages.push({
    key: 'side', title: 'Which side do you mostly paddle on?', help: 'Used to pair paddlers in tandem canoes.',
    body: <Choice value={p.side ? `${p.side} side` : ''} options={SIDE_OPTIONS} onChange={(v) => set({ side: v ? v.replace(' side', '') : '' })} />,
  });
  return <Stages stages={stages} />;
}

function TrainingForm({ p, set }: FormProps) {
  const stages: Stage[] = [
    { key: 'swim', title: 'Can you swim?', body: <>
      <YesNo value={p.swim} onChange={(swim) => set({ swim })} />
      {p.swim === 'yes' && (
        <div className="follow">
          <Ask label="Any formal swim training?"><YesNo value={p.swimTraining} onChange={(swimTraining) => set({ swimTraining })} /></Ask>
          {p.swimTraining === 'yes' && <CertPicker groups={[{ group: '', items: SWIM_CERTS }]} value={p.swimCerts} onChange={(swimCerts) => set({ swimCerts })} />}
        </div>
      )}
    </> },
    { key: 'canoe', title: 'Any formal canoe or tripping training?', help: 'For each course, give its expiry date. Expired training still shows, marked "Expired".', body: <>
      <YesNo value={p.canoeTraining} onChange={(canoeTraining) => set({ canoeTraining })} />
      {p.canoeTraining === 'yes' && <div className="follow"><CertPicker groups={CANOE_COURSES} value={p.canoeCerts} onChange={(canoeCerts) => set({ canoeCerts })} searchable /></div>}
    </> },
    { key: 'rescue', title: 'Any rescue training?', body: <>
      <YesNo value={p.rescueTraining} onChange={(rescueTraining) => set({ rescueTraining })} />
      {p.rescueTraining === 'yes' && <div className="follow"><CertPicker groups={[{ group: '', items: RESCUE_CERTS }]} value={p.rescueCerts} onChange={(rescueCerts) => set({ rescueCerts })} /></div>}
    </> },
    { key: 'firstaid', title: 'Any first-aid training?', body: <>
      <YesNo value={p.firstAidTraining} onChange={(firstAidTraining) => set({ firstAidTraining })} />
      {p.firstAidTraining === 'yes' && <div className="follow"><CertPicker groups={[{ group: '', items: FIRST_AID_CERTS }]} value={p.firstAidCerts} onChange={(firstAidCerts) => set({ firstAidCerts })} /></div>}
    </> },
  ];
  return <Stages stages={stages} />;
}

function HealthForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      <p className="privacy-note">🔒 Never shown on your profile. Only the people on your trips see it, for first aid, meals and emergencies.</p>
      <Ask label="Any medical conditions the group should know about?">
        <YesNo value={p.medCond} onChange={(medCond) => set({ medCond })} />
        {p.medCond === 'yes' && <div className="follow"><TextField label="What should the group know?" multiline value={p.medCondText} onSave={(medCondText) => set({ medCondText })} supporting="e.g. asthma, uses an inhaler kept in my PFD pocket" /></div>}
      </Ask>
      <Ask label="Daily medications you'd like reminders for?" help="On a trip, the app asks you each day whether you've taken them.">
        <YesNo value={p.meds} onChange={(meds) => set({ meds })} />
        {p.meds === 'yes' && <div className="follow"><Ask label="Should your crew remind you too?"><YesNo value={p.medsPeer} onChange={(medsPeer) => set({ medsPeer })} /></Ask></div>}
      </Ask>
      <Ask label="Any allergy that needs an EpiPen?" help="If yes, an EpiPen is added to the first-aid gear and emergency information on every trip you join.">
        <YesNo value={p.epi} onChange={(epi) => set({ epi })} />
        {p.epi === 'yes' && <div className="follow"><TextField label="The allergy" value={p.epiAllergy} onSave={(epiAllergy) => set({ epiAllergy })} supporting="e.g. bee stings, peanuts" /></div>}
      </Ask>
      <Ask label="Any dietary needs?">
        <YesNo value={p.dietIssues} onChange={(dietIssues) => set({ dietIssues })} />
        {p.dietIssues === 'yes' && (
          <div className="follow">
            <div className="checks">
              {DIETS.map((d) => <label key={d} className="check"><input type="checkbox" checked={!!p.diets?.includes(d)} onChange={() => set({ diets: toggle(p.diets, d) })} /> {d}</label>)}
            </div>
            {p.diets?.includes(DIET_ALLERGY) && <TextField label="Food allergy or sensitivity" value={p.dietAllergy} onSave={(dietAllergy) => set({ dietAllergy })} supporting="e.g. tree nuts (anaphylactic), lactose" />}
            {p.diets?.includes(DIET_RELIGIOUS) && <TextField label="Religious restriction" value={p.dietReligious} onSave={(dietReligious) => set({ dietReligious })} supporting="e.g. halal, kosher, no pork" />}
          </div>
        )}
      </Ask>
    </div>
  );
}

// ---------- Optional topics ----------

function InterestsForm({ p, set }: FormProps) {
  return (
    <div className="checks interests">
      {INTERESTS.map((x) => (
        <label key={x} className="check"><input type="checkbox" checked={!!p.interests?.includes(x)} onChange={() => set({ interests: toggle(p.interests, x) })} /> {x}</label>
      ))}
    </div>
  );
}

function RolesForm({ p, set }: FormProps) {
  return (
    <div className="roles">
      {ROLES.map((r) => {
        const on = !!p.roles?.includes(r.id);
        return (
          <button type="button" key={r.id} aria-pressed={on} className={'role' + (on ? ' on' : '')} onClick={() => set({ roles: on ? p.roles!.filter((x) => x !== r.id) : [...(p.roles || []), r.id] })}>
            <span className="ri">{r.icon}</span><strong>{r.label}</strong><span className="small muted">{r.detail}</span>
          </button>
        );
      })}
    </div>
  );
}

function PrefsForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      {TRIP_PREFS.map((t) => (
        <Ask key={t.id} label={t.label}>
          <Choice value={p.prefs?.[t.id]} options={t.options} onChange={(o) => set({ prefs: { ...(p.prefs || {}), [t.id]: o } })} />
        </Ask>
      ))}
      <TextField label="Anything else" multiline value={p.prefNotes} onSave={(prefNotes) => set({ prefNotes })} supporting="e.g. love fishing, bad knee on long portages" />
    </div>
  );
}

/** My repair kit (v0.105): the items I usually bring, one per line. Shown on trips' shared gear list. */
function RepairKitForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      <p className="ask-help">If you bring a repair kit, list what's in it, one item per line. Your crew can look at it from the trip's gear list.</p>
      <label className="field"><span className="field-label">Repair kit items</span>
        <textarea rows={8} value={p.repairKit || ''} placeholder={'Duct tape\nG-Flex epoxy\nMulti-tool\nSpare paracord'} onChange={(e) => set({ repairKit: e.target.value })} />
      </label>
    </div>
  );
}

function CampGearForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      <p className="ask-help">Ticked gear is marked "Have it" on a trip's gear list when you join. Switch on "Spare to lend" if you can lend one.</p>
      <div className="m3-list">
        {OWNED_GEAR.map((g) => {
          const v = p.gear?.[g.id] || { has: false };
          const upd = (x: Partial<typeof v>) => set({ gear: { ...(p.gear || {}), [g.id]: { ...v, ...x } } });
          return (
            <div key={g.id} className={'gear-row' + (v.has ? ' on' : '')}>
              <label className="check"><input type="checkbox" checked={v.has} onChange={(e) => upd({ has: e.target.checked })} /> <strong>{g.label}</strong></label>
              {v.has && (
                <div className="gear-more">
                  {g.id === 'inreach' && <Choice value={v.kind} options={SAT_KINDS} onChange={(kind) => upd({ kind })} />}
                  {g.id === 'tent' ? <MyTents p={p} set={set} ro={false} /> : <TextField label="Details" value={v.detail} onSave={(detail) => upd({ detail })} supporting={g.detailHint} />}
                  <label className="check small"><input type="checkbox" checked={!!v.spare} onChange={(e) => upd({ spare: e.target.checked })} /> Spare to lend</label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FamilyForm({ p, set }: FormProps) {
  return (
    <div className="form-stack">
      <h3 className="form-sub">Children</h3>
      <FamilyEditor kind="child" list={p.kids || []} onChange={(kids) => set({ kids })} />
      <h3 className="form-sub">Dogs</h3>
      <FamilyEditor kind="dog" list={p.dogs || []} onChange={(dogs) => set({ dogs })} />
    </div>
  );
}

function NotifyForm({ id, p, set }: FormProps) {
  const cur: NotifySettings = { email: 'off', events: 'involved', ...(p.notify || {}) };
  const save = (part: Partial<NotifySettings>) => set({ notify: { ...cur, ...part } });
  const [status, setStatus] = useState<{ verified: boolean; email?: string } | null>(null);
  const [step, setStep] = useState<'idle' | 'sending' | 'code' | 'checking'>('idle');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const key = profileKey(id);
  const refresh = () => {
    if (!isShared || (!key && !account())) return;
    callSheet({ action: 'emailStatus', profileId: id, key }).then((r) => setStatus({ verified: !!r.verified, email: r.email })).catch(() => setStatus(null));
  };
  useEffect(refresh, [id, key, p.email]);
  const send = async () => {
    setMsg(''); setStep('sending');
    (document.activeElement as HTMLElement | null)?.blur();
    try {
      const r = await callSheet({ action: 'emailCode', profileId: id, key });
      if (r.confirmed) { setStep('idle'); refresh(); setMsg('Confirmed: this is the address of the Google account you signed in with.'); }
      else { setStep('code'); setMsg(`We sent a 6-digit code to ${r.to}. It works for 15 minutes.`); }
    }
    catch (e) { setStep('idle'); setMsg(String((e as Error).message || e)); }
  };
  const confirm = async () => {
    setStep('checking'); setMsg('');
    try { await callSheet({ action: 'emailConfirm', profileId: id, key, code: code.trim() }); setStep('idle'); setCode(''); refresh(); setMsg('Email confirmed.'); }
    catch (e) { setStep('code'); setMsg(String((e as Error).message || e)); }
  };
  const verified = !!status?.verified;
  return (
    <div className="form-stack">
      <p className="privacy-note">🔔 New comments always show on the bell at the top of each trip, and as a pink "new" badge on the card they belong to. Email is extra, and only you can change it.</p>
      {!isShared && <div className="banner">Email notifications start working once the shared database is connected.</div>}
      {isShared && !key && !account() && <div className="banner">This device can't change your email settings. Open your profile on the device you made it on, or use your private "Use on another device" link here.</div>}
      <Ask label="Email me about new comments">
        <Radios options={['Off', 'Hourly summary (only when there is something new)', 'Daily summary']} value={cur.email === 'hourly' ? 'Hourly summary (only when there is something new)' : cur.email === 'daily' ? 'Daily summary' : 'Off'}
          onChange={(v) => save({ email: v.startsWith('Hourly') ? 'hourly' : v.startsWith('Daily') ? 'daily' : 'off' })} />
      </Ask>
      {cur.email !== 'off' && (
        <Ask label="Include">
          <Radios options={["Replies to me, and cards I've commented on", 'Every comment on my trips']} value={cur.events === 'all' ? 'Every comment on my trips' : "Replies to me, and cards I've commented on"}
            onChange={(v) => save({ events: v.startsWith('Every') ? 'all' : 'involved' })} />
        </Ask>
      )}
      {cur.email !== 'off' && isShared && (key || account()) && (
        <div className="subcard">
          <h3 className="form-sub">{verified ? '✓ Email confirmed' : 'Confirm your email'}</h3>
          {!p.email ? <p className="ask-help">Add your email under Contact and emergency first.</p> : verified ? (
            <p className="ask-help">Summaries go to <strong>{p.email}</strong>. Every email has a link to turn them off.</p>
          ) : (
            <>
              <p className="ask-help">So nobody can sign someone else up, we send a code to <strong>{p.email}</strong> before any summaries go out.{status?.email && status.email !== p.email ? ' Your email changed since you last confirmed it.' : ''}</p>
              {step === 'code' || step === 'checking' ? (
                <div className="row">
                  <div className="tf code-tf"><input id="notifycode" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder=" " value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /><label htmlFor="notifycode">6-digit code</label></div>
                  <button type="button" className="filled" disabled={code.length !== 6 || step === 'checking'} onClick={confirm}>{step === 'checking' ? 'Checking…' : 'Confirm'}</button>
                  <button type="button" className="text-btn" onClick={send}>Send a new code</button>
                </div>
              ) : (
                <div><button type="button" className="tonal" disabled={step === 'sending'} onClick={send}>{step === 'sending' ? 'Sending…' : 'Send me a code'}</button></div>
              )}
            </>
          )}
          {msg && <p className="ask-help" role="status">{msg}</p>}
        </div>
      )}
      <p className="ask-help">Emails come from the Split Rock Trip planner's Google account. You can also turn them off from the link at the bottom of any email.</p>
    </div>
  );
}

const n = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;

export const TOPICS: Topic[] = [
  {
    id: 'contact', title: 'Contact and emergency', icon: '👤', required: true, group: 'required',
    intro: 'How the crew reaches you, and who to call in an emergency.',
    missing: inTopic(/Full name|Email|Phone number|Home address|Emergency contact/),
    summary: (p) => [p.email, p.phone, p.emergencyName && `Emergency: ${p.emergencyName}`].filter(Boolean).join(' · ') || 'Not filled in yet',
    Form: ContactForm,
  },
  {
    id: 'paddling', title: 'Paddling', icon: '🛶', required: true, group: 'required',
    intro: 'What you paddle and how much experience you have. Used to plan boats and pair partners.',
    missing: inTopic(/What do you paddle|paddling skill|trip experience|formal training|tandem|side you paddle/i),
    summary: (p) => [skillSummary(p), p.side && `paddles ${p.side.toLowerCase()} side`].filter(Boolean).join(' · ') || 'Not filled in yet',
    Form: PaddlingForm,
  },
  {
    id: 'training', title: 'Swimming, rescue and first aid', icon: '🛟', required: true, group: 'required',
    intro: 'Your safety training, so the crew knows who can help on the water.',
    missing: (p) => missingCore(p).filter((m) => /swim|training/i.test(m) && !/formal training/i.test(m)),
    summary: (p) => { const c = trainingList(p).reduce((k, g) => k + g.items.length, 0); return c ? n(c, 'certificate') : p.swim ? 'No certificates added' : 'Not filled in yet'; },
    Form: TrainingForm,
  },
  {
    id: 'health', title: 'Health and diet', icon: '🩺', required: true, group: 'required',
    intro: 'Private. Only your trip crews see it, for first aid, meals and emergencies.',
    missing: (p) => { const others = ['contact', 'paddling', 'training'].flatMap((id) => TOPICS.find((t) => t.id === id)!.missing!(p)); return missingCore(p).filter((m) => !others.includes(m)); },
    summary: (p) => (p.medCond || p.dietIssues || p.epi ? [p.dietIssues === 'yes' ? (p.diets || []).join(', ') || 'Dietary needs' : 'No dietary needs', p.epi === 'yes' && 'EpiPen'].filter(Boolean).join(' · ') : 'Not filled in yet'),
    Form: HealthForm,
  },
  {
    id: 'gearlib', title: 'My gear library', icon: '🧰', group: 'gear',
    intro: 'Optional. The gear you own, by category, with photos if you like. On any trip, the Personal gear list card picks from it.',
    summary: (p) => (p.gearLibDrive ? 'In Google Drive' : p.gearLib?.items?.length ? n(p.gearLib.items.length, 'item') : 'Empty'),
    Form: ({ p, set }) => <GearLibrary p={p} set={set} />,
  },
  {
    id: 'mygear', title: 'My whitewater gear', icon: '🎒', group: 'gear',
    intro: 'Which whitewater gear you have. It fills in every trip\'s gear list.',
    summary: (p) => { const a = MY_GEAR.filter((g) => p.myGear?.[g.id]).length; return a ? `${a} of ${MY_GEAR.length} answered` : 'Not started'; },
    Form: ({ p, set }) => <MyGear p={p} set={set} />,
  },
  {
    id: 'fleet', title: 'My boats', icon: '🚣', group: 'gear',
    intro: 'Boats you own, so planners can seat the crew.',
    summary: (p) => (p.fleet?.length ? n(p.fleet.length, 'boat') : 'None added'),
    Form: ({ p, set }) => <MyFleet p={p} set={set} />,
  },
  {
    id: 'campgear', title: 'Camping gear I own', icon: '⛺', group: 'gear',
    intro: 'Tents, stoves and the rest. Marked "Have it" on trips you join.',
    summary: (p) => { const k = Object.values(p.gear || {}).filter((g) => g.has).length; return k ? n(k, 'item') : 'None ticked'; },
    Form: CampGearForm,
  },
  {
    id: 'repairkit', title: 'My repair kit', icon: '🔧', group: 'gear',
    intro: 'Optional. What you usually pack in a repair kit.',
    summary: (p) => { const k = kitItems(p).length; return k ? n(k, 'item') : 'Not filled in'; },
    Form: RepairKitForm,
  },
  {
    id: 'vehicles', title: 'Vehicles and trailers', icon: '🚗', group: 'gear',
    intro: 'For planning rides and boat transport.',
    summary: (p) => `${n((p.vehicles || []).length, 'vehicle')}, ${n((p.trailers || []).length, 'trailer')}`,
    Form: ({ p, set }) => <MyVehicles p={p} set={set} />,
  },
  {
    id: 'lending', title: 'Lending', icon: '🤝', group: 'gear',
    intro: 'Boats and gear you\'re happy to lend to paddling partners.',
    summary: (p) => (p.lendBoats?.length || p.lendGear ? 'Set' : 'Nothing offered'),
    Form: ({ p, set }) => <Lending p={p} set={set} />,
  },
  {
    id: 'family', title: 'Children and dogs', icon: '🐕', group: 'trips',
    intro: 'Who you bring along. You can pick them when you plan a trip.',
    summary: (p) => ((p.kids || []).length + (p.dogs || []).length ? [n((p.kids || []).length, 'child', 'children'), n((p.dogs || []).length, 'dog')].join(', ') : 'None added'),
    Form: FamilyForm,
  },
  {
    id: 'interests', title: 'Tripping interests', icon: '🏕', group: 'trips',
    intro: 'What you enjoy doing on a trip. Tick any that fit.',
    summary: (p) => (p.interests || []).join(', ') || 'None picked',
    Form: InterestsForm,
  },
  {
    id: 'prefs', title: 'Trip preferences', icon: '⭐', group: 'trips',
    intro: 'How you like to travel. Helps match you with the right trips.',
    summary: (p) => `${Object.keys(p.prefs || {}).length} of ${TRIP_PREFS.length} answered`,
    Form: PrefsForm,
  },
  {
    id: 'survey', title: 'Paddler survey', icon: '🧭', group: 'trips',
    intro: 'About 5 minutes. Tailors trip suggestions to how you like to paddle.',
    summary: (p) => (surveyProgress(p.survey) === SURVEY_QS.length ? 'Complete' : `${surveyProgress(p.survey)} of ${SURVEY_QS.length} answered`),
    Form: ({ p, set }) => <PaddlerSurvey p={p} set={set} ro={false} />,
  },
  {
    id: 'notify', title: 'Notifications', icon: '🔔', group: 'people',
    intro: 'Email summaries of new comments on your trips. Only you can change these.',
    summary: (p) => (!p.notify || p.notify.email === 'off' ? 'Email off · bell and badges in the app' : `${p.notify.email === 'hourly' ? 'Hourly' : 'Daily'} email · ${p.notify.events === 'all' ? 'every comment' : 'replies and my threads'}`),
    Form: NotifyForm,
  },
  {
    id: 'connections', title: 'Connections', icon: '👥', group: 'people',
    intro: 'Paddling partners and friends. Only they and your trip crews see your contact details.',
    summary: (p) => n((p.connections || []).length, 'connection'),
    Form: ({ p, set }) => <Connections p={p} set={set} />,
  },
  {
    id: 'history', title: 'Trip history', icon: '📍', group: 'people',
    intro: 'Trips you join in the app are added on their own. Add older ones here.',
    summary: (p) => n((p.trips || []).length, 'trip'),
    Form: ({ id, p, set }) => <TripHistory id={id} p={p} editable set={set} />,
  },
];

export const REQUIRED = TOPICS.filter((t) => t.required);
export const GROUP_LABELS: Record<Topic['group'], string> = {
  required: 'Needed to join a trip',
  gear: 'Boats and gear',
  trips: 'On trips',
  people: 'Other',
};
