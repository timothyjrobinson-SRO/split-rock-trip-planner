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

export function Radios({ options, value, onChange }: { options: string[]; value?: string; onChange: (v: string) => void }) {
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
export function CertPicker({ groups, value = {}, onChange, searchable }: { groups: { group: string; items: string[] }[]; value?: Record<string, CertEntry>; onChange: (v: Record<string, CertEntry>) => void; searchable?: boolean }) {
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

/** My Gear: Yes/No for each piece of whitewater gear. Answers fill in the gear list on every trip you join. */
export function MyGear({ p, set }: { p: Profile; set: Set }) {
  const setGear = (id: string, v: '' | 'yes' | 'no') => set({ myGear: { ...(p.myGear || {}), [id]: v } });
  return (
    <div className="mygear">
      <p className="small muted">
        Your answers fill in the gear list on each trip you join. Not sure your gear is up to whitewater? See{' '}
        <a href={GEAR_HANDBOOK_URL} target="_blank" rel="noreferrer">Whitewater canoeing gear</a>.
      </p>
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
    </div>
  );
}

/** What other people see on your profile. Medical details are never shown here. */
export function CoreProfileSummary({ p, bare }: { p: Profile; bare?: boolean }) {
  const training = trainingList(p).filter((g) => g.items.length);
  if (bare) return (
    <dl className="ps-dl">
      {CRAFTS.map((c) => <Fragment key={c}><dt>{c}</dt><dd>{shortSkill(skillFor(p, c))}{p.crafts?.includes(c) && p.tripExp?.[c] ? <div className="muted small">{p.tripExp[c]}</div> : null}</dd></Fragment>)}
      {p.tandemExp?.length ? <><dt>Tandem</dt><dd>{p.tandemExp.join(', ')}</dd></> : null}
      {p.side ? <><dt>Paddles</dt><dd>{p.side} side</dd></> : null}
      {p.swim === 'no' && <><dt>Swimming</dt><dd className="warn">Does not swim</dd></>}
    </dl>
  );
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
