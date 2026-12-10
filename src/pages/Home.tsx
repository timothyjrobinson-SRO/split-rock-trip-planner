import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { defaultTripName } from '../lib/newTrip';
import { ProfileCard } from '../components/ProfileCard';
import { useState } from 'react';
import { RIVERS } from '../data/rivers';
import { newTripRecords } from '../data/template';
import { forgetTrip, getStore, isShared, knownTrips, uid, useTrip, type TripSummary } from '../lib/store';
import { go } from '../lib/useHash';
import logoUrl from '../assets/logo.png';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { missingCore, skillSummary } from '../lib/profile';
import { FleetReminder } from '../components/Reminders';
import { CHANGELOG, VERSION_LABEL } from '../version';
import { CREDIT_TEXT, Credit, More } from '../components/ui';

function MyProfileCard() {
  const id = myProfileId();
  const p = id ? profileStore().get<Profile>('profile', id) : undefined;
  if (p) return (
    <section className="card">
      <ProfileCard id={id} p={p} compact />
      {missingCore(p).length > 0 && <p className="warn small">Required profile: {missingCore(p).length} item(s) left. You need these to join a trip.</p>}
      {!missingCore(p).length && surveyProgress(p.survey) < SURVEY_QS.length && (
        <p className="small">🧭 <strong>Recommended:</strong> take the paddler survey ({surveyProgress(p.survey)} of {SURVEY_QS.length} answered). It tailors trip suggestions and recommendations to how you like to paddle. <button className="linkish" onClick={() => { go('profile'); setTimeout(() => document.getElementById('paddlersurvey')?.scrollIntoView({ block: 'start' }), 300); }}>Take the survey</button></p>
      )}
      <div className="row"><button className={missingCore(p).length ? 'primary' : ''} onClick={() => go('profile')}>{missingCore(p).length ? 'Finish profile' : 'View / edit profile'}</button></div>
    </section>
  );
  return (
    <section className="card">
      <div className="row spread">
        <div>
          <h2>Your paddler profile</h2>
          <p className="muted">In order to use the Split Rock Outdoors Trip Planner, you need to first create a custom paddling profile: your "Deckplate".</p>
        </div>
        <button className="primary" onClick={() => go('profile')}>Create profile</button>
      </div>
    </section>
  );
}

/** Trip invitations sent to my profile (by a planner who has me as a connection). */
export function Invitations() {
  const ps = useTrip(profileStore());
  const id = myProfileId();
  const list = ps.list<{ tripId: string; tripName: string; river?: string; from?: string; profileId: string; status: string }>('invite').filter((i) => i.profileId === id && i.status === 'pending');
  if (!id || !list.length) return null;
  return (
    <section className="card invites">
      <h2>Trip invitations ({list.length})</h2>
      <ul className="triplist">
        {list.map((i) => (
          <li key={i.id}>
            <span><strong>{i.tripName}</strong> <small>{i.river}{i.from ? ` · from ${i.from}` : ''}</small></span>
            <span className="row">
              <button className="primary small" onClick={() => { ps.patch('invite', i.id, { status: 'opened' }); go(`trip/${i.tripId}/deckplate`); }}>Open and join</button>
              <button className="ghost small" onClick={() => ps.patch('invite', i.id, { status: 'declined' })}>Decline</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  const [trips, setTrips] = useState(knownTrips());

  const openExample = () => {
    const id = uid().replace(/-/g, '').slice(0, 20);
    getStore(id).bulk(newTripRecords({ name: 'Petawawa 2026 (example)', riverId: RIVERS[0].id, routeId: RIVERS[0].routes[0].id, start: '', days: 4, sample: true }));
    go(`trip/${id}/deckplate`);
  };

  return (
    <div className="home">
      <header className="hero">
        <img src={logoUrl} alt="Split Rock Outdoors" width={72} height={72} />
        <div>
          <h1><small className="herokick">Split Rock Outdoors</small> <span className="herotitle">Trip Planner</span></h1>
        </div>
      </header>

      {!isShared && <div className="banner">Demo mode: trips are saved on this device only until the shared database is connected.</div>}

      <section className="card plancta">
        <h2>Plan a trip</h2>
        {draftName() && <p><button className="primary" onClick={() => go('plan-trip')}>▶ Continue planning: {draftName()}</button> <span className="muted small">Not saved as a trip yet</span></p>}
        <div className="ctagrid">
          <button className={draftName() ? 'big' : 'primary big'} onClick={() => go('plan-trip')}>🏕️ Plan an overnight trip</button>
          <button className="big" onClick={() => go('join')}>🤝 Join a trip{inviteCount() ? <span className="badge">{inviteCount()}</span> : null}</button>
        </div>
        <More label="Other options">
          <div className="row">
            <button onClick={() => go('day-trip')}>☀️ Plan a day trip</button>
            <button onClick={openExample}>Open the example trip (Petawawa)</button>
          </div>
        </More>
      </section>

      {trips.length > 0 && <TripsTable trips={trips} onForget={(id) => { forgetTrip(id); setTrips(knownTrips()); }} />}

      <FleetReminder where="home" />
      <MyProfileCard />

      <footer className="muted foot small">
        <span>Split Rock Outdoors Trip Planner {VERSION_LABEL}</span> {'·'}{' '}
        <a href="https://www.splitrockoutdoors.ca/handbook" target="_blank" rel="noreferrer">Whitewater Handbook</a> {'·'}{' '}
        <a href="https://www.splitrockoutdoors.ca" target="_blank" rel="noreferrer">splitrockoutdoors.ca</a>
        <details className="whatsnew">
          <summary>What's new</summary>
          {CHANGELOG.map((c) => (
            <div key={c.version} className="small">
              <h4>v{c.version} <span className="muted">· {c.date}</span></h4>
              <ul>{c.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          ))}
          <p className="small"><button className="linkish" onClick={() => go('todo')}>TP To Do</button> <span className="muted">· what's still to build, by page</span></p>
        </details>
        <Credit text={CREDIT_TEXT} />
      </footer>
    </div>
  );
}

/** A Plan Your Trip draft in progress (answers not saved as a trip yet). */
function draftName(): string {
  try {
    const d = JSON.parse(localStorage.getItem('srtp:planDraft') || 'null');
    if (!d || !d.paddling) return '';
    return d.name?.trim() || (d.riverId ? defaultTripName(d) : 'your trip plan');
  } catch { return ''; }
}

type TripRow = TripSummary & { group: 'planning' | 'joined' | 'taken' };
/** Sort my trips: ones I'm planning, ones I've joined, and ones that are over. */
function classify(t: TripSummary): TripRow {
  let group: TripRow['group'] = 'joined';
  try {
    const st = getStore(t.id);
    const meta = st.get<{ plannerId?: string; startDate?: string; days?: number; travelAfter?: number }>('meta', 'trip');
    const me = localStorage.getItem('srtp:me:' + t.id) || '';
    if (meta?.startDate) {
      const end = new Date(meta.startDate + 'T12:00:00');
      end.setDate(end.getDate() + (meta.days || 1) - 1 + (meta.travelAfter || 0));
      if (end.getTime() < Date.now() - 86400000) group = 'taken';
    }
    if (group !== 'taken' && meta?.plannerId && meta.plannerId === me) group = 'planning';
  } catch { /* unknown trip */ }
  return { ...t, group };
}

function TripsTable({ trips, onForget }: { trips: TripSummary[]; onForget: (id: string) => void }) {
  const rows = trips.map(classify);
  const col = (g: TripRow['group'], title: string) => {
    const l = rows.filter((r) => r.group === g);
    return (
      <div className="tripcol">
        <h3>{title} <span className="muted small">({l.length})</span></h3>
        {!l.length && <p className="muted small">None yet</p>}
        <ul className="triplist">
          {l.map((t) => (
            <li key={t.id}>
              <button className="linkish" onClick={() => go(`trip/${t.id}/deckplate`)}>
                <strong>{t.name}</strong>
                <small>{t.river}{t.dates ? ` · ${t.dates}` : ''}</small>
              </button>
              <button className="ghost small" title="Remove from this list" onClick={() => onForget(t.id)}>✕</button>
            </li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <section className="card">
      <h2>Your trips</h2>
      <div className="tripcols">
        {col('planning', 'Trips You are Planning')}
        {col('joined', 'Trips You have Joined')}
        {col('taken', 'Trips You have Taken')}
      </div>
    </section>
  );
}

function inviteCount(): number {
  const id = myProfileId();
  if (!id) return 0;
  return profileStore().list<{ profileId: string; status: string }>('invite').filter((i) => i.profileId === id && i.status === 'pending').length;
}

/** Join Trip: invitations sent to me, or paste a trip link. */
export function JoinTrip() {
  const [join, setJoin] = useState('');
  const open = () => {
    const m = join.match(/trip\/([A-Za-z0-9-]+)/) || join.match(/^([A-Za-z0-9-]{8,})$/);
    if (m) go(`trip/${m[1]}/deckplate`);
  };
  return (
    <div className="home">
      <header className="row spread"><button className="ghost small" onClick={() => go('')}>← Home</button></header>
      <h1 className="pagetitle">Join Trip</h1>
      <Invitations />
      {!inviteCount() && <section className="card"><p className="muted">No invitations right now. When a trip planner invites you, it shows up here.</p></section>}
      <section className="card">
        <h2>Have a trip link?</h2>
        <p className="muted">Paste the link someone shared with you.</p>
        <div className="row">
          <input placeholder="Trip link or code" value={join} onChange={(e) => setJoin(e.target.value)} />
          <button onClick={open}>Open</button>
        </div>
      </section>
    </div>
  );
}
