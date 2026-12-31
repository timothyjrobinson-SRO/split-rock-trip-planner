import { themeColor } from '../lib/theme';
import { Linkify } from '../components/ui';
import { fmtAt, fmtDist, fromDisplaySpeed, speedUnit, toDisplayDist, toDisplaySpeed } from '../lib/units';
import { DriveButton } from '../components/DrivePick';
import { cropImages } from '../components/Cropper';
import L from 'leaflet';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CampsiteSeed, LatLng, PoiSeed, RapidSeed } from '../data/rivers';
import { Editable } from '../components/ui';
import { chainage, fmtKm, geodesicKm, haversine, locate, parseLatLng } from '../lib/geo';
import { uploadPhoto, uploadFile, uid } from '../lib/store';
import { isFlat, useTripCtx } from '../lib/trip';
import { saveTilesForOffline } from '../lib/offlineTiles';
import { SATELLITE, SATELLITE_ATTR } from '../data/tileUrls';
import { saveTopoForOffline } from '../lib/offlineTopo';
import { escapeHtml, safeUrl, imgUrl } from '../lib/safe';
import { localCopy, savedBytes } from '../lib/offlineFiles';
import { PdfViewer } from '../components/PdfViewer';
import { Menu, Dialog } from '../components/m3';
import { Comments } from '../components/Comments';
import { useIsLeader } from './Dashboard';
import { account, authOn } from '../lib/auth';

/**
 * Two layers (v0.95): the river's own map, shared by every trip on the river, and marks and notes
 * for just this trip. River-map changes are for trip leaders and SRO members; anyone on the trip can
 * add trip marks and trip notes. (Checked here in the app; a club tool, not a vault.)
 */
const SRO_MEMBERS = ['timothyjrobinson@gmail.com', 'jacobjshelley@gmail.com', 'stefanholvik@gmail.com'];
function useCanEditRiver() {
  const leader = useIsLeader();
  const email = (account()?.email || '').toLowerCase();
  return !authOn || leader || SRO_MEMBERS.includes(email);
}
type Scope = 'river' | 'trip';
type Sel = { kind: Feature['kind']; id: string; scope: Scope };
type MapNote = { text: string; by?: string; updated?: string };

type Rapid = RapidSeed & { id: string };
type Camp = CampsiteSeed & { id: string };
type Poi = PoiSeed & { id: string };
type Feature = ({ kind: 'rapid'; f: Rapid } | { kind: 'campsite'; f: Camp } | { kind: 'poi'; f: Poi }) & { scope: Scope };
/** A photo on a map pin. `campsiteId` holds the pin's id for every kind of pin (v0.99; the name is from when only campsites had photos). */
export type Photo = { campsiteId: string; category: string; url: string; by: string; caption?: string; created: string; trip?: string; tripId?: string };
export const PHOTO_CATS = [
  { id: 'campsite', label: 'Campsite' },
  { id: 'firepit', label: 'Fire pit' },
  { id: 'thunderbox', label: 'Thunderbox' },
];

/** The two map styles (v0.93): the SRO-coloured map, and satellite photos for checking positions. */
type Base = 'SRO' | 'Satellite';
const BASE_KEY = 'srtp:mapBase';

/**
 * Map markers (v0.93): solid round badges with a white rim and a soft shadow, in the brand colours
 * (rapids keep the usual class colours so the grade reads at a glance). Positions still to be
 * checked get a small amber dot, shown only while editing the map.
 */
const ICONS: Record<string, string> = {
  tent: '<path d="M12 4.5 3.5 19h17L12 4.5Zm0 0V19m-3 0 3-5.5 3 5.5" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>',
  access: '<path d="M3 13.5c3 2.2 15 2.2 18 0-2.5 4-15.5 4-18 0Z" fill="#fff"/><path d="M12 4v7m-3-3 3 3 3-3" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  parking: '<path d="M8.5 19V5h4.2a4 4 0 0 1 0 8H8.5" fill="none" stroke="#fff" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>',
  viewpoint: '<path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6Z" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="#fff"/>',
  hazard: '<path d="M12 6v8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18" r="1.6" fill="#fff"/>',
  outfitter: '<path d="M4 10.5 12 4l8 6.5V20H4v-9.5Zm6 9.5v-5h4v5" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round"/>',
  train: '<rect x="6" y="3.5" width="12" height="13" rx="3" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10.5h12M9.5 13.8h.01M14.5 13.8h.01M8.5 20.5l1.5-4M15.5 20.5l-1.5-4" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  portage: '<path d="M3 8.5c4-3 14-3 18 0" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="11.5" r="1.6" fill="#fff"/><path d="M12 13.2v3.6m0 0-2.2 3.7M12 16.8l2.2 3.7" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  falls: '<path d="M4 5h16M7 5c0 5-2 8-2 14M12 5c0 5 0 9 0 14M17 5c0 5 2 8 2 14" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  lunch: '<path d="M8 3.5v17M5.5 3.5v5a2.5 2.5 0 0 0 5 0v-5M16.5 20.5V3.5c-2 1-3 3.5-3 7h3" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  flag: '<path d="M6 21V4m0 1h11l-2.5 4L17 13H6" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  car: '<path d="M4 16v-3.5L6 7.5h12l2 5V16M4 16h16M7 16v2.5M17 16v2.5M4 12.5h16" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  info: '<circle cx="12" cy="7.2" r="1.5" fill="#fff"/><path d="M12 11v8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>',
  star: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6L12 4Z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  camera: '<path d="M4 8.5h3.5L9 6h6l1.5 2.5H20V18H4V8.5Z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="13" r="3" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  fire: '<path d="M12 3.5c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .5 2 1.5 2.5 2.5 2.5 0-2.5-1-4.5 0-7.5Z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  canoe: '<path d="M2.5 11c4 3.5 15 3.5 19 0-2.5 5-16.5 5-19 0Z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 6.5l6 9" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  drop: '<path d="M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5Z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
};
/** Marker colours (v0.96): rapids light blue, campsites green, warnings orange, the rest in the brand colours. */
const RAPID_COLOR = '#74C3EC';
const CAMP_COLOR = '#2E9B5F';
const WARN_COLOR = '#F08A24';
const POI_COLOR: Record<string, string> = { access: '#EA2088', parking: '#0F1253', outfitter: '#0F1253', viewpoint: '#3442BE', hazard: WARN_COLOR };
/** v0.183: colours a pin can be given (light ones get dark text). */
const PIN_COLORS: [string, string][] = [['#74C3EC', 'Sky'], ['#2F4AB8', 'Blue'], ['#0F1253', 'Navy'], ['#2E9B5F', 'Green'], ['#8BC34A', 'Lime'], ['#F5B700', 'Yellow'], ['#F08A24', 'Orange'], ['#D32F2F', 'Red'], ['#EA2088', 'Pink'], ['#7E4BB5', 'Purple'], ['#8A6A4E', 'Brown'], ['#5d6275', 'Grey']];
const LIGHT = new Set(['#74C3EC', '#8BC34A', '#F5B700']);
const darkText = (c: string) => LIGHT.has(c);
/** A pin's colour: the one picked for it (v0.183), else its kind's. */
const colorOf = (kind: string, f: object) => (f as { color?: string }).color || (kind === 'rapid' ? RAPID_COLOR : kind === 'campsite' ? CAMP_COLOR : POI_COLOR[(f as { type?: string }).type || ''] || '#0F1253');
/** The icon on a marker: the one picked in the editor, else a sensible default (rapids show their number). */
function iconOf(kind: string, f: { icon?: string; type?: string; name?: string }): string | undefined {
  if (f.icon && ICONS[f.icon]) return f.icon;
  if (kind === 'campsite') return 'tent';
  if (kind === 'rapid') return undefined;
  if (/\b(train|station|via rail)\b|foleyet/i.test(f.name || '')) return 'train';
  return ICONS[f.type || ''] ? f.type : 'access';
}
/** Icons offered in the picker, with names for screen readers. */
const ICON_CHOICES: [string, string][] = [
  ['tent', 'Campsite'], ['access', 'Put-in / take-out'], ['train', 'Train'], ['car', 'Car / shuttle'], ['parking', 'Parking'],
  ['portage', 'Portage'], ['canoe', 'Canoe'], ['falls', 'Falls'], ['hazard', 'Warning'], ['lunch', 'Lunch'], ['fire', 'Fire'],
  ['drop', 'Water'], ['viewpoint', 'Viewpoint'], ['camera', 'Photo spot'], ['star', 'Favourite'], ['flag', 'Flag'], ['info', 'Info'], ['outfitter', 'Outfitter'],
];
function marker(o: { color: string; num?: string; icon?: string; unverified?: boolean; selected?: boolean; size?: number; trip?: boolean; noted?: boolean }) {
  const size = o.size || 30;
  const inner = o.icon
    ? `<svg viewBox="0 0 24 24" width="${Math.round(size * 0.62)}" height="${Math.round(size * 0.62)}" aria-hidden="true">${ICONS[o.icon]}</svg>`
    : `<b style="color:${darkText(o.color) ? '#0F1253' : '#fff'}">${escapeHtml(o.num || '')}</b>`;
  return L.divIcon({
    className: 'sro-pin' + (o.unverified ? ' unverified' : '') + (o.selected ? ' sel' : '') + (o.trip ? ' trip' : '') + (o.noted ? ' noted' : ''),
    html: `<span style="background:${o.color};width:${size}px;height:${size}px">${inner}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
const classLabel = (d: string) => (/^C\d/i.test(d) ? 'Class ' + d.replace(/^C/i, '').replace(/-C/gi, '–') : d);
const POI_LABEL: Record<string, string> = { access: 'Put-in / take-out', parking: 'Parking', outfitter: 'Outfitter', viewpoint: 'Viewpoint', hazard: 'Hazard', portage: 'Portage' };
/** A portage pin (v0.127): a point of type portage, or one with the portage icon or name. */
const isPortage = (p: Poi) => p.type === 'portage' || p.icon === 'portage' || /\bportage\b/i.test(p.name);

export default function MapPage() {
  const { river, route, riverStore, store, me, nameOf, meta } = useTripCtx();
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const [selected, setSelected] = useState<Sel | null>(null);
  // v0.176: the map card's three views: the map, a list of everything on it, and the distance planner.
  const [mview, setMview] = useState<'map' | 'list' | 'dist'>('map');
  const lastUndo = useUndo();
  const canRiver = useCanEditRiver();
  const [showRiver, setShowRiver] = useState(true);
  const [showTrip, setShowTrip] = useState(true);
  // A new mark waiting for "which map?" (only asked of people who may change the river map).
  const [help, setHelp] = useState(false);
  const [pendingAdd, setPendingAdd] = useState<{ type: 'rapid' | 'campsite' | 'poi' | 'portage'; p: LatLng } | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [adding, setAdding] = useState<null | 'rapid' | 'campsite' | 'poi' | 'portage' | 'me'>(null);
  const flat = isFlat(meta);
  // v0.127: "river" in the wording reads "route" on flatwater trips.
  const water = flat ? 'route' : 'river';
  const [tracking, setTracking] = useState(false);
  const [follow, setFollow] = useState(true);
  const [pos, setPos] = useState<{ p: LatLng; acc?: number; manual?: boolean; t?: number } | null>(null);
  const [offline, setOffline] = useState<string>('');
  const [base, setBase] = useState<Base>(() => { try { return (localStorage.getItem(BASE_KEY) as Base) || 'SRO'; } catch { return 'SRO'; } });
  const bases = useRef<Record<Base, L.Layer> | null>(null);
  // Pop-up for a tapped marker, drawn by React into Leaflet's pop-up box.
  const [pop, setPop] = useState<Sel | null>(null);
  const popBox = useMemo(() => document.createElement('div'), []);
  const popup = useRef<L.Popup | null>(null);
  // Full screen: the map fills the window (and uses the browser's full screen where it can).
  const [full, setFull] = useState(false);
  // v0.189: the measuring tool: tap points on the map; straight-line distances on the earth's ellipsoid.
  const [measure, setMeasure] = useState(false);
  const [mpts, setMpts] = useState<LatLng[]>([]);
  const measureRef = useRef(false);
  measureRef.current = measure;
  const fullRef = useRef(false);
  fullRef.current = full;
  const bodyEl = useRef<HTMLDivElement>(null);

  // River pins this trip has hidden ("Delete for this trip", v0.101). The river map keeps them.
  const hidden = new Set(store.list<{ id: string }>('hiddenPin').map((h) => h.id));
  // v0.186: rapids are numbered in the order the river flows past them (their distance down the route),
  // so adding or moving one renumbers everything below it. Without a route line, the saved order is used.
  const flowKm = (p: LatLng) => (route.line.length > 1 ? locate(route.line, p).km : 0);
  const rapids = riverStore.list<Rapid>('rapid').filter((x) => !hidden.has(x.id))
    .sort((a, b) => (route.line.length > 1 ? flowKm(a.pos) - flowKm(b.pos) : 0) || a.order - b.order);
  const camps = riverStore.list<Camp>('campsite').filter((x) => !hidden.has(x.id));
  const pois = riverStore.list<Poi>('poi').filter((x) => !hidden.has(x.id));
  // This trip's own marks live in the trip's data, with the same shapes as the river's.
  const tRapids = store.list<Rapid>('rapid');
  const tCamps = store.list<Camp>('campsite');
  const tPois = store.list<Poi>('poi');
  const notes = store.list<MapNote & { id: string }>('mapnote');
  const noteOf = (id: string) => notes.find((n) => n.id === id && n.text?.trim());
  const storeOf = (scope: Scope) => (scope === 'trip' ? store : riverStore);
  const findFeature = (x: Sel | null): Feature | null => {
    if (!x) return null;
    const src = x.scope === 'trip' ? { rapid: tRapids, campsite: tCamps, poi: tPois } : { rapid: rapids, campsite: camps, poi: pois };
    const f = (src[x.kind] as { id: string }[]).find((y) => y.id === x.id);
    return f ? ({ kind: x.kind, f, scope: x.scope } as Feature) : null;
  };
  const createMark = (scope: Scope, type: 'rapid' | 'campsite' | 'poi' | 'portage', p: LatLng) => {
    const id = uid();
    const st = storeOf(scope);
    recordUndo(`Add a ${type === 'poi' ? 'point' : type}`, [[st, type === 'portage' ? 'poi' : type, id]]);
    if (type === 'portage') {
      st.put('poi', id, { name: 'New portage', type: 'portage', icon: 'portage', description: '', pos: p, verified: true });
      setSelected({ kind: 'poi', id, scope });
      return;
    }
    if (type === 'rapid') st.put('rapid', id, { name: 'New rapid', order: scope === 'river' ? rapids.length + 1 : 0, difficulty: 'C1', description: '', pos: p, verified: true });
    else if (type === 'campsite') st.put('campsite', id, { name: 'New campsite', description: '', pos: p, verified: true });
    else st.put('poi', id, { name: 'New point', type: 'parking', description: '', pos: p, verified: true });
    setSelected({ kind: type, id, scope });
  };
  const line = route.line;
  const total = useMemo(() => chainage(line).at(-1) || 0, [line]);
  const kmOf = (p: LatLng) => locate(line, p).km;

  // ---- create map once
  useEffect(() => {
    if (!mapEl.current || map.current) return;
    const m = L.map(mapEl.current, { zoomControl: true, attributionControl: true });
    map.current = m;
    // Place names sit above the river line but below the markers.
    m.createPane('sroLabels').style.zIndex = '450';
    m.getPane('sroLabels')!.style.pointerEvents = 'none';
    // The topo map's code is loaded on demand (it's large); until then the map shows nothing under the route.
    bases.current = { SRO: L.layerGroup(), Satellite: L.tileLayer(SATELLITE, { attribution: SATELLITE_ATTR, maxZoom: 19 }) };
    bases.current[base].addTo(m);
    // v0.109: the topo map sometimes came up blank (route and pins only) until a page refresh. That
    // happens when the map is drawn before its box has a size, or the first map request fails, so it
    // now redraws whenever its box changes size, and is rebuilt if nothing has drawn after a while.
    // v0.123: still sometimes blank. Now a watchdog checks the topo map for its first 40 seconds and after
    // every move: if its box or canvas has no size, it's resized; if the zoom flag got stuck (the map then
    // stops following pans), it's cleared; and if the map style or the tiles still haven't come in, the
    // layer is rebuilt (up to 4 times). The same checks run when the page comes back into view or online.
    let topo: any = null, tries = 0, born = 0, gotTile = false;
    const gl = () => { try { return topo?.getMaplibreMap?.() || null; } catch { return null; } };
    const addTopo = () => import('../lib/topoMap').then(({ topoLayer }) => {
      if (!map.current) return;
      const holder = bases.current!.SRO as L.LayerGroup;
      if (topo) { try { holder.removeLayer(topo); } catch { /* already gone */ } }
      topo = topoLayer();
      born = Date.now();
      gotTile = false;
      holder.addLayer(topo);
      // Note when the first map tile actually arrives; a map with none after 9 s is rebuilt.
      gl()?.on('data', (e: { dataType?: string; tile?: unknown }) => { if (e.dataType === 'source' && e.tile) gotTile = true; });
    }).catch(() => { /* offline without the map code: satellite still works */ });
    const heal = () => {
      const t = topo, g = gl();
      if (!map.current || !t || !g || !m.hasLayer(bases.current!.SRO)) return;
      try {
        m.invalidateSize();
        const want = m.getSize();
        const box = t.getContainer?.() as HTMLElement | undefined;
        const canvas = g.getCanvas?.() as HTMLCanvasElement | undefined;
        if (box && want.x > 0 && (box.offsetWidth < want.x || box.offsetHeight < want.y)) { t._resizeContainer(); g.resize(); }
        else if (canvas && box && (canvas.clientWidth === 0 || Math.abs(canvas.clientWidth - box.offsetWidth) > 2)) g.resize();
        if (t._zooming && !(m as unknown as { _animatingZoom?: boolean })._animatingZoom) { t._zooming = false; }
        t._update?.();
        const slow = Date.now() - born > 9000;
        if (slow && navigator.onLine !== false && tries < 4 && !gotTile) { tries++; addTopo(); }
      } catch { /* the map is mid-change; the next check catches it */ }
    };
    addTopo();
    const fit = () => { m.invalidateSize(); heal(); };
    const ro = new ResizeObserver(fit);
    ro.observe(mapEl.current);
    const back = () => { if (document.visibilityState === 'visible') heal(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    m.on('moveend zoomend', heal);
    const dog = setInterval(heal, 2000);
    const stopDog = setTimeout(() => clearInterval(dog), 40000);
    L.control.scale({ metric: true, imperial: false }).addTo(m);
    if (line.length) {
      // The route: pink, with a white edge so it shows on both map styles.
      L.polyline(line, { color: '#fff', weight: 8, opacity: 0.9, interactive: false }).addTo(m);
      L.polyline(line, { color: themeColor('--t1', '#EA2088'), weight: 4, opacity: 1, interactive: false }).addTo(m);
      m.fitBounds(L.latLngBounds(line).pad(0.05));
    } else m.setView(river.weatherPoint, 10);
    popup.current = L.popup({ className: 'sro-popup', maxWidth: 320, minWidth: 260, closeButton: false, autoPanPadding: [20, 20], offset: [0, -12] });
    m.on('popupclose', (e: any) => { if (e.popup === popup.current) setPop(null); });
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    return () => {
      ro.disconnect();
      clearInterval(dog);
      clearTimeout(stopDog);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- map style
  useEffect(() => {
    const m = map.current, b = bases.current;
    if (!m || !b) return;
    (Object.keys(b) as Base[]).forEach((k) => { if (k !== base && m.hasLayer(b[k])) m.removeLayer(b[k]); });
    if (!m.hasLayer(b[base])) b[base].addTo(m);
    try { localStorage.setItem(BASE_KEY, base); } catch { /* fine */ }
  }, [base]);

  // ---- full screen
  useEffect(() => {
    const t = setTimeout(() => map.current?.invalidateSize(), 80);
    if (!full) return () => clearTimeout(t);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    const left = () => { if (!document.fullscreenElement) setFull(false); };
    window.addEventListener('keydown', esc);
    document.addEventListener('fullscreenchange', left);
    document.body.classList.add('map-full-open');
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', esc);
      document.removeEventListener('fullscreenchange', left);
      document.body.classList.remove('map-full-open');
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [full]);
  const toggleFull = () => {
    if (full) { setFull(false); return; }
    setFull(true);
    // Real full screen where the browser allows it (not on iPhone); the map fills the window either way.
    bodyEl.current?.requestFullscreen?.().catch(() => {});
  };

  // ---- measuring: taps add points; the line, dots and labels are redrawn from mpts
  const measureLayer = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !measure) return;
    popup.current?.close();
    const onClick = (e: L.LeafletMouseEvent) => { if (!addingRef.current) setMpts((a) => [...a, [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]]); };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === 'Escape') setMeasure(false);
      else if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) { e.preventDefault(); e.stopPropagation(); setMpts((a) => a.slice(0, -1)); }
    };
    m.on('click', onClick);
    window.addEventListener('keydown', onKey, true);
    mapEl.current?.classList.add('crosshair');
    return () => { m.off('click', onClick); window.removeEventListener('keydown', onKey, true); mapEl.current?.classList.remove('crosshair'); };
  }, [measure]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!measureLayer.current) measureLayer.current = L.layerGroup().addTo(m);
    const g = measureLayer.current;
    g.clearLayers();
    if (!measure || !mpts.length) return;
    L.polyline(mpts, { color: '#fff', weight: 7, opacity: 0.9, interactive: false }).addTo(g);
    L.polyline(mpts, { color: themeColor('--t2', '#0F1253'), weight: 3.5, opacity: 1, interactive: false }).addTo(g);
    let run = 0;
    mpts.forEach((p, i) => {
      if (i) run += geodesicKm(mpts[i - 1], p);
      const dot = L.marker(p, { draggable: true, keyboard: false, icon: L.divIcon({ className: 'mz-dot' + (i === mpts.length - 1 ? ' last' : ''), iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(g);
      if (i) dot.bindTooltip(mfmt(run), { permanent: true, direction: 'right', offset: [8, 0], className: 'mz-tip' + (i === mpts.length - 1 ? ' total' : '') });
      dot.on('dragend', () => { const ll = dot.getLatLng(); setMpts((a) => a.map((x, j) => (j === i ? [+ll.lat.toFixed(6), +ll.lng.toFixed(6)] as LatLng : x))); });
      dot.on('click', (e) => { L.DomEvent.stopPropagation(e); if (i === mpts.length - 1) setMpts((a) => a.slice(0, -1)); });
    });
  }, [mpts, measure]);
  const addingRef = useRef(adding);
  addingRef.current = adding;

  // ---- tap-to-add / tap-to-set-position
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      const p: LatLng = [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)];
      if (adding === 'me') {
        setTracking(false);
        setPos({ p, manual: true });
      } else if (adding === 'rapid' || adding === 'campsite' || adding === 'poi' || adding === 'portage') {
        // Leaders and SRO members pick which map; everyone else adds to this trip.
        if (canRiver) setPendingAdd({ type: adding, p });
        else createMark('trip', adding, p);
      } else return;
      setAdding(null);
    };
    m.on('click', onClick);
    mapEl.current?.classList.toggle('crosshair', !!adding);
    return () => {
      m.off('click', onClick);
    };
  }, [adding, rapids.length, riverStore, store, canRiver]);

  // ---- draw features
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    const add = (scope: Scope, kind: Feature['kind'], id: string, p: LatLng, icon: L.DivIcon, title: string) => {
      const movable = editMode && (scope === 'trip' || canRiver);
      const mk = L.marker(p, { icon, draggable: movable, title, riseOnHover: true }).addTo(g);
      if (!L.Browser.mobile) mk.bindTooltip(escapeHtml(title), { direction: 'top', offset: [0, -14], className: 'sro-tip' });
      // v0.188: a click also opens the pin's details beside the map (in full screen the pop-up does the job).
      mk.on('click', () => {
        mk.closeTooltip();
        // Measuring: a pin is just a point to measure to.
        if (measureRef.current) { const ll = mk.getLatLng(); setMpts((a) => [...a, [+ll.lat.toFixed(6), +ll.lng.toFixed(6)]]); return; }
        setPop({ kind, id, scope }); if (!fullRef.current) setSelected({ kind, id, scope });
      });
      mk.on('dragend', () => {
        const ll = mk.getLatLng();
        recordUndo('Move a pin', [[storeOf(scope), kind, id]]);
        storeOf(scope).patch(kind, id, { pos: [+ll.lat.toFixed(6), +ll.lng.toFixed(6)], verified: true });
      });
    };
    const isSel = (id: string) => pop?.id === id;
    const unv = (v?: boolean) => editMode && !v;
    const sets: [Scope, Rapid[], Camp[], Poi[]][] = [];
    if (showRiver) sets.push(['river', rapids, camps, pois]);
    if (showTrip) sets.push(['trip', tRapids, tCamps, tPois]);
    for (const [scope, rs, cs, ps] of sets) {
      const trip = scope === 'trip';
      const noted = (id: string) => !trip && showTrip && !!noteOf(id);
      rs.forEach((r) => add(scope, 'rapid', r.id, r.pos, marker({ color: colorOf('rapid', r), icon: iconOf('rapid', r), num: trip ? (r.difficulty || 'R').replace(/^C/i, '') : String(rapids.findIndex((x) => x.id === r.id) + 1), unverified: unv(r.verified), selected: isSel(r.id), trip, noted: noted(r.id) }), `${r.name} (${classLabel(r.difficulty)})${trip ? ' · this trip' : ''}`));
      cs.forEach((c) => add(scope, 'campsite', c.id, c.pos, marker({ color: colorOf('campsite', c), icon: iconOf('campsite', c), unverified: unv(c.verified), selected: isSel(c.id), trip, noted: noted(c.id) }), c.name + (trip ? ' · this trip' : '')));
      ps.forEach((p) => add(scope, 'poi', p.id, p.pos, marker({ color: colorOf('poi', p), icon: iconOf('poi', p), unverified: unv(p.verified), selected: isSel(p.id), size: 28, trip, noted: noted(p.id) }), p.name + (trip ? ' · this trip' : '')));
    }
  }, [rapids, camps, pois, tRapids, tCamps, tPois, notes, showRiver, showTrip, editMode, canRiver, riverStore, store, pop?.id]);

  // ---- the pop-up for the tapped marker
  const popFeature: Feature | null = findFeature(pop);
  useEffect(() => {
    const m = map.current, p = popup.current;
    if (!m || !p) return;
    if (!popFeature) { if (m.hasLayer(p)) m.closePopup(p); return; }
    p.setLatLng(popFeature.f.pos).setContent(popBox);
    if (!m.hasLayer(p)) p.openOn(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pop?.id, popFeature?.f.pos[0], popFeature?.f.pos[1]]);
  // Once React has filled the box, let Leaflet re-measure it and pan it into view.
  useLayoutEffect(() => { if (popFeature) popup.current?.update(); });

  // ---- GPS tracking
  useEffect(() => {
    if (!tracking) return;
    if (!('geolocation' in navigator)) {
      alert('This device has no GPS / location support.');
      setTracking(false);
      return;
    }
    const w = navigator.geolocation.watchPosition(
      (g) => setPos({ p: [g.coords.latitude, g.coords.longitude], acc: g.coords.accuracy, t: g.timestamp }),
      (err) => {
        alert('Could not get your location: ' + err.message);
        setTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    let wake: any = null;
    (navigator as any).wakeLock?.request('screen').then((l: any) => (wake = l)).catch(() => {});
    return () => {
      navigator.geolocation.clearWatch(w);
      wake?.release?.();
    };
  }, [tracking]);

  useEffect(() => {
    const g = meLayer.current;
    if (!g) return;
    g.clearLayers();
    if (!pos) return;
    if (pos.acc) L.circle(pos.p, { radius: pos.acc, color: '#1976d2', weight: 1, fillOpacity: 0.12 }).addTo(g);
    L.circleMarker(pos.p, { radius: 8, color: '#fff', weight: 3, fillColor: pos.manual ? '#8e24aa' : '#1976d2', fillOpacity: 1 }).addTo(g).bindTooltip(pos.manual ? 'Planning position' : 'You are here');
    if (follow && !pos.manual) map.current?.setView(pos.p, Math.max(map.current.getZoom(), 14));
  }, [pos, follow]);

  // The side panel changes the map's width: let Leaflet re-measure.
  const sideOpen = !!pos || !!selected;
  useEffect(() => { const t = setTimeout(() => map.current?.invalidateSize(), 60); return () => clearTimeout(t); }, [sideOpen, mview]);

  // ---- where am I on the river?
  const here = pos ? locate(line, pos.p) : null;
  const ahead = here ? rapids.map((r) => ({ r, km: kmOf(r.pos) - here.km })).filter((x) => x.km > -0.05).sort((a, b) => a.km - b.km) : [];
  const portages = [...pois, ...tPois].filter(isPortage).sort((a, b) => kmOf(a.pos) - kmOf(b.pos));
  const portagesAhead = here ? portages.map((p) => ({ p, km: kmOf(p.pos) - here.km })).filter((x) => x.km > -0.05).sort((a, b) => a.km - b.km) : [];
  const campsAhead = here ? camps.map((c) => ({ c, km: kmOf(c.pos) - here.km })).filter((x) => x.km > 0).sort((a, b) => a.km - b.km) : [];

  const sel: Feature | null = findFeature(selected);

  // v0.100: while editing, select a pin and press Delete (or Backspace) to remove it, after a confirmation.
  const [askDelete, setAskDelete] = useState<Feature | null>(null);
  useEffect(() => {
    if (!editMode) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undoLast(); return; }
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (typing) return;
      if (document.querySelector('.dlg')) return;
      const f = findFeature(pop || selected);
      if (!f) return;
      e.preventDefault();
      setAskDelete(f);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const doDelete = (forAll: boolean) => {
    if (!askDelete) return;
    recordUndo(`Remove ${askDelete.f.name}`, askDelete.scope === 'river' && !forAll ? [[store, 'hiddenPin', askDelete.f.id]] : [[storeOf(askDelete.scope), askDelete.kind, askDelete.f.id]]);
    if (askDelete.scope === 'river' && !forAll) store.put('hiddenPin', askDelete.f.id, { kind: askDelete.kind, name: askDelete.f.name });
    else storeOf(askDelete.scope).remove(askDelete.kind, askDelete.f.id);
    if (pop?.id === askDelete.f.id) { popup.current?.close(); setPop(null); }
    if (selected?.id === askDelete.f.id) setSelected(null);
    setAskDelete(null);
  };

  const flyTo = (p: LatLng, kind: Feature['kind'], id: string, scope: Scope = 'river') => {
    map.current?.setView(p, 15);
    setSelected({ kind, id, scope });
  };

  const saveOffline = async () => {
    setOffline('Starting…');
    try {
      const msg = (done: number, all: number) => setOffline(`Saving the ${base === 'SRO' ? 'map' : 'satellite photos'}: ${done} / ${all}`);
      const n = base === 'SRO' ? await saveTopoForOffline(line, msg) : await saveTilesForOffline(line, SATELLITE, 16, msg);
      setOffline(`Saved ${n} map pieces. This map now works without signal (keep the app installed).`);
    } catch (e: any) {
      setOffline('Could not save: ' + e.message);
    }
  };

  return (
    <div className="mapwrap">
      <section className="card sromaps">
      <h2><span className="h-ic" aria-hidden="true">🗺</span>Trip map</h2>
      <div className="mv-tabs" role="tablist" aria-label="Map views">
        {([['map', 'Map'], ['list', 'List'], ['dist', 'Distance planner']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={mview === k} className={mview === k ? 'on' : ''} onClick={() => { setMview(k); if (k !== 'map') setFull(false); }}>{l}</button>
        ))}
      </div>
      <div className="maptools" hidden={mview !== 'map'}>
        <button className={tracking ? 'filled' : 'tonal'} onClick={() => { setTracking(!tracking); setFollow(true); }}>
          {tracking ? '◉ Tracking my location' : '◎ Track my location'}
        </button>
        <button type="button" className="help-q" aria-label="How Track my location works" title="How it works" onClick={() => setHelp(true)}>?</button>
        {tracking && (
          <label className="check small">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow
          </label>
        )}
        {!editMode && <button className="outlined small edit-enter" onClick={() => setEditMode(true)}>✎ Edit the map</button>}
        {/* v0.175: full screen from the toolbar too (also the square button under the zoom). */}
        <button type="button" className="outlined small map-fs-btn" onClick={toggleFull}>⛶ Full screen</button>
        <button type="button" className={'small map-measure-btn ' + (measure ? 'filled' : 'outlined')} aria-pressed={measure} onClick={() => { setMeasure(!measure); setMpts([]); setAdding(null); }}>📏 {measure ? 'Stop measuring' : 'Measure'}</button>
        <span className="spacer" />
        <div className="layer-chips" role="group" aria-label="Show on the map">
          <button className={'chip-toggle' + (showRiver ? ' on' : '')} aria-pressed={showRiver} onClick={() => setShowRiver(!showRiver)}>{river.name} map</button>
          <button className={'chip-toggle trip' + (showTrip ? ' on' : '')} aria-pressed={showTrip} onClick={() => setShowTrip(!showTrip)}>This trip</button>
        </div>
        <Menu label="Map tools" items={[
          { icon: '📍', label: adding === 'me' ? 'Stop setting my position' : 'Set my position by tapping the map', onSelect: () => setAdding(adding === 'me' ? null : 'me') },
          { icon: '✎', label: editMode ? 'Stop editing the map' : `Edit the map (${flat ? 'portages, campsites, points' : 'rapids, campsites, points'})`, onSelect: () => setEditMode(!editMode) },
          { icon: '⬇', label: 'Save the map for offline use', onSelect: saveOffline },
          { icon: '↺', label: `Bring back the ${hidden.size} pin${hidden.size === 1 ? '' : 's'} hidden on this trip`, hidden: hidden.size === 0,
            onSelect: () => { if (confirm(`Show the ${hidden.size} hidden ${river.name} pin${hidden.size === 1 ? '' : 's'} on this trip's map again?`)) hidden.forEach((id) => store.remove('hiddenPin', id)); } },
        ]} />
      </div>
      {adding === 'me' && <div className="hint">Tap the map where you are (or want to plan from).</div>}
      {/* v0.102: edit mode is its own bar, in navy, with the map outlined in pink while it's on. */}
      {editMode && (
        <div className="map-editbar" role="region" aria-label="Map editing tools">
          <div className="meb-top">
            <span className="meb-badge">✎ Edit mode</span>
            <span className="meb-tools">
              {/* v0.127: flatwater trips lead with portages and campsites; rapids come last. */}
              {((flat ? ['portage', 'campsite', 'poi', 'rapid'] : ['rapid', 'campsite', 'portage', 'poi']) as ('rapid' | 'campsite' | 'poi' | 'portage')[]).map((k) => (
                <button key={k} className={'meb-tool' + (adding === k ? ' on' : '')} aria-pressed={adding === k} onClick={() => setAdding(adding === k ? null : k)}>+ {k === 'poi' ? 'Point' : k[0].toUpperCase() + k.slice(1)}</button>
              ))}
            </span>
            <span className="spacer" />
            <button type="button" className="meb-undo" disabled={!lastUndo} title={lastUndo ? `Undo: ${lastUndo.label} (Ctrl+Z)` : 'Nothing to undo'} aria-label={lastUndo ? `Undo: ${lastUndo.label}` : 'Nothing to undo'} onClick={undoLast}>↶ Undo</button>
            <button className="meb-done" onClick={() => { setEditMode(false); setAdding(null); }}>Done editing</button>
          </div>
          <p className="meb-hint">{adding && adding !== 'me' ? `Tap the map to place the new ${adding === 'poi' ? 'point' : adding}.` : 'Drag pins to move them. Tap a pin to edit it, or select it and press Delete. Pins with an amber dot were placed by hand and still need checking.'}</p>
        </div>
      )}
      {offline && <div className="hint">{offline}</div>}

      <div ref={bodyEl} className={'map-body mv-' + mview + (here || sel ? ' has-side' : '') + (full ? ' map-full' : '') + (editMode ? ' editing' : '') + (adding && adding !== 'me' ? ' placing' : '')}>
      {mview === 'list' && <MapList rapids={rapids} camps={camps} pois={pois} trip={{ rapids: tRapids, camps: tCamps, pois: tPois }} kmOf={kmOf} flat={flat} selId={sel?.f.id} onPick={(kind, id, scope) => setSelected({ kind, id, scope })} />}
      {mview === 'dist' && <div className="mv-pane"><DistancePlanner rapids={rapids} camps={camps} pois={pois} kmOf={kmOf} total={total} /></div>}
      <div className="map-frame">
        <div ref={mapEl} className="map" />
        {editMode && <span className="map-editflag" aria-hidden="true">✎ Editing</span>}
        {measure && <MeasurePanel pts={mpts} line={route.line} onUndo={() => setMpts((a) => a.slice(0, -1))} onClear={() => setMpts([])} onDone={() => { setMeasure(false); setMpts([]); }} />}
        {/* Map style and full screen, floating on the map (v0.93). */}
        <div className="map-style" role="radiogroup" aria-label="Map style">
          {(['SRO', 'Satellite'] as Base[]).map((b) => (
            <button key={b} role="radio" aria-checked={base === b} className={base === b ? 'on' : ''} onClick={() => setBase(b)}>{b === 'SRO' ? 'Map' : 'Satellite'}</button>
          ))}
        </div>
        <button className="map-fs" onClick={toggleFull} aria-label={full ? 'Leave full screen' : 'Full screen'} title={full ? 'Leave full screen' : 'Full screen'}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">{full
            ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}</svg>
        </button>
      </div>
      <Dialog open={!!askDelete} onClose={() => setAskDelete(null)} title={`Delete ${askDelete?.f.name || 'this pin'}?`}
        supporting={askDelete?.scope === 'trip' ? 'It comes off this trip\'s map.' : `This pin is on the ${river.name} map, which every trip shares.`}
        footer={askDelete?.scope === 'river' ? <>
          <button className="text-btn" onClick={() => setAskDelete(null)}>Cancel</button>
          {canRiver && <button className="outlined del-all" onClick={() => doDelete(true)}>Delete for all trips</button>}
          <button className="filled del-btn" autoFocus onClick={() => doDelete(false)}>Delete for this trip</button>
        </> : <>
          <button className="text-btn" onClick={() => setAskDelete(null)}>Cancel</button>
          <button className="filled del-btn" autoFocus onClick={() => doDelete(true)}>Delete</button>
        </>}>
        {askDelete?.scope === 'river' && <p className="small muted">"Delete for this trip" hides it on this trip only; you can bring it back from the map's ⋮ menu. {canRiver ? '"Delete for all trips" removes it from every trip\'s map.' : 'Only trip leaders and SRO members can delete it for all trips.'}</p>}
      </Dialog>
      {popFeature && createPortal(
        <FeaturePopup feature={popFeature} num={popFeature.kind === 'rapid' && popFeature.scope === 'river' ? rapids.findIndex((r) => r.id === popFeature.f.id) + 1 : 0} km={kmOf(popFeature.f.pos)}
          distFromMe={here ? kmOf(popFeature.f.pos) - here.km : null}
          onClose={() => setPop(null)}
          note={noteOf(popFeature.f.id)?.text} riverName={river.name}
          onMore={(edit) => { setFull(false); if (edit) setEditMode(true); setSelected({ kind: popFeature.kind, id: popFeature.f.id, scope: popFeature.scope }); setPop(null); }} />,
        popBox,
      )}
      {(here || sel) && <div className="map-side">

      {here && (
        <section className="card here">
          <div className="row spread">
            <strong>{pos?.manual ? 'Planning from' : 'You are'} at {fmtAt(here.km)} of {toDisplayDist(total).toFixed(1)}</strong>
            {here.offKm > 0.3 && <span className="tag warn">{fmtKm(here.offKm)} from the {water} line</span>}
          </div>
          <div className="muted">{fmtKm(Math.max(0, total - here.km))} to the take-out {pos?.acc ? `· GPS ±${Math.round(pos.acc)} m` : ''}</div>
          {flat && portagesAhead[0] && <p>Next portage: <button className="linkish" onClick={() => flyTo(portagesAhead[0].p.pos, 'poi', portagesAhead[0].p.id)}><strong>{portagesAhead[0].p.name}</strong></button> in <strong>{fmtKm(Math.max(0, portagesAhead[0].km))}</strong></p>}
          {ahead[0] && (
            <p>
              Next rapid: <button className="linkish" onClick={() => flyTo(ahead[0].r.pos, 'rapid', ahead[0].r.id)}><strong>{ahead[0].r.name}</strong></button> ({ahead[0].r.difficulty}) in <strong>{fmtKm(Math.max(0, ahead[0].km))}</strong>
              {ahead[1] && <> {'·'} then {ahead[1].r.name} in {fmtKm(ahead[1].km)}</>}
            </p>
          )}
          {campsAhead[0] && <p className="muted">Next campsite: {campsAhead[0].c.name} in {fmtKm(campsAhead[0].km)}</p>}
        </section>
      )}


      {sel && (
        <FeatureSheet key={sel.f.id} feature={sel} edit={editMode} canRiver={canRiver} riverName={river.name} km={kmOf(sel.f.pos)} distFromMe={here ? kmOf(sel.f.pos) - here.km : null} onClose={() => setSelected(null)} />
      )}
      </div>}
      </div>
      </section>

      {help && (
        <Dialog open title="Track my location" onClose={() => setHelp(false)} closeX>
          <div className="helptext">
            <p>See where you are on the river and what's coming up next.</p>
            <h3>What you'll see</h3>
            <ul>
              <li>A <strong>blue dot</strong> where you are. The pale circle around it shows how accurate your phone's GPS is right now.</li>
              <li>How far you've come and how far is left to the take-out.</li>
              <li>The <strong>next rapid</strong>, its class and how far away it is, then the one after. Tap its name to see it on the map.</li>
              <li>The <strong>next campsite</strong> and how far it is.</li>
              <li>A heads-up if you're well away from the river line, for example on a portage.</li>
            </ul>
            <p>Leave <strong>Follow</strong> ticked to keep the map centred on you, or untick it to look around.</p>
            <h3>On the river</h3>
            <ul>
              <li>GPS works without cell signal. The map itself only shows if you saved it before the trip: use <strong>Get ready for offline</strong> in the ⋮ menu while you're on wifi.</li>
              <li>It stops when you leave this page, lock your phone or switch apps. Tap <strong>Track my location</strong> again when you're back.</li>
              <li>It uses a fair bit of battery. Turn it on when you need it, not all day.</li>
              <li>Distances follow the river line on the map, so they're a guide, not survey-exact.</li>
            </ul>
            <h3>Private to you</h3>
            <p>Your location stays on your phone. It isn't saved, and nobody else on the trip can see it.</p>
            <h3>Planning at home</h3>
            <p>No GPS needed: in the map's ⋮ menu choose <strong>Set my position by tapping the map</strong>, then tap a spot, like tonight's campsite, to see what's ahead from there.</p>
          </div>
        </Dialog>
      )}

      {pendingAdd && (
        <Dialog open title={`Add this ${pendingAdd.type === 'poi' ? 'point' : pendingAdd.type} to…`} onClose={() => setPendingAdd(null)} closeX>
          <div className="scope-pick">
            <button className="scope-opt trip" onClick={() => { createMark('trip', pendingAdd.type, pendingAdd.p); setPendingAdd(null); }}>
              <strong>Just this trip</strong><span>Our camp for a night, the shuttle drop, a meeting spot. Only this trip sees it.</span>
            </button>
            <button className="scope-opt" onClick={() => { createMark('river', pendingAdd.type, pendingAdd.p); setPendingAdd(null); }}>
              <strong>The {river.name} map</strong><span>A real feature of the {water}. Every trip on the {river.name} will see it.</span>
            </button>
          </div>
        </Dialog>
      )}

      {/* v0.137: uploaded maps sit at the bottom of the Maps page. */}
      <MapImages />
      <p className="muted small">
        Map positions marked "approx." were placed by hand and still need checking. Turn on Edit map and drag them into place using the Satellite view, or paste coordinates from Google Maps into a rapid's details.
        {me ? '' : ' Pick your name at the top so your edits and photos are credited.'} Trip: {meta.name}. Signed in as {nameOf(me) || 'guest'}.
      </p>
      <span hidden>{store.version}</span>
    </div>
  );
}

/**
 * The map card's List view (v0.176): rapids, portages, campsites and other points in one list in
 * route order, with filter chips. Picking one opens the same details pane as on the map.
 */
function MapList({ rapids, camps, pois, trip, kmOf, flat, selId, onPick }: {
  rapids: Rapid[]; camps: Camp[]; pois: Poi[]; trip: { rapids: Rapid[]; camps: Camp[]; pois: Poi[] };
  kmOf: (p: LatLng) => number; flat: boolean; selId?: string; onPick: (kind: Feature['kind'], id: string, scope: Scope) => void;
}) {
  const { riverStore, store } = useTripCtx();
  type Row = { kind: Feature['kind']; scope: Scope; f: any; km: number; group: 'rapid' | 'portage' | 'camp' | 'other'; num?: number };
  const photoN = (id: string) => riverStore.list<Photo>('photo').filter((p) => p.campsiteId === id).length + store.list<Photo>('photo').filter((p) => p.campsiteId === id).length;
  const rows: Row[] = [
    ...rapids.map((r, i) => ({ kind: 'rapid' as const, scope: 'river' as Scope, f: r, km: kmOf(r.pos), group: 'rapid' as const, num: i + 1 })),
    ...trip.rapids.map((r) => ({ kind: 'rapid' as const, scope: 'trip' as Scope, f: r, km: kmOf(r.pos), group: 'rapid' as const })),
    ...camps.map((c) => ({ kind: 'campsite' as const, scope: 'river' as Scope, f: c, km: kmOf(c.pos), group: 'camp' as const })),
    ...trip.camps.map((c) => ({ kind: 'campsite' as const, scope: 'trip' as Scope, f: c, km: kmOf(c.pos), group: 'camp' as const })),
    ...pois.map((p) => ({ kind: 'poi' as const, scope: 'river' as Scope, f: p, km: kmOf(p.pos), group: isPortage(p) ? 'portage' as const : 'other' as const })),
    ...trip.pois.map((p) => ({ kind: 'poi' as const, scope: 'trip' as Scope, f: p, km: kmOf(p.pos), group: isPortage(p) ? 'portage' as const : 'other' as const })),
  ].sort((a, b) => a.km - b.km);
  const groups = ([['all', 'All'], ['rapid', 'Rapids'], ['portage', 'Portages'], ['camp', 'Campsites'], ['other', 'Other points']] as const)
    .filter(([k]) => k === 'all' || rows.some((r) => r.group === k));
  const [g, setG] = useState<string>('all');
  const shown = rows.filter((r) => g === 'all' || r.group === g);
  const kindName = (r: Row) => r.group === 'rapid' ? (r.f.difficulty ? classLabel(r.f.difficulty) : 'Rapid') : r.group === 'portage' ? 'Portage' : r.group === 'camp' ? 'Campsite' : POI_LABEL[r.f.type] || 'Point';
  const extra = (r: Row) => r.group === 'rapid' ? r.f.portage : r.group === 'camp' ? r.f.side : '';
  void flat;
  return (
    <div className="mv-pane mv-list">
      <div className="mv-chips" role="radiogroup" aria-label="Show">
        {groups.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={g === k} className={g === k ? 'on' : ''} onClick={() => setG(k)}>{l}{k !== 'all' && <span>{rows.filter((r) => r.group === k).length}</span>}</button>)}
      </div>
      {!shown.length && <p className="muted">Nothing on the map yet.</p>}
      <ul className="ml-list">
        {shown.map((r) => {
          const c = colorOf(r.kind, r.f);
          const ic = iconOf(r.kind, r.f);
          const n = photoN(r.f.id);
          return (
            <li key={r.scope + r.f.id}>
              <button type="button" className={'ml-row' + (selId === r.f.id ? ' on' : '')} onClick={() => onPick(r.kind, r.f.id, r.scope)}>
                <span className="ml-pin" style={{ background: c, color: darkText(c) ? '#0F1253' : '#fff' }} aria-hidden="true">
                  {ic ? <svg viewBox="0 0 24 24" width="16" height="16" dangerouslySetInnerHTML={{ __html: ICONS[ic] }} /> : <b>{r.num ?? ''}</b>}
                </span>
                <span className="ml-main">
                  <span className="ml-name">{r.f.name}{r.scope === 'trip' && <span className="ml-trip">this trip</span>}</span>
                  <span className="ml-sub">{kindName(r)}{extra(r) ? ` · ${extra(r)}` : ''}{n ? ` · ${n} photo${n === 1 ? '' : 's'}` : ''}{!r.f.verified ? ' · approx.' : ''}</span>
                </span>
                <span className="ml-km">{fmtAt(r.km)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DistancePlanner({ rapids, camps, pois, kmOf, total }: { rapids: Rapid[]; camps: Camp[]; pois: Poi[]; kmOf: (p: LatLng) => number; total: number }) {
  const { route, meta } = useTripCtx();
  const water = isFlat(meta) ? 'route' : 'river';
  const opts = [
    ...pois.map((p) => ({ id: 'p:' + p.id, label: p.name, km: kmOf(p.pos) })),
    ...rapids.map((r) => ({ id: 'r:' + r.id, label: 'Rapid: ' + r.name, km: kmOf(r.pos) })),
    ...camps.map((c) => ({ id: 'c:' + c.id, label: 'Camp: ' + c.name, km: kmOf(c.pos) })),
  ].sort((a, b) => a.km - b.km);
  const [a, setA] = useState(opts[0]?.id);
  const [b, setB] = useState(opts.at(-1)?.id);
  const [speed, setSpeed] = useState(4);
  const A = opts.find((o) => o.id === a);
  const B = opts.find((o) => o.id === b);
  const d = A && B ? Math.abs(B.km - A.km) : 0;
  return (
    <div className="dp-box">
      <p className="muted">{water === 'route' ? 'Route' : 'River'} distance between any two points. The map's {water} line is still simplified ({fmtDist(total)} vs about {fmtDist(route.paddleKm, 0)} actually paddled), so distances read short until the line is traced properly.</p>
      <div className="row wrap">
        <select value={a} onChange={(e) => setA(e.target.value)}>{opts.map((o) => <option key={o.id} value={o.id}>{o.label} ({fmtAt(o.km)})</option>)}</select>
        <span>to</span>
        <select value={b} onChange={(e) => setB(e.target.value)}>{opts.map((o) => <option key={o.id} value={o.id}>{o.label} ({fmtAt(o.km)})</option>)}</select>
      </div>
      <p>
        <strong>{fmtDist(d)}</strong> {'·'} about {(d / speed).toFixed(1)} hours of paddling at{' '}
        <input className="tiny" type="number" min={1} max={10} step={0.5} value={+toDisplaySpeed(speed).toFixed(1)} onChange={(e) => setSpeed(fromDisplaySpeed(+e.target.value) || 4)} /> {speedUnit()} (not counting {water === 'route' ? 'portages' : 'scouting and portages'})
      </p>
    </div>
  );
}

/** The pop-up when a marker on the map is tapped (v0.93): whatever is known about it, tidy and short. */
function FeaturePopup({ feature, num, km, distFromMe, note, riverName, onClose, onMore }: { feature: Feature; num: number; km: number; distFromMe: number | null; note?: string; riverName: string; onClose: () => void; onMore: (edit: boolean) => void }) {
  const { riverStore } = useTripCtx();
  const f = feature.f as any;
  const color = colorOf(feature.kind, f);
  const kind = feature.kind === 'rapid' ? 'Rapid' : feature.kind === 'campsite' ? 'Campsite' : POI_LABEL[f.type] || 'Point';
  void riverStore;
  const photos = usePinPhotoList(f.id);
  const [view, setView] = useState<number | null>(null);
  const rows: [string, string | undefined, string?][] = feature.kind === 'rapid'
    ? [['Portage', f.portage], ['Scouting', f.scout], ['How to run it', f.line], ['Water levels', f.levels], ['Length', f.length], ['About', f.description], ['Hazards', f.hazards, 'warn']]
    : feature.kind === 'campsite' ? [['Side of the river', f.side], ['About', f.description]] : [['About', f.description]];
  const filled = rows.filter((r) => r[1]?.trim());
  return (
    <div className="fp">
      <div className="fp-head" style={{ background: color, color: darkText(color) ? '#0F1253' : '#fff' }}>
        <div className="fp-kicker">{feature.scope === 'trip' ? <span className="fp-scope">This trip</span> : null}{kind}{num ? ` ${num}` : ''}</div>
        <h3>{f.name}</h3>
        <button className="fp-x" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="fp-meta">
        {feature.kind === 'rapid' && f.difficulty && <span className="fp-chip" style={{ borderColor: color }}>{classLabel(f.difficulty)}</span>}
        <span>{fmtAt(km)}</span>
        {distFromMe != null && <span>{distFromMe >= 0 ? `${fmtKm(distFromMe)} ahead` : `${fmtKm(-distFromMe)} behind`}</span>}
        {!f.verified && <span className="fp-approx" title="Placed by hand; still to be checked">approx. position</span>}
      </div>
      {filled.length > 0 && (
        <dl className="fp-rows">
          {filled.map(([label, text, cls]) => (
            <div key={label} className={cls}><dt>{label}</dt><dd>{text}</dd></div>
          ))}
        </dl>
      )}
      {photos.length > 0 && (
        <div className="fp-photos">
          {photos.slice(0, 3).map((p, i) => <button type="button" key={p.id} className="fp-ph" onClick={() => setView(i)} aria-label="Open the photo"><img src={imgUrl(p.url)} alt={p.caption || 'Photo'} loading="lazy" /></button>)}
          {photos.length > 3 && <button type="button" className="fp-more" onClick={() => setView(3)}>+{photos.length - 3}</button>}
          {view != null && <PhotoViewer photos={photos} start={view} onClose={() => setView(null)} />}
        </div>
      )}
      {f.links?.length > 0 && (
        <ul className="fp-links">{f.links.map((l: any) => <li key={l.url + l.label}><a href={safeUrl(l.url)} target="_blank" rel="noreferrer">{l.label} ↗</a></li>)}</ul>
      )}
      {note && (
        <div className="fp-trip">
          <div className="fp-trip-h">This trip</div>
          <p>{note}</p>
        </div>
      )}
      <div className="fp-foot">
        <button className="tonal small" onClick={() => onMore(false)}>Details &amp; comments</button>
        <PopupCamera kind={feature.kind} pinId={f.id} />
        <button className="text-btn small" onClick={() => onMore(true)}>{feature.scope === 'river' ? '✎ Edit or add a trip note' : '✎ Edit'}</button>
      </div>
    </div>
  );
}

function FeatureSheet({ feature, edit: editMode, canRiver, riverName, km, distFromMe, onClose }: { feature: Feature; edit: boolean; canRiver: boolean; riverName: string; km: number; distFromMe: number | null; onClose: () => void }) {
  const { riverStore, store: tripStore, me, nameOf, route: fsRoute } = useTripCtx();
  const isTrip = feature.scope === 'trip';
  // River-map details are changed only by leaders and SRO members; this trip's own marks by anyone.
  const edit = editMode && (isTrip || canRiver);
  const own = isTrip ? tripStore : riverStore;
  const note = tripStore.get<MapNote>('mapnote', feature.f.id);
  const f = feature.f as any;
  const set = (p: any) => { recordUndo(`Edit ${f.name}`, [[own, feature.kind, f.id]]); own.patch(feature.kind, f.id, p); };
  const [coord, setCoord] = useState('');
  const comments = riverStore.list<{ targetId: string; text: string; by: string; created: string }>('comment').filter((c) => c.targetId === f.id).sort((a, b) => a.created.localeCompare(b.created));
  // v0.175: shown as label-over-text rows (SRO style); in edit mode, a plain field with no example text.
  const field = (label: string, key: string, multiline = false, cls = '') =>
    edit ? (
      <label className="fs-field">
        <span>{label}</span>
        <Editable value={f[key] || ''} onSave={(v) => set({ [key]: v })} multiline={multiline} />
      </label>
    ) : f[key]?.trim() ? (
      <div className={'fs-row ' + cls}><dt>{label}</dt><dd className="prewrap"><Linkify text={f[key]} /></dd></div>
    ) : null;
  const kindLabel = feature.kind === 'rapid' ? 'Rapid' : feature.kind === 'campsite' ? 'Campsite' : POI_LABEL[f.type] || 'Point';
  const color = colorOf(feature.kind, f);

  return (
    <section className="card sheet fsheet">
      <header className="fs-head">
        <div className="fs-kicker"><span className="fs-dot" style={{ background: color }} />{kindLabel}{feature.kind === 'rapid' && f.difficulty ? ` · ${classLabel(f.difficulty)}` : ''}{isTrip ? ' · this trip' : ''}</div>
        <h2>{edit ? <Editable value={f.name} onSave={(name) => set({ name })} /> : f.name}</h2>
        <button type="button" className="fs-x" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <p className="fs-meta">
        <span>{fmtAt(km)}</span>
        {distFromMe != null && <span>{distFromMe >= 0 ? fmtKm(distFromMe) + ' downstream of you' : fmtKm(-distFromMe) + ' behind you'}</span>}
        <a href={`https://www.google.com/maps/search/?api=1&query=${f.pos[0]},${f.pos[1]}`} target="_blank" rel="noreferrer">{f.pos[0].toFixed(5)}, {f.pos[1].toFixed(5)}</a>
        {!f.verified && <span className="fs-approx">approx. position</span>}
      </p>
      <p className={'fs-scope' + (isTrip ? ' trip' : '')}>
        {isTrip ? <>Just this trip. Only people on this trip see it.</> : <>On the {riverName} map, shared by every trip.{editMode && !canRiver ? ' Only trip leaders and SRO members can change it, but you can add a note for this trip below.' : ''}</>}
      </p>
      {edit && <IconPicker kind={feature.kind} f={f} onPick={(icon) => set({ icon })} onColor={(color) => set({ color: color || undefined })} />}
      <div className={edit ? 'form fs-form' : 'fs-rows-wrap'}>
        {(() => { const body = (
          <>
        {feature.kind === 'rapid' && (
          <>
            {!edit ? null : field('Difficulty', 'difficulty')}
            {field('Portage', 'portage')}
            {field('Scouting', 'scout')}
            {field('How to run it', 'line', true)}
            {field('Water levels', 'levels')}
            {field('Length', 'length')}
            {field('Description', 'description', true)}
            {field('Hazards', 'hazards', true, 'warn')}
            {edit && !(fsRoute.line.length > 1) && (
              <label className="fs-field">
                <span>Order (downstream)</span>
                <input type="number" value={f.order} onChange={(e) => set({ order: +e.target.value })} />
              </label>
            )}
          </>
        )}
        {feature.kind === 'campsite' && (
          <>
            {field('Side of the river', 'side')}
            {field('Description', 'description', true)}
          </>
        )}
        {feature.kind === 'poi' && (
          <>
            {edit && (
              <label className="fs-field">
                <span>Type</span>
                <select value={f.type} onChange={(e) => set({ type: e.target.value })}>
                  {['access', 'parking', 'outfitter', 'viewpoint', 'hazard', 'portage'].map((t) => <option key={t} value={t}>{POI_LABEL[t] || t}</option>)}
                </select>
              </label>
            )}
            {field('Description', 'description', true)}
          </>
        )}
          </>
        ); return edit ? body : <dl className="fs-rows">{body}</dl>; })()}
        {feature.kind === 'rapid' && f.links?.length > 0 && (
          <div className="fs-links">
            <h3 className="fs-h">Maps and guides</h3>
            <ul>{f.links.map((l: any) => <li key={l.url + l.label}><a href={safeUrl(l.url)} target="_blank" rel="noreferrer">{l.label} ↗</a></li>)}</ul>
          </div>
        )}
        {edit && feature.kind === 'rapid' && <LinkAdder onAdd={(l) => set({ links: [...(f.links || []), l] })} />}
        {edit && (
          <>
            <label className="fs-field">
              <span>Move it: paste coordinates or a Google Maps link</span>
              <div className="row">
                <input value={coord} aria-label="Coordinates or a Google Maps link" onChange={(e) => setCoord(e.target.value)} />
                <button className="outlined small" onClick={() => { const p = parseLatLng(coord); if (p) { set({ pos: p, verified: true }); setCoord(''); } else alert('Could not read those coordinates.'); }}>Move</button>
              </div>
            </label>
            <label className="check">
              <input type="checkbox" checked={!!f.verified} onChange={(e) => set({ verified: e.target.checked })} /> Position checked
            </label>
            <button className="danger small fs-remove" onClick={() => { if (confirm(isTrip ? `Remove ${f.name} from this trip's map?` : `Remove ${f.name} from the ${riverName} map for every trip?`)) { recordUndo(`Remove ${f.name}`, [[own, feature.kind, f.id]]); own.remove(feature.kind, f.id); onClose(); } }}>Remove from map</button>
          </>
        )}
      </div>

      {!isTrip && (
        <section className="fs-sec fs-note">
          <h3 className="fs-h">Note for this trip</h3>
          <p className="fs-help">Only people on this trip see it.</p>
          <Editable value={note?.text || ''} multiline placeholder="Add a note" onSave={(text) => tripStore.put('mapnote', f.id, { text, by: nameOf(me) || 'Guest', updated: new Date().toISOString() })} />
        </section>
      )}
      {isTrip && canRiver && (
        <button className="tonal small promote" onClick={() => {
          if (!confirm(`Add ${f.name} to the ${riverName} map, so every trip sees it?`)) return;
          const { id: _id, _rec, ...data } = f as any;
          recordUndo(`Move ${f.name} to the river map`, [[riverStore, feature.kind, f.id], [tripStore, feature.kind, f.id]]);
          riverStore.put(feature.kind, f.id, { ...data, ...(feature.kind === 'rapid' ? { order: riverStore.list('rapid').length + 1 } : {}) });
          tripStore.remove(feature.kind, f.id);
          onClose();
        }}>Add to the {riverName} map</button>
      )}
      <PinPhotos kind={feature.kind} pinId={f.id} riverName={riverName} />

      {comments.length > 0 && (
        <>
          <h3 className="fs-h">Notes from earlier trips</h3>
          <ul className="comments-old">
            {comments.map((c) => (
              <li key={c.id}><strong>{c.by}</strong> <span className="muted">{new Date(c.created).toLocaleDateString()}</span><div>{c.text}</div></li>
            ))}
          </ul>
        </>
      )}
      <Comments thread={'map:' + f.id} label={f.name} />
    </section>
  );
}

/**
 * Icon picker (v0.96): the pin's current icon with a "Change" button; the grid of choices opens only
 * when asked for. "Default" goes back to the usual icon (or the rapid's number).
 */
function IconPicker({ kind, f, onPick, onColor }: { kind: Feature['kind']; f: any; onPick: (icon: string) => void; onColor: (color: string) => void }) {
  const [open, setOpen] = useState(false);
  const color = colorOf(kind, f);
  const cur = iconOf(kind, f);
  const swatch = (icon: string | undefined, label: string) => (
    <span className="ip-sw" style={{ background: color }} aria-hidden="true">
      {icon ? <svg viewBox="0 0 24 24" width="18" height="18" dangerouslySetInnerHTML={{ __html: ICONS[icon] }} /> : <b style={{ color: darkText(color) ? '#0F1253' : '#fff' }}>{label}</b>}
    </span>
  );
  return (
    <div className="iconpick">
      <span className="field-label">Icon and colour</span>
      <button type="button" className="ip-cur" onClick={() => setOpen(!open)} aria-expanded={open}>
        {swatch(cur, '#')}<span>{open ? 'Done' : 'Change'}</span>
      </button>
      {open && (
        <div className="ip-colors" role="radiogroup" aria-label="Colour">
          <span className="field-label">Colour</span>
          <div className="ip-colrow">
            <button type="button" role="radio" aria-checked={!f.color} className={'ip-col def' + (!f.color ? ' on' : '')} style={{ background: colorOf(kind, { ...f, color: '' }) }} title="Default" aria-label="Default colour" onClick={() => onColor('')}><span>Default</span></button>
            {PIN_COLORS.map(([c, l]) => <button key={c} type="button" role="radio" aria-checked={f.color === c} className={'ip-col' + (f.color === c ? ' on' : '')} style={{ background: c }} title={l} aria-label={l} onClick={() => onColor(c)} />)}
          </div>
        </div>
      )}
      {open && (
        <div className="ip-grid" role="radiogroup" aria-label="Choose an icon">
          <button type="button" role="radio" aria-checked={!f.icon} className={'ip-opt' + (!f.icon ? ' on' : '')} onClick={() => { onPick(''); setOpen(false); }} title="Default">
            {swatch(iconOf(kind, { ...f, icon: '' }), '#')}<small>Default</small>
          </button>
          {ICON_CHOICES.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={f.icon === id} className={'ip-opt' + (f.icon === id ? ' on' : '')} onClick={() => { onPick(id); setOpen(false); }} title={label}>
              {swatch(id, '')}<small>{label}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LinkAdder({ onAdd }: { onAdd: (l: { label: string; url: string }) => void }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  return (
    <div className="row wrap">
      <input placeholder="Link name" aria-label="Link name" value={label} onChange={(e) => setLabel(e.target.value)} />
      <input placeholder="Web address" aria-label="Web address" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button disabled={!/^https?:\/\//.test(url)} onClick={() => { onAdd({ label: label || url, url }); setLabel(''); setUrl(''); }}>Add link</button>
    </div>
  );
}

/**
 * Photos on any map pin (v0.99): rapids, campsites and points, river or trip marks. On a phone,
 * "Take a photo" opens the camera straight away; "Add from photos" picks from the library.
 * Campsites keep their categories (campsite, fire pit, landing...); other pins have one list.
 */
/** Measurements: two decimals under 10 (km or mi), in the paddler's own units. */
const mfmt = (km: number) => fmtDist(km, km < 10 ? 2 : 1);

/**
 * The measuring panel on the map (v0.189). Straight-line distance through every point tapped, worked
 * out on the WGS84 ellipsoid (accurate to well under a metre), and, when every point sits on the
 * route line, the distance along the river between them too.
 */
function MeasurePanel({ pts, line, onUndo, onClear, onDone }: { pts: LatLng[]; line: LatLng[]; onUndo: () => void; onClear: () => void; onDone: () => void }) {
  const segs = pts.slice(1).map((p, i) => geodesicKm(pts[i], p));
  const total = segs.reduce((a, b) => a + b, 0);
  const onRoute = line.length > 1 && pts.length > 1 && pts.every((p) => locate(line, p).offKm <= 0.3);
  const along = onRoute ? pts.slice(1).reduce((a, p, i) => a + Math.abs(locate(line, p).km - locate(line, pts[i]).km), 0) : 0;
  return (
    <div className="mz-panel" role="status" aria-live="polite">
      <div className="mz-head"><span className="mz-title">📏 Measure</span><button type="button" className="mz-x" aria-label="Stop measuring" onClick={onDone}>×</button></div>
      {pts.length < 2
        ? <p className="mz-help">{pts.length ? 'Now tap the next point.' : 'Tap the map (or a pin) to start. Keep tapping to measure a path.'}</p>
        : <>
          <div className="mz-total">{mfmt(total)}</div>
          <div className="mz-sub">Straight line{segs.length > 1 ? `, ${segs.length} legs` : ''}</div>
          {onRoute && <div className="mz-along"><strong>{mfmt(along)}</strong> along the route</div>}
          {segs.length > 1 && <ol className="mz-legs">{segs.map((d, i) => <li key={i}>{mfmt(d)}</li>)}</ol>}
        </>}
      {pts.length > 0 && (
        <div className="mz-acts">
          <button type="button" onClick={onUndo}>Undo point</button>
          <button type="button" onClick={onClear}>Clear</button>
        </div>
      )}
      <p className="mz-help small">Drag a point to adjust it. Tap the last point to remove it.</p>
    </div>
  );
}

/**
 * Undo for map editing (v0.185). Every change made while editing (adding, moving, renaming, editing
 * fields, icon and colour, removing or hiding a pin, moving it to the river map) first saves how the
 * pins looked, and Undo puts them back, newest first. Kept for this visit to the page.
 */
type UndoOp = { st: { get: (k: string, id: string) => unknown; put: (k: string, id: string, d: any) => void; remove: (k: string, id: string) => void }; kind: string; id: string; before: unknown };
const undoStack: { label: string; ops: UndoOp[] }[] = [];
const undoListeners = new Set<() => void>();
function recordUndo(label: string, targets: [UndoOp['st'], string, string][]) {
  const ops = targets.map(([st, kind, id]) => {
    const cur = st.get(kind, id) as Record<string, unknown> | undefined;
    const before = cur ? JSON.parse(JSON.stringify(cur)) : undefined;
    if (before) { delete before.id; delete before._rec; }
    return { st, kind, id, before };
  });
  // Typing in one field saves several times in a row: keep only the first "before" for it.
  const last = undoStack[undoStack.length - 1];
  if (last && last.label === label && label.startsWith('Edit ') && last.ops.length === 1 && ops.length === 1 && last.ops[0].id === ops[0].id) return;
  undoStack.push({ label, ops });
  if (undoStack.length > 50) undoStack.shift();
  undoListeners.forEach((f) => f());
}
function undoLast() {
  const e = undoStack.pop();
  if (!e) return;
  [...e.ops].reverse().forEach((o) => { if (o.before === undefined) o.st.remove(o.kind, o.id); else o.st.put(o.kind, o.id, o.before); });
  undoListeners.forEach((f) => f());
}
function useUndo() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((x) => x + 1); undoListeners.add(f); return () => { undoListeners.delete(f); }; }, []);
  return undoStack[undoStack.length - 1];
}

const PHONE = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
/** A pin photo with where it is kept (v0.175): the river map (every trip) or just this trip. */
export type PinPhoto = Photo & { id: string; where: 'river' | 'trip' };
/** Every photo on a pin: the river map's and this trip's own. */
function usePinPhotoList(pinId: string): PinPhoto[] {
  const { riverStore, store } = useTripCtx();
  const mine = (list: (Photo & { id: string })[], where: PinPhoto['where']) => list.filter((p) => p.campsiteId === pinId).map((p) => ({ ...p, where }));
  return [...mine(riverStore.list<Photo & { id: string }>('photo'), 'river'), ...mine(store.list<Photo & { id: string }>('photo'), 'trip')]
    .sort((a, b) => (a.created || '').localeCompare(b.created || ''));
}
function usePinUpload(kind: Feature['kind'], pinId: string) {
  const { riverStore, store: tripStore, nameOf, me, meta, tripId } = useTripCtx();
  const canRiver = useCanEditRiver();
  const [busy, setBusy] = useState(false);
  // v0.175: trip leaders and SRO members choose where a photo goes; everyone else's stay with this trip.
  const upload = async (picked: FileList | File[] | null, cat: string, where: PinPhoto['where'] = 'river') => {
    const files = await cropImages(picked);
    if (!files?.length) return;
    const toRiver = canRiver && where === 'river';
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const folder = `${kind === 'campsite' ? 'campsites' : kind === 'rapid' ? 'rapids' : 'points'}/${pinId}/${cat}`;
        const url = await uploadPhoto(toRiver ? 'river-' + riverStore.tripId.replace('river:', '') : tripId, file, folder);
        (toRiver ? riverStore : tripStore).add('photo', { campsiteId: pinId, category: cat, url, by: nameOf(me) || 'Guest', trip: meta.name, tripId, created: new Date().toISOString() });
      }
    } catch (e: any) {
      alert('Upload failed: ' + e.message);
    }
    setBusy(false);
  };
  return { busy, upload, canRiver };
}

/**
 * The large view of a pin photo (v0.175): over everything, also from the map pop-up and in full screen.
 * Arrows (or the arrow keys) step through the pin's photos; Escape or a tap outside closes it. The person
 * who added a photo, and trip leaders and SRO members, can delete it.
 */
function PhotoViewer({ photos, start, onClose }: { photos: PinPhoto[]; start: number; onClose: () => void }) {
  const { riverStore, store, me, nameOf } = useTripCtx();
  const canRiver = useCanEditRiver();
  const [i, setI] = useState(start);
  const n = photos.length;
  const p = photos[Math.min(i, n - 1)];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      else if (e.key === 'ArrowRight') setI((x) => (x + 1) % n);
      else if (e.key === 'ArrowLeft') setI((x) => (x - 1 + n) % n);
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [n, onClose]);
  useEffect(() => { if (!p) onClose(); }, [p, onClose]);
  if (!p) return null;
  const cat = PHOTO_CATS.find((c) => c.id === p.category)?.label;
  const canDel = canRiver || (!!p.by && p.by === nameOf(me));
  const del = () => {
    if (!confirm(p.where === 'river' ? 'Delete this photo from the river map? Every trip loses it.' : 'Delete this photo?')) return;
    (p.where === 'river' ? riverStore : store).remove('photo', p.id);
    if (n <= 1) onClose(); else setI((x) => Math.min(x, n - 2));
  };
  return createPortal(
    <div className="pv" role="dialog" aria-modal="true" aria-label="Photo" onClick={onClose}>
      <figure className="pv-fig" onClick={(e) => e.stopPropagation()}>
        <img src={imgUrl(p.url)} alt={p.caption || cat || 'Photo'} />
        <figcaption>
          <span>{[cat && cat !== 'Photos' ? cat : '', p.by, p.created ? new Date(p.created).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : '', p.where === 'trip' ? 'this trip only' : ''].filter(Boolean).join(' · ')}</span>
          {n > 1 && <span className="pv-n">{i + 1} of {n}</span>}
          {canDel && <button type="button" className="pv-del" onClick={del}>Delete</button>}
        </figcaption>
      </figure>
      <button type="button" className="pv-x" aria-label="Close" onClick={onClose}>×</button>
      {n > 1 && <>
        <button type="button" className="pv-nav prev" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); setI((i - 1 + n) % n); }}>‹</button>
        <button type="button" className="pv-nav next" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); setI((i + 1) % n); }}>›</button>
      </>}
    </div>,
    document.fullscreenElement || document.body,
  );
}

/** A camera button for the map pop-up (v0.99): one tap to photograph where you're standing. */
function PopupCamera({ kind, pinId }: { kind: Feature['kind']; pinId: string }) {
  const { busy, upload } = usePinUpload(kind, pinId);
  const cat = kind === 'campsite' ? 'campsite' : 'photo';
  return (
    <>
      <label className="text-btn small fp-cam" title="Add a photo">
        {busy ? 'Uploading…' : '📷 Photo'}
        <input type="file" accept="image/*" {...(PHONE ? { capture: 'environment' as const } : { multiple: true })} hidden disabled={busy}
          onChange={(e) => { upload(e.target.files, cat, 'river'); e.target.value = ''; }} />
      </label>
      {/* v0.180.2: Google Drive from the pop-up too. */}
      <DriveButton multiple className="text-btn small fp-cam" label="Drive" disabled={busy} onFiles={(f) => upload(f, cat, 'river')} />
    </>
  );
}

function PinPhotos({ kind, pinId, riverName: river }: { kind: Feature['kind']; pinId: string; riverName: string }) {
  const cats = kind === 'campsite' ? PHOTO_CATS : [{ id: 'photo', label: 'Photos' }];
  const [cat, setCat] = useState(cats[0].id);
  const { busy, upload: up, canRiver } = usePinUpload(kind, pinId);
  const [where, setWhere] = useState<PinPhoto['where']>('river');
  const upload = (files: FileList | File[] | null) => up(files, cat, where);
  const photos = usePinPhotoList(pinId);
  const [view, setView] = useState<number | null>(null);
  // Grouped by what they show (campsites), in one list for other pins; the viewer steps through them in this order.
  const groups = cats.map((c) => ({ c, ps: photos.filter((p) => (cats.length > 1 ? p.category === c.id : true)) })).filter((g) => g.ps.length);
  const order = groups.flatMap((g) => g.ps);
  return (
    <section className="fs-sec pinphotos">
      <h3 className="fs-h">Photos{photos.length ? <span className="fs-n">{photos.length}</span> : null}</h3>
      {groups.map(({ c, ps }) => (
        <div key={c.id} className="photocat">
          {cats.length > 1 && <h4 className="fs-sub">{c.label} <span className="fs-n">{ps.length}</span></h4>}
          <div className="fs-thumbs">
            {ps.map((p) => (
              <button type="button" key={p.id} className="fs-thumb" onClick={() => setView(order.indexOf(p))} aria-label={`Open the photo by ${p.by}`}>
                <img src={imgUrl(p.url)} alt="" loading="lazy" />
                <span className="fs-by">{p.by}{p.where === 'trip' ? ' · this trip' : ''}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="fs-add">
        {cats.length > 1 && (
          <label className="fs-field"><span>Shows</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </label>
        )}
        {canRiver && (
          <label className="fs-field"><span>Save to</span>
            <select value={where} onChange={(e) => setWhere(e.target.value as PinPhoto['where'])}>
              <option value="river">The {river} map (every trip)</option>
              <option value="trip">This trip only</option>
            </select>
          </label>
        )}
        <div className="fs-addbtns">
          {PHONE && (
            <label className="button filled small">
              {busy ? 'Uploading…' : '📷 Take a photo'}
              <input type="file" accept="image/*" capture="environment" hidden disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
            </label>
          )}
          <label className={'button small ' + (PHONE ? 'outlined' : 'filled')}>
            {busy && !PHONE ? 'Uploading…' : PHONE ? 'Add from photos' : '📷 Add photos'}
            <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
          </label>
          <DriveButton multiple onFiles={upload} disabled={busy} />
        </div>
      </div>
      {view != null && <PhotoViewer photos={order} start={view} onClose={() => setView(null)} />}
    </section>
  );
}

/** An uploaded map: a picture, or (v0.82) a PDF such as a guidebook map or a printed route sheet. */
type MapImage = { id: string; url: string; title?: string; type?: string; by: string; byName?: string; created: string };
const isPdf = (m: MapImage) => m.type === 'application/pdf';
/** Drive's download link saves the file; its viewer link opens it to read, which suits a map. */
const pdfHref = (u: string) => { const m = u.match(/^https:\/\/drive\.google\.com\/uc\?(?:.*&)?id=([\w-]{20,})/); return m ? `https://drive.google.com/file/d/${m[1]}/view` : safeUrl(u); };

function MapImages() {
  const { store, me, nameOf, tripId } = useTripCtx();
  const leader = useIsLeader();
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<MapImage | null>(null);
  const [edit, setEdit] = useState<MapImage | null>(null);
  const [title, setTitle] = useState('');
  const [pdf, setPdf] = useState<MapImage | null>(null);
  // A PDF saved on this device (v0.83) opens inside the app, so it works with no signal.
  const openPdf = (e: { preventDefault(): void }, m: MapImage) => {
    const saved = localCopy(m.url);
    if (saved || m.url.startsWith('data:')) { e.preventDefault(); setPdf(m); return; }
    if (!navigator.onLine) { e.preventDefault(); alert('This PDF isn\'t saved on this device yet. Use "Get ready for offline" in the ⋮ menu next time you have signal.'); }
  };
  const imgs = store.list<MapImage>('mapimage').sort((a, b) => a.created.localeCompare(b.created));
  const upload = async (picked: FileList | File[] | null) => {
    const files = await cropImages(picked);
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const title = file.name.replace(/\.[^.]+$/, '');
        const base = { title, by: me || '', byName: nameOf(me) || 'Guest', created: new Date().toISOString() };
        if (file.type === 'application/pdf') {
          const f = await uploadFile(tripId, file, 'maps');
          store.add('mapimage', { ...base, url: f.url, type: 'application/pdf' });
        } else {
          store.add('mapimage', { ...base, url: await uploadPhoto(tripId, file, 'maps', 2400) });
        }
      }
    } catch (e: any) {
      alert('Upload failed: ' + e.message);
    }
    setBusy(false);
  };
  const canChange = (m: MapImage) => leader || (!!me && m.by === me);
  return (
    <section className="card mapimages">
      <div className="row spread">
        <h2><span className="h-ic" aria-hidden="true">📎</span>Uploaded maps</h2>
        <label className={'button filled small' + (busy ? ' disabled' : '')}>
          {busy ? 'Uploading…' : '+ Upload a map'}
          <input type="file" accept="image/*,application/pdf" multiple hidden disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
        <DriveButton multiple pdf onFiles={upload} disabled={busy} />
      </div>
      {!imgs.length && <p className="muted">Photos, scans or PDFs of your own maps for this trip: guidebook pages you've marked up, hand-drawn route sketches, screenshots.</p>}
      {imgs.length > 0 && (
        <div className="mapimg-grid">
          {imgs.map((m) => (
            <figure key={m.id}>
              {isPdf(m) ? (
                <a className="mapimg-thumb mapimg-pdf" href={pdfHref(m.url)} target="_blank" rel="noopener noreferrer" onClick={(e) => openPdf(e, m)} aria-label={'Open ' + (m.title || 'map') + ' (PDF)'}>
                  <svg viewBox="0 0 40 48" aria-hidden="true"><path d="M4 2h22l10 10v32a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#fff" stroke="#0F1253" strokeWidth="2" /><path d="M26 2v10h10" fill="none" stroke="#0F1253" strokeWidth="2" /><rect x="0" y="26" width="30" height="13" rx="3" fill="#EA2088" /><text x="15" y="35.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" fontFamily="Lexend, sans-serif">PDF</text></svg>
                </a>
              ) : (
                <button className="mapimg-thumb" onClick={() => setView(m)} aria-label={'Open ' + (m.title || 'map')}><img src={imgUrl(m.url)} alt={m.title || 'Map'} loading="lazy" /></button>
              )}
              <figcaption>
                <span><strong>{m.title || 'Map'}</strong><br /><span className="muted small">{m.byName || nameOf(m.by)}</span></span>
                {canChange(m) && <button className="icon-btn edit-pencil" aria-label="Edit" onClick={() => { setEdit(m); setTitle(m.title || ''); }}>✎</button>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <p className="fine-print">Only upload maps you have permission to share, such as your own photos and sketches. Don't upload pages from copyrighted guidebooks or maps unless their owner allows it.</p>
      <Comments thread="mapimages" label="Uploaded maps" />
      {view && (
        <div className="lightbox" onClick={() => setView(null)}>
          <img src={imgUrl(view.url)} alt={view.title || ''} />
        </div>
      )}
      {pdf && <PdfViewer title={pdf.title || 'Map'} onClose={() => setPdf(null)} load={async () => {
        if (!pdf.url.startsWith('data:')) return savedBytes(pdf.url);
        const bin = atob(pdf.url.slice(pdf.url.indexOf(',') + 1));
        return Uint8Array.from(bin, (c) => c.charCodeAt(0));
      }} />}
      {edit && (
        <Dialog open title="Edit uploaded map" onClose={() => setEdit(null)} footer={<>
          <button className="text-btn" onClick={() => { if (confirm('Remove this map for everyone?')) { store.remove('mapimage', edit.id); setEdit(null); } }}>Remove</button>
          <span className="spacer" />
          <button className="filled" onClick={() => { store.patch('mapimage', edit.id, { title: title.trim() }); setEdit(null); }}>Save</button>
        </>}>
          <label className="field"><span className="field-label">Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        </Dialog>
      )}
    </section>
  );
}

export { haversine };
