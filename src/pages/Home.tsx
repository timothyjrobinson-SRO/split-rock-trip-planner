import { FitTitle } from '../components/FitTitle';
import { isFbStaff } from '../lib/feedback';
import { InstallApp } from '../components/InstallApp';
import { SURVEY_QS, surveyProgress } from '../data/paddlerSurvey';
import { defaultTripName } from '../lib/newTrip';
import { ProfileCard } from '../components/ProfileCard';
import { useEffect, useState } from 'react';
import { RIVERS } from '../data/rivers';
import { newTripRecords } from '../data/template';
import { forgetTrip, getStore, isShared, knownTrips, uid, useTrip, type TripSummary } from '../lib/store';
import { go } from '../lib/useHash';
// The favicon mark in the corner (v0.98); the full logo stays on the sign-in and loading screens.
import logoUrl from '../assets/app-mark.png';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { missingCore, skillSummary } from '../lib/profile';
import { FleetReminder } from '../components/Reminders';
import { CHANGELOG, VERSION_LABEL } from '../version';
import { CREDIT_TEXT, Credit, More } from '../components/ui';
import { Dialog, ListItem, Menu } from '../components/m3';
import { safeUrl, imgUrl, coverFor } from '../lib/safe';
import { cachedAccess, markCreated } from '../lib/membership';
import { authOn, refreshMyTrips, signOut, useAccount } from '../lib/auth';
import { Avatar } from '../components/Avatar';
import exampleCover from '../assets/example-cover.jpg';
import heroLarge from '../assets/hero.jpg';
import heroSmall from '../assets/hero-1200.jpg';

function MyProfileCard() {
  const id = myProfileId();
  const p = id ? profileStore().get<Profile>('profile', id) : undefined;
  const left = p ? missingCore(p).length : 0;
  return (
    <section className="card list-card">
      <ListItem
        icon={p ? <Avatar name={p.name} photo={p.photo} size={40} /> : '🪪'}
        headline={p ? (left ? 'Finish my paddler profile' : p.name) : 'Create my paddler profile'}
        supporting={p ? (left ? `${left} answers left before you can join trips` : surveyProgress(p.survey) < SURVEY_QS.length ? 'Profile done. The paddler survey is next (about 5 minutes).' : 'Profile up to date') : 'You need a profile to join a trip. About five minutes.'}
        trailing={p && !left ? <span className="tag ok">✓</span> : <span className="tag warn">To do</span>}
        onClick={() => go('profile')}
      />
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
              <button className="primary small" onClick={() => { ps.patch('invite', i.id, { status: 'opened' }); go(`trip/${i.tripId}/home`); }}>Open and join</button>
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
  // Trips this Google account is on, from any device.
  useEffect(() => { refreshMyTrips().then(() => setTrips(knownTrips())); }, []);

  const openExample = () => {
    const id = uid().replace(/-/g, '').slice(0, 20);
    markCreated(id);
    const st = getStore(id);
    st.bulk(newTripRecords({ name: 'Petawawa 2026 (example)', riverId: RIVERS[0].id, routeId: RIVERS[0].routes[0].id, start: '', days: 4, sample: true }));
    // The example trip's photo ships with the app; stored as a full web address so it shows anywhere.
    st.patch('meta', 'trip', { cover: new URL(exampleCover, location.href).href });
    go(`trip/${id}/home`);
  };

  return (
    <div className="home">
      <header className="home-hero">
        <img className="home-hero-img" src={heroLarge} srcSet={`${heroSmall} 1000w, ${heroLarge} 1920w`} sizes="100vw" alt="" />
        <div className="home-hero-shade" aria-hidden="true" />
        <div className="home-hero-in">
          <div className="home-hero-bar">
            <img src={logoUrl} alt="" width={40} height={40} />
            <span className="home-hero-brand">Split Rock Outdoors</span>
            <span className="spacer" />
            <InstallApp />
            <AccountButton />
          </div>
          <div className="home-hero-copy">
            <p className="home-hero-kicker">Backcountry canoe</p>
            <h1 className="home-hero-title">Trip planner</h1>
            <p className="home-hero-sub">Collaboratively plan your backcountry canoe trips with your crew.</p>
            <div className="home-hero-ctas">
              <button className="hero-cta" onClick={() => go('plan-trip')}>Start a trip</button>
              <button className="hero-ghost" onClick={() => go('join')}>Join a trip</button>
            </div>
          </div>
        </div>
        <svg className="home-hero-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0,58 C180,18 360,10 560,34 C760,58 900,82 1100,70 C1260,60 1360,36 1440,30 L1440,90 L0,90 Z" /></svg>
      </header>
      {trips.length > 0 && <TripStats trips={trips} />}

      {!isShared && <div className="banner">Demo mode: trips are saved on this device only until the shared database is connected.</div>}

      {draftName() && (
        <section className="card draftcard">
          <div><strong>Continue planning: {draftName()}</strong><span className="muted small"> Not saved as a trip yet</span></div>
          <button className="filled" onClick={() => go('plan-trip')}>Continue</button>
        </section>
      )}
      {!trips.length && !draftName() && (
        <section className="card empty-start">
          <h2>No trips yet</h2>
          <p className="muted">Tap the <strong>+</strong> button to plan a trip or join one.</p>
        </section>
      )}

      {trips.length > 0 && <TripsTable trips={trips} onForget={(id) => { forgetTrip(id); setTrips(knownTrips()); }} />}

      <FleetReminder where="home" />
      <MyProfileCard />

      <footer className="muted foot small">
        <span>Split Rock Outdoors Trip planner {VERSION_LABEL} · Last updated {lastUpdated()}</span> {'·'}{' '}
        {isFbStaff() && <><a href="#/feedback" target="_blank" rel="noopener">Ideas & bugs</a> {'·'}{' '}</>}
        <a href="https://www.splitrockoutdoors.ca/handbook" target="_blank" rel="noreferrer">Whitewater Handbook</a> {'·'}{' '}
        <a href="https://www.splitrockoutdoors.ca" target="_blank" rel="noreferrer">splitrockoutdoors.ca</a>
        <Credit text={CREDIT_TEXT} />
      </footer>
      <StartFab onExample={openExample} />
    </div>
  );
}

/** Counts under the hero: upcoming trips, trips you're leading, past trips. */
function TripStats({ trips }: { trips: TripSummary[] }) {
  const rows = trips.map(classify);
  const stats = [
    { n: rows.filter((r) => r.group !== 'taken').length, a: 'Upcoming', b: 'trips' },
    { n: rows.filter((r) => r.group === 'planning').length, a: "Trips you're", b: 'leading' },
    { n: rows.filter((r) => r.group === 'taken').length, a: 'Past', b: 'trips' },
  ];
  return (
    <ul className="home-stats" aria-label="Your trips">
      {stats.map((x) => <li key={x.a}><strong>{x.n}</strong><span>{x.a}<br />{x.b}</span></li>)}
    </ul>
  );
}

/** Signed-in Google account: profile and sign out. */
function AccountButton() {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  const myPhoto = profileStore().get<{ photo?: string }>('profile', myProfileId())?.photo;
  if (!authOn || !a) return null;
  return (
    <>
      <button className="icon-btn acct-btn" aria-label={`Account: ${a.email}`} onClick={() => setOpen(true)}><Avatar name={a.name} photo={myPhoto || a.picture} size={36} /></button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Your account">
        <div className="pcard">
          <div className="pcard-head"><Avatar name={a.name} photo={myPhoto || a.picture} size={56} /><div><h3>{a.name}</h3><p className="small muted">{a.email} · {a.via === 'email' ? 'Signs in with an email code' : 'Google account'}</p></div></div>
          <div className="row wrap">
            <button className="tonal" onClick={() => { setOpen(false); go('profile'); }}>My paddler profile</button>
            <button className="text-btn" onClick={() => { setOpen(false); signOut(); }}>Sign out</button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

/** The + button in the lower right: plan a trip, join a trip, or open the example. */
function StartFab({ onExample }: { onExample: () => void }) {
  const [open, setOpen] = useState(false);
  const invites = inviteCount();
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open]);
  const item = (label: string, fn: () => void, badge?: number) => (
    <li><button className="fab-item" onClick={() => { setOpen(false); fn(); }}>{label}{badge ? <span className="badge">{badge}</span> : null}</button></li>
  );
  return (
    <>
      {open && <div className="fab-scrim" onClick={() => setOpen(false)} />}
      <div className={'fab-wrap' + (open ? ' open' : '')}>
        {open && (
          <ul className="fab-menu" role="menu">
            {item('Start a trip', () => go('plan-trip'))}
            {item('Join a trip', () => go('join'), invites)}
            {item('Open the example trip', onExample)}
          </ul>
        )}
        <button className="fab" aria-expanded={open} aria-label={open ? 'Close' : 'Start or join a trip'} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" /></svg>
          {!open && invites > 0 && <span className="badge fab-badge">{invites}</span>}
        </button>
      </div>
    </>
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
    if (group !== 'taken' && ((meta?.plannerId && meta.plannerId === me) || cachedAccess(t.id)?.access === 'leader')) group = 'planning';
  } catch { /* unknown trip */ }
  return { ...t, group };
}

function TripsTable({ trips, onForget }: { trips: TripSummary[]; onForget: (id: string) => void }) {
  const rows = trips.map(classify);
  const [past, setPast] = useState(false);
  const current = rows.filter((r) => r.group !== 'taken');
  const done = rows.filter((r) => r.group === 'taken');
  const list = past ? done : current;
  return (
    <section className="card mytrips">
      <div className="dc-head">
        <h2>{past ? 'Past trips' : 'My trips'}</h2>
        <span className="spacer" />
        {(done.length > 0 || past) && <button className="text-btn small" onClick={() => setPast(!past)}>{past ? 'My trips' : `Past trips (${done.length})`}</button>}
      </div>
      {!list.length && <p className="muted small">{past ? 'No past trips yet.' : 'No upcoming trips. Plan one or join one above.'}</p>}
      <ul className="tripcards">
        {list.map((t) => {
          const c = coverFor(t.cover, t.name);
          const src = c ? imgUrl(c) : '';
          return (
            <li key={t.id} className="tripcard">
              <button className="tc-open" onClick={() => go(`trip/${t.id}/home`)}>
                <span className={'tc-cover' + (src ? '' : ' none')}>{src ? <img src={src} alt="" loading="lazy" onError={(e) => { const el = e.currentTarget; el.parentElement?.classList.add('none'); el.replaceWith(Object.assign(document.createElement('span'), { textContent: '🛶' })); }} /> : <span aria-hidden="true">🛶</span>}</span>
                <span className="tc-text">
                  <FitTitle text={t.name} />
                  <span className="small muted">{[t.river, prettyDate(t.dates)].filter(Boolean).join(' · ')}</span>
                  {t.group === 'planning' && <span className="tag primary">You're leading</span>}
                  {cachedAccess(t.id)?.access === 'pending' && <span className="tag warn">Waiting for approval</span>}
                </span>
              </button>
              <Menu label={`Options for ${t.name}`} items={[{ label: 'Remove from this list', onSelect: () => onForget(t.id) }]} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const MONTHS: Record<string, string> = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Sept: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
/** Dates on the trip cards in full ("June 12, 2027"), including older saved date text with short month names. */
const prettyDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  if (!isNaN(+d)) return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  return iso.replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?(?=\s|$|,)/g, (m) => MONTHS[m.replace('.', '')] || m);
};
const lastUpdated = () => {
  const d = new Date((CHANGELOG[0]?.date || '') + 'T12:00:00');
  return isNaN(+d) ? CHANGELOG[0]?.date || '' : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
};

function inviteCount(): number {
  const id = myProfileId();
  if (!id) return 0;
  return profileStore().list<{ profileId: string; status: string }>('invite').filter((i) => i.profileId === id && i.status === 'pending').length;
}

/** Join trip: invitations sent to me, or paste a trip link. */
export function JoinTrip() {
  const [join, setJoin] = useState('');
  const open = () => {
    const m = join.match(/trip\/([A-Za-z0-9-]+)/) || join.match(/^([A-Za-z0-9-]{8,})$/);
    if (m) go(`trip/${m[1]}/home`);
  };
  return (
    <div className="home">
      <header className="row spread"><button className="ghost small" onClick={() => go('')}>← Home</button></header>
      <h1 className="pagetitle">Join trip</h1>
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
