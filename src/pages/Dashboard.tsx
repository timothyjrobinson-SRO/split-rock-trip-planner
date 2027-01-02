import { Comments, useComments, useSeen } from '../components/Comments';
import { fmtDistRound, fmtSpeed, speedUnit, toDisplaySpeed } from '../lib/units';
import { useRiverDays } from './Route';
import { drivePickAvailable, pickFromDrive } from '../components/DrivePick';
import { readState, updateReadState } from '../lib/readState';
import { FitLine } from '../components/FitLine';
import { PostPhotos } from '../components/PhotoZoom';
import { gearShown } from '../data/template';
import { APP_VERSION } from '../version';
import { RS_TEXT, RsvpControl, useRsvpStatus } from '../components/Rsvp';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isFlat, useTripCtx, type Meta } from '../lib/trip';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { go, goTo } from '../lib/useHash';
import { FIRE_CLASSES, FIRE_COLORS, ago, fetchFire, useLive, type Fire } from '../lib/live';
import { WMO, fetchGauge, fetchWeather, type Day } from './Conditions';
import { useItin } from '../lib/useItin';
import { hasCoords } from '../lib/places';
import { chainage, locate } from '../lib/geo';
import { tripTasks, assignees, complete, isDone, setDone, visibleTo, type GroupTask } from '../lib/tasks';
import { Avatar } from '../components/Avatar';
import { RichText } from '../components/RichText';
import { PersonButton } from '../components/PersonCard';
import { Dialog, Menu } from '../components/m3';
import { EditIcon, Loader } from '../components/ui';
import { ImageIcon, imagesFrom, useImageUpload } from '../components/ImagePicker';
import { INFO_SECTIONS, sectionFilled, useShownInfoSections, useTripInfo, withRiverDefaults } from './TripInfo';
import { useMenuSlots } from './Menu';
import { recommendedQty } from '../data/gearRules';
import { typicalFlow } from '../data/flowMedians';
import { safeUrl, imgUrl, coverFor } from '../lib/safe';
import { useMyRole } from '../lib/membership';
import { useTrip, type Rec } from '../lib/store';
import { useOwnTents, type Tent } from './Tents';
import { OfflineCardBody } from '../components/Offline';
import { useBoats } from './Boats';
import { HeroTopo, TOPO_HERO_TRIPS } from '../components/HeroTopo';
import { ScheduledReminders } from '../components/ScheduledReminders';
import { HeroBlur, HeroImage, ThemeEditor } from '../components/ThemeEditor';
import { PaletteIcon } from '../components/ui';
import { BOAT_TYPES, seatsOf } from '../data/boats';
import type { Receipt } from './Costs';

/**
 * The trip's home page (v0.23): a dashboard of where the trip stands. Every card links to
 * the page it summarizes. Trip leaders post announcements here, with pictures.
 */

export type Post = { title?: string; body: string; images: string[]; author: string; authorName: string; created: string; edited?: string; pinned?: boolean };
type Meal = { day: number; slot: string; recipeId?: string | null; title?: string; cooks: string[]; skip?: string; planner?: string };
type GearItem = { name: string; group?: string; need?: number; qty?: number; removed?: boolean };
type GearStatus = { gearId: string; personId: string; status: string };

const page = (tripId: string, tab: string) => `trip/${tripId}/${tab}`;

/**
 * Can this person change the whole trip (set-up, decisions, announcements)? Trip leaders and, from
 * v0.49, editors: people with full editing rights who aren't leading the actual trip.
 */
export function useIsLeader() {
  const { me, meta, people, tripId } = useTripCtx();
  const role = useMyRole(tripId);
  // With Google accounts on, the Sheet says who leads. Otherwise: the planner, or a crew role naming a leader.
  if (role !== 'open') return role === 'leader' || role === 'editor';
  const p = people.find((x) => x.id === me);
  return !!me && (me === meta.plannerId || /lead|planner|organi[sz]er/i.test(p?.role || ''));
}

/**
 * Trip home (v0.108): the trip photo, then at-a-glance tiles. Each tile leads with one big fact and
 * one line, carries a coloured label for the part of the app it sums up, and the whole tile opens
 * that page. Nothing on home is edited in place; the full cards live on the other pages.
 * v0.109: Discussions and Roster are the two big tiles, and each person can reorder or hide tiles.
 */
type TId = 'discussions' | 'talk' | 'roster' | 'foryou' | 'todo' | 'weather' | 'water' | 'fire' | 'menu' | 'gear' | 'boats' | 'tents' | 'costs' | 'map';
const TILES: { id: TId; title: string; El: () => ReactNode }[] = [
  { id: 'discussions', title: 'Announcements', El: AnnouncementsTile },
  { id: 'roster', title: 'Roster', El: RosterTile },
  { id: 'talk', title: 'Discussions', El: DiscussionsTile },
  { id: 'foryou', title: 'For you', El: ForYouTile },
  { id: 'todo', title: 'Group to do', El: TodoTile },
  { id: 'weather', title: 'Weather', El: WeatherTile },
  { id: 'water', title: 'Water', El: WaterTile },
  { id: 'fire', title: 'Fire', El: FireTile },
  { id: 'menu', title: 'Menu', El: () => <ProgressTile id="menu" over="Menu" sec="food" unit="meals planned" /> },
  { id: 'gear', title: 'Group gear', El: () => <ProgressTile id="gear" over="Group gear" sec="gear" unit="shared items covered" /> },
  { id: 'boats', title: 'Boats', El: BoatsTile },
  { id: 'tents', title: 'Tents', El: () => <ProgressTile id="tents" over="Tents" sec="details" unit="paddlers in a tent" /> },
  { id: 'costs', title: 'Costs', El: CostsTile },
  { id: 'map', title: 'Map', El: MapTile },
];
type TileLayout = { order: TId[]; hidden: TId[] };
const TILE_KEY = 'srtp:homeTiles';
/** Each person's own tile order and hidden tiles, kept on their device and used for every trip. */
function loadTiles(): TileLayout {
  let l: Partial<TileLayout> = {};
  try { l = JSON.parse(localStorage.getItem(TILE_KEY) || '{}'); } catch { /* fresh */ }
  const ids = TILES.map((t) => t.id);
  const saved = (l.order || []).filter((x) => ids.includes(x));
  // v0.204.2: the new Discussions tile goes right after Roster for people with a saved layout.
  if (l.order?.length && !saved.includes('talk')) saved.splice(Math.max(0, saved.indexOf('roster') + 1), 0, 'talk');
  return { order: [...saved, ...ids.filter((x) => !saved.includes(x))], hidden: (l.hidden || []).filter((x) => ids.includes(x)) };
}

export default function Dashboard() {
  const [layout, setLayout] = useState<TileLayout>(loadTiles);
  const [editing, setEditing] = useState(false);
  const [theming, setTheming] = useState(false);
  const leader = useIsLeader();
  const look = useHeroLook();
  const save = (l: TileLayout) => { setLayout(l); try { localStorage.setItem(TILE_KEY, JSON.stringify(l)); } catch { /* storage full */ } };
  const byId = Object.fromEntries(TILES.map((t) => [t.id, t]));
  const { meta } = useTripCtx();
  const tTitle = (t: { id: TId; title: string }) => (t.id === 'water' && isFlat(meta) ? 'Wind' : t.title);
  return (
    <div className="dash home2">
      <Hero />
      <div className="tiles">
        {layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => { const T = byId[id].El; return <T key={id} />; })}
      </div>
      <div className="home-edit">
        <button className="text-btn" onClick={() => setEditing(true)}><EditIcon /> Arrange the home page</button>
        {leader && <button className="text-btn" onClick={() => setTheming(true)}><PaletteIcon /> Edit theme</button>}
      </div>
      {leader && (
        <ThemeEditor open={theming} onClose={() => setTheming(false)} cover={look.cover} mapLine={look.riverLine} defaultBanner={look.defaultBanner} />
      )}
      <Dialog open={editing} onClose={() => setEditing(false)} title="Arrange the home page" supporting="Change the order of the tiles or hide the ones you don't need. This is just for you, on this device.">
        <ol className="tile-arrange">
          {layout.order.map((id, i) => {
            const t = byId[id];
            const off = layout.hidden.includes(id);
            const move = (d: number) => { const o = [...layout.order]; [o[i], o[i + d]] = [o[i + d], o[i]]; save({ ...layout, order: o }); };
            return (
              <li key={id} className={off ? 'off' : ''}>
                <span className="ta-ic" aria-hidden="true">{TILE_ICONS[tTitle(t)] || '•'}</span>
                <span className="ta-name">{tTitle(t)}</span>
                <button className="icon-btn" aria-label={`Move ${tTitle(t)} up`} disabled={i === 0} onClick={() => move(-1)}>↑</button>
                <button className="icon-btn" aria-label={`Move ${tTitle(t)} down`} disabled={i === layout.order.length - 1} onClick={() => move(1)}>↓</button>
                <label className="switch-row"><input type="checkbox" checked={!off} onChange={() => save({ ...layout, hidden: off ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id] })} /><span>{off ? 'Hidden' : 'Shown'}</span></label>
              </li>
            );
          })}
        </ol>
        <p className="ta-reset"><button className="text-btn" onClick={() => save({ order: TILES.map((t) => t.id), hidden: [] })}>Reset to the standard layout</button></p>
      </Dialog>
    </div>
  );
}

// ---------- Tiles ----------

/** Each tile's plain icon (v0.108.2), shown before its name in Noto Emoji like the page headings. */
const TILE_ICONS: Record<string, string> = {'For you': '👤', 'Roster': '👥', 'Group to do': '☑', 'Weather': '⛅', 'Water': '🌊', 'Wind': '💨', 'Fire': '🔥', 'Menu': '🍽', 'Group gear': '🎒', 'Boats': '🛶', 'Discussions': '💬', 'Announcements': '📣', 'Tents': '⛺', 'Route info': '🧭', 'Costs': '💵', 'Map': '🗺'};

type Sec = 'details' | 'plan' | 'mine' | 'food' | 'gear';
/** One at-a-glance tile: a link to its page with a section label, the big fact, a line, and the page's name. */
function Tile({ sec, over, big, ctx, to, anchor, foot, wide, bigTone, children }: { sec: Sec; over: string; big?: ReactNode; ctx?: ReactNode; to: string; anchor?: string; foot: string; wide?: boolean; bigTone?: string; children?: ReactNode }) {
  return (
    <a href={'#/' + to} className={'tile sec-' + sec + (wide ? ' wide' : '')} onClick={(e) => { if (anchor) { e.preventDefault(); goTo(to, anchor); } }}>
      {/* v0.110: on wide screens the icon is large, on the left and centred, with the text beside it. */}
      <span className="tile-bigic" aria-hidden="true">{TILE_ICONS[over] || '•'}</span>
      <span className="tile-over"><i aria-hidden="true">{TILE_ICONS[over] || '•'}</i>{over}</span>
      {big !== undefined && <span className={'tile-big' + (bigTone ? ' ' + bigTone : '')}>{big}</span>}
      {ctx && <span className="tile-ctx">{ctx}</span>}
      {children}
      <span className="tile-foot">{foot}<span aria-hidden="true">→</span></span>
    </a>
  );
}

function ForYouTile() {
  const { store, people, nameOf, me, tripId } = useTripCtx();
  const group = tripTasks(store, people, nameOf).filter((t) => assignees(t, people).includes(me) && !isDone(store, t, me));
  const own = store.list<{ text: string; owner: string; done?: boolean }>('myTask').filter((t) => t.owner === me && !t.done);
  const n = group.length + own.length;
  return (
    <Tile sec="mine" over="For you" to={page(tripId, 'deckplate')} foot="My details"
      big={n ? `${n} task${n === 1 ? '' : 's'}` : 'All done'} ctx={n ? 'waiting on you' : 'Nothing is waiting on you right now'} />
  );
}

function RosterTile() {
  const { people, tripId, me, store } = useTripCtx();
  // v0.205.21: your own row has a "Confirm" button while you're not confirmed (the tile itself is a link).
  const confirmMe = (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); store.patch('person', me, { rsvp: 'yes', committed: true, rsvpBy: me || undefined }); };
  const crew = (people as CrewP[]).filter((p) => !p.placeholder);
  const st = useRsvpStatus();
  const rank: Record<string, number> = { yes: 0, tbd: 1, invited: 2, no: 3 };
  const sorted = [...crew].sort((a, b) => rank[st(a)] - rank[st(b)] || a.name.localeCompare(b.name));
  const yes = crew.filter((p) => st(p) === 'yes').length;
  const max = crew.length > 12 ? 24 : 15;
  return (
    <Tile wide sec="details" over="Roster" to={page(tripId, 'roster')} foot="Roster" big={`${yes} paddler${yes === 1 ? '' : 's'}`} ctx={crew.length - yes > 0 ? `${crew.length - yes} yet to be confirmed` : 'Everyone is confirmed'}>
      {/* v0.204.4: three columns on wide screens, and smaller (four columns) once the crew is big. */}
      <span className={'tile-people' + (sorted.length > 12 ? ' dense' : '')}>
        {sorted.slice(0, max).map((p) => (
          <span key={p.id} className={'tp-row' + (p.id === me && (st(p) === 'tbd' || st(p) === 'invited') ? ' tp-askme' : '')}>{/* v0.205.11: a confirmed paddler gets the green tick on their picture, like the to-do faces. */}<span className={'tp-face' + (st(p) === 'yes' ? ' done' : '')} role={st(p) === 'yes' ? 'img' : undefined} aria-label={st(p) === 'yes' ? `${p.name}: ${RS_TEXT.yes}` : undefined} title={st(p) === 'yes' ? RS_TEXT.yes : undefined}><Avatar name={p.name} photo={p.photo} size={sorted.length > 12 ? 22 : 28} /></span><span className="tp-name">{p.name}</span>{p.id === me && (st(p) === 'tbd' || st(p) === 'invited') ? <span role="button" tabIndex={0} className="rsvp-confirm tp-confirm" aria-label="Confirm that you're coming" onClick={confirmMe} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') confirmMe(e); }}>Confirm</span> : st(p) !== 'yes' && <span className={'tp-st st-' + st(p)} role="img" aria-label={st(p) === 'tbd' ? 'Not decided yet' : RS_TEXT[st(p) as keyof typeof RS_TEXT]} title={st(p) === 'tbd' ? 'Not decided yet' : RS_TEXT[st(p) as keyof typeof RS_TEXT]}>{({ yes: '✓', tbd: '?', invited: '✉', no: '✕' } as Record<string, string>)[st(p)] || '?'}</span>}</span>
        ))}
        {sorted.length > max && <span className="muted small tp-more">and {sorted.length - max} more</span>}
      </span>
    </Tile>
  );
}

function TodoTile() {
  const { store, people, nameOf, me, tripId } = useTripCtx();
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre' && visibleTo(t, me));
  const open = tasks.filter((t) => !complete(store, t, people));
  const done = tasks.length - open.length;
  return (
    <Tile sec="plan" over="Group to do" to={page(tripId, 'todo')} anchor="checklist-pre" foot="Pre-trip to do list"
      big={open.length ? `${open.length} task${open.length === 1 ? "" : "s"}` : 'All done'} ctx={`${done} of ${tasks.length} done`}>
      <span className="tile-bar" aria-hidden="true"><span style={{ width: (tasks.length ? (done * 100) / tasks.length : 0) + '%' }} /></span>
    </Tile>
  );
}

function WeatherTile() {
  const { tripId, meta } = useTripCtx();
  const pt = usePoint();
  const wx = useLive<Day[]>(`wx:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchWeather(pt), [pt[0], pt[1]]);
  const cal = tripCalendar(meta).filter((d) => d.iso);
  const today = new Date(); const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const day = (wx.data || []).find((d) => cal.some((c) => c.iso === d.date) && d.date >= todayIso);
  const desc = day ? (WMO[day.code] || '').split(' ').slice(1).join(' ') : '';
  const ctx = !cal.length ? 'Set the trip dates to see the forecast' : day ? `${desc} · high ${Math.round(day.max)}°, low ${Math.round(day.min)}°` : 'The forecast shows about two weeks before the trip';
  return (
    <Tile sec="details" over="Weather" to={page(tripId, 'overview')} anchor="card-weather" foot="Route info"
      big={day ? <><span className="tile-wx" aria-hidden="true">{(WMO[day.code] || '').split(' ')[0]}</span>{Math.round(day.max)}°</> : '—'} ctx={ctx} />
  );
}

/**
 * Wind (v0.127): on flatwater trips the Water tile shows the wind instead. Big lakes are crossed by
 * the wind forecast, not the flow. The strongest wind of the first trip day in the forecast.
 */
function WindTile() {
  const { tripId, meta } = useTripCtx();
  const pt = usePoint();
  const wx = useLive<Day[]>(`wx:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchWeather(pt), [pt[0], pt[1]]);
  const cal = tripCalendar(meta).filter((d) => d.iso);
  const today = new Date(); const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const day = (wx.data || []).find((d) => cal.some((c) => c.iso === d.date) && d.date >= todayIso);
  const gust = day?.hours?.reduce((m, h) => Math.max(m, h.gust || 0), 0) || 0;
  const w = day ? Math.round(day.wind) : 0;
  const word = !day ? '' : w < 15 ? 'Light' : w < 25 ? 'Breezy' : w < 35 ? 'Windy' : 'Very windy';
  const when = day ? new Date(day.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const ctx = !cal.length ? 'Set the trip dates to see the wind forecast' : day ? `${word} on ${when}${gust ? ` · gusts to ${fmtSpeed(gust)}` : ''}` : 'The forecast shows about two weeks before the trip';
  return (
    <Tile sec="details" over="Wind" to={page(tripId, 'overview')} anchor="card-weather" foot="Route info"
      big={day ? <>{Math.round(toDisplaySpeed(w))}<small> {speedUnit()}</small></> : '—'} bigTone={day ? (w < 25 ? 'ok' : w < 35 ? 'warn' : 'bad') : ''} ctx={ctx} />
  );
}

function WaterTile() {
  const { meta } = useTripCtx();
  if (isFlat(meta)) return <WindTile />;
  return <RiverWaterTile />;
}

function RiverWaterTile() {
  const { river, tripId } = useTripCtx();
  const { info } = useTripInfo();
  const st = (info.gaugeId || river.gauge.stationId || '').trim();
  const g = useLive(`gauge:${st}`, () => fetchGauge(st), [st]);
  if (!st) return null;
  const flow = g.data?.latest?.flow;
  const level = g.data?.latest?.level;
  const typical = typicalFlow(st);
  // v0.113.2: the day's average flow (the median for this date across every year on record), not the station number.
  const today = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const avg = typical != null ? `Average for ${today}: ${typical < 10 ? typical.toFixed(1) : Math.round(typical)} m³/s` : '';
  const ctx = avg ? avg + (flow != null && typical ? ` · now ${Math.round((flow / typical) * 100)}%` : g.error ? " · the gauge isn't reporting right now" : '') : g.error ? "The gauge isn't reporting right now" : info.gaugeName || `Station ${st}`;
  return (
    <Tile sec="details" over="Water" to={page(tripId, 'overview')} anchor="card-water-level" foot="Route info"
      big={flow != null ? <>{flow < 10 ? flow.toFixed(1) : Math.round(flow)}<small> m³/s</small></> : level != null ? <>{level.toFixed(2)}<small> m</small></> : '—'} ctx={ctx} />
  );
}

function FireTile() {
  const { store, tripId } = useTripCtx();
  const pt = usePoint();
  const fire = useLive<Fire>(`fire:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchFire(pt), [pt[0], pt[1]]);
  const posted = store.list<{ rating: string; ban: boolean; at: string }>('fireLog').sort((a, b) => b.at.localeCompare(a.at))[0];
  const label = posted?.rating || fire.data?.label || '';
  const idx = FIRE_CLASSES.indexOf(label);
  const none = !label && fire.data;
  return (
    <Tile sec="details" over="Fire" to={page(tripId, 'overview')} anchor="card-fire-danger" foot="Route info"
      big={label || (none ? 'None' : '—')} bigTone={label ? (idx <= 0 ? 'ok' : idx >= 2 ? 'bad' : 'warn') : none ? 'ok' : ''}
      ctx={label ? (posted?.ban ? 'Fire ban in effect' : 'Fire danger near the route') : none ? 'No current danger' : fire.error ? "Couldn't reach the fire service" : 'Checking…'}>
      <span className="tile-scale" aria-hidden="true">{FIRE_CLASSES.map((c, i) => <span key={c} style={{ background: i <= idx ? FIRE_COLORS[i] : none && i === 0 ? '#1f8a4c' : undefined }} />)}</span>
    </Tile>
  );
}

function ProgressTile({ id, over, sec, unit }: { id: string; over: string; sec: Sec; unit: string }) {
  const t = useProgress().find((x) => x.id === id)!;
  const m = t.detail.match(/^(\d+) of (\d+)/);
  return (
    <Tile sec={sec} over={over} to={t.to} anchor={(t as { anchor?: string }).anchor} foot={t.label.replace(/ (planned|covered|done|filled in)$/, '').replace('Paddlers in a tent', 'Tents').replace('Meals', 'Menu plan').replace('Group gear', 'Gear list').replace('Route info', 'Route info')}
      big={m ? `${m[1]} of ${m[2]}` : '—'} ctx={<span className="tile-ringline"><Ring pct={t.pct} />{m ? unit : t.detail}</span>} />
  );
}

/** A plus in a circle (v0.204.3): "write a new one", where a pencil would suggest changing an old one. */
function PlusCircleIcon() {
  return <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 7.6v8.8M7.6 12h8.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

/**
 * Announcements (v0.204): short messages from the trip leaders, right on the home page. The widget
 * shows the latest (a pinned one first), leaders post new ones from it, and "Previous announcements"
 * opens every one in a window to scroll back through. Announcements are no longer part of Discussions,
 * so nobody mistakes one for a discussion post.
 */
function AnnouncementsTile() {
  const { store, nameOf, tripId, me, people } = useTripCtx();
  const leader = useIsLeader();
  const posts = sortedPosts(store.list<Post>('post'));
  const latest = posts[0];
  const fresh = useNewPosts(tripId, posts.map((p) => p.id), (id) => posts.find((p) => p.id === id)?.author === me);
  const [past, setPast] = useState(false);
  const [writing, setWriting] = useState(false);
  const [focus, setFocus] = useState<string | undefined>();
  // Opened from the bell, an email or an old link: open the window at that announcement.
  useEffect(() => {
    const check = () => {
      const id = sessionStorage.getItem('srtp:openAnn');
      if (!id) return;
      sessionStorage.removeItem('srtp:openAnn');
      setFocus(id); setPast(true);
    };
    check();
    window.addEventListener('srtp:openAnn', check);
    return () => window.removeEventListener('srtp:openAnn', check);
  }, []);
  const photo = latest && (people.find((x) => x.id === latest.author) as { photo?: string } | undefined)?.photo;
  return (
    <section className="tile wide sec-plan tile-static ann-tile" aria-label="Announcements">
      <span className="tile-bigic" aria-hidden="true">📣</span>
      <span className="tile-over"><i aria-hidden="true">📣</i>Announcements</span>
      {/* v0.204.5: the title is the tile's big pink line, like the other tiles, always on one line. */}
      {latest?.title && <FitLine className="tile-big ann-big" text={latest.title} />}
      {latest ? (
        <div className="ann-latest">
          <div className="ann-who">
            <Avatar name={latest.authorName || nameOf(latest.author)} photo={photo} size={28} />
            <span><strong>{(latest.authorName || nameOf(latest.author)).split(' ')[0]}</strong> <span className="muted small">{ago(latest.created)}{latest.pinned ? ' · 📌 Pinned' : ''}</span>{fresh.has(latest.id) && <span className="new-pill">NEW</span>}</span>
          </div>
          <div className="ann-body"><RichText text={latest.body} /></div>
          {!!latest.images?.length && <Gallery images={latest.images} />}
        </div>
      ) : <p className="muted ann-empty">{leader ? 'No announcements yet. Tap + to post a short message for the whole crew.' : 'No announcements yet. Short messages from the trip leaders show up here.'}</p>}
      {/* v0.204.1: leaders write a new one from a small pencil button, not an always-open box. */}
      <div className="ann-foot">
        {leader && <button type="button" className="icon-btn ann-new" aria-label="Write an announcement" title="Write an announcement" onClick={() => setWriting(true)}><PlusCircleIcon /></button>}
        {posts.length > 1 && <button type="button" className="text-btn small ann-prev" onClick={() => { setFocus(undefined); setPast(true); }}>Previous announcements ({posts.length - 1})</button>}
      </div>
      {writing && (
        <Dialog open onClose={() => setWriting(false)} xOnly title="New announcement" supporting="A short message for the whole crew. Everyone sees it on the trip's home page.">
          <Composer short startOpen onDone={() => setWriting(false)} />
        </Dialog>
      )}
      {past && (
        <Dialog open onClose={() => setPast(false)} wide xOnly title="Announcements">
          <Announcements focus={focus} composer={false} />
          {leader && <section className="rmd-card ann-rmd"><ScheduledReminders /></section>}
        </Dialog>
      )}
    </section>
  );
}

/**
 * Discussions (v0.204.1): what's unread in the trip's discussions, newest first: how many posts, and
 * the discussions they're in with the latest line. Opens the Discussions page.
 */
function DiscussionsTile() {
  const { store, tripId, me } = useTripCtx();
  const { all, isUnread } = useComments();
  const seen = useSeen(`${tripId}:${me}`);
  const topics = store.list<{ title: string; author: string; authorName: string; created: string }>('topic').map((t) => {
    const posts = all.filter((c) => c.thread === 'disc:' + t.id && !c.deleted);
    const last = posts.at(-1);
    const unread = posts.filter(isUnread).length + (t.author !== me && t.created > (seen['disc:' + t.id] || '') && !posts.length ? 1 : 0);
    return { ...t, last, unread, at: last?.created || t.created };
  }).sort((a, b) => b.at.localeCompare(a.at));
  const fresh = topics.filter((t) => t.unread > 0);
  const n = fresh.reduce((k, t) => k + t.unread, 0);
  const clean = (x: string) => x.replace(/<[^>]+>/g, ' ').replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim();
  const newest = (fresh[0] || topics[0]);
  // v0.204.2: a small tile like the others: the big number and one line.
  return (
    <Tile sec="plan" over="Discussions" to={page(tripId, 'discussions')} foot="Discussions"
      big={n ? `${n} unread` : topics.length ? 'All read' : 'None yet'}
      ctx={!topics.length ? 'Start one for the crew to talk through' : n ? `Latest in ${newest.title}` : `Nothing new · latest: ${newest.title}`} />
  );
}

function CostsTile() {
  const { store, tripId } = useTripCtx();
  const rs = store.list<Receipt>('receipt');
  const total = rs.reduce((n, r) => n + (Number(r.amount) || 0), 0);
  return (
    <Tile sec="plan" over="Costs" to={page(tripId, 'costs')} foot="Costs"
      big={total ? '$' + total.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '$0'}
      ctx={rs.length ? `spent across ${rs.length} cost${rs.length === 1 ? '' : 's'}` : 'No costs logged yet'} />
  );
}

/** The trip map at a glance: how many spots are marked along the route, by kind (v0.108). */
function MapTile() {
  const { store, riverStore, tripId, river } = useTripCtx();
  const hidden = new Set(store.list<{ id: string }>('hiddenPin').map((h) => h.id));
  const n = (k: string) => riverStore.list<{ id: string }>(k).filter((x) => !hidden.has(x.id)).length + (riverStore === store ? 0 : store.list(k).length);
  const rapids = n('rapid'), camps = n('campsite'), other = n('poi');
  const all = rapids + camps + other;
  const bits = [rapids && `${rapids} rapid${rapids === 1 ? '' : 's'}`, camps && `${camps} campsite${camps === 1 ? '' : 's'}`, other && `${other} other spot${other === 1 ? '' : 's'}`].filter(Boolean);
  // v0.199.1: the big number is the trip's total paddling distance (the route's days added up); pins
  // only when the route has no distance yet.
  const { days } = useRiverDays(4);
  const { setup } = useItin();
  const { route } = useTripCtx();
  // v0.202.3: always a distance, never a pin count. The days added up when they have distances; if
  // not, the river line from the put-in to the take-out (or the whole route line).
  const byDays = days.reduce((t, d) => t + (d.dist || 0), 0);
  const byLine = (() => {
    const line = route?.line || [];
    if (line.length < 2) return 0;
    const at = (pl?: { text: string; lat?: number; lng?: number }) => (pl && hasCoords(pl) ? locate(line, [pl.lat!, pl.lng!]).km : null);
    const a = at(setup.putIn), b = at(setup.takeOut);
    const ch = chainage(line);
    return a != null && b != null && Math.abs(b - a) > 0.5 ? Math.abs(b - a) : ch[ch.length - 1];
  })();
  const km = byDays || byLine;
  void all;
  return (
    <Tile sec="details" over="Map" to={page(tripId, 'map')} foot="Trip map" big={km ? fmtDistRound(km) : '—'}
      ctx={km ? ['of paddling', ...bits].join(' · ') : ['Add the put-in and take-out to work out the distance', ...bits].join(' · ')}>
      {/* v0.120: the Missinaibi tile shows the river's real shape; other rivers keep the drawn line. */}
      {/missinaibi/i.test(river.id + ' ' + river.name)
        ? <img className="tile-river-img" src={import.meta.env.BASE_URL + 'img/missinaibi-river-shape.png'} alt="" aria-hidden="true" />
        : <svg className="tile-river" viewBox="0 0 200 24" aria-hidden="true"><path d="M2,14 C30,2 50,22 80,12 S130,4 160,14 S190,18 198,10" /><circle cx="52" cy="17" r="3.5" /><circle cx="118" cy="7" r="3.5" /><circle cx="172" cy="16" r="3.5" /></svg>}
    </Tile>
  );
}

function BoatsTile() {
  const { plan, tripId } = useBoats();
  const open = plan.boats.reduce((n, b) => n + seatsOf(b.type).filter((s) => !b.seats[s]).length, 0);
  // v0.108.3: says what the boats are: "2 tandem canoes", or "3 boats" with the kinds listed when they're mixed.
  const kinds = BOAT_TYPES.map((t) => ({ n: plan.boats.filter((b) => b.type === t.id).length, word: t.id.toLowerCase() })).filter((k) => k.n);
  const say = (k: { n: number; word: string }) => `${k.n} ${k.word}${k.n === 1 ? '' : 's'}`;
  const n = plan.boats.length;
  const seats = `${open} open seat${open === 1 ? '' : 's'}`;
  return (
    <Tile sec="gear" over="Boats" to={page(tripId, 'boats')} foot="Boats"
      big={kinds.length === 1 ? <span>{kinds[0].n}<small> {say(kinds[0]).replace(/^\d+ /, '')}</small></span> : `${n} boat${n === 1 ? '' : 's'}`}
      ctx={!n ? 'No boats yet' : kinds.length > 1 ? `${kinds.map(say).join(' · ')} · ${seats}` : seats} />
  );
}

type CrewP = { id: string; name: string; photo?: string; rsvp?: 'yes' | 'maybe' | 'no'; committed?: boolean; placeholder?: boolean; role?: string; email?: string; phone?: string; profileId?: string };

// ---------- Hero with the trip photo ----------

function countdown(meta: Meta) {
  const cal = tripCalendar(meta);
  const first = cal.find((d) => d.iso)?.iso;
  const last = [...cal].reverse().find((d) => d.iso)?.iso;
  if (!first || !last) return { text: 'Dates not set yet', tone: 'muted' };
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const days = (iso: string) => Math.round((new Date(iso + 'T12:00:00').getTime() - today.getTime()) / 86400000);
  const toStart = days(first);
  const toEnd = days(last);
  if (toStart > 1) return { text: `${toStart} days to go`, tone: 'primary', big: String(toStart), unit: toStart === 1 ? 'day to go' : 'days to go' };
  if (toStart === 1) return { text: 'Leaving tomorrow', tone: 'primary', big: '1', unit: 'day to go' };
  if (toEnd >= 0) { const i = -toStart; return { text: `Trip day ${i + 1} of ${cal.length}`, tone: 'live', big: String(i + 1), unit: `of ${cal.length} days` }; }
  return { text: 'Trip finished', tone: 'muted' };
}

/** "Sunday, July 11 to Tuesday, July 20, 2027" (v0.52): full month names and the year. */
function longRange(cal: ReturnType<typeof tripCalendar>) {
  const isos = cal.map((d) => d.iso).filter((x): x is string => !!x);
  if (!isos.length) return '';
  const d = (iso: string) => new Date(iso + 'T12:00:00');
  const a = d(isos[0]), b = d(isos[isos.length - 1]);
  const f = (x: Date, year: boolean) => x.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
  if (isos.length === 1) return f(a, true);
  return `${f(a, a.getFullYear() !== b.getFullYear())} to ${f(b, true)}`;
}

/**
 * What goes behind the home page header (v0.201): the trip's chosen banner, or the standard one
 * (the river map on trips in the v0.157 trial, otherwise the blurred trip photo).
 */
function useHeroLook() {
  const { meta, tripId, river } = useTripCtx();
  const { setup } = useItin();
  // The trip's river, from put-in to take-out: the route's own line, or a straight line between the two.
  const riverLine = (() => {
    const route = river.routes.find((r) => r.id === meta.routeId) || river.routes[0];
    if (route?.line && route.line.length > 1) return route.line;
    const pi = (setup.putIn && hasCoords(setup.putIn) ? setup.putIn : undefined) || route?.putInPlace || river.accessPoints.putIn;
    const to = (setup.takeOut && hasCoords(setup.takeOut) ? setup.takeOut : undefined) || route?.takeOutPlace || river.accessPoints.takeOut;
    return pi && to && hasCoords(pi) && hasCoords(to) ? [[pi.lat, pi.lng], [to.lat, to.lng]] as [number, number][] : [];
  })();
  let all = false;
  try { all = localStorage.getItem('srtp:topoHeroAll') === '1'; } catch { /* private mode */ }
  const defaultBanner: 'map' | 'photo' = TOPO_HERO_TRIPS.has(tripId) || all ? 'map' : 'photo';
  const th = meta.theme || {};
  let banner = th.banner || defaultBanner;
  if (banner === 'map' && riverLine.length < 2) banner = 'photo';
  if (banner === 'image' && !th.bannerImg) banner = 'photo';
  const cover = coverFor(meta.cover, meta.name) || '';
  return { riverLine, defaultBanner, banner, cover, bannerImg: (th.bannerImg && imgUrl(th.bannerImg)) || '', wash: th.wash ?? th.autoWash ?? 0.6, pos: th.bannerPos };
}

/**
 * Trial (v0.205.6): with the river map as the banner, the map becomes the background of the whole home
 * page (laptops and tablets), a little darker, with the tiles slightly see-through over it.
 */
const navyFadeOn = () => { try { return /[?&]look=navy/.test(location.hash) || (localStorage.getItem('srtp:navyFade') === '1' && !/[?&]look=plain/.test(location.hash)); } catch { return /[?&]look=navy/.test(location.hash); } };

function TopoPage({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.body.classList.add('topo-page');
    // Trial look (v0.205.7), this device only: a navy band under the top bar that fades into a
    // contour-lines map. Turned on with ?look=navy on the home page address, off with ?look=plain.
    const apply = () => {
      try {
        const m = /[?&]look=(navy|plain)/.exec(location.hash);
        if (m) localStorage.setItem('srtp:navyFade', m[1] === 'navy' ? '1' : '');
      } catch { /* private mode */ }
      document.body.classList.toggle('navy-fade', navyFadeOn());
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => { window.removeEventListener('hashchange', apply); document.body.classList.remove('topo-page', 'navy-fade'); };
  }, []);
  return <>{children}</>;
}

function Hero() {
  const { meta, store, tripId, people, river } = useTripCtx();
  const { setup } = useItin();
  const look = useHeroLook();
  const { info } = useTripInfo();
  const leader = useIsLeader();
  const cover = look.cover;
  const setCover = (url: string) => store.put('meta', 'trip', { ...(store.get<Meta>('meta', 'trip') || meta), cover: url });
  const up = useImageUpload(tripId, 'covers', setCover);
  const cal = tripCalendar(meta);
  const cd = countdown(meta);
  const crew = people as { id: string; name: string; photo?: string }[];
  const [broken, setBroken] = useState('');
  const src = cover && broken !== cover ? imgUrl(cover) : '';
  // v0.113.1: with no trip photo yet, a leader can paste a copied picture anywhere on the home page
  // (Ctrl+V, or ⌘V on a Mac), as long as they aren't typing in a box.
  const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  useEffect(() => {
    if (!leader || src) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, [contenteditable="true"]'))) return;
      const f = imagesFrom(e.clipboardData);
      if (f.length) { e.preventDefault(); up.add(f.slice(0, 1)); }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [leader, src]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className={'dash-hero' + (src ? ' has-cover' : '') + (look.banner === 'map' ? ' has-topo' : '') + (look.banner === 'image' ? ' has-banner' : '') + (up.over ? ' dragover' : '')} {...(leader ? up.handlers : {})} tabIndex={leader ? 0 : undefined} aria-label="Trip summary">
      {/* Wide screens (v0.52): a soft, blurred copy of the trip photo behind the whole header. */}
      {look.banner === 'map' ? <TopoPage><HeroTopo tripId={tripId} line={look.riverLine} lines={navyFadeOn()} /></TopoPage>
        : look.banner === 'image' ? <HeroImage src={look.bannerImg} wash={look.wash} pos={look.pos} />
        : look.banner === 'photo' && src ? <HeroBlur src={src} pos={look.pos} /> : null}
      <div className="hero-cover">
        {src ? <img src={src} alt="" onError={() => setBroken(cover || '')} /> : (
          <div className="cover-empty">
            {leader ? <><button className="tonal" onClick={up.choose}><ImageIcon /> {broken ? 'Add the trip photo again' : 'Add a trip photo'}</button>{up.drive}</> : <span aria-hidden="true">🛶</span>}
            {leader && <span className="small muted">{broken ? "The trip photo didn't load. " : ''}{fine ? `or drag a picture here, or copy one and press ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'}` : ''}</span>}
          </div>
        )}
        {up.busy > 0 && <div className="cover-busy"><Loader /></div>}
        {leader && src && (
          <Menu label="Trip photo" className="icon-btn cover-edit" icon={<EditIcon />} items={[
            { label: 'Change the photo', onSelect: up.choose },
            ...(drivePickAvailable ? [{ label: 'Choose from Google Drive', onSelect: () => { pickFromDrive().then((f) => { if (f.length) up.add(f); }).catch((e) => alert(e.message)); } }] : []),
            { label: 'Remove the photo', danger: true, onSelect: () => setCover('') },
          ]} />
        )}
        {up.fileInput}
      </div>
      <div className="hero-body">
        <p className="overline">{meta.paddling === 'Flat Water' ? 'Flatwater' : 'Whitewater'}</p>
        <h1 className="hero-name">{meta.name}</h1>
        <p className="hero-dates">{longRange(cal) || calendarRange(cal) || 'Dates to be decided'}</p>
        <div className="hero-meta">
          {cd.big ? (
            <div className={'countdown ' + cd.tone}><strong>{cd.big}</strong><span>{cd.unit}</span></div>
          ) : <span className={'tag ' + (cd.tone === 'muted' ? '' : 'ok')}>{cd.text}</span>}
          <button className="crew-stack" onClick={() => go(page(tripId, 'roster'))} aria-label={`${crew.length} paddlers. Open Crew.`}>
            {crew.slice(0, 9).map((p) => <Avatar key={p.id} name={p.name} photo={p.photo} size={32} />)}
            {crew.length > 9 && <span className="more">+{crew.length - 9}</span>}
          </button>
        </div>
        {up.error && <p className="warn small">{up.error}</p>}
      </div>
    </section>
  );
}

// ---------- Progress tiles ----------

function Ring({ pct }: { pct: number }) {
  const r = 22, c = 2 * Math.PI * r;
  const done = pct >= 100;
  return (
    <svg className={'ring' + (done ? ' done' : '')} viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r={r} className="ring-bg" />
      {pct > 0 && <circle cx="28" cy="28" r={r} className="ring-fg" strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} transform="rotate(-90 28 28)" />}
      <text x="28" y="28" dy="0.35em" textAnchor="middle">{done ? '✓' : `${pct}%`}</text>
    </svg>
  );
}

function useProgress() {
  const { store, people, nameOf, tripId, river, meta } = useTripCtx();
  const info = withRiverDefaults(useTripInfo().info, river, meta.routeId);
  // Each ring counts exactly what its page shows (v0.88), so the two always agree.
  // Meals: the slots in the menu table that have a recipe, a dish, or are marked on the road / not needed.
  const { total: slots, planned } = useMenuSlots();
  // Group gear: covered once it has the number of ticks the Gear page asks for.
  const groupSize = people.length + store.list('child').length;
  const gear = store.list<GearItem & { category?: string }>('gear').filter((g) => g.group === 'communal' && gearShown(g, meta as { children?: string; dogs?: string; paddling?: string }, store.list('child').length, store.list('dog').length));
  const st = store.list<GearStatus>('gearStatus').filter((s) => s.status === 'have' || s.status === 'lend');
  const covered = gear.filter((g) => st.filter((s) => s.gearId === (g as any).id).length >= recommendedQty(g, groupSize)).length;
  // Pre-trip checklist.
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre');
  const tasksDone = tasks.filter((t) => complete(store, t, people)).length;
  // Tents: paddlers on the trip who have a spot in a tent.
  // Also keeps tents tidy: no automatic tent for anyone who isn't coming (v0.81.3).
  const tents = useOwnTents();
  const inTent = new Set(tents.flatMap((t) => [t.ownerId, ...t.occupants]));
  const housed = people.filter((p) => inTent.has(p.id)).length;
  // Route info: only the sections that page shows.
  const shown = useShownInfoSections();
  const infoDone = shown.filter((s) => sectionFilled(info, s)).length;
  const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) : 0);
  return [
    { id: 'menu', label: 'Meals planned', pct: pct(planned, slots), detail: slots ? `${planned} of ${slots} meals` : 'No meals in the menu yet', to: page(tripId, 'menu') },
    { id: 'gear', label: 'Group gear covered', pct: pct(covered, gear.length), detail: gear.length ? `${covered} of ${gear.length} items` : 'No group gear yet', to: page(tripId, 'gear') },
    { id: 'tasks', label: 'Pre-trip tasks done', pct: pct(tasksDone, tasks.length), detail: tasks.length ? `${tasksDone} of ${tasks.length} tasks` : 'No tasks yet', to: page(tripId, 'todo'), anchor: 'checklist-pre' },
    { id: 'tents', label: 'Paddlers in a tent', pct: pct(housed, people.length), detail: `${housed} of ${people.length} paddlers`, to: page(tripId, 'tents') },
    { id: 'info', label: 'Route info filled in', pct: pct(infoDone, shown.length), detail: `${infoDone} of ${shown.length} sections`, to: page(tripId, 'overview') },
  ];
}

// ---------- Announcements ----------

/**
 * Which announcements are new to this person (v0.31). Kept per device. An announcement counts as
 * new until they leave Trip Home (or close the page) after it first showed up for them.
 */
export function useNewPosts(tripId: string, ids: string[], skip: (id: string) => boolean) {
  // v0.133: kept per person in the trip data (lib/readState), so it follows the account.
  const { me } = useTripCtx();
  const fresh = useRef<Set<string>>(new Set());
  const all = useRef<string[]>([]);
  const seen = useRef<Set<string> | null>(null);
  if (!seen.current) seen.current = new Set(readState(tripId, me || '').posts || []);
  for (const id of ids) if (!seen.current.has(id) && !skip(id)) fresh.current.add(id);
  all.current = ids;
  useEffect(() => {
    const mark = () => { if (me) updateReadState(tripId, me, { posts: all.current }); };
    window.addEventListener('pagehide', mark);
    return () => { window.removeEventListener('pagehide', mark); mark(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, me]);
  return fresh.current;
}

/** Newest announcement first, pinned ones above the rest. */
export function sortedPosts(list: (Post & { id: string })[]) {
  return [...list].sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || b.created.localeCompare(a.created));
}

/** How many announcements this person hasn't opened yet on this device (v0.108.4). */
export function unseenPostCount(tripId: string, posts: (Post & { id: string })[], me: string) {
  const seen = readState(tripId, me).posts || [];
  return posts.filter((p) => p.author !== me && !seen.includes(p.id)).length;
}

/**
 * Announcements (v0.108.4): a special discussion at the top of the Discussions page. Leaders post
 * here; the home page's Discussions tile shows a snippet of the latest one and opens it here.
 */
export function Announcements({ focus, composer = true }: { focus?: string; composer?: boolean } = {}) {
  const { store, me, nameOf, people, tripId } = useTripCtx();
  const leader = useIsLeader();
  const posts = sortedPosts(store.list<Post>('post'));
  const fresh = useNewPosts(tripId, posts.map((p) => p.id), (id) => posts.find((p) => p.id === id)?.author === me);
  const [all, setAll] = useState(!!focus || !composer);
  useEffect(() => {
    if (!focus) return;
    setAll(true);
    const t = setTimeout(() => { const el = document.getElementById('ann-' + focus); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('cm-flash'); setTimeout(() => el.classList.remove('cm-flash'), 2600); } }, 250);
    return () => clearTimeout(t);
  }, [focus]);
  const [editing, setEditing] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const shown = all ? posts : posts.slice(0, 3);
  return (
    <section className={composer ? 'card dash-card announce' : 'announce ann-all'} id="announcements">
      {composer && <div className="dc-head">
        <h2><span className="h-ic" aria-hidden="true">📣</span>Announcements</h2>
        {posts.length > 0 && <span className="tag">{posts.length}</span>}
      </div>}
      {leader && composer && <Composer key="new" onDone={() => undefined} />}
      {!posts.length && <p className="muted empty-note">{leader ? 'Post news, plans and reminders for the crew. Paste a picture straight into the box.' : 'No announcements yet. Trip leaders post news and reminders here.'}</p>}
      <ol className="posts">
        {shown.map((p) => {
          const mine = p.author === me;
          return (
            <li key={p.id} id={'ann-' + p.id} className={'post' + (p.pinned ? ' pinned' : '')}>
              {editing === p.id ? <Composer post={p} onDone={() => setEditing(null)} /> : (
                <>
                  <header className="post-head">
                    <Avatar name={p.authorName || nameOf(p.author)} photo={(people.find((x) => x.id === p.author) as { photo?: string } | undefined)?.photo} size={36} />
                    <div className="post-who">
                      <strong>{p.authorName || nameOf(p.author)}{fresh.has(p.id) && <span className="new-pill">NEW</span>}</strong>
                      <span className="small muted">{ago(p.created)}{p.edited ? ' · edited' : ''}{p.pinned ? ' · 📌 Pinned' : ''}</span>
                    </div>
                    {(leader || mine) && (
                      <Menu label="Announcement actions" items={[
                        ...(mine || leader ? [{ label: 'Edit', onSelect: () => setEditing(p.id) }] : []),
                        ...(leader ? [{ label: p.pinned ? 'Unpin' : 'Pin to the top', onSelect: () => store.patch('post', p.id, { pinned: !p.pinned }) }] : []),
                        { label: 'Delete', danger: true, onSelect: () => setDel(p.id) },
                      ]} />
                    )}
                  </header>
                  {p.title && <h3 className="post-title">{p.title}</h3>}
                  <RichText text={p.body} />
                  <Gallery images={p.images || []} />
                </>
              )}
            </li>
          );
        })}
      </ol>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete this announcement?" actionLabel="Delete" action={() => { if (del) store.remove('post', del); setDel(null); }}>
        <p>It disappears for everyone on the trip, along with its pictures.</p>
      </Dialog>
      {composer && posts.length > 3 && <button className="text-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${posts.length} announcements`}</button>}
    </section>
  );
}

/** Announcement titles are the big line on the home page tile, so they stay short (v0.204.5). */
const TITLE_WORDS = 5;
const TITLE_CHARS = 32;
const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;
/** Keep what fits. An older, longer title can still be shortened bit by bit. */
function limitTitle(next: string, prev: string) {
  if ((wordCount(next) <= TITLE_WORDS && next.length <= TITLE_CHARS) || next.length < prev.length) return next;
  if (next.length - prev.length <= 1) return prev; // typing past the limit: ignore the key
  return next.trimStart().split(/\s+/).slice(0, TITLE_WORDS).join(' ').slice(0, TITLE_CHARS);
}

function Composer({ post, onDone, short, startOpen }: { post?: Post & { id: string }; onDone: () => void; short?: boolean; startOpen?: boolean }) {
  const { store, me, nameOf, tripId } = useTripCtx();
  const [title, setTitle] = useState(post?.title || '');
  const [body, setBody] = useState(post?.body || '');
  const [images, setImages] = useState<string[]>(post?.images || []);
  const [open, setOpen] = useState(!!post || !!startOpen);
  const up = useImageUpload(tripId, 'announcements', (url) => { setImages((l) => [...l, url]); setOpen(true); });
  const canPost = (body.trim() || images.length) && !up.busy;
  const save = () => {
    if (!canPost) return;
    if (post) store.patch('post', post.id, { title: title.trim(), body: body.trim(), images, edited: new Date().toISOString() });
    else store.add<Post>('post', { title: title.trim(), body: body.trim(), images, author: me, authorName: nameOf(me), created: new Date().toISOString() });
    setTitle(''); setBody(''); setImages([]); setOpen(false);
    onDone();
  };
  const cancel = () => { setTitle(post?.title || ''); setBody(post?.body || ''); setImages(post?.images || []); setOpen(false); onDone(); };
  return (
    <div className={'composer' + (open ? ' open' : '') + (up.over ? ' dragover' : '')} {...up.handlers}>
      {open && (
        <div className="composer-titlerow">
          <input className="composer-title" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(limitTitle(e.target.value, title))} aria-label={`Title, up to ${TITLE_WORDS} words`} />
          <span className={'small muted composer-count' + (wordCount(title) >= TITLE_WORDS || title.length >= TITLE_CHARS ? ' full' : '')}>{wordCount(title) < TITLE_WORDS && title.length >= TITLE_CHARS ? 'Full' : `${wordCount(title)} of ${TITLE_WORDS} words`}</span>
        </div>
      )}
      <textarea
        className="composer-body" value={body} rows={open ? (short ? 2 : 4) : 1}
        placeholder={post ? '' : short ? 'Post a short announcement for the crew…' : 'Share an update with the crew…'} aria-label="Announcement"
        onFocus={() => setOpen(true)} onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }}
      />
      {(images.length > 0 || up.busy > 0) && (
        <div className="thumbs">
          {images.map((u, i) => (
            <span key={u + i} className="thumb">
              <img src={imgUrl(u)} alt="" />
              <button className="thumb-x" aria-label="Remove this picture" onClick={() => setImages((l) => l.filter((_, k) => k !== i))}>✕</button>
            </span>
          ))}
          {Array.from({ length: up.busy }, (_, i) => <span key={'b' + i} className="thumb busy"><span className="spinner" aria-label="Uploading" /></span>)}
        </div>
      )}
      {up.error && <p className="warn small">{up.error}</p>}
      {open && (
        <div className="composer-bar">
          <button className="icon-btn" onClick={up.choose} aria-label="Add pictures" title="Add pictures (or paste them)"><ImageIcon /></button>
          {up.drive}
          <span className="small muted hint">Paste or drop pictures here</span>
          <span className="spacer" />
          <button className="text-btn" onClick={cancel}>Cancel</button>
          <button className="filled" disabled={!canPost} onClick={save}>{post ? 'Save' : 'Post'}</button>
        </div>
      )}
      {up.fileInput}
    </div>
  );
}

function Gallery({ images }: { images: string[] }) {
  return <PostPhotos images={images.map((u) => imgUrl(u) || '').filter(Boolean)} />;
}

// ---------- Running to-do list ----------

// ---------- Recent updates ----------


// ---------- Conditions ----------

export function usePoint(): [number, number] {
  const { river } = useTripCtx();
  const { setup } = useItin();
  return setup.putIn && hasCoords(setup.putIn) ? [setup.putIn.lat!, setup.putIn.lng!] : river.weatherPoint;
}

/** A side card's id, the same on the trip home and on Trip details, so Details can land on it. */
const cardId = (title: string) => 'card-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function SideCard({ title, to, children, className = '', onEdit }: { title: string; to?: string; children: ReactNode; className?: string; onEdit?: () => void }) {
  return (
    <section id={to ? undefined : cardId(title)} className={'card dash-card side ' + className}>
      <div className="dc-head">
        <h2>{title}</h2>
        <span className="spacer" />
        {to && <button className="text-btn" onClick={() => goTo(to, cardId(title))}>Details</button>}
        {onEdit && <button className="icon-btn edit-ic" aria-label={`Edit ${title.toLowerCase()}`} title="Edit" onClick={onEdit}><EditIcon /></button>}
      </div>
      {children}
    </section>
  );
}

/**
 * Weather for the trip's own dates (v0.38). Before the dates are set it says so; until the forecast
 * reaches the trip it says when it will; then it shows each trip day as the forecast covers it,
 * refreshing every few hours, through the trip itself.
 */
export function WeatherCard({ here }: { here?: boolean } = {}) {
  const { tripId, meta } = useTripCtx();
  const pt = usePoint();
  const wx = useLive<Day[]>(`wx:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchWeather(pt), [pt[0], pt[1]]);
  useEffect(() => { const t = setInterval(() => wx.reload(), 3 * 3600 * 1000); return () => clearInterval(t); }, [pt[0], pt[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const cal = tripCalendar(meta).filter((d) => d.iso);
  const tripDates = cal.map((d) => d.iso!);
  const today = new Date(); const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const days = (wx.data || []).filter((d) => tripDates.includes(d.date) && d.date >= todayIso);
  const kindOf = (iso: string) => cal.find((c) => c.iso === iso)?.kind;
  const fmtDay = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const first = tripDates[0], last = tripDates[tripDates.length - 1];
  const lastForecast = wx.data?.[wx.data.length - 1]?.date;
  let note = '';
  if (!first) note = 'No details yet. Set the trip dates and the forecast for those days shows here.';
  else if (last < todayIso) note = 'The trip is over.';
  else if (!days.length && wx.data && lastForecast && first > lastForecast) {
    const from = new Date(first + 'T12:00:00'); from.setDate(from.getDate() - 15);
    note = `No details yet. The forecast for the trip starts showing around ${from.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, about two weeks before it starts.`;
  }
  return (
    <SideCard title="Weather" to={here ? undefined : page(tripId, 'overview')} className="wxcard">
      {note ? <p className="muted small">{note}</p> : (
        <>
          {!wx.data && !wx.error && <Loader />}
          {wx.error && !wx.data && <p className="muted small">Forecast unavailable right now.</p>}
          {days.length > 0 && (
            <ul className="wx-trip">
              {days.map((d) => (
                <li key={d.date}>
                  <span className="wx-tday"><strong>{d.date === todayIso ? 'Today' : fmtDay(d.date)}</strong><span className="tiny muted">{kindOf(d.date) === 'river' ? 'On the water' : 'Travel'}</span></span>
                  <span className="wx-ic" aria-hidden="true">{(WMO[d.code] || '').split(' ')[0]}</span>
                  <span className="wx-tdesc small">{(WMO[d.code] || '').split(' ').slice(1).join(' ')}<span className="tiny muted">{d.pop}% rain · wind {fmtSpeed(d.wind)}</span></span>
                  <span className="wx-ttemp"><strong>{Math.round(d.max)}°</strong> <span className="muted">{Math.round(d.min)}°</span></span>
                </li>
              ))}
            </ul>
          )}
          {days.length > 0 && days.length < tripDates.filter((x) => x >= todayIso).length && <p className="tiny muted">The later trip days appear as the forecast reaches them.</p>}
          {wx.at && <p className="tiny muted">Updated {ago(wx.at)}</p>}
        </>
      )}
    </SideCard>
  );
}

export function FireCard({ here }: { here?: boolean } = {}) {
  const { store, tripId } = useTripCtx();
  const pt = usePoint();
  const fire = useLive<Fire>(`fire:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchFire(pt), [pt[0], pt[1]]);
  const logs = store.list<{ rating: string; ban: boolean; note: string; at: string }>('fireLog').sort((a, b) => b.at.localeCompare(a.at));
  const posted = logs[0];
  const label = posted?.rating || fire.data?.label || '';
  const idx = FIRE_CLASSES.indexOf(label);
  return (
    <SideCard title="Fire danger" to={here ? undefined : page(tripId, 'overview')} className="firecard">
      {!label && !fire.error && !fire.data && <Loader />}
      {label ? (
        <>
          <div className="fire-row">
            <span className="fire-badge" style={{ background: idx >= 0 ? FIRE_COLORS[idx] : '#5d6275' }}>{label}</span>
            {posted?.ban && <span className="tag bad">Fire ban</span>}
          </div>
          <div className="fire-scale" aria-hidden="true">{FIRE_CLASSES.map((c, i) => <span key={c} style={{ background: FIRE_COLORS[i], opacity: i === idx ? 1 : 0.25 }} />)}</div>
          <p className="tiny muted">{posted ? `Posted by the crew ${ago(posted.at)}` : 'Canadian Wildland Fire Information System'}</p>
        </>
      ) : fire.data && !fire.data.label ? (
        // v0.101: the service answered but has no rating here (usual outside fire season): say so in green.
        <>
          <div className="fire-row"><span className="fire-badge ok">No current danger</span></div>
          <p className="tiny muted">No fire danger rating here right now, which is usual outside fire season. Canadian Wildland Fire Information System</p>
        </>
      ) : fire.error ? <p className="muted small">Couldn't reach the fire service just now. It tries again by itself.</p> : null}
    </SideCard>
  );
}

/**
 * Seasonal flow charts made for the Split Rock route pages (v0.80): the daily median, record high
 * and record low over each gauge's whole record (Environment Canada HYDAT). Rivers with one show it
 * on the Trip details Water levels card. To add a river: put its chart in public/flow/<station>.html
 * (with the height message at the end, like the others) and add the station here.
 */
export const FLOW_CHARTS: Record<string, { river: string; years?: string }> = {
  '02KB001': { river: 'Petawawa River near Petawawa', years: '1916–2025' },
  '04LJ001': { river: 'Missinaibi River at Mattice', years: '1920–2025' },
  '02KD004': { river: 'Madawaska River at Palmer Rapids', years: '1930–2025' },
  '02GA010': { river: 'Nith River near Canning', years: '1913–2025' },
  '02FC002': { river: 'Saugeen River near Walkerton', years: '1914–2025' },
  // v0.194: works out its numbers in the browser from the whole record, so the years come from the chart itself.
  '02EA011': { river: 'Magnetawan River near Britt' },
};

/**
 * This year's daily flows for a gauge (v0.121). The live service only keeps the last 30 days, so each
 * day's average is saved on the trip the first time someone opens the chart; over the season the
 * pink line fills in from those saved days. Older approved daily means are used where they exist.
 */
function useYearFlows(station: string): (number | null)[] {
  const { store } = useTripCtx();
  useTrip(store);
  const year = new Date().getFullYear();
  useEffect(() => {
    if (!station) return;
    const key = 'srtp:flowYear:' + station;
    const today = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem(key) === today) return; } catch { /* storage off */ }
    const base = 'https://api.weather.gc.ca/collections';
    const from = new Date(Date.now() - 31 * 86400000).toISOString().slice(0, 19) + 'Z';
    const day = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
    const save = (date: string, flow: number) => {
      if (!date.startsWith(String(year)) || !(flow >= 0)) return;
      const id = `${station}:${date}`;
      const cur = store.get<{ flow: number }>('flowDay', id);
      if (!cur || Math.abs(cur.flow - flow) > 0.05) store.put('flowDay', id, { station, date, flow: Math.round(flow * 100) / 100 });
    };
    Promise.all([
      fetch(`${base}/hydrometric-realtime/items?f=json&STATION_NUMBER=${station}&properties=DATETIME,DISCHARGE&datetime=${from}/..&limit=10000`).then((r) => r.json()).catch(() => null),
      fetch(`${base}/hydrometric-daily-mean/items?f=json&STATION_NUMBER=${station}&properties=DATE,DISCHARGE&datetime=${year}-01-01/..&limit=400`).then((r) => r.json()).catch(() => null),
    ]).then(([rt, dm]) => {
      for (const f of dm?.features || []) save(String(f.properties.DATE).slice(0, 10), f.properties.DISCHARGE);
      const sums = new Map<string, { t: number; n: number }>();
      for (const f of rt?.features || []) {
        const v = f.properties.DISCHARGE; if (!(v >= 0)) continue;
        const d = day(f.properties.DATETIME); const a = sums.get(d) || { t: 0, n: 0 }; a.t += v; a.n++; sums.set(d, a);
      }
      // Today is only part of a day, so it isn't saved; the pulsing dot shows today.
      for (const [d, a] of sums) if (d !== day(new Date().toISOString())) save(d, a.t / a.n);
      try { localStorage.setItem(key, today); } catch { /* storage off */ }
    });
  }, [station]); // eslint-disable-line react-hooks/exhaustive-deps
  const out: (number | null)[] = new Array(365).fill(null);
  for (const r of store.list<{ station: string; date: string; flow: number }>('flowDay')) {
    if (r.station !== station || !r.date.startsWith(String(year))) continue;
    const [, mm, dd] = r.date.split('-').map(Number);
    if (mm === 2 && dd === 29) continue;
    const i = Math.round((Date.UTC(2001, mm - 1, dd) - Date.UTC(2001, 0, 1)) / 86400000);
    out[i] = r.flow;
  }
  return out;
}

function FlowChart({ station, now }: { station: string; now?: number | null }) {
  const [h, setH] = useState(520);
  const frame = useRef<HTMLIFrameElement>(null);
  const yr = useYearFlows(station);
  const yrKey = yr.map((v) => (v == null ? '' : v)).join(',');
  // Send this year's line to the chart, and again whenever it says it has (re)drawn.
  const post = () => { if (yr.some((v) => v != null)) frame.current?.contentWindow?.postMessage({ srfYear: yr, srfYearLabel: String(new Date().getFullYear()) }, '*'); };
  useEffect(post, [yrKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // The chart says how tall it is once it has drawn. If it never does, offer it in a tab of its own.
  const [heard, setHeard] = useState(false);
  const [years, setYears] = useState(FLOW_CHARTS[station]?.years || '');
  const heardRef = useRef(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const on = (e: MessageEvent) => { const d = e.data as { srfFlow?: string; height?: number; years?: string }; if (d && d.srfFlow === station && d.years) setYears(d.years.replace(/^,\s*/, '')); if (d && d.srfFlow === station && d.height) { setH(d.height); if (!heardRef.current) { heardRef.current = true; post(); } setHeard(true); } };
    window.addEventListener('message', on);
    const t = window.setTimeout(() => setLate(true), 6000);
    return () => { window.removeEventListener('message', on); window.clearTimeout(t); };
  }, [station]);
  // Today's flow goes on the chart as a pulsing dot (v0.81).
  const today = new Date();
  const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  // ?v= makes each app version load the chart fresh, never an older saved copy (v0.81.2).
  const url = `${import.meta.env.BASE_URL}flow/${station}.html?v=${APP_VERSION}${now != null && isFinite(now) ? `&now=${Math.round(now * 100) / 100}&d=${d}` : ''}`;
  const c = FLOW_CHARTS[station];
  return (
    <div className="flowchart">
      <h3 className="flowchart-h">Seasonal flow <span className="muted small">· a typical year{years ? `, ${years}` : ''}{yr.some((v) => v != null) ? `, with ${new Date().getFullYear()} so far in pink` : ''}</span></h3>
      <iframe ref={frame} onLoad={() => setTimeout(post, 50)} title={`Seasonal flow of the ${c.river}: daily median, record high and record low`} src={url} style={{ height: h }} />
      {late && !heard && <p className="small muted">Chart not showing? <a href={url} target="_blank" rel="noreferrer">Open it on its own</a>.</p>}
    </div>
  );
}

export function WaterCard({ here, onEdit }: { here?: boolean; onEdit?: () => void } = {}) {
  const { river, tripId } = useTripCtx();
  const { info } = useTripInfo();
  const st = (info.gaugeId || river.gauge.stationId || '').trim();
  const g = useLive(`gauge:${st}`, () => fetchGauge(st), [st]);
  if (!st) return null;
  const flow = g.data?.latest?.flow;
  const level = g.data?.latest?.level;
  // The usual flow for today's date (the median of every year on record), beside the current number (v0.90).
  const typical = typicalFlow(st);
  const today = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <SideCard title="Water level" to={here ? undefined : page(tripId, 'overview')} className={'watercard' + (here && FLOW_CHARTS[st] ? ' has-flow' : '')} onEdit={onEdit}>
      {!g.data && !g.error && <Loader />}
      {g.data?.latest ? (
        <div className="water-now">
          <span className="water-lbl">Current flow:</span>
          <span className="water-num">{flow != null ? flow.toFixed(1) : level != null ? level.toFixed(2) : '—'}</span>
          <span className="small muted">{flow != null ? 'm³/s' : 'm'}{flow != null && level != null ? ` · ${level.toFixed(2)} m` : ''}</span>
          {typical != null && (
            <span className="water-typ small" title="The median flow on this date across every year on record">
              Average for {today}: <strong>{typical < 10 ? typical.toFixed(1) : Math.round(typical)}</strong> m³/s
              {flow != null && typical > 0 && <span className="muted"> (now {Math.round((flow / typical) * 100)}%)</span>}
            </span>
          )}
        </div>
      ) : g.error && <p className="muted small">The gauge isn't reporting right now.</p>}
      <p className="tiny muted">{info.gaugeName || `Station ${st}`}{g.at ? ` · ${ago(g.at)}` : ''}</p>
      {here && info.goodLevel?.trim() && <div className="water-good"><strong className="small">Good levels</strong><RichText text={info.goodLevel} /></div>}
      {here && info.gaugeUrl?.trim() && <p className="small"><a href={info.gaugeUrl} target="_blank" rel="noreferrer">Open the gauge</a></p>}
      {here && FLOW_CHARTS[st] && <FlowChart station={st} now={flow} />}
      {/* v0.175: comments at the foot of the water level card (on Route info). */}
      {here && <Comments thread="waterlevel" label="Water level" />}
    </SideCard>
  );
}

