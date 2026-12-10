import { Fragment, useState } from 'react';
import { Choice, Field, Q, YesNo, emailError, phoneError } from './itin';
import {
  CANOE_COURSES, CRAFTS, DIETS, DIET_ALLERGY, DIET_RELIGIOUS, EXPERT, FIRST_AID_CERTS, NO_EXPERIENCE, RESCUE_CERTS, SIDE_OPTIONS, SKILL_OPTIONS,
  SWIM_CERTS, TANDEM_EXP, TRIP_OPTIONS, hasBackcountry, shortSkill, type Craft,
} from '../data/profileQuestions';
import { isExpired, missingCore, skillFor, trainingList, type CertEntry, type Profile } from '../lib/profile';
import { PhotoPicker } from './Avatar';
import { Section } from './ui';
import { MyFleet } from './Fleet';
import { FamilyEditor } from './Family';
import { GEAR_HANDBOOK_URL, MY_GEAR } from '../data/myGear';

type Set = (part: Partial<Profile>) => void;

/** The mandatory profile: Your Details, Paddling, Safety, Medical. Then My Fleet or Skip for now. */
type CoreSection = 'details' | 'paddling' | 'side' | 'safety' | 'medical';
const CORE_SECTIONS: CoreSection[] = ['details', 'paddling', 'side', 'safety', 'medical'];
/** Which section a missing required item belongs to (labels come from missingCore). */
function coreSectionOf(label: string): CoreSection {
  if (/Full name|Email|Phone number|Home address|Emergency contact/.test(label)) return 'details';
  if (/side you paddle/.test(label)) return 'side';
  if (/What do you paddle|paddling skill|trip experience|formal training|tandem/i.test(label)) return 'paddling';
  if (/swim|training/i.test(label)) return 'safety';
  return 'medical';
}

export function CoreProfileForm({ p, set }: { p: Profile; set: Set }) {
  const missing = missingCore(p);
  const crafts = p.crafts || [];
  const toggle = <T,>(list: T[] | undefined, v: T) => ((list || []).includes(v) ? (list || []).filter((x) => x !== v) : [...(list || []), v]);
  const craftLabel = (c: Craft) => c.toLowerCase();
  const left = (k: CoreSection) => missing.filter((m) => coreSectionOf(m) === k).length;
  const status = (k: CoreSection) => (left(k) ? <span className="tag warn">{left(k)} to answer</span> : <span className="tag ok">✓ Done</span>);
  // Open the first section that still needs answers (decided once, so sections don't jump while you type).
  const [firstOpen] = useState(() => CORE_SECTIONS.find((k) => missing.some((m) => coreSectionOf(m) === k)) || '');
  const total = 24;
  const pct = Math.max(4, Math.round(100 * (1 - Math.min(missing.length, total) / total)));

  return (
    <>
      <section className={'card progress ' + (missing.length ? 'todo' : 'done')}>
        {missing.length ? (
          <>
            <div className="row spread nowrap"><h2 className="progress-title">Required for trips</h2><strong className="progress-count">{missing.length} left</strong></div>
            <div className="progressbar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + '%' }} /></div>
            <p className="small muted">These answers are needed before you join a trip. Everything saves as you go.</p>
          </>
        ) : (
          <strong>✓ Required profile complete. You can join trips.</strong>
        )}
      </section>

      <Section collapsible title="Your details" icon="👤" summary={status('details')} defaultOpen={firstOpen === 'details'}>
        <Q label="Profile photo" hint="Optional. Shown next to your name on trips, the crew list and boat seats."><PhotoPicker name={p.name} photo={p.photo} onChange={(photo) => set({ photo })} /></Q>
        <Q label="Full name"><Field value={p.name} placeholder="First and last name" onSave={(name) => set({ name: name.trim() })} /></Q>
        <Q label="Email address and phone number" hint="Only shared with people on your trips or people you connect with in the app.">
          <div className="row wrap">
            <Field type="email" validate={emailError} value={p.email} placeholder="Email" onSave={(email) => set({ email: email.trim() })} />
            <Field type="tel" validate={phoneError} value={p.phone} placeholder="Phone" onSave={(phone) => set({ phone: phone.trim() })} />
          </div>
        </Q>
        <Q label="Home address" hint="Only visible to your paddling partners and the people on your trips. Used to plan rides to the river.">
          <Field value={p.address ?? p.town} placeholder="Street, town, province" onSave={(address) => set({ address: address.trim() })} />
        </Q>
        <Q label="Emergency contact" hint="Who to call if something happens to you on a trip. Shared only with the people on your trips.">
          <div className="row wrap">
            <Field value={p.emergencyName ?? (p.emergency && !p.emergencyPhone ? p.emergency : '')} placeholder="Name" onSave={(emergencyName) => set({ emergencyName: emergencyName.trim(), emergency: undefined })} />
            <Field value={p.emergencyRelation} placeholder="Relationship (e.g. partner)" onSave={(emergencyRelation) => set({ emergencyRelation: emergencyRelation.trim() })} />
            <Field type="tel" validate={phoneError} value={p.emergencyPhone} placeholder="Phone (required)" onSave={(emergencyPhone) => set({ emergencyPhone: emergencyPhone.trim() })} />
            <Field type="email" validate={emailError} value={p.emergencyEmail} placeholder="Email (optional)" onSave={(emergencyEmail) => set({ emergencyEmail: emergencyEmail.trim() })} />
          </div>
        </Q>
      </Section>

      <Section collapsible title="Paddling experience" icon="🛶" summary={status('paddling')} defaultOpen={firstOpen === 'paddling'}>
        <Q label="What do you paddle?" hint="Choose all that apply.">
          <div className="chips">
            {CRAFTS.map((c) => <button key={c} className={'chip' + (crafts.includes(c) ? ' on' : '')} onClick={() => set({ crafts: toggle(crafts, c) })}>{c}</button>)}
          </div>
          {CRAFTS.filter((c) => !crafts.includes(c)).length > 0 && crafts.length > 0 && (
            <p className="muted small">Not chosen, so listed as "No experience": {CRAFTS.filter((c) => !crafts.includes(c)).join(', ')}.</p>
          )}
        </Q>

        {crafts.map((c) => (
          <div key={c} className="indent craftblock">
            <h3>{c}</h3>
            <Q label={`Describe your ${craftLabel(c)} paddling skill.`}>
              <Radios options={SKILL_OPTIONS} value={p.craftSkill?.[c]} onChange={(v) => set({ craftSkill: { ...(p.craftSkill || {}), [c]: v } })} />
            </Q>
            <Q label="Describe your trip experience.">
              <Radios options={TRIP_OPTIONS} value={p.tripExp?.[c]} onChange={(v) => set({ tripExp: { ...(p.tripExp || {}), [c]: v } })} />
            </Q>
            {c === 'Canoe' && hasBackcountry(p.tripExp?.Canoe) && (
              <Q label="Identify your trip experience in a tandem canoe" hint="Choose all that apply.">
                <div className="chips">{TANDEM_EXP.map((t) => <button key={t} className={'chip' + (p.tandemExp?.includes(t) ? ' on' : '')} onClick={() => set({ tandemExp: toggle(p.tandemExp, t) })}>{t}</button>)}</div>
              </Q>
            )}
          </div>
        ))}

        {crafts.some((c) => p.craftSkill?.[c] === EXPERT) && (
          <Q label="Describe your formal training" hint="Required for Expert. List courses, certifications, guiding or professional experience, with dates. Proof may be asked for.">
            <Field value={p.expertTraining} placeholder="e.g. ORCKA Moving Water Instructor (2019), guided on the Dumoine 2021-2024" onSave={(expertTraining) => set({ expertTraining })} />
          </Q>
        )}

      </Section>

      <Section collapsible title="Paddling side" icon="↔️" summary={status('side')} defaultOpen={firstOpen === 'side'}>
        <Q label="Which side do you predominantly paddle on?" hint={crafts.includes('Canoe') || crafts.includes('Solo Canoe') ? 'Used to pair paddlers in tandem canoes.' : 'Required if you paddle a canoe. Used to pair paddlers in tandem canoes.'}>
          <Choice value={p.side ? `${p.side} side` : ''} options={SIDE_OPTIONS} onChange={(v) => set({ side: v ? v.replace(' side', '') : '' })} />
        </Q>
      </Section>

      <Section collapsible title="Swimming, rescue and first aid" icon="🛟" summary={status('safety')} defaultOpen={firstOpen === 'safety'}>
        <p className="muted small">Your real training. For each one, give the expiry date (past dates are fine). Expired training still shows, marked "Expired".</p>
        <Q label="Do you know how to swim?"><YesNo value={p.swim} onChange={(swim) => set({ swim })} /></Q>
        {p.swim === 'yes' && (
          <div className="indent">
            <Q label="Do you have any formal training?"><YesNo value={p.swimTraining} onChange={(swimTraining) => set({ swimTraining })} /></Q>
            {p.swimTraining === 'yes' && <CertPicker groups={[{ group: '', items: SWIM_CERTS }]} value={p.swimCerts} onChange={(swimCerts) => set({ swimCerts })} />}
          </div>
        )}
        <Q label="Do you have any formal canoe or trip training?"><YesNo value={p.canoeTraining} onChange={(canoeTraining) => set({ canoeTraining })} /></Q>
        {p.canoeTraining === 'yes' && <div className="indent"><CertPicker groups={CANOE_COURSES} value={p.canoeCerts} onChange={(canoeCerts) => set({ canoeCerts })} searchable /></div>}
        <Q label="Do you have any rescue training?"><YesNo value={p.rescueTraining} onChange={(rescueTraining) => set({ rescueTraining })} /></Q>
        {p.rescueTraining === 'yes' && <div className="indent"><CertPicker groups={[{ group: '', items: RESCUE_CERTS }]} value={p.rescueCerts} onChange={(rescueCerts) => set({ rescueCerts })} /></div>}
        <Q label="Do you have any first-aid training?"><YesNo value={p.firstAidTraining} onChange={(firstAidTraining) => set({ firstAidTraining })} /></Q>
        {p.firstAidTraining === 'yes' && <div className="indent"><CertPicker groups={[{ group: '', items: FIRST_AID_CERTS }]} value={p.firstAidCerts} onChange={(firstAidCerts) => set({ firstAidCerts })} /></div>}
      </Section>

      <Section collapsible className="medical" title="Health and diet" icon="🔒" summary={status('medical')} defaultOpen={firstOpen === 'medical'}>
        <p className="muted small">🔒 Not shown on your profile. Shared only with the people on your trips, where it matters for planning (first aid, meals, emergency info).</p>
        <Q label="Do you have any medical conditions that your fellow paddlers should be aware of?"><YesNo value={p.medCond} onChange={(medCond) => set({ medCond })} /></Q>
        {p.medCond === 'yes' && <div className="indent"><Field value={p.medCondText} placeholder="What should the group know? e.g. asthma, uses an inhaler (in my PFD pocket)" onSave={(medCondText) => set({ medCondText })} /></div>}
        <Q label="Do you take any daily medications that you want reminders of?" hint="On a trip, the app will ask you each day: “Take your meds yet?”"><YesNo value={p.meds} onChange={(meds) => set({ meds })} /></Q>
        {p.meds === 'yes' && (
          <div className="indent">
            <Q label="Do you want to have your fellow paddlers remind you to take your medications?"><YesNo value={p.medsPeer} onChange={(medsPeer) => set({ medsPeer })} /></Q>
          </div>
        )}
        <Q label="Do you have any allergies that require an epi-pen?" hint="If yes, an Epi-Pen is added to the first aid gear and the emergency information on every trip you join."><YesNo value={p.epi} onChange={(epi) => set({ epi })} /></Q>
        {p.epi === 'yes' && <div className="indent"><Field value={p.epiAllergy} placeholder="The allergy, e.g. bee stings, peanuts" onSave={(epiAllergy) => set({ epiAllergy })} /></div>}
        <Q label="Do you have any dietary issues?"><YesNo value={p.dietIssues} onChange={(dietIssues) => set({ dietIssues })} /></Q>
        {p.dietIssues === 'yes' && (
          <div className="indent">
            <div className="checklist">
              {DIETS.map((d) => <label key={d} className="check"><input type="checkbox" checked={!!p.diets?.includes(d)} onChange={() => set({ diets: toggle(p.diets, d) })} /> {d}</label>)}
            </div>
            {p.diets?.includes(DIET_ALLERGY) && <Q label="Food allergy or sensitivity details"><Field value={p.dietAllergy} placeholder="e.g. tree nuts (anaphylactic), lactose" onSave={(dietAllergy) => set({ dietAllergy })} /></Q>}
            {p.diets?.includes(DIET_RELIGIOUS) && <Q label="Religious restriction details"><Field value={p.dietReligious} placeholder="e.g. halal, kosher, no pork" onSave={(dietReligious) => set({ dietReligious })} /></Q>}
          </div>
        )}
        <Q label="Sleeping" hint="Optional. Helps the crew plan tents.">
          <label className="check"><input type="checkbox" checked={!!p.ownTent} onChange={(e) => set({ ownTent: e.target.checked })} /> I need my own tent</label>
          {p.ownTent && <p className="muted small">On every trip you join, you get your own tent on the Tent Arrangements tab.</p>}
        </Q>
      </Section>

      <NextStep p={p} set={set} done={!missing.length} />
      <MyGear p={p} set={set} />
      <Section collapsible title="Children and dogs" icon="🐕" summary={<span className="muted">Optional · {(p.kids || []).length + (p.dogs || []).length || 'none'} added</span>} lead="Children (under 18) and dogs you bring on trips. When you plan a trip you can pick them, and they're added to the trip plan with what they still need.">
        <h3>Children</h3>
        <FamilyEditor kind="child" list={p.kids || []} onChange={(kids) => set({ kids })} />
        <h3>Dogs</h3>
        <FamilyEditor kind="dog" list={p.dogs || []} onChange={(dogs) => set({ dogs })} />
      </Section>
    </>
  );
}

function Radios({ options, value, onChange }: { options: string[]; value?: string; onChange: (v: string) => void }) {
  return (
    <div className="radios">
      {options.map((o) => (
        <label key={o} className={'radio' + (value === o ? ' on' : '')}>
          <input type="radio" checked={value === o} onChange={() => onChange(o)} /> <span>{o}</span>
        </label>
      ))}
    </div>
  );
}

/** Pick training (all that apply), then an expiry date (or "doesn't expire") for each. */
function CertPicker({ groups, value = {}, onChange, searchable }: { groups: { group: string; items: string[] }[]; value?: Record<string, CertEntry>; onChange: (v: Record<string, CertEntry>) => void; searchable?: boolean }) {
  const [q, setQ] = useState('');
  const toggle = (n: string) => {
    const next = { ...value };
    if (next[n]) delete next[n];
    else next[n] = {};
    onChange(next);
  };
  const upd = (n: string, e: Partial<CertEntry>) => onChange({ ...value, [n]: { ...value[n], ...e } });
  const chosen = Object.keys(value);
  const ql = q.trim().toLowerCase();
  return (
    <div className="certpick">
      {searchable && <input className="search" placeholder="Search courses, e.g. moving water 2, tripping, instructor" value={q} onChange={(e) => setQ(e.target.value)} />}
      {groups.map((g) => {
        const items = ql ? g.items.filter((i) => i.toLowerCase().includes(ql) || g.group.toLowerCase().includes(ql)) : g.items;
        if (!items.length) return null;
        const n = g.items.filter((i) => value[i]).length;
        const chips = <div className="chips">{items.map((i) => <button key={i} className={'chip' + (value[i] ? ' on' : '')} onClick={() => toggle(i)}>{i}</button>)}</div>;
        return g.group ? (
          <details key={g.group} open={!!ql}>
            <summary>{g.group}{n ? <span className="tag ok">{n}</span> : null}</summary>
            {chips}
          </details>
        ) : <div key="all">{chips}</div>;
      })}
      {chosen.length > 0 && (
        <div className="expiries">
          <div className="small"><strong>When does the certification expire?</strong></div>
          {chosen.map((n) => (
            <div key={n} className="row wrap expiry">
              <span className="small">{n}</span>
              <input type="date" disabled={value[n].noExpiry} value={value[n].expires || ''} onChange={(e) => upd(n, { expires: e.target.value })} />
              <label className="check small"><input type="checkbox" checked={!!value[n].noExpiry} onChange={(e) => upd(n, { noExpiry: e.target.checked, expires: e.target.checked ? undefined : value[n].expires })} /> Doesn't expire</label>
              {isExpired(value[n]) && <span className="tag warn">Expired {value[n].expires!.slice(0, 4)}</span>}
              {!value[n].expires && !value[n].noExpiry && <span className="tag warn">needs a date</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** After the required part: go on to My Fleet, or skip (and get reminded until it's started). */
function NextStep({ p, set, done }: { p: Profile; set: Set; done: boolean }) {
  const [open, setOpen] = useState(p.fleetStep === 'started' || !!p.fleet?.length);
  return (
    <>
      {!open && (
        <section className="card nextstep">
          <h3>{done ? 'Required part done!' : 'Next'}</h3>
          <p className="small muted">The rest of the profile is optional, but it helps with planning boats and gear.</p>
          <div className="row wrap">
            <button className="primary" onClick={() => { setOpen(true); set({ fleetStep: 'started' }); }}>Proceed to next step: My Fleet</button>
            {p.fleetStep !== 'skipped' && <button onClick={() => set({ fleetStep: 'skipped' })}>Skip for Now</button>}
            {p.fleetStep === 'skipped' && <span className="muted small">Skipped. We'll remind you until you start My Fleet.</span>}
          </div>
        </section>
      )}
      {open && <MyFleet p={p} set={set} />}
    </>
  );
}

/** My Gear: Yes/No for each piece of whitewater gear. Answers fill in the gear list on every trip you join. */
export function MyGear({ p, set }: { p: Profile; set: Set }) {
  const answered = MY_GEAR.filter((g) => p.myGear?.[g.id]).length;
  const setGear = (id: string, v: '' | 'yes' | 'no') => set({ myGear: { ...(p.myGear || {}), [id]: v } });
  return (
    <Section collapsible className="mygear" icon="🎒" title="My whitewater gear" summary={answered === MY_GEAR.length ? <span className="tag ok">✓ All answered</span> : <span className="muted">{answered} of {MY_GEAR.length} answered</span>}>
      <p className="small">
        Please identify the gear you have and can use on your trip. If you are unsure about whether your gear is up for whitewater canoeing or tripping, you can find a full description and explanation of all the gear at:{' '}
        <a href={GEAR_HANDBOOK_URL} target="_blank" rel="noreferrer">Whitewater Canoeing Gear</a>
      </p>
      <p className="muted small">Your answers fill in the gear list on each trip you join, so the group knows what you have and what you need to borrow.</p>
      <ul className="gearqs">
        {MY_GEAR.map((g) => (
          <li key={g.id}>
            <div className="gearq">
              <span>{g.label}</span>
              <YesNo value={p.myGear?.[g.id]} onChange={(v) => setGear(g.id, v)} />
            </div>
            {g.id === 'pinkit' && p.myGear?.pinkit === 'yes' && (
              <div className="gearq indent">
                <span>Pin kit carried on your person at all times?</span>
                <YesNo value={p.pinKitOnPerson} onChange={(pinKitOnPerson) => set({ pinKitOnPerson })} />
              </div>
            )}
            {g.id === 'pfd' && p.myGear?.pfd === 'yes' && (
              <div className="gearq indent">
                <span>Is it a rescue PFD?</span>
                <YesNo value={p.rescuePfd} onChange={(rescuePfd) => set({ rescuePfd })} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** What other people see on your profile. Medical details are never shown here. */
export function CoreProfileSummary({ p }: { p: Profile }) {
  const training = trainingList(p).filter((g) => g.items.length);
  return (
    <section className="card">
      <h3>Paddling</h3>
      <dl className="kv">
        {CRAFTS.map((c) => <Fragment key={c}><dt>{c}</dt><dd>{shortSkill(skillFor(p, c))}{p.crafts?.includes(c) && p.tripExp?.[c] ? <div className="muted small">{p.tripExp[c]}</div> : null}</dd></Fragment>)}
        {p.tandemExp?.length ? <><dt>Tandem</dt><dd>{p.tandemExp.join(', ')}</dd></> : null}
        {p.side ? <><dt>Paddles</dt><dd>{p.side} side</dd></> : null}
        {p.expertTraining ? <><dt>Formal training</dt><dd>{p.expertTraining}</dd></> : null}
      </dl>
      <h3>Training</h3>
      {training.length ? training.map((g) => (
        <div key={g.group} className="small"><strong>{g.group}:</strong> <span className="chips inline">{g.items.map((i) => <span key={i.label} className={'chip cert' + (i.expired ? ' expired' : '')}>{i.label}</span>)}</span></div>
      )) : <p className="muted small">No formal training listed.</p>}
      {p.swim === 'no' && <p className="warn small">Does not swim.</p>}
      {MY_GEAR.some((g) => p.myGear?.[g.id]) && (
        <>
          <h3>Gear</h3>
          <p className="small">
            {MY_GEAR.filter((g) => p.myGear?.[g.id] === 'yes').map((g) => (g.id === 'pfd' && p.rescuePfd === 'yes' ? 'Rescue PFD' : g.label.replace(/ \(.*\)/, ''))).join(', ') || 'None of the whitewater gear yet'}
            {MY_GEAR.some((g) => p.myGear?.[g.id] === 'no') && <span className="muted"> · Needs: {MY_GEAR.filter((g) => p.myGear?.[g.id] === 'no').map((g) => g.label.replace(/ \(.*\)/, '')).join(', ')}</span>}
          </p>
        </>
      )}
    </section>
  );
}

export { NO_EXPERIENCE };
