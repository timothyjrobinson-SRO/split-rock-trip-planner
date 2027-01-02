import { withSharedBoats } from '../components/Fleet';
import { useEffect, useState } from 'react';
import { AppBarActions } from '../components/TopBar';
import { useTrip } from '../lib/store';
import { decodeProfile, missingCore, myProfileId, newProfileId, profileStore, setMyProfileId, setProfileKey, syncProfileToTrips, type Profile } from '../lib/profile';
import { go } from '../lib/useHash';
import { BoatList } from '../profile/BoatList';
import { VERSION_LABEL } from '../version';
import { CREDIT_TEXT, Credit } from '../components/ui';
import { TextField } from '../components/m3';
import { ProfileBuilder } from '../profile/Builder';
import { ProfileOverview } from '../profile/Overview';
import { GearLibrary } from '../profile/GearLibrary';

/** #/profile = my profile (create if none). #/profile/<id>?c=<code> = someone's shared profile. */
export default function ProfilePage({ id: routeId, code, ownKey }: { id?: string; code?: string; ownKey?: string }) {
  const ps = useTrip(profileStore());
  const [mine, setMine] = useState(myProfileId());
  // null = overview; a number = setup wizard at that step. A profile with nothing answered yet opens in setup.
  const [setup, setSetup] = useState<number | null>(() => {
    const cur = mine ? profileStore().get<Profile>('profile', mine) : undefined;
    return !routeId && cur && !cur.savedAt && missingCore(cur).length > 10 ? 0 : null;
  });

  // "My other devices" link: this device becomes one of the profile owner's devices.
  useEffect(() => {
    if (!routeId || !ownKey) return;
    setProfileKey(routeId, ownKey);
    setMyProfileId(routeId);
    setMine(routeId);
    // Drop the key from the address bar so it isn't left in history or copied by accident.
    history.replaceState(null, '', `${location.pathname}${location.search}#/profile`);
  }, [routeId, ownKey]);

  // Opening a shared profile link saves a copy on this device so it can be added to a trip.
  useEffect(() => {
    const d = code ? decodeProfile(code) : null;
    if (!d || d.id !== routeId) return;
    const cur = ps.get<Profile>('profile', d.id);
    if (!cur || (d.p.updated || '') > (cur.updated || '')) ps.put('profile', d.id, d.p);
  }, [code, routeId, ps]);

  const id = routeId || mine;
  const p = id ? ps.get<Profile>('profile', id) : undefined;
  const editable = !!id && id === mine;

  if (!id || (!p && !routeId)) {
    return (
      <Shell title="Paddler profile">
        <section className="card hero-form">
          <p className="overline">Split Rock paddler profile</p>
          <h1>Create your profile</h1>
          <p className="ask-help">You need a profile to join a trip. It takes about five minutes, saves as you go, and comes with you to every trip you join.</p>
          <NewProfile onCreate={(nid) => { setMine(nid); setSetup(0); }} />
        </section>
        <section className="card">
          <h2>Already have a profile on another device?</h2>
          <p className="ask-help">On that device, open your profile, tap ⋮ and choose "Use on another device". Paste the link here.</p>
          <ImportMine onDone={(nid) => setMine(nid)} />
        </section>
      </Shell>
    );
  }
  if (!p) return <Shell title="Paddler profile"><section className="card"><p>This profile isn't on this device yet. Ask for their profile link again (it includes the profile).</p></section></Shell>;
  const set = (part: Partial<Profile>) => {
    const next = { ...profileStore().get<Profile>('profile', id), ...part, updated: new Date().toISOString() } as Profile;
    next.coreDone = missingCore(next).length === 0;
    if (!next.created) next.created = next.updated;
    profileStore().put('profile', id, next);
    syncProfileToTrips(id, next);
  };
  // New or unfinished profiles start in the setup wizard; it can be left any time.
  const inSetup = editable && setup !== null;
  return (
    <Shell title={inSetup ? 'Set up your profile' : editable ? 'My profile' : `${p.name}'s profile`} wizard={inSetup}>
      {inSetup
        ? <ProfileBuilder id={id} p={p} set={set} startAt={setup!} onFinish={() => { set({ savedAt: new Date().toISOString() }); setSetup(null); scrollTo(0, 0); }} />
        : <ProfileOverview id={id} p={p} set={set} editable={editable} onSetup={(step) => setSetup(step)} />}
    </Shell>
  );
}

function Shell({ children, title, wizard }: { children: React.ReactNode; title: string; wizard?: boolean }) {
  const back = sessionStorage.getItem('srtp:returnTo');
  return (
    <div className={'shell' + (wizard ? ' wizard' : '')}>
      <header className="topbar app-bar">
        <button type="button" className="icon-btn" onClick={() => (history.length > 1 ? history.back() : go(''))} aria-label="Back">←</button>
        <div className="title"><strong>{title}</strong></div>
        {/* v0.191: sync, version, your photo and the ⋮ menu, as in a trip. */}
        <AppBarActions />
      </header>
      <main className={wizard ? "page narrow" : "page wide"}>
        {back && myProfileId() && (
          <div className="banner join">
            <span>Your answers save as you go. When you're ready, head back to the trip to join it.</span>
            <button type="button" className="tonal small" onClick={() => { sessionStorage.removeItem('srtp:returnTo'); go(back); }}>Back to the trip</button>
          </div>
        )}
        {children}
        {/* v0.139: the app version, as at the bottom of each trip. */}
        <footer className="muted small foot">Split Rock Outdoors Trip planner {VERSION_LABEL}<Credit text={CREDIT_TEXT} /></footer>
      </main>
    </div>
  );
}

function NewProfile({ onCreate }: { onCreate: (id: string) => void }) {
  // Coming from a trip where the planner already added you: start from what they entered.
  const pre = (() => { try { return JSON.parse(sessionStorage.getItem('srtp:prefill') || '{}') as { name?: string; email?: string; phone?: string }; } catch { return {}; } })();
  const [name, setName] = useState(pre.name || '');
  const start = () => {
    if (!name.trim()) return; const id = newProfileId(); profileStore().put('profile', id, { name: name.trim(), ...(pre.email ? { email: pre.email } : {}), ...(pre.phone ? { phone: pre.phone } : {}), created: new Date().toISOString(), updated: new Date().toISOString() }); sessionStorage.removeItem('srtp:prefill'); setMyProfileId(id); onCreate(id);
  };
  return (
    <form className="form-stack" onSubmit={(e) => { e.preventDefault(); start(); }}>
      <div className="tf">
        <input id="newname" autoComplete="name" placeholder=" " value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="newname">Your full name</label>
      </div>
      <div><button type="submit" className="filled" disabled={!name.trim()}>Start my profile</button></div>
    </form>
  );
}

function ImportMine({ onDone }: { onDone: (id: string) => void }) {
  const [t, setT] = useState('');
  return (
    <div className="form-stack">
      <div className="tf"><input id="importmine" placeholder=" " value={t} onChange={(e) => setT(e.target.value)} /><label htmlFor="importmine">Your profile link</label></div>
      <div><button type="button" className="outlined" disabled={!t.trim()} onClick={() => { const d = decodeProfile(t); if (!d) return alert('That doesn’t look like a profile link or code.'); if (d.key) setProfileKey(d.id, d.key); profileStore().put('profile', d.id, d.p); setMyProfileId(d.id); onDone(d.id); }}>Use as my profile</button></div>
    </div>
  );
}

/** #/gear-library (v0.138): My gear shed on its own full page. */
/**
 * Decorative band across the top of the gear shed page (v0.149): gear icons scattered like
 * wallpaper, in one row that never wraps; it repeats to fill wide screens and is cut off on narrow
 * ones. White icons sit in a straight, evenly spaced row on a pink-to-navy gradient band; the order is shuffled afresh on each visit. Purely decoration: hidden from screen readers.
 */
const WALL_ICONS = ['\u{1F373}', '\u{1F372}', '\u{1F963}', '\u{1F944}', '\u{1F392}', '\u{1F526}', '\u{1F9ED}', '\u{1F5FA}', '\u{1F50B}', '\u231A', '\u{1F9E5}', '\u{1F9E4}', '\u{1F97E}', '\u{1F9E6}', '\u{1F9E2}', '\u{1F455}', '\u{1FA79}', '\u{1FA93}', '\u{1FA9A}', '\u{1F3A3}'];
/** A fresh shuffle each time the page is opened. */
const shuffled = () => WALL_ICONS.map((ic) => ({ ic, k: Math.random() })).sort((a, b) => a.k - b.k).map((x) => x.ic);
function GearWallpaper() {
  const [order] = useState(shuffled);
  const tile = order.map((ic, i) => <span key={i}>{ic + '\uFE0E'}</span>);
  return (
    <div className="gl-wall" aria-hidden="true">
      <div className="gl-wall-row">{tile}{tile}{tile}</div>
    </div>
  );
}

/** #/boats (v0.153): My boats on its own page, in the gear shed's style. */
export function BoatListPage({ pid }: { pid?: string }) {
  const ps = useTrip(profileStore());
  const me = myProfileId();
  // v0.157: #/boats/<profile id> shows someone else's boats to browse.
  const other = !!pid && pid !== me;
  const id = other ? pid : me;
  const p = id ? ps.get<Profile>('profile', id) : undefined;
  if (other && !p) return <Shell title="Boats"><section className="card"><p className="ask-help">This paddler's profile isn't on this device yet.</p></section></Shell>;
  if (!id || !p) {
    return (
      <Shell title="My boats">
        <section className="card"><h2>Make your profile first</h2><p className="ask-help">Your boats live on your paddler profile.</p><button type="button" className="filled" onClick={() => go('profile')}>Go to my profile</button></section>
      </Shell>
    );
  }
  const set = (part: Partial<Profile>) => {
    const next = { ...profileStore().get<Profile>('profile', id), ...part, updated: new Date().toISOString() } as Profile;
    profileStore().put('profile', id, next);
  };
  const first = (p.name || '').trim().split(/\s+/)[0];
  const title = first ? `${first}${/s$/i.test(first) ? '’' : '’s'} boats` : 'My boats';
  return (
    <Shell title={title}>
      <section className="card gl-page bl-page">
        <div className="gl-page-head">
          <h1>{title}</h1>
          <p className="muted">{other ? `Boats ${first || 'this paddler'} owns. Tap one for its details.` : 'The boats you own, including ones you share. Trips use them to plan who brings what, and who can borrow.'}</p>
        </div>
        <BoatList p={other ? { ...p, fleet: withSharedBoats(p.fleet || [], id) } : p} set={set} page readOnly={other} />
      </section>
    </Shell>
  );
}

export function GearLibraryPage({ pid }: { pid?: string }) {
  const ps = useTrip(profileStore());
  const me = myProfileId();
  // v0.157: #/gear-library/<profile id> shows someone else's library to browse.
  const other = !!pid && pid !== me;
  const id = other ? pid : me;
  const p = id ? ps.get<Profile>('profile', id) : undefined;
  if (other && !p) return <Shell title="Gear shed"><section className="card"><p className="ask-help">This paddler's profile isn't on this device yet.</p></section></Shell>;
  if (!id || !p) {
    return (
      <Shell title="My gear shed">
        <section className="card"><h2>Make your profile first</h2><p className="ask-help">Your gear shed lives on your paddler profile.</p><button type="button" className="filled" onClick={() => go('profile')}>Go to my profile</button></section>
      </Shell>
    );
  }
  const set = (part: Partial<Profile>) => {
    const next = { ...profileStore().get<Profile>('profile', id), ...part, updated: new Date().toISOString() } as Profile;
    profileStore().put('profile', id, next);
  };
  // The title uses the person's first name ("Bill's gear shed"), falling back to "My" without one.
  const first = (p.name || '').trim().split(/\s+/)[0];
  const libTitle = first ? `${first}${/s$/i.test(first) ? '’' : '’s'} gear shed` : 'My gear shed';
  return (
    <Shell title={libTitle}>
      <section className="card gl-page">
        <GearWallpaper />
        <div className="gl-page-head">
          <h1>{libTitle}</h1>
          <p className="muted">{other ? `The gear ${first || 'this paddler'} owns. Tap anything for its details.` : 'Build your own personal gear list. Draw from this list within any trip.'}</p>
        </div>
        <GearLibrary p={p} set={set} page readOnly={other} />
      </section>
    </Shell>
  );
}
