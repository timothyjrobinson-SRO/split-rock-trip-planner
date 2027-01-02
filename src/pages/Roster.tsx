import { RsvpControl } from '../components/Rsvp';
import { InviteLinks, JoinRequests, ROLE_LABEL, RoleDialog } from '../components/LeaderTools';
import { Dialog } from '../components/m3';
import { EditIcon } from '../components/ui';
import { authOn } from '../lib/auth';
import { useCrewList, useMyRole, type Member } from '../lib/membership';
import { PersonButton } from '../components/PersonCard';
import { Avatar } from '../components/Avatar';
import { useState } from 'react';
import { useIsLeader } from './Dashboard';
import { ROLES } from '../data/profile';
import { Editable } from '../components/ui';
import { callSheet, isShared, useTrip } from '../lib/store';
import { decodeProfile, holds, importProfileIntoTrip, myProfileId, positionPrefs, profileStore, skillSummary, trainingList, isExpired, type CertEntry, type Profile } from '../lib/profile';
import { FIRST_AID_CERTS, RESCUE_CERTS, SWIM_CERTS, SKILL_OPTIONS, hasBackcountry } from '../data/profileQuestions';
import { isFlat, useTripCtx, type Person } from '../lib/trip';
import { go } from '../lib/useHash';
import { addPaddler, removePaddler, startProfileFor, syncHeadcount } from '../lib/crew';
import { inviteMailto, type Invite } from '../lib/newTrip';
import { calendarRange, tripCalendar } from '../lib/calendar';

/**
 * Group Details (v0.16): emergency contacts and the medical information shared with the crew, in
 * one table that stays closed until opened. Emergency contact phone is required on the profile.
 */
function GroupDetails({ list, profOf }: { list: P[]; profOf: (p: P) => Profile | undefined }) {
  // v0.102: a regular card, closed to start. Medical details stay hidden until someone asks to see them.
  const [show, setShow] = useState<P | null>(null);
  const info = (p: P) => {
    const x = profOf(p);
    const e = p as P & { emergencyName?: string; emergencyRelation?: string; emergencyPhone?: string; emergencyEmail?: string };
    const epi = x ? x.epi : p.epi ? 'yes' : undefined;
    const medAnswered = x ? !!x.medCond || !!p.medical : !!p.medical;
    return {
      name: x?.emergencyName || e.emergencyName, rel: x?.emergencyRelation || e.emergencyRelation,
      phone: x?.emergencyPhone || e.emergencyPhone, email: x?.emergencyEmail || e.emergencyEmail,
      epi, epiAllergy: x?.epiAllergy || p.epi, medical: p.medical,
      missing: !(x?.emergencyPhone || e.emergencyPhone) || !epi || !medAnswered,
      medAnswered,
    };
  };
  const shown = show ? info(show) : null;
  return (
    <details className="card groupdetails">
      <summary>
        <h2><span className="h-ic" aria-hidden="true">⛑</span>Emergency contacts and medical information</h2>
        <span className="gd-chev" aria-hidden="true">▾</span>
      </summary>
      <p className="muted small">Shared only with this trip's crew. Paddlers update their own details on their profile. <span className="gd-warn" aria-hidden="true">⚠</span> means someone hasn't filled theirs in yet.</p>
      <div className="tblwrap">
        <table className="tbl">
          <thead><tr><th>Paddler</th><th>Emergency contact</th><th>Phone</th><th>Email</th><th>Epi-pen</th><th>Medical</th><th>Diet</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const d = info(p);
              const hasMed = !!(d.medical?.trim() || d.epi === 'yes' || p.medsPeer);
              return (
                <tr key={p.id}>
                  <td className="gd-name">{d.missing && <span className="gd-warn" title="Hasn't filled in their emergency and medical details yet" aria-label="Details missing">⚠</span>}{p.name}</td>
                  <td>{d.name ? `${d.name}${d.rel ? ` (${d.rel})` : ''}` : p.emergency || <span className="warn">missing</span>}</td>
                  <td>{d.phone ? <a href={`tel:${d.phone}`}>{d.phone}</a> : <span className="warn">required</span>}</td>
                  <td>{d.email ? <a href={`mailto:${d.email}`}>{d.email}</a> : <span className="muted">None</span>}</td>
                  <td>{d.epi === 'yes' ? <strong>Yes</strong> : d.epi === 'no' ? 'No' : <span className="gd-q" title="Not answered yet">?</span>}</td>
                  <td>{hasMed ? <button type="button" className="text-btn small" onClick={() => setShow(p)}>Show medical info</button> : d.medAnswered ? <span className="muted">None</span> : <span className="gd-q" title="Not answered yet">?</span>}</td>
                  <td>{p.diet || <span className="muted">None</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Dialog open={!!show} onClose={() => setShow(null)} title={show ? `Medical information: ${show.name}` : ''} supporting="Private to this trip's crew. Please don't share it further.">
        {show && shown && (
          <dl className="info-dl">
            {shown.medical?.trim() && <><dt>Medical</dt><dd>{shown.medical}</dd></>}
            {shown.epi === 'yes' && <><dt>Epi-pen</dt><dd>Yes{shown.epiAllergy ? `, for ${shown.epiAllergy}` : ''}. The Epi-Pen is in the first aid gear.</dd></>}
            {show.medsPeer && <><dt>Medication</dt><dd>Would like reminders from the group to take their medication.</dd></>}
          </dl>
        )}
      </Dialog>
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
  // v0.127: flatwater trips judge readiness by flatwater experience, not whitewater class.
  const flatTrip = isFlat(meta);
  const bestSkill = (x?: Profile) => Math.max(-1, ...Object.values(x?.craftSkill || {}).map((v) => SKILL_OPTIONS.indexOf(v as string)));
  const flatLevel = (x?: Profile) => {
    const i = bestSkill(x);
    if (i < 0) return 'not answered';
    if (i <= 1) return 'new';
    if (i <= 3) return 'some experience';
    if (i <= 6) return 'comfortable';
    return 'big-water trips';
  };
  const backcountry = (x?: Profile) => Object.values(x?.tripExp || {}).some((t) => hasBackcountry(t as string));
  const certHolders = (re: RegExp) => list.filter((p) => holds(profOf(p), re)).map(withCerts);
  /** Name followed by their top certifications, e.g. "Sam (Swiftwater Rescue Technician, Wilderness & Remote First Aid)". */
  const withCerts = (p: P) => { const t = topCerts(profOf(p)); return t.length ? `${p.name} (${t.join(', ')})` : p.name; };
  const names = (ps: P[]) => ps.map(withCerts).join(', ');

  return (
    <div className="stack">
      <JoinRequests />
      <PaddlerTable list={list} profOf={profOf} />
      <GroupDetails list={list} profOf={profOf} />

      {profiles.length > 0 && (
        <section className="card">
          <h2><span className="h-ic" aria-hidden="true">🦺</span>Crew safety and skills</h2>
          <dl className="facts">
            <dt>Rescue trained</dt><dd>{certHolders(/Rescue|Swiftwater|First Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>Wilderness first aid</dt><dd>{certHolders(/Wilderness|First Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>First aid / CPR</dt><dd>{certHolders(/First Aid|CPR|Life Support|Responder/).join(', ') || <span className="warn">nobody yet</span>}</dd>
            <dt>Lifesaving</dt><dd>{certHolders(/Bronze|Lifeguard|Lifesaving/).join(', ') || '\u2014'}</dd>
            {flatTrip && <><dt>Flatwater experience</dt><dd>{list.filter((p) => profOf(p)).map((p) => `${p.name} (${flatLevel(profOf(p))})`).join(', ') || '\u2014'}</dd></>}
            {flatTrip && <><dt>Backcountry trips</dt><dd>{list.filter((p) => backcountry(profOf(p))).map((p) => p.name).join(', ') || <span className="warn">nobody yet</span>}</dd></>}
            <dt>Can't swim</dt><dd>{names(list.filter((p) => profOf(p)?.swim === 'no')) || '\u2014'}</dd>
            <dt>Stern experience</dt><dd>{list.filter((p) => { const x = profOf(p); return x && (x.tandemExp?.some((t) => /Stern|stern/.test(t)) || positionPrefs(x).stern === 'Prefer'); }).map(withCerts).join(', ') || '\u2014'}</dd>
            <dt>Bow experience</dt><dd>{list.filter((p) => { const x = profOf(p); return x && (x.tandemExp?.some((t) => /Bow/.test(t)) || positionPrefs(x).bow === 'Prefer'); }).map(withCerts).join(', ') || '\u2014'}</dd>
          </dl>
          <p className="muted small crewnote">From the profiles of {profiles.length} of {list.length} people. People added by name only don't show here.</p>
        </section>
      )}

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
  const { store, me, meta, tripId } = useTripCtx();
  const planner = !!me && me === meta.plannerId;
  const myRole = useMyRole(tripId);
  const leader = myRole === 'leader';
  const canSeeActivity = useIsLeader();
  // Roles come from the Sheet when sign-in is on (v0.49: Leaders and access merged in here).
  const crewList = useCrewList(tripId, authOn && myRole !== 'open');
  const members = (crewList.members || []).filter((m) => m.role === 'leader' || m.role === 'editor' || m.role === 'member');
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const invites = store.list<Invite>('invite');
  const crew = list.filter((p) => !p.placeholder);
  const memberOf = (p: P) => (p.profileId ? members.find((m) => m.profileId === p.profileId) : undefined);
  // Members the roster can't match: by profile, or else by email (an invited paddler's entry has their email).
  const offList = members.filter((m) => !crew.some((p) => (p.profileId && p.profileId === m.profileId) || (!!m.email && !!(p as { email?: string }).email && (p as { email?: string }).email!.toLowerCase() === m.email.toLowerCase())));
  const roleOf = (p: P): string => {
    const m = memberOf(p);
    if (m) return m.role;
    if (myRole === 'open') return p.id === meta.plannerId ? 'leader' : 'member';
    return '';
  };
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
  // v0.182: a plain "Member" only shows to leaders (who can change it); everyone sees Trip leader and Editor.
  // v0.205.5: no "Member" pill either (no crown means member); leaders still get the pencil to change it.
  const roleCell = (role: string, m?: Member, name?: string) => role === 'member' && !leader ? null : (
    <span className="row role-cell">
      {role === 'leader' || role === 'member' ? null : role ? <span className={'rolepill' + (role === 'editor' ? ' editor' : '')}>{ROLE_LABEL[role] || role}</span> : <span className="muted small">{authOn ? 'Not signed in' : ''}</span>}
      {leader && m && <button type="button" className="icon-btn sm" aria-label={`Change ${name || m.name}'s role`} title="Change role" onClick={() => setEditing(m)}><EditIcon /></button>}
    </span>
  );
  return (
    <section className="card roster-card">
      <div className="roster-head">
        <h2><span className="h-ic" aria-hidden="true">👥</span>Roster</h2>
        <div className="todo-sub roster-count"><span className="tag">{crew.length} paddler{crew.length === 1 ? '' : 's'}</span>
          {/* v0.124: leaders see when everyone was last on and what they've changed (beside the count since v0.159.3). */}
          {canSeeActivity && <button type="button" className="text-btn small act-link" onClick={() => go(`trip/${tripId}/activity`)}>📊 Crew activity</button>}
        </div>
      </div>
      {/* v0.182: a plain list (no table): photo, the name (links to the profile), the status icon from the
          home page card (tap to change; leaders can remove someone from there), and the role. */}
      <ul className="rst-list">
        {crew.map((p) => {
          const d = details(p);
          const canRemove = planner || leader;
          return (
            <li key={p.id} className="rst-row">
              <PersonButton person={p as P & { photo?: string }} size={40}><span className="sr-only">Contact details</span></PersonButton>
              <div className="rst-main">
                <div className="rst-top">
                  {p.profileId
                    ? <button type="button" className="rst-name" onClick={() => go(`profile/${p.profileId}`)}>{p.name}</button>
                    : <span className="rst-name plain">{p.name}</span>}
                  {roleOf(p) === 'leader' && <LeaderCrown />}
                  {p.id === me && <span className="tag ok">You</span>}
                  <span className="rst-role-in">{roleCell(roleOf(p), memberOf(p), p.name)}</span>
                </div>
                {d.length > 0 && <div className="rst-details">{d.map((x) => <span key={x}>{x}</span>)}</div>}
              </div>
              <RsvpControl icon person={p as P & { rsvp?: 'yes' | 'maybe' | 'no' }} onRemove={canRemove ? () => { removePaddler(store, p.id); if (store.get('invite', p.id)) store.remove('invite', p.id); } : undefined} />
              <div className="rst-role">{roleCell(roleOf(p), memberOf(p), p.name)}</div>
            </li>
          );
        })}
        {offList.map((m) => (
          <li key={'m' + m.mid} className="rst-row offlist">
            <Avatar name={m.name} size={40} />
            <div className="rst-main">
              <div className="rst-top"><span className="rst-name plain">{m.name}</span>{m.role === 'leader' && <LeaderCrown />}{m.mid === crewList.me && <span className="tag ok">You</span>}</div>
              <div className="rst-details"><span>Has access to the trip, but isn't on the roster yet.</span></div>
            </div>
            <span />
            <div className="rst-role">{roleCell(m.role, m)}</div>
          </li>
        ))}
      </ul>
      {leader && (crewList.members || []).some((m) => m.role === 'observer') && (
        <p className="muted small roles-note observers-note">
          Following as observers (view only, not on the crew): {(crewList.members || []).filter((m) => m.role === 'observer').map((m, i) => (
            <span key={m.mid}>{i ? ', ' : ''}{m.name} <button type="button" className="text-btn small" onClick={() => setEditing(m)}>Change</button></span>
          ))}
        </p>
      )}
      {leader && <p className="muted small roles-note">Trip leaders lead the actual trip. Editors can change anything in the planner but aren't leading the trip. Use the pencil to change someone's role.</p>}
      <div className="roster-foot"><button className="filled" onClick={() => setInviting(true)}>Invite</button></div>
      <RoleDialog member={editing} onClose={() => setEditing(null)} setRole={async (mid, r) => {
        const out = await crewList.setRole(mid, r);
        // Back on the crew from observing (v0.79): show them on the roster again, as TBD.
        const m = (crewList.members || []).find((x) => x.mid === mid);
        if (m?.role === 'observer' && r !== 'removed') {
          const p = store.list<{ profileId?: string; observer?: boolean }>('person').find((x) => x.profileId && x.profileId === m.profileId);
          if (p) store.patch('person', p.id, { observer: undefined, left: undefined, rsvp: undefined });
        }
        return out;
      }} />
      <InviteDialog open={inviting} onClose={() => setInviting(false)} leader={leader} />
    </section>
  );
}

/**
 * The roster's Invite button (v0.49, in place of the Invitations card): add someone by email, send the
 * invitation from your mail app, see who's still pending, and (leaders, with sign-in on) make an invite link.
 */
function InviteDialog({ open, onClose, leader }: { open: boolean; onClose: () => void; leader: boolean }) {
  const { store, meta, river, tripId, people, nameOf } = useTripCtx();
  const ps = useTrip(profileStore());
  const invites = store.list<Invite>('invite');
  const me = myProfileId() ? ps.get<Profile>('profile', myProfileId()) : undefined;
  const connections = (me?.connections || []).filter((id) => !people.some((p: any) => p.profileId === id)).map((id) => ({ id, p: ps.get<Profile>('profile', id) })).filter((c) => c.p) as { id: string; p: Profile }[];
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState('');
  const pending = invites.filter((i) => i.status === 'pending');
  const emails = pending.map((i) => i.email).filter(Boolean) as string[];
  const trip = { id: tripId, name: meta.name, river: river.name, dates: calendarRange(tripCalendar(meta)), from: nameOf(meta.plannerId) };
  const ok = /.+@.+\..+/.test(email.trim());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const inviteEmail = async () => {
    const e = email.trim();
    if (!ok || busy) return;
    setErr('');
    // Sent by the Sheet's script when sign-in is on (v0.54); otherwise the mail app opens.
    if (authOn && isShared) {
      setBusy(true);
      try {
        await callSheet({ action: 'sendInvite', trip: tripId, email: e, dates: trip.dates });
      } catch (x) {
        setBusy(false);
        const m = String((x as Error).message || x);
        setErr(/Unknown action/i.test(m) ? 'The invitation could not be sent: the Sheet\'s script needs updating (Code.gs). You can still send it from your own email below.' : m);
        return;
      }
      setBusy(false);
    } else {
      location.href = inviteMailto(trip, [e]);
    }
    if (!invites.some((i) => i.email?.toLowerCase() === e.toLowerCase())) {
      const personId = store.add('person', { name: e.split('@')[0], email: e, committed: false, invited: true });
      store.put('invite', personId, { personId, name: '', email: e, status: 'pending', created: new Date().toISOString() });
    }
    setSent(e);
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
    <Dialog open={open} onClose={() => { setSent(''); onClose(); }} title="Invite someone" wide>
      <div className="invite-dlg">
        <label className="field"><span className="field-label">Their email</span>
          <span className="row invite-row">
            <input type="email" autoFocus placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && inviteEmail()} />
            <button className="filled" onClick={inviteEmail} disabled={!ok || busy}>{busy ? 'Sending…' : 'Invite'}</button>
          </span>
        </label>
        {sent && !err && <p className="ok small">Invitation sent to {sent}.</p>}
        {err && <p className="warn small">{err}</p>}
        <p className="muted small">{authOn && isShared ? (leader ? 'The app emails them a link and adds them to the roster as invited. They\'re approved already: when they sign in with this email address, they\'re on the trip.' : 'The app emails them a link to join and adds them to the roster as invited. A trip leader approves them when they sign in.') : 'They\'re added to the roster as invited, and your mail app opens with the invitation ready to send.'}{' '}<a href={inviteMailto(trip, email.trim() ? [email.trim()] : [])}>Send it from my own email instead</a></p>
        {connections.length > 0 && (
          <label className="field"><span className="field-label">Or one of your connections</span>
            <select value="" onChange={(e) => e.target.value && inviteConnection(e.target.value)}>
              <option value="">Choose a connection…</option>
              {connections.map((c) => <option key={c.id} value={c.id}>{c.p.name}</option>)}
            </select>
          </label>
        )}
        {invites.length > 0 && (
          <div className="invite-list">
            <h3>Invitations</h3>
            <ul className="small">
              {invites.map((i) => <li key={i.personId}>{nameOf(i.personId) || i.email}{i.email ? ` (${i.email})` : ''}: {i.status === 'joined' ? <span className="ok">joined</span> : <span className="warn">invited, not joined yet</span>}</li>)}
            </ul>
            {emails.length > 1 && <a className="button small tonal" href={inviteMailto(trip, emails)}>Email all {emails.length} pending invitations again</a>}
          </div>
        )}
        {leader && authOn && <InviteLinks bare />}
      </div>
    </Dialog>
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
      <label className="field"><span className="field-label">Arrives</span><select value={p.arriveDay ?? ''} onChange={(e) => store.patch('person', p.id, { arriveDay: e.target.value === '' ? undefined : +e.target.value })}><option value="">With the group</option>{opt('')}</select></label>
      <label className="field"><span className="field-label">Leaves</span><select value={p.leaveDay ?? ''} onChange={(e) => store.patch('person', p.id, { leaveDay: e.target.value === '' ? undefined : +e.target.value })}><option value="">With the group</option>{opt('')}</select></label>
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

/** A small black crown after a trip leader's name (v0.205.4), in place of a "Trip leader" label. */
function LeaderCrown() {
  return (
    <span className="rst-crown" title="Trip leader" role="img" aria-label="Trip leader">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 7.5l4.6 3.6L12 4.5l4.4 6.6L21 7.5l-1.9 10H4.9L3 7.5zM5 19h14v1.8H5z" /></svg>
    </span>
  );
}
