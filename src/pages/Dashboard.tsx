import { gearShown } from '../data/template';
import { APP_VERSION } from '../version';
import { RS_TEXT, RsvpControl, useRsvpStatus } from '../components/Rsvp';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTripCtx, type Meta } from '../lib/trip';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { go, goTo } from '../lib/useHash';
import { FIRE_CLASSES, FIRE_COLORS, ago, fetchFire, useLive, type Fire } from '../lib/live';
import { WMO, fetchGauge, fetchWeather, type Day } from './Conditions';
import { useItin } from '../lib/useItin';
import { hasCoords } from '../lib/places';
import { tripTasks, assignees, complete, isDone, setDone, visibleTo, type GroupTask } from '../lib/tasks';
import { Avatar } from '../components/Avatar';
import { RichText } from '../components/RichText';
import { PersonButton } from '../components/PersonCard';
import { Dialog, Menu } from '../components/m3';
import { EditIcon, Loader } from '../components/ui';
import { ImageIcon, useImageUpload } from '../components/ImagePicker';
import { INFO_SECTIONS, sectionFilled, useShownInfoSections, useTripInfo, withRiverDefaults } from './TripInfo';
import { useMenuSlots } from './Menu';
import { recommendedQty } from '../data/gearRules';
import { typicalFlow } from '../data/flowMedians';
import { safeUrl, imgUrl, coverFor } from '../lib/safe';
import { useMyRole } from '../lib/membership';
import type { Rec } from '../lib/store';
import { useOwnTents, type Tent } from './Tents';
import { OfflineCardBody } from '../components/Offline';
import { useBoats } from './Boats';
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

type WId = 'announce' | 'progress' | 'todo' | 'crew' | 'recent' | 'weather' | 'fire' | 'water' | 'offline';
const WIDGETS: { id: WId; title: string; col: 'main' | 'side'; El: () => ReactNode }[] = [
  { id: 'announce', title: 'Announcements', col: 'main', El: Announcements },
  { id: 'progress', title: 'Planning progress', col: 'main', El: ProgressTiles },
  { id: 'todo', title: 'Group to do list', col: 'main', El: TodoCard },
  { id: 'recent', title: 'Recent updates', col: 'main', El: RecentUpdates },
  { id: 'crew', title: 'Roster', col: 'side', El: CrewWidget },
  { id: 'weather', title: 'Weather', col: 'side', El: () => <WeatherCard /> },
  { id: 'water', title: 'Water level', col: 'side', El: () => <WaterCard /> },
  { id: 'fire', title: 'Fire danger', col: 'side', El: () => <FireCard /> },
  { id: 'offline', title: 'Offline', col: 'side', El: () => <SideCard title="Offline" className="offlinecard"><OfflineCardBody /></SideCard> },
];
type Layout = { order: WId[]; hidden: WId[]; min: WId[] };
const LAYOUT_KEY = 'srtp:homeLayout';
/** Each person's own Trip Home arrangement, kept on their device and used for every trip. */
function loadLayout(): Layout {
  let l: Partial<Layout> = {};
  try { l = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}'); } catch { /* fresh */ }
  const ids = WIDGETS.map((w) => w.id);
  const order = [...(l.order || []).filter((x) => ids.includes(x)), ...ids.filter((x) => !(l.order || []).includes(x))];
  return { order, hidden: (l.hidden || []).filter((x) => ids.includes(x)), min: (l.min || []).filter((x) => ids.includes(x)) };
}
function useLayout() {
  const [layout, setLayout] = useState<Layout>(loadLayout);
  const save = (l: Layout) => { setLayout(l); try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(l)); } catch { /* full */ } };
  return { layout, save };
}

const WidgetCtx = createContext<{ min: boolean; toggle: () => void; title: string } | null>(null);
/** The minimize button in a widget's header. */
function WToggle() {
  const w = useContext(WidgetCtx);
  if (!w) return null;
  return (
    <button className="icon-btn w-toggle" aria-expanded={!w.min} aria-label={`${w.min ? 'Expand' : 'Minimize'} ${w.title}`} title={w.min ? 'Expand' : 'Minimize'} onClick={w.toggle}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d={w.min ? 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z' : 'M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z'} /></svg>
    </button>
  );
}

function useWide(q = '(min-width: 960px)') {
  const [wide, setWide] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setWide(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return wide;
}

/**
 * Trip home (v0.108): the trip photo, then at-a-glance tiles. Each tile leads with one big fact and
 * one line, carries a coloured label for the part of the app it sums up, and the whole tile opens
 * that page. Nothing on home is edited in place; the full cards live on the other pages.
 */
export default function Dashboard() {
  return (
    <div className="dash home2">
      <Hero />
      <div className="tiles">
        <ForYouTile />
        <RosterTile />
        <TodoTile />
        <WeatherTile />
        <WaterTile />
        <FireTile />
        <ProgressTile id="menu" over="Menu" sec="food" unit="meals planned" />
        <ProgressTile id="gear" over="Group gear" sec="gear" unit="shared items covered" />
        <BoatsTile />
        <UpdatesTile />
        <ProgressTile id="tents" over="Tents" sec="details" unit="paddlers in a tent" />
        <ProgressTile id="info" over="Route info" sec="details" unit="sections filled in" />
        <CostsTile />
        <MapTile />
      </div>
    </div>
  );
}

// ---------- Tiles ----------

/** Each tile's plain icon (v0.108.2), shown before its name in Noto Emoji like the page headings. */
const TILE_ICONS: Record<string, string> = {'For you': '👤', 'Roster': '👥', 'Group to do': '☑', 'Weather': '⛅', 'Water': '🌊', 'Fire': '🔥', 'Menu': '🍽', 'Group gear': '🎒', 'Boats': '🛶', 'Discussions': '💬', 'Tents': '⛺', 'Route info': '🧭', 'Costs': '💵', 'Map': '🗺'};

type Sec = 'details' | 'plan' | 'mine' | 'food' | 'gear';
/** One at-a-glance tile: a link to its page with a section label, the big fact, a line, and the page's name. */
function Tile({ sec, over, big, ctx, to, anchor, foot, wide, bigTone, children }: { sec: Sec; over: string; big?: ReactNode; ctx?: ReactNode; to: string; anchor?: string; foot: string; wide?: boolean; bigTone?: string; children?: ReactNode }) {
  return (
    <a href={'#/' + to} className={'tile sec-' + sec + (wide ? ' wide' : '')} onClick={(e) => { if (anchor) { e.preventDefault(); goTo(to, anchor); } }}>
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
  const items = [...group.map((t) => t.text), ...own.map((t) => t.text)];
  return (
    <Tile wide sec="mine" over="For you" to={page(tripId, 'deckplate')} foot="My details"
      big={items.length ? `${items.length} thing${items.length === 1 ? '' : 's'}` : 'All done'}
      ctx={items.length ? `${items.length === 1 ? 'is' : 'are'} waiting on you` : 'Nothing is waiting on you right now'}>
      {items.length > 0 && <span className="tile-list">{items.slice(0, 3).map((t, i) => <span key={i}><b aria-hidden="true" /><span className="tl-t">{t}</span></span>)}{items.length > 3 && <span className="muted">and {items.length - 3} more</span>}</span>}
    </Tile>
  );
}

function RosterTile() {
  const { people, tripId } = useTripCtx();
  const crew = (people as CrewP[]).filter((p) => !p.placeholder);
  const st = useRsvpStatus();
  const rank: Record<string, number> = { yes: 0, tbd: 1, invited: 2, no: 3 };
  const sorted = [...crew].sort((a, b) => rank[st(a)] - rank[st(b)] || a.name.localeCompare(b.name));
  const yes = crew.filter((p) => st(p) === 'yes').length;
  return (
    <Tile wide sec="details" over="Roster" to={page(tripId, 'roster')} foot="Roster" big={`${yes} of ${crew.length}`} ctx="paddlers confirmed">
      <span className="tile-people">
        {sorted.slice(0, 10).map((p) => (
          <span key={p.id} className="tp-row"><Avatar name={p.name} photo={p.photo} size={28} /><span className="tp-name">{p.name}</span><span className={'tp-st st-' + st(p)}>{st(p) === 'tbd' ? 'TBD' : RS_TEXT[st(p) as keyof typeof RS_TEXT]}</span></span>
        ))}
        {sorted.length > 10 && <span className="muted small">and {sorted.length - 10} more</span>}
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
    <Tile sec="plan" over="Group to do" to={page(tripId, 'pretrip')} anchor="checklist-pre" foot="Pre-trip to do list"
      big={open.length ? `${open.length} open` : 'All done'} ctx={`${done} of ${tasks.length} done`}>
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

function WaterTile() {
  const { river, tripId } = useTripCtx();
  const { info } = useTripInfo();
  const st = (info.gaugeId || river.gauge.stationId || '').trim();
  const g = useLive(`gauge:${st}`, () => fetchGauge(st), [st]);
  if (!st) return null;
  const flow = g.data?.latest?.flow;
  const level = g.data?.latest?.level;
  const typical = typicalFlow(st);
  const ctx = flow != null && typical ? `${Math.round((flow / typical) * 100)}% of the average for today` : g.error ? "The gauge isn't reporting right now" : info.gaugeName || `Station ${st}`;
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
      big={<><Ring pct={t.pct} />{m ? `${m[1]} of ${m[2]}` : '—'}</>} ctx={m ? unit : t.detail} />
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
  const { store, riverStore, tripId } = useTripCtx();
  const hidden = new Set(store.list<{ id: string }>('hiddenPin').map((h) => h.id));
  const n = (k: string) => riverStore.list<{ id: string }>(k).filter((x) => !hidden.has(x.id)).length + (riverStore === store ? 0 : store.list(k).length);
  const rapids = n('rapid'), camps = n('campsite'), other = n('poi');
  const all = rapids + camps + other;
  const bits = [rapids && `${rapids} rapid${rapids === 1 ? '' : 's'}`, camps && `${camps} campsite${camps === 1 ? '' : 's'}`, other && `${other} other spot${other === 1 ? '' : 's'}`].filter(Boolean);
  return (
    <Tile sec="details" over="Map" to={page(tripId, 'map')} foot="Trip map" big={`${all} pin${all === 1 ? '' : 's'}`}
      ctx={bits.length ? bits.join(' · ') : 'Nothing marked on the route yet'}>
      <svg className="tile-river" viewBox="0 0 200 24" aria-hidden="true"><path d="M2,14 C30,2 50,22 80,12 S130,4 160,14 S190,18 198,10" /><circle cx="52" cy="17" r="3.5" /><circle cx="118" cy="7" r="3.5" /><circle cx="172" cy="16" r="3.5" /></svg>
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

function UpdatesTile() {
  const { store, nameOf, tripId, me } = useTripCtx();
  const week = Date.now() - 7 * 86400000;
  const recent = store.recent(200).filter((r) => KINDS[r.kind] && r.updated_by && r.updated_by !== me && new Date(r.updated_at).getTime() > week);
  const posts = sortedPosts(store.list<Post>('post'));
  const latest = [...posts].sort((a, b) => b.created.localeCompare(a.created))[0];
  const unseen = unseenPostCount(tripId, posts, me);
  const changes = `${recent.length ? recent.length : 'No'} update${recent.length === 1 ? '' : 's'} from the crew this week`;
  // v0.108.4: the announcements live in Discussions; this tile shows a snippet of the latest one and opens it there.
  if (latest) {
    const snip = (latest.body || '').replace(/[#*_>`[\]]/g, '').replace(/\(https?:[^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    return (
      <Tile sec="plan" over="Discussions" to={`trip/${tripId}/discussions?t=announcements&p=${latest.id}`} foot="Announcements">
        <span className="tile-ann">
          <span className="ta-meta">📣 {latest.authorName?.split(' ')[0] || nameOf(latest.author)} · {ago(latest.created)}{unseen > 0 && <span className="new-pill">{unseen} NEW</span>}</span>
          {latest.title && <span className="ta-title">{latest.title}</span>}
          {snip && <span className={'ta-snip' + (latest.title ? '' : ' long')}>{snip}</span>}
        </span>
        <span className="tile-ctx">{changes}</span>
      </Tile>
    );
  }
  const last = recent[0];
  const what = last ? (last.kind === 'comment' ? 'commented' : KINDS[last.kind].what) : '';
  return (
    <Tile sec="plan" over="Discussions" to={page(tripId, 'discussions')} foot="Discussions"
      big={recent.length ? `${recent.length} new` : 'Quiet'} ctx={last ? `Latest: ${nameOf(last.updated_by) || 'Someone'} ${what}` : 'No changes from the crew this week'} />
  );
}

type CrewP = { id: string; name: string; photo?: string; rsvp?: 'yes' | 'maybe' | 'no'; committed?: boolean; placeholder?: boolean; role?: string; email?: string; phone?: string; profileId?: string };

function CrewWidget() {
  const { people, meta, tripId, store } = useTripCtx();
  const [all, setAll] = useState(false);
  void meta; void store;
  const crew = (people as CrewP[]).filter((p) => !p.placeholder);
  const st = useRsvpStatus();
  const LABEL = RS_TEXT;
  const rank: Record<string, number> = { yes: 0, tbd: 1, invited: 2, no: 3 };
  const sorted = [...crew].sort((a, b) => rank[st(a)] - rank[st(b)] || a.name.localeCompare(b.name));
  const counts = crew.reduce((m, p) => { const s = st(p); m[s] = (m[s] || 0) + 1; return m; }, {} as Record<string, number>);
  const shown = all ? sorted : sorted.slice(0, 8);
  return (
    <section className="card dash-card side crewwidget">
      <div className="dc-head"><h2>Roster</h2><span className="spacer" /><button className="text-btn" onClick={() => go(page(tripId, 'roster'))}>Roster page</button><WToggle /></div>
      {/* v0.101: the same sub-row as the to-do list's "8 open". */}
      <div className="todo-sub crew-counts"><span className="tag">{crew.length} paddler{crew.length === 1 ? '' : 's'}</span>{(['yes', 'tbd', 'invited', 'no'] as const).filter((k) => counts[k]).map((k) => <span key={k} className={'tag ' + (k === 'yes' ? 'ok' : k === 'no' ? 'bad' : '')}>{counts[k]} {k === 'tbd' ? 'TBD' : LABEL[k].toLowerCase()}</span>)}</div>
      <ul className="crew-list">
        {shown.map((p) => (
          <li key={p.id}>
            <PersonButton person={p} size={32}><span className="cw-name">{p.name}</span></PersonButton>
            <RsvpControl person={p} compact />
          </li>
        ))}
      </ul>
      {sorted.length > 8 && <button className="text-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sorted.length}`}</button>}
    </section>
  );
}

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

function Hero() {
  const { meta, store, tripId, people } = useTripCtx();
  const { info } = useTripInfo();
  const leader = useIsLeader();
  const cover = coverFor(meta.cover, meta.name);
  const setCover = (url: string) => store.put('meta', 'trip', { ...(store.get<Meta>('meta', 'trip') || meta), cover: url });
  const up = useImageUpload(tripId, 'covers', setCover);
  const cal = tripCalendar(meta);
  const cd = countdown(meta);
  const crew = people as { id: string; name: string; photo?: string }[];
  const [broken, setBroken] = useState('');
  const src = cover && broken !== cover ? imgUrl(cover) : '';
  return (
    <section className={'dash-hero' + (src ? ' has-cover' : '') + (up.over ? ' dragover' : '')} {...(leader ? up.handlers : {})} tabIndex={leader ? 0 : undefined} aria-label="Trip summary">
      {/* Wide screens (v0.52): a soft, blurred copy of the trip photo behind the whole header. */}
      {src && <div className="hero-bg" aria-hidden="true"><div style={{ backgroundImage: `url("${src}")` }} /></div>}
      <div className="hero-cover">
        {src ? <img src={src} alt="" onError={() => setBroken(cover || '')} /> : (
          <div className="cover-empty">
            {leader ? <button className="tonal" onClick={up.choose}><ImageIcon /> {broken ? 'Add the trip photo again' : 'Add a trip photo'}</button> : <span aria-hidden="true">🛶</span>}
            {leader && <span className="small muted">{broken ? "The trip photo didn't load. " : ''}or paste or drop a picture here</span>}
          </div>
        )}
        {up.busy > 0 && <div className="cover-busy"><Loader /></div>}
        {leader && src && (
          <Menu label="Trip photo" className="icon-btn cover-edit" icon={<EditIcon />} items={[
            { label: 'Change the photo', onSelect: up.choose },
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
            {crew.slice(0, 6).map((p) => <Avatar key={p.id} name={p.name} photo={p.photo} size={32} />)}
            {crew.length > 6 && <span className="more">+{crew.length - 6}</span>}
            <span className="crew-n">{crew.length} paddler{crew.length === 1 ? '' : 's'}</span>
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
  const info = withRiverDefaults(useTripInfo().info, river);
  // Each ring counts exactly what its page shows (v0.88), so the two always agree.
  // Meals: the slots in the menu table that have a recipe, a dish, or are marked on the road / not needed.
  const { total: slots, planned } = useMenuSlots();
  // Group gear: covered once it has the number of ticks the Gear page asks for.
  const groupSize = people.length + store.list('child').length;
  const gear = store.list<GearItem & { category?: string }>('gear').filter((g) => g.group === 'communal' && gearShown(g, meta as { children?: string; dogs?: string }, store.list('child').length, store.list('dog').length));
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
    { id: 'tasks', label: 'Pre-trip tasks done', pct: pct(tasksDone, tasks.length), detail: tasks.length ? `${tasksDone} of ${tasks.length} tasks` : 'No tasks yet', to: page(tripId, 'pretrip'), anchor: 'checklist-pre' },
    { id: 'tents', label: 'Paddlers in a tent', pct: pct(housed, people.length), detail: `${housed} of ${people.length} paddlers`, to: page(tripId, 'tents') },
    { id: 'info', label: 'Route info filled in', pct: pct(infoDone, shown.length), detail: `${infoDone} of ${shown.length} sections`, to: page(tripId, 'overview') },
  ];
}

function ProgressTiles() {
  const tiles = useProgress();
  const overall = Math.round(tiles.reduce((a, t) => a + t.pct, 0) / tiles.length);
  return (
    <section className="card dash-card progcard" aria-label="Planning progress">
      <div className="dc-head"><h2>Planning progress</h2><span className="spacer" /><WToggle /></div>
      <div className="dash-progress">
      <div className="prog-overall">
        <p className="prog-big">{overall}<span>%</span></p>
        <div className="lin-prog" role="progressbar" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100} aria-label="Overall planning progress"><span style={{ width: overall + '%' }} /></div>
        <p className="small muted">{overall >= 100 ? 'Everything is ready.' : overall >= 70 ? 'Nearly there.' : overall >= 30 ? 'Coming along.' : 'Just getting started.'}</p>
      </div>
      {tiles.map((t) => (
        <button key={t.id} className="prog-tile" onClick={() => ((t as { anchor?: string }).anchor ? goTo(t.to, (t as { anchor?: string }).anchor!) : go(t.to))}>
          <Ring pct={t.pct} />
          <span className="pt-text"><strong>{t.label}</strong><span className="small muted">{t.detail}</span></span>
        </button>
      ))}
      </div>
    </section>
  );
}

// ---------- Announcements ----------

/**
 * Which announcements are new to this person (v0.31). Kept per device. An announcement counts as
 * new until they leave Trip Home (or close the page) after it first showed up for them.
 */
export function useNewPosts(tripId: string, ids: string[], skip: (id: string) => boolean) {
  const key = 'srtp:seenPosts:' + tripId;
  const read = (): string[] => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const fresh = useRef<Set<string>>(new Set());
  const all = useRef<string[]>([]);
  const seen = useRef<Set<string> | null>(null);
  if (!seen.current) seen.current = new Set(read());
  for (const id of ids) if (!seen.current.has(id) && !skip(id)) fresh.current.add(id);
  all.current = ids;
  useEffect(() => {
    const mark = () => {
      try {
        const next = new Set([...read(), ...all.current]);
        localStorage.setItem(key, JSON.stringify([...next].slice(-300)));
      } catch { /* storage unavailable: NEW shows again next visit */ }
    };
    window.addEventListener('pagehide', mark);
    return () => { window.removeEventListener('pagehide', mark); mark(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return fresh.current;
}

/** Newest announcement first, pinned ones above the rest. */
export function sortedPosts(list: (Post & { id: string })[]) {
  return [...list].sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || b.created.localeCompare(a.created));
}

/** How many announcements this person hasn't opened yet on this device (v0.108.4). */
export function unseenPostCount(tripId: string, posts: (Post & { id: string })[], me: string) {
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem('srtp:seenPosts:' + tripId) || '[]'); } catch { /* storage unavailable */ }
  return posts.filter((p) => p.author !== me && !seen.includes(p.id)).length;
}

/**
 * Announcements (v0.108.4): a special discussion at the top of the Discussions page. Leaders post
 * here; the home page's Discussions tile shows a snippet of the latest one and opens it here.
 */
export function Announcements({ focus }: { focus?: string } = {}) {
  const { store, me, nameOf, people, tripId } = useTripCtx();
  const leader = useIsLeader();
  const posts = sortedPosts(store.list<Post>('post'));
  const fresh = useNewPosts(tripId, posts.map((p) => p.id), (id) => posts.find((p) => p.id === id)?.author === me);
  const [all, setAll] = useState(!!focus);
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
    <section className="card dash-card announce" id="announcements">
      <div className="dc-head">
        <h2><span className="h-ic" aria-hidden="true">📣</span>Announcements</h2>
        {posts.length > 0 && <span className="tag">{posts.length}</span>}
      </div>
      {leader && <Composer key="new" onDone={() => undefined} />}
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
      {posts.length > 3 && <button className="text-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${posts.length} announcements`}</button>}
    </section>
  );
}

function Composer({ post, onDone }: { post?: Post & { id: string }; onDone: () => void }) {
  const { store, me, nameOf, tripId } = useTripCtx();
  const [title, setTitle] = useState(post?.title || '');
  const [body, setBody] = useState(post?.body || '');
  const [images, setImages] = useState<string[]>(post?.images || []);
  const [open, setOpen] = useState(!!post);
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
      {open && <input className="composer-title" placeholder="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Headline" />}
      <textarea
        className="composer-body" value={body} rows={open ? 4 : 1}
        placeholder={post ? '' : 'Share an update with the crew…'} aria-label="Announcement"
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
  const [open, setOpen] = useState<number | null>(null);
  const list = images.map((u) => imgUrl(u)).filter(Boolean) as string[];
  if (!list.length) return null;
  return (
    <>
      <div className={'gallery n' + Math.min(list.length, 4)}>
        {list.slice(0, 4).map((u, i) => (
          <button key={u + i} className="g-img" onClick={() => setOpen(i)} aria-label={`Open picture ${i + 1} of ${list.length}`}>
            <img src={u} alt="" loading="lazy" />
            {i === 3 && list.length > 4 && <span className="g-more">+{list.length - 4}</span>}
          </button>
        ))}
      </div>
      <Dialog open={open != null} onClose={() => setOpen(null)} title={`Picture ${(open ?? 0) + 1} of ${list.length}`} wide>
        {open != null && (
          <div className="lightbox">
            <img src={list[open]} alt="" />
            {list.length > 1 && (
              <div className="row center">
                <button className="outlined" disabled={open === 0} onClick={() => setOpen(open - 1)}>Previous</button>
                <button className="outlined" disabled={open === list.length - 1} onClick={() => setOpen(open + 1)}>Next</button>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}

// ---------- Running to-do list ----------

function TodoCard() {
  const { store, people, nameOf, me, tripId } = useTripCtx();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre' && visibleTo(t, me));
  const open = tasks.filter((t) => !complete(store, t, people));
  const mineFirst = [...open].sort((a, b) => Number(assignees(b, people).includes(me)) - Number(assignees(a, people).includes(me)));
  const shown = mineFirst.slice(0, 7);
  const add = () => {
    const t = text.trim();
    if (!t) return;
    const order = store.list<{ order: number }>('task').reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
    store.add('task', { text: t, done: false, order, stage: 'pre', everyone: false });
    setText('');
  };
  const doneFor = (t: GroupTask) => (t.who === 'group' ? isDone(store, t) : isDone(store, t, me));
  const canTick = (t: GroupTask) => t.who === 'group' || assignees(t, people).includes(me);
  return (
    <section className="card dash-card">
      <div className="dc-head todo-head">
        <h2>Group to do list</h2>
        <span className="spacer" />
        <button className="text-btn" onClick={() => goTo(page(tripId, 'pretrip'), 'checklist-pre')}>All tasks</button>
        <WToggle />
      </div>
      <div className="todo-sub">
        <span className="tag">{open.length} open</span>
      </div>
      {shown.length ? (
        <ul className="todo">
          {shown.map((t) => {
            const who = assignees(t, people);
            const mine = who.includes(me);
            return (
              <li key={t.id} className={mine ? 'mine' : ''}>
                {canTick(t) ? (
                  <label className="check"><input type="checkbox" checked={doneFor(t)} onChange={(e) => setDone(store, t, t.who === 'group' ? undefined : me, e.target.checked)} /><span>{t.text}</span></label>
                ) : <span className="todo-other"><span className="dot" aria-hidden="true" />{t.text}</span>}
                <span className="todo-who small muted">{t.who === 'group' ? 'Anyone' : t.who === 'all' ? 'Everyone' : who.map((x) => nameOf(x).split(' ')[0]).join(', ')}{mine && <span className="tag primary">You</span>}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted empty-note">{tasks.length ? 'All caught up. Nice work.' : 'No tasks yet.'}</p>}
      {open.length > shown.length && <button className="text-btn small todo-more" onClick={() => goTo(page(tripId, 'pretrip'), 'checklist-pre')}>And {open.length - shown.length} more</button>}
      {/* v0.70.1: just an Add button until tapped; then the box, and Add (or Enter) saves it. */}
      <form className={'todo-add' + (adding ? ' open' : '')} onSubmit={(e) => { e.preventDefault(); if (!adding) { setAdding(true); return; } if (text.trim()) add(); setAdding(false); }}>
        {adding && <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setText(''); setAdding(false); } }} placeholder="Add a task for the group" aria-label="New task" />}
        <button className="tonal">{adding ? 'Add' : '+ Add a task'}</button>
      </form>
    </section>
  );
}

// ---------- Recent updates ----------

const KINDS: Record<string, { what: string; tab: string; icon: string }> = {
  post: { what: 'posted an announcement', tab: 'home', icon: '📣' },
  comment: { what: 'commented', tab: '', icon: '💬' },
  meal: { what: 'updated the menu', tab: 'menu', icon: '🍳' },
  shopExtra: { what: 'updated the shopping list', tab: 'menu', icon: '🛒' },
  gear: { what: 'changed the gear list', tab: 'gear', icon: '🎒' },
  gearStatus: { what: 'ticked gear they are bringing', tab: 'gear', icon: '🎒' },
  task: { what: 'added a task', tab: 'pretrip', icon: '☑' },
  topic: { what: 'started a discussion', tab: 'discussions', icon: '💬' },
  taskDone: { what: 'finished a task', tab: 'pretrip', icon: '☑' },
  receipt: { what: 'added a cost', tab: 'costs', icon: '💵' },
  payment: { what: 'recorded a payment', tab: 'costs', icon: '💵' },
  tent: { what: 'changed the tents', tab: 'tents', icon: '⛺' },
  info: { what: 'updated the trip info', tab: 'overview', icon: '🏞' },
  itin: { what: 'changed the itinerary', tab: 'itinerary', icon: '🧭' },
  riverDay: { what: 'changed the route plan', tab: 'itinerary', icon: '〰' },
  stop: { what: 'changed the stops on the way', tab: 'pretrip', icon: '🚗' },
  travel: { what: 'updated travel plans', tab: 'pretrip', icon: '🚗' },
  person: { what: 'updated the crew', tab: 'roster', icon: '👥' },
  reservation: { what: 'updated reservations', tab: 'reservations', icon: '📋' },
  boatAns: { what: 'answered the boats question', tab: 'boats', icon: '🛶' },
  boatLoad: { what: 'changed boats and seats', tab: 'boats', icon: '🛶' },
  decision: { what: 'made a trip decision', tab: 'deckplate', icon: '🧭' },
  poll: { what: 'voted on a trip decision', tab: 'deckplate', icon: '🗳' },
  meta: { what: 'changed the trip basics', tab: 'deckplate', icon: '🛶' },
};

function RecentUpdates() {
  const { store, nameOf, tripId } = useTripCtx();
  const [n, setN] = useState(6);
  const items = useMemo(() => {
    const out: { rec: Rec; count: number }[] = [];
    for (const r of store.recent(300)) {
      const k = KINDS[r.kind];
      if (!k || !r.updated_by) continue;
      const last = out[out.length - 1];
      // Fold a run of the same kind of change by the same person into one line.
      if (last && last.rec.kind === r.kind && last.rec.updated_by === r.updated_by && Math.abs(new Date(last.rec.updated_at).getTime() - new Date(r.updated_at).getTime()) < 3600000) { last.count++; continue; }
      out.push({ rec: r, count: 1 });
      if (out.length >= 30) break;
    }
    return out;
  }, [store.recent(1)[0]?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = (r: Rec) => {
    if (r.kind === 'comment') {
      const c = r.data as { link?: string; thread?: string };
      return c.link ? `${c.link}?thread=${encodeURIComponent(c.thread || '')}` : page(tripId, 'home');
    }
    if (r.kind === 'post') return page(tripId, 'home');
    return page(tripId, KINDS[r.kind].tab);
  };
  const label = (r: Rec, count: number) => {
    if (r.kind === 'comment') { const c = r.data as { label?: string }; return `commented${c.label ? ` on ${c.label}` : ''}`; }
    if (r.kind === 'post') { const p = r.data as Post; return `posted ${p.title ? `"${p.title}"` : 'an announcement'}`; }
    return KINDS[r.kind].what + (count > 1 ? ` (${count} changes)` : '');
  };
  return (
    <section className="card dash-card">
      <div className="dc-head"><h2>Recent updates</h2><span className="spacer" /><WToggle /></div>
      {!items.length ? <p className="muted empty-note">Changes the crew makes will show up here.</p> : (
        <ol className="feed">
          {items.slice(0, n).map(({ rec, count }) => (
            <li key={rec.kind + rec.id + rec.updated_at}>
              <button className="feed-row" onClick={() => go(link(rec))}>
                <span className="feed-ic" aria-hidden="true">{KINDS[rec.kind].icon}</span>
                <span className="feed-text"><strong>{nameOf(rec.updated_by) || 'Someone'}</strong> {label(rec, count)}</span>
                <span className="feed-when small muted">{ago(rec.updated_at)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {items.length > n && <button className="text-btn" onClick={() => setN(n + 10)}>Show more</button>}
    </section>
  );
}

// ---------- Conditions ----------

function usePoint(): [number, number] {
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
        <WToggle />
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
                  <span className="wx-tdesc small">{(WMO[d.code] || '').split(' ').slice(1).join(' ')}<span className="tiny muted">{d.pop}% rain · wind {Math.round(d.wind)} km/h</span></span>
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
export const FLOW_CHARTS: Record<string, { river: string; years: string }> = {
  '02KB001': { river: 'Petawawa River near Petawawa', years: '1916–2025' },
  '04LJ001': { river: 'Missinaibi River at Mattice', years: '1920–2025' },
  '02KD004': { river: 'Madawaska River at Palmer Rapids', years: '1930–2025' },
  '02GA010': { river: 'Nith River near Canning', years: '1913–2025' },
  '02FC002': { river: 'Saugeen River near Walkerton', years: '1914–2025' },
};

function FlowChart({ station, now }: { station: string; now?: number | null }) {
  const [h, setH] = useState(520);
  // The chart says how tall it is once it has drawn. If it never does, offer it in a tab of its own.
  const [heard, setHeard] = useState(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const on = (e: MessageEvent) => { const d = e.data as { srfFlow?: string; height?: number }; if (d && d.srfFlow === station && d.height) { setH(d.height); setHeard(true); } };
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
      <h3 className="flowchart-h">Seasonal flow <span className="muted small">· a typical year, {c.years}</span></h3>
      <iframe title={`Seasonal flow of the ${c.river}: daily median, record high and record low`} src={url} style={{ height: h }} />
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
    </SideCard>
  );
}

