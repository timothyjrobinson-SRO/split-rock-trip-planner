import { LeaderTools } from '../components/LeaderTools';
import { PersonButton } from '../components/PersonCard';
import { Avatar } from '../components/Avatar';
import { Fragment, useState } from 'react';
import { ROLES } from '../data/profile';
import { Editable } from '../components/ui';
import { useTrip } from '../lib/store';
import { decodeProfile, holds, importProfileIntoTrip, myProfileId, positionPrefs, profileStore, skillSummary, trainingList, isExpired, type CertEntry, type Profile } from '../lib/profile';
import { FIRST_AID_CERTS, RESCUE_CERTS, SWIM_CERTS } from '../data/profileQuestions';
import { useTripCtx, type Person } from '../lib/trip';
import { go } from '../lib/useHash';
import { addPaddler, removePaddler, startProfileFor, syncHeadcount } from '../lib/crew';
import { inviteMailto, type Invite } from '../lib/newTrip';
import { calendarRange, tripCalendar } from '../lib/calendar';
import { StageChecklist } from '../components/Tasks';
import { Comments } from '../components/Comments';

/**
 * Group Details (v0.16): emergency contacts and the medical information shared with the crew, in
 * one table that stays closed until opened. Emergency contact phone is required on the profile.
 */
function GroupDetails({ list, profOf }: { list: P[]; profOf: (p: P) => Profile | undefined }) {
  return (
    <details className="card groupdetails">
      <summary><strong>Group Details</strong> <span className="muted small">emergency contacts and shared medical information</span></summary>
      <div className="tblwrap">
        <table className="tbl">
          <thead><tr><th>Paddler</th><th>Emergency contact</th><th>Phone</th><th>Email</th><th>Medical</th><th>Epi-pen</th><th>Diet</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const x = profOf(p);
              const e = p as P & { emergencyName?: string; emergencyRelation?: string; emergencyPhone?: string; emergencyEmail?: string };
              const name = x?.emergencyName || e.emergencyName;
              const rel = x?.emergencyRelation || e.emergencyRelation;
              const phone = x?.emergencyPhone || e.emergencyPhone;
              const email = x?.emergencyEmail || e.emergencyEmail;
              return (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td>{name ? `${name}${rel ? ` (${rel})` : ''}` : p.emergency || <span className="warn">missing</span>}</td>
                  <td>{phone ? <a href={`tel:${phone}`}>{phone}</a> : <span className="warn">required</span>}</td>
                  <td>{email ? <a href={`mailto:${email}`}>{email}</a> : <span className="muted">—</span>}</td>
                  <td>{p.medical || <span className="muted">—</span>}{p.medsPeer ? <div className="small">Medication reminders from the group</div> : null}</td>
                  <td>{p.epi || <span className="muted">—</span>}</td>
                  <td>{p.diet || <span className="muted">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Shared only with this trip's crew. Paddlers update their own details on their profile.</p>
      <StageChecklist stage="pre" compact />
    </details>
  );
}

type P = Person & { email?: string; invited?: boolean; placeholder?: boolean; emergency?: string; diet?: string; committed?: boolean; skills?: string; profileId?: string; medical?: string; epi?: string; medsReminder?: boolean; medsPeer?: boolean };

export default function Roster() {
  const { store, people, me, setMe, tripId, meta, river } = useTripCtx();
  const ps = useTrip(profileStore());
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const list = people as P[];
  const profOf = (p: P) => (p.profileId ? ps.get<Profile>('profile', p.profileId) : undefined);
  const trip = { id: tripId, name: meta.name, river: river.name, dates: meta.startDate };
  const add = () => {
    if (!name.trim()) return;
    const id = addPaddler(store, { name });
    if (!me) setMe(id);
    setName('');
  };
  const addProfile = () => {
    const d = decodeProfile(code);
    if (!d) return alert('Paste a profile link or profile code (it starts with SRP1.).');
    const cur = ps.get<Profile>('profile', d.id);
    if (!cur || (d.p.updated || '') > (cur.updated || '')) ps.put('profile', d.id, d.p);
    importProfileIntoTrip(store, d.id, d.p, trip);
    syncHeadcount(store);
    setCode('');
  };
  const myConns = (() => { const mp = myProfileId() ? ps.get<Profile>('profile', myProfileId()) : undefined; return (mp?.connections || []).map((id) => ({ id, p: ps.get<Profile>('profile', id) })).filter((c) => c.p && !list.some((x) => x.profileId === c.id)) as { id: string; p: Profile }[]; })();
  const addConnection = (cid: string) => {
    const cp = ps.get<Profile>('profile', cid);
    if (!cp) return;
    const pid = importProfileIntoTrip(store, cid, cp, trip, { invited: true });
    store.put('invite', pid, { personId: pid, name: cp.name, email: cp.email, profileId: cid, status: 'pending', created: new Date().toISOString() });
    syncHeadcount(store);
  };
  const profiles = list.map(profOf).filter(Boolean) as Profile[];
  const certHolders = (re: RegExp) => list.filter((p) => holds(profOf(p), re)).map(withCerts);
  /** Name followed by their top certifications, e.g. "Sam (Swiftwater Rescue Technician, Wilderness & Remote First Aid)". */
  const withCerts = (p: P) => { const t = topCerts(profOf(p)); return t.length ? `${p.name} (${t.join(', ')})` : p.name; };
  const names = (ps: P[]) => ps.map(withCerts).join(', ');

  return (
    <div className="stack">
      <LeaderTools />
      <PaddlerTable list={list} profOf={profOf} />
      <InvitesCard />
      <GroupDetails list={list} profOf={profOf} />
      <details className="card addpaddlers">
        <summary><strong>Add or invite paddlers</strong></summary>
        <p className="muted small">Add or remove people any time: boats, tents, travel plans, the gear list, the menu headcount and costs all follow this list.</p>
        {myConns.length > 0 && (
          <>
            <h4>Add one of your connections</h4>
            <select value="" aria-label="Add a connection" onChange={(e) => e.target.value && addConnection(e.target.value)}>
              <option value="">Pick a connection…</option>
              {myConns.map((c) => <option key={c.id} value={c.id}>{c.p.name}</option>)}
            </select>
          </>
        )}
        <h4>Add from a profile</h4>
        <div className="row">
          <input placeholder="Paste a profile link or code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="primary" onClick={addProfile} disabled={!code.trim()}>Add</button>
        </div>
        <p className="muted small">Brings in their contact info, skills, certifications and gear (ticked on the gear list), and adds this trip to their trip history. {myProfileId() ? <button className="linkish" onClick={() => go('profile')}>Edit my profile</button> : <button className="linkish" onClick={() => go('profile')}>Create my profile</button>}</p>
        <h4>Or add someone by name (trip leader)</h4>
        <p className="muted small">They're added without a profile for now. When they make one, the trip fills in their details and keeps their place.</p>
        <div className="row">
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button onClick={add}>Add</button>
        </div>
      </details>

      {profiles.length > 0 && (
        <section className="card">
          <h3>Crew safety and skills</h3>
          <dl className="facts">
            <dt>Rescue trained</dt><dd>{certHolders(/Rescue|Swiftwater|First Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>Wilderness first aid</dt><dd>{certHolders(/Wilderness|First Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>First aid / CPR</dt><dd>{certHolders(/First Aid|CPR|Life Support|Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>Lifesaving</dt><dd>{certHolders(/Bronze|Lifeguard|Lifesaving/).join(', ') || '\u2014'}</dd>
            <dt>Can't swim</dt><dd>{names(list.filter((p) => profOf(p)?.swim === 'no')) || '\u2014'}</dd>
            <dt>Stern experience</dt><dd>{list.filter((p) => { const x = profOf(p); return x && (x.tandemExp?.some((t) => /Stern|stern/.test(t)) || positionPrefs(x).stern === 'Prefer'); }).map(withCerts).join(', ') || '\u2014'}</dd>
            <dt>Bow experience</dt><dd>{list.filter((p) => { const x = profOf(p); return x && (x.tandemExp?.some((t) => /Bow/.test(t)) || positionPrefs(x).bow === 'Prefer'); }).map(withCerts).join(', ') || '\u2014'}</dd>
            {ROLES.map((r) => (
              <Fragment key={r.id}><dt>{r.icon} {r.label}</dt><dd>{list.filter((p) => profOf(p)?.roles?.includes(r.id)).map(withCerts).join(', ') || '\u2014'}</dd></Fragment>
            ))}
          </dl>
          <p className="muted small">From the profiles of {profiles.length} of {list.length} people. People added by name only don't show here.</p>
        </section>
      )}

      <details className="paddlerdetails">
        <summary className="card"><strong>Paddler details</strong> <span className="muted small">phone, emergency contact, travel days, diet</span></summary>
      {list.map((p) => {
        const prof = profOf(p);
        return (
          <section className="card" key={p.id}>
            <div className="row spread">
              <div className="row"><PersonButton person={p as P & { photo?: string }} size={40}><span className="sr-only">Contact</span></PersonButton><h3><Editable value={p.name} onSave={(v) => store.patch('person', p.id, { name: v })} /></h3></div>
              <span className="row">
                {p.invited && <span className="tag warn">Invited, not joined yet</span>}
                {p.placeholder && <span className="tag">Open place</span>}
                {p.id === me ? <span className="tag ok">You</span> : <button className="small" onClick={() => setMe(p.id)}>This is me</button>}
                <RemoveButton name={p.name} onRemove={() => { if (p.id === me) setMe(''); removePaddler(store, p.id); }} />
              </span>
            </div>
            {prof ? (
              <div className="profsum">
                <div>
                  <strong>{skillSummary(prof) || 'Skill level not set'}</strong>
                  {prof.side && <span className="muted"> {'\u00B7'} paddles {prof.side.toLowerCase()} side</span>}
                  {prof.tandemExp?.length ? <span className="muted"> {'\u00B7'} tandem: {prof.tandemExp.join(', ').toLowerCase()}</span> : null}
                  {!prof.coreDone && <span className="tag warn">profile incomplete</span>}
                </div>
                <div className="chips">
                  {trainingList(prof).flatMap((g) => g.items).map((i) => <span key={i.label} className={'chip cert' + (i.expired ? ' expired' : '')}>{i.label}</span>)}
                  {(prof.roles || []).map((r) => { const R = ROLES.find((x) => x.id === r); return R ? <span key={r} className="chip on">{R.icon} {R.label}</span> : null; })}
                </div>
                {(p.medical || p.epi || p.medsReminder) && (
                  <div className="medalert small">🔒 Trip-only medical: {[p.medical, p.epi && `Epi-pen: ${p.epi}`, p.medsReminder && `daily medication${p.medsPeer ? ' (crew reminds)' : ''}`].filter(Boolean).join(' · ')}</div>
                )}
                <div className="row">
                  <button className="linkish small" onClick={() => go(`profile/${p.profileId}`)}>View full profile</button>
                  <button className="ghost small" onClick={() => importProfileIntoTrip(store, p.profileId!, prof, trip)}>Refresh from profile</button>
                </div>
              </div>
            ) : (
              <div className="noprof">
                <p className="small"><span className="tag">No profile</span> Added by the trip planner. Once {p.name.split(' ')[0]} makes a profile, the trip fills in their details (skills, boats, gear, medical needs) and keeps their place in the boats, tents and menu.</p>
                <div className="row wrap">
                  <button className="small primary" onClick={() => { setMe(p.id); startProfileFor(tripId, p); go('profile'); }}>I'm {p.name.split(' ')[0]}: create my profile</button>
                  {p.email ? <a className="button small" href={inviteMailto({ id: tripId, name: meta.name, river: river.name, dates: calendarRange(tripCalendar(meta)) }, [p.email], p.name.split(' ')[0])}>Email {p.name.split(' ')[0]} a link to make one</a> : <span className="muted small">Add their email below to send them a link.</span>}
                </div>
              </div>
            )}
            <div className="form">
              <label className="check"><input type="checkbox" checked={p.committed !== false} onChange={(e) => store.patch('person', p.id, { committed: e.target.checked })} /> 100% committed</label>
              {!prof && <label>Email (to invite them)<Editable value={p.email || ''} placeholder="name@example.com" onSave={(v) => { store.patch('person', p.id, { email: v.trim(), invited: !!v.trim() }); if (v.trim()) store.put('invite', p.id, { ...(store.get<Invite>('invite', p.id) || {}), personId: p.id, name: p.placeholder ? '' : p.name, email: v.trim(), status: 'pending', created: new Date().toISOString() }); }} /></label>}
              <label>Phone<Editable value={p.phone || ''} onSave={(v) => store.patch('person', p.id, { phone: v })} /></label>
              <ArriveLeave p={p as P & { arriveDay?: number; leaveDay?: number }} />
              <label>Emergency contact<Editable value={p.emergency || ''} onSave={(v) => store.patch('person', p.id, { emergency: v })} /></label>
              <label>Dietary needs / allergies<Editable value={p.diet || ''} onSave={(v) => store.patch('person', p.id, { diet: v })} /></label>
            </div>
          </section>
        );
      })}
      </details>
    </div>
  );
}

type RS = 'yes' | 'maybe' | 'no' | 'pending' | 'none';
const RS_LABEL: Record<RS, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No', pending: 'Invitation pending', none: 'No reply yet' };

/**
 * The streamlined roster: photo and name, whether they're coming, the important details the group
 * should know, and their profile. Only the planner can remove someone who said No.
 */
function PaddlerTable({ list, profOf }: { list: P[]; profOf: (p: P) => Profile | undefined }) {
  const { store, me, meta } = useTripCtx();
  const planner = !!me && me === meta.plannerId;
  const invites = store.list<Invite>('invite');
  const crew = list.filter((p) => !p.placeholder);
  const status = (p: P & { rsvp?: 'yes' | 'maybe' | 'no' }): RS => p.rsvp || (p.id === meta.plannerId ? 'yes' : invites.some((i) => i.personId === p.id && i.status === 'pending') ? 'pending' : 'none');
  const details = (p: P & { arriveDay?: number; leaveDay?: number }) => {
    const x = profOf(p);
    const out: string[] = [];
    if (p.medical || p.epi || (x?.medCond === 'yes')) out.push('🩺 Medical shared');
    const kids = store.list<{ guardian?: string; name: string }>('child').filter((c) => c.guardian === p.id);
    const dogs = store.list<{ owner?: string; name: string }>('dog').filter((d) => d.owner === p.id);
    if (kids.length) out.push(`🧒 ${kids.map((k) => k.name).join(', ')}`);
    if (dogs.length) out.push(`🐕 ${dogs.map((d) => d.name).join(', ')}`);
    if (p.arriveDay != null && p.arriveDay > 0) out.push('🕓 Late arrival');
    if (p.leaveDay != null && p.leaveDay < (meta.days || 1) - 1) out.push('🕓 Early departure');
    const diet = [p.diet, x?.dietAllergy, x?.epiAllergy, ...(x?.diets || [])].filter(Boolean);
    if (diet.length || x?.dietIssues === 'yes') out.push(`🍽 ${diet.join(', ') || 'Diet or allergies'}`);
    const b = store.get<{ bringing?: string; hasSpace?: string }>('boatAns', p.id);
    if (b?.bringing === 'no' && b.hasSpace === 'no') out.push('🛶 Needs to borrow or rent a canoe');
    return out;
  };
  return (
    <section className="card">
      <h2>Roster ({crew.length})</h2>
      <div className="gridscroll">
        <table className="paddlertable">
          <thead><tr><th>Paddler</th><th>Coming?</th><th>Important Details</th><th /></tr></thead>
          <tbody>
            {crew.map((p) => {
              const st = status(p as P & { rsvp?: 'yes' | 'maybe' | 'no' });
              const d = details(p);
              return (
                <tr key={p.id}>
                  <td><span className="row"><PersonButton person={p as P & { photo?: string }} />{p.id === me && <span className="tag ok">You</span>}</span></td>
                  <td><span className={'rsvp ' + st}>{RS_LABEL[st]}</span></td>
                  <td className="small">{d.length ? d.map((x) => <div key={x}>{x}</div>) : <span className="muted">None</span>}</td>
                  <td className="row">
                    {p.profileId ? <button className="text-btn small" onClick={() => go(`profile/${p.profileId}`)}>See profile</button> : <span className="muted small noprof">No profile yet</span>}
                    {planner && st === 'no' && <RemoveButton name={p.name} onRemove={() => removePaddler(store, p.id)} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Comments thread="crew" label="Crew" />
    </section>
  );
}

/** Who has been invited, who has joined, and a ready-to-send email for everyone still pending. */
function InvitesCard() {
  const { store, meta, river, tripId, people, nameOf } = useTripCtx();
  const ps = useTrip(profileStore());
  const invites = store.list<Invite>('invite');
  const me = myProfileId() ? ps.get<Profile>('profile', myProfileId()) : undefined;
  const connections = (me?.connections || []).filter((id) => !people.some((p: any) => p.profileId === id)).map((id) => ({ id, p: ps.get<Profile>('profile', id) })).filter((c) => c.p) as { id: string; p: Profile }[];
  const [email, setEmail] = useState('');
  const pending = invites.filter((i) => i.status === 'pending');
  const emails = pending.map((i) => i.email).filter(Boolean) as string[];
  const trip = { id: tripId, name: meta.name, river: river.name, dates: calendarRange(tripCalendar(meta)), from: nameOf(meta.plannerId) };
  const inviteEmail = () => {
    const e = email.trim();
    if (!/.+@.+/.test(e)) return;
    const personId = store.add('person', { name: e.split('@')[0], email: e, committed: false, invited: true });
    store.put('invite', personId, { personId, name: '', email: e, status: 'pending', created: new Date().toISOString() });
    setEmail('');
  };
  const inviteConnection = (pid: string) => {
    const prof = ps.get<Profile>('profile', pid);
    if (!prof) return;
    const personId = importProfileIntoTrip(store, pid, prof, { id: tripId, name: meta.name, river: river.name, dates: meta.startDate }, { invited: true });
    const now = new Date().toISOString();
    store.put('invite', personId, { personId, name: prof.name, email: prof.email, profileId: pid, status: 'pending', created: now });
    ps.put('invite', `${tripId}:${pid}`, { tripId, tripName: meta.name, river: river.name, from: trip.from, profileId: pid, link: '', created: now, status: 'pending' });
  };
  return (
    <section className="card">
      <h2>Invitations</h2>
      {invites.length ? (
        <ul className="small">
          {invites.map((i) => <li key={i.personId}>{nameOf(i.personId) || i.email}{i.email ? ` (${i.email})` : ''}: {i.status === 'joined' ? <span className="ok">joined</span> : <span className="warn">invited, not joined yet</span>}</li>)}
        </ul>
      ) : <p className="muted small">No invitations yet.</p>}
      {emails.length > 0 && <a className="button small primary" href={inviteMailto(trip, emails)}>Email the {emails.length} pending invitation{emails.length === 1 ? '' : 's'}</a>}
      <div className="row wrap">
        <input type="email" placeholder="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && inviteEmail()} />
        <button className="small" onClick={inviteEmail} disabled={!/.+@.+/.test(email)}>Invite</button>
        {connections.length > 0 && (
          <select value="" onChange={(e) => e.target.value && inviteConnection(e.target.value)} aria-label="Invite a connection">
            <option value="">Invite a connection…</option>
            {connections.map((c) => <option key={c.id} value={c.id}>{c.p.name}</option>)}
          </select>
        )}
      </div>
      <p className="muted small">Until shared hosting is on, the email button opens a ready-to-send message in your mail app. Connections also see the invitation on their home page once hosting is live.</p>
    </section>
  );
}

/** Each person's highest current rescue, first aid and lifesaving certification (expired ones are left out). */
function topCerts(p?: Profile) {
  if (!p) return [] as string[];
  const best = (yn: string | undefined, certs: Record<string, CertEntry> | undefined, order: string[]) => {
    if (yn !== 'yes') return null;
    const ok = Object.entries(certs || {}).filter(([, e]) => !isExpired(e)).map(([n]) => n);
    return ok.sort((a, b) => order.indexOf(b) - order.indexOf(a))[0] || null;
  };
  const out = [best(p.rescueTraining, p.rescueCerts, RESCUE_CERTS), best(p.firstAidTraining, p.firstAidCerts, FIRST_AID_CERTS)];
  const swim = best(p.swimTraining, p.swimCerts, SWIM_CERTS);
  if (swim === 'National Lifeguard' || swim === 'Swim & Lifesaving Instructor') out.push(swim);
  return out.filter((x): x is string => !!x);
}

/** Different travel plans: the day someone arrives at or leaves camp (the menu and itinerary follow). */
function ArriveLeave({ p }: { p: { id: string; arriveDay?: number; leaveDay?: number } }) {
  const { store, meta } = useTripCtx();
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const opt = (verb: string) => cal.map((d, k) => <option key={k} value={k - tb}>{verb} {d.date || `day ${k + 1}`}: {d.label}</option>);
  return (
    <div className="row wrap small">
      <label>Arrives <select value={p.arriveDay ?? ''} onChange={(e) => store.patch('person', p.id, { arriveDay: e.target.value === '' ? undefined : +e.target.value })}><option value="">With the group</option>{opt('')}</select></label>
      <label>Leaves <select value={p.leaveDay ?? ''} onChange={(e) => store.patch('person', p.id, { leaveDay: e.target.value === '' ? undefined : +e.target.value })}><option value="">With the group</option>{opt('')}</select></label>
    </div>
  );
}

/** Remove someone from the trip: asks once more, then clears them from every part of the plan. */
function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) return <button className="ghost small" onClick={() => setSure(true)}>Remove</button>;
  return (
    <span className="row removeconfirm">
      <span className="small">Remove {name.split(' ')[0]} from the trip? Their boat seat, tent spot, travel answers and jobs are cleared.</span>
      <button className="small danger" onClick={onRemove}>Remove</button>
      <button className="ghost small" onClick={() => setSure(false)}>Keep</button>
    </span>
  );
}
