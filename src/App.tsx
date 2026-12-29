import { useEffect, useState } from 'react';
import Home, { JoinTrip } from './pages/Home';
import ProfilePage, { BoatListPage, GearLibraryPage } from './pages/Profile';
import PlanTrip from './pages/PlanTrip';
import { JoinBanner } from './components/JoinBanner';
import { TripProvider, useTripCtx } from './lib/trip';
import { go, useHash, scrollToPending } from './lib/useHash';
import { isShared, rememberTrip } from './lib/store';
import TripInfoPage from './pages/TripInfo';
import Dashboard from './pages/Dashboard';
import Deckplate, { DecisionsPage } from './pages/Deckplate';
import DiscussionsPage from './pages/Discussions';
import { Reservations } from './components/TripExtras';
import Tents from './pages/Tents';
import { Review } from './components/Review';
import Critical from './pages/Critical';
import MapPage from './pages/MapPage';
import { GroupTodoPage, PostTripPage, PreTripPage, TravelPage } from './pages/Itinerary';
import TripItinerary from './pages/FullItinerary';
import { TodoPage } from './components/TodoPage';
import FeedbackBoard from './pages/FeedbackBoard';
import { FeedbackButton } from './components/Feedback';
import RoutePage from './pages/Route';
import Boats, { RepairNudge } from './pages/Boats';
import { FleetReminder, MedsPrompt } from './components/Reminders';
import { VERSION_LABEL } from './version';
import logoUrl from './assets/logo.png';
import { CREDIT_TEXT, Credit, Loader } from './components/ui';
import { Avatar } from './components/Avatar';
import { ScrollTabs } from './components/ScrollTabs';
import { profileStore, type Profile } from './lib/profile';
import { useTrip } from './lib/store';

/** Review mode (click-to-comment) is for whoever is reviewing the app: open the app once with ?review=1 to turn it on, ?review=0 to turn it off. */
function reviewEnabled() {
  try {
    const q = new URLSearchParams(location.search).get('review');
    if (q === '1') localStorage.setItem('srtp:reviewer', '1');
    if (q === '0') localStorage.removeItem('srtp:reviewer');
    return !!(window as any).SRTP_REVIEWER || localStorage.getItem('srtp:reviewer') === '1';
  } catch {
    return false;
  }
}
const REVIEW_ON = reviewEnabled();

/** The Split Rock Outdoors logo when the app starts (once per visit). */
function Splash() {
  const [show] = useState(() => !sessionStorage.getItem('srtp:splash') && !navigator.webdriver);
  useEffect(() => { sessionStorage.setItem('srtp:splash', '1'); }, []);
  if (!show) return null;
  return <div className="splash" aria-hidden="true"><div className="splash-in"><img src={logoUrl} alt="" /><p className="splashtitle">SRO Planner</p><Loader /></div></div>;
}
import Menu from './pages/Menu';
import Gear from './pages/Gear';
import Costs from './pages/Costs';
import Report from './pages/Report';
import { FloatPlanPage } from './components/FloatPlan';
import TripBook from './pages/TripBook';
import { TripTour } from './components/Tour';
import Roster from './pages/Roster';
import ActivityPage from './pages/Activity';
import { TopBar } from './components/TopBar';
import { useTrackSeen } from './components/PersonCard';
import { importMove, moveLink, newAddressLive, onOldAddress } from './lib/move';
import { NeedsSignIn, TripGate } from './components/Gates';

/** Every page of a trip. Ids stay stable so links keep working; GROUPS sets the six main tabs. */
export const TABS = [
  { id: 'home', label: 'Home', icon: '', el: Dashboard },
  { id: 'critical', label: 'Critical', icon: '⚠', el: Critical },
  { id: 'deckplate', label: 'My details', icon: '🛶', el: Deckplate },
  { id: 'roster', label: 'Roster', icon: '👥', el: Roster },
  { id: 'overview', label: 'Route info', icon: '🏞', el: TripInfoPage },
  { id: 'route', label: 'Route planner', icon: '〰', el: RoutePage },
  { id: 'reservations', label: 'Reservations', icon: '📋', el: Reservations },
  { id: 'boats', label: 'Boats', icon: '🛶', el: Boats },
  // Trip decisions live in Trip plan (v0.39).
  { id: 'decisions', label: 'Trip decisions', icon: '🧭', el: DecisionsPage },
  { id: 'discussions', label: 'Discussions', icon: '💬', el: DiscussionsPage },
  { id: 'tents', label: 'Tents', icon: '⛺', el: Tents },
  { id: 'map', label: 'Maps', icon: '🗺', el: MapPage },
  { id: 'travel', label: 'Travel', icon: '', el: TravelPage },
  { id: 'itinerary', label: 'Trip itinerary', icon: '🧭', el: TripItinerary },
  { id: 'todo', label: 'To do', icon: '☑', el: GroupTodoPage },
  { id: 'pretrip', label: 'Pre-trip', icon: '🚗', el: PreTripPage },
  { id: 'posttrip', label: 'Post-trip', icon: '🏠', el: PostTripPage },
  { id: 'menu', label: 'Food', icon: '🍳', el: Menu },
  { id: 'gear', label: 'Gear', icon: '🎒', el: Gear },
  { id: 'costs', label: 'Costs', icon: '💵', el: Costs },
  { id: 'report', label: 'Trip report', icon: '📖', el: Report },
  { id: 'activity', label: 'Crew activity', icon: '📊', el: ActivityPage },
  { id: 'book', label: 'Trip book', icon: '🖨', el: TripBook },
];

export const GROUPS = [
  { id: 'home', label: 'Home', icon: '', pages: ['home'] },
  { id: 'details', label: 'Trip details', icon: '🏞', pages: ['roster', 'overview', 'reservations', 'tents', 'map', 'costs', 'activity', 'book'] },
  { id: 'itinerary', label: 'Trip plan', icon: '🧭', pages: ['decisions', 'todo', 'pretrip', 'itinerary', 'posttrip', 'discussions', 'report'] },
  { id: 'deckplate', label: 'My details', icon: '🛶', pages: ['deckplate'] },
  { id: 'menu', label: 'Food', icon: '🍳', pages: ['menu'] },
  { id: 'gear', label: 'Gear', icon: '🎒', pages: ['boats', 'gear'] },
];

/** Pages that belong to a group but don't get their own subtab. */
const HIDDEN_SUBTABS = ['report', 'activity', 'book'];
/** Pages that use most of a wide screen (80%), so more fits at once. */
const WIDE_PAGES = ['home'];
/** Pages that moved (v0.28): old links land on their new home. */
const MOVED: Record<string, string> = { route: 'itinerary', onriver: 'itinerary', myitinerary: 'itinerary', travel: 'pretrip', conditions: 'overview', plan: 'pretrip', safety: 'overview', debrief: 'posttrip', notes: 'home' };

/** Day trips get their own (lighter) planner. Placeholder until it's built. */
function FindTrips() {
  return (
    <div className="home">
      <header className="hero devhero">
        <img src={logoUrl} alt="Split Rock Outdoors" width={96} height={96} />
        <div>
          <h1><small className="herokick">Find trips</small></h1>
          <p>This pathway is currently under construction.</p>
        </div>
      </header>
      <div className="row"><button onClick={() => go('')}>← Home</button></div>
    </div>
  );
}

export default function App() {
  return <><Splash /><MoveBanner /><Gated /><FeedbackButton />{REVIEW_ON && <Review />}</>;
}

/** On the old github.io address: offer to move to planner.splitrockoutdoors.ca, once it's live. */
function MoveBanner() {
  const [live, setLive] = useState(false);
  useEffect(() => { if (onOldAddress()) newAddressLive().then(setLive); }, []);
  if (!live) return null;
  return (
    <div className="move-banner" role="region" aria-label="New address">
      <span><strong>The planner has moved</strong> to planner.splitrockoutdoors.ca. Your trips, profile and unsynced changes come with you.</span>
      <a className="filled" href={moveLink()}>Move now</a>
    </div>
  );
}

/** On the new address: take in a device's data from the old address. */
function MoveIn({ d }: { d: string }) {
  const [n] = useState(() => importMove(d));
  useEffect(() => { history.replaceState(null, '', location.pathname + '#/'); const t = setTimeout(() => go(''), 2500); return () => clearTimeout(t); }, []);
  return (
    <div className="page"><section className="card empty-start">
      <h2>{n ? 'Welcome to the new address' : 'Nothing to move'}</h2>
      <p className="muted">{n ? 'Your trips and profile are here now. Bookmark this page, and if you added the planner to your home screen, add it again from here.' : 'This device had no saved trips or profile to bring over.'}</p>
    </section></div>
  );
}

/** Moving devices never needs sign-in; everything else does when Google accounts are on. */
function Gated() {
  const parts = useHash();
  if (parts[0]?.startsWith('move')) return <Routes />;
  // v0.127: the float plan page is for people at home, so it never asks anyone to sign in.
  if (parts[0] === 'float' && parts[1]) return <FloatPlanPage token={parts[1].split('?')[0]} />;
  return <NeedsSignIn><Routes /></NeedsSignIn>;
}

function Routes() {
  const parts = useHash();
  // A different page (a profile, a trip, home) starts at the top; tabs inside a trip handle their own.
  const where = `${parts[0] || ''}/${(parts[1] || '').split('?')[0]}`;
  useEffect(() => { window.scrollTo(0, 0); scrollToPending(); }, [where]);
  if (parts[0] === 'trip' && parts[1]) {
    // Links from comment emails end in ?thread=<card>: open that card's comments on arrival.
    const qi = location.hash.indexOf('?');
    if (qi > -1) {
      const th = new URLSearchParams(location.hash.slice(qi + 1)).get('thread');
      if (th) sessionStorage.setItem('srtp:openThread', th);
    }
    const tripId = parts[1].split('?')[0];
    return (
      <TripGate tripId={tripId}>
        <TripProvider tripId={tripId}>
          <TripShell tab={(parts[2] || 'home').split('?')[0]} />
        </TripProvider>
      </TripGate>
    );
  }
  if (parts[0]?.startsWith('move')) return <MoveIn d={new URLSearchParams(location.hash.split('?')[1] || '').get('d') || ''} />;
  if (parts[0] === 'plan-trip') return <PlanTrip />;
  if (parts[0] === 'join') return <JoinTrip />;
  if (parts[0] === 'find-trips') return <FindTrips />;
  if (parts[0] === 'todo') return <TodoPage />;
  if (parts[0] === 'gear-library') return <GearLibraryPage pid={parts[1]} />;
  if (parts[0] === 'boats') return <BoatListPage pid={parts[1]} />;
  if (parts[0] === 'feedback') return <FeedbackBoard />;
  if (parts[0]?.startsWith('profile')) {
    const [id, query] = (parts[1] || '').split('?');
    const q = new URLSearchParams(query || '');
    const code = q.get('c') || undefined;
    const ownKey = q.get('mine') === '1' ? q.get('k') || undefined : undefined;
    return <ProfilePage key={id || 'me'} id={id || undefined} code={code} ownKey={ownKey} />;
  }
  return <Home />;
}

function TripShell({ tab }: { tab: string }) {
  const ctx = useTripCtx();
  useTrackSeen();
  // The Levels and weather tab was removed in v0.17.1; its old links open River Details.
  const T = TABS.find((t) => t.id === (MOVED[tab] || tab)) || TABS[0];
  const G = GROUPS.find((g) => g.pages.includes(T.id));
  // v0.159: the section tabs' line is a pink-to-navy gradient. The open tab's outline picks up the same
  // gradient at its own spot, so the two join without a seam; this keeps that spot up to date.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('.shell .subtabs');
    if (!bar) return;
    let raf = 0;
    const sync = () => {
      raf = 0;
      const btn = bar.querySelector<HTMLElement>('button.active');
      const b = bar.getBoundingClientRect();
      bar.style.setProperty('--grad-w', `${Math.round(b.width)}px`);
      if (btn) bar.style.setProperty('--tab-x', `${Math.round(b.left - btn.getBoundingClientRect().left)}px`);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(sync); };
    sync();
    bar.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    const ro = new ResizeObserver(on); ro.observe(bar);
    return () => { bar.removeEventListener('scroll', on); window.removeEventListener('resize', on); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [T.id, G?.id]);
  useEffect(() => {
    if (ctx.meta.name && ctx.meta.name !== 'Loading trip…')
      rememberTrip({ id: ctx.tripId, name: ctx.meta.name, river: ctx.river.name, dates: ctx.meta.startDate, cover: ctx.meta.cover });
  }, [ctx.meta.name, ctx.meta.startDate, ctx.tripId, ctx.river.name, ctx.meta.cover]);
  // A moved page's old address is swapped for its new one, so links on the page know where they are.
  useEffect(() => { if (MOVED[tab]) location.replace(location.href.replace(new RegExp(`/${tab}(?=$|[/?])`), `/${MOVED[tab]}`)); }, [tab]);
  const Page = T.el;
  // Land at the top of each page, so its title is in view.
  useEffect(() => { window.scrollTo(0, 0); scrollToPending(); }, [T.id]);
  return (
    <div className={'shell tab-' + T.id}>
      <TopBar />
      <ScrollTabs as="nav" className="tabs" wrapClass="tabs-wrap">
        {GROUPS.map((g) => (
          <button key={g.id} data-tour={'tab-' + g.id} className={g.id === G?.id ? 'active' : ''} onClick={() => go(`trip/${ctx.tripId}/${g.pages[0]}`)}>
            <span>{g.label}</span>
          </button>
        ))}
      </ScrollTabs>
      {G && G.id !== 'home' && (
        <header className={'page-head' + (WIDE_PAGES.includes(T.id) ? ' wide' : '')}>
          {G.id === 'deckplate' ? <MyDetailsTitle label={G.label} /> : <h1>{G.label}</h1>}
        </header>
      )}
      {G && G.id !== 'gear' && G.pages.filter((x) => !HIDDEN_SUBTABS.includes(x)).length > 1 && (
        <ScrollTabs as="nav" className="subtabs">
          {G.pages.filter((x) => !HIDDEN_SUBTABS.includes(x)).map((id) => { const t = TABS.find((x) => x.id === id)!; return (
            <button key={id} className={id === T.id ? 'active' : ''} aria-current={id === T.id ? 'page' : undefined} onClick={() => go(`trip/${ctx.tripId}/${id}`)}>{t.label}</button>
          ); })}
        </ScrollTabs>
      )}
      <main className={'page' + (WIDE_PAGES.includes(T.id) ? ' wide' : '')}>
        {/* Reminders and the join prompt live on My Deckplate (and Crew), not on every page. */}
        <JoinBanner visible={T.id === 'deckplate' || T.id === 'roster'} />
        {T.id === 'deckplate' && <><RepairNudge /><MedsPrompt /><FleetReminder where="trip" /></>}
        {!isShared && T.id === 'deckplate' && (
          <div className="banner">
            Demo mode: this trip is saved on this device only. Shared, live editing turns on once the database is connected.
          </div>
        )}
        <Page />
        <footer className="muted small foot">Split Rock Outdoors Trip planner {VERSION_LABEL}<Credit text={CREDIT_TEXT} /></footer>
      </main>
      <TripTour ready={T.id === 'home' && !!ctx.me} />
    </div>
  );
}

/** My details (v0.49): the person's photo beside the page title, so it's clear the page is theirs. */
function MyDetailsTitle({ label }: { label: string }) {
  const { people, me } = useTripCtx();
  const ps = useTrip(profileStore());
  const p = people.find((x) => x.id === me) as { name: string; photo?: string; profileId?: string } | undefined;
  const prof = p?.profileId ? ps.get<Profile>('profile', p.profileId) : undefined;
  return (
    <div className="mydetails-title">
      {p && <Avatar name={p.name} photo={p.photo || prof?.photo} size={56} />}
      <div><h1>{label}</h1>{p && <p className="mydetails-name">{p.name}</p>}</div>
    </div>
  );
}
