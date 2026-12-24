import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CampsiteSeed, LatLng, PoiSeed, RapidSeed } from '../data/rivers';
import { Editable } from '../components/ui';
import { chainage, fmtKm, haversine, locate, parseLatLng } from '../lib/geo';
import { uploadPhoto, uploadFile, uid } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { saveTilesForOffline } from '../lib/offlineTiles';
import { escapeHtml, safeUrl, imgUrl } from '../lib/safe';
import { localCopy, savedBytes } from '../lib/offlineFiles';
import { PdfViewer } from '../components/PdfViewer';
import { Menu, Dialog } from '../components/m3';
import { Comments } from '../components/Comments';
import { useIsLeader } from './Dashboard';

type Rapid = RapidSeed & { id: string };
type Camp = CampsiteSeed & { id: string };
type Poi = PoiSeed & { id: string };
type Feature = { kind: 'rapid'; f: Rapid } | { kind: 'campsite'; f: Camp } | { kind: 'poi'; f: Poi };
export type Photo = { campsiteId: string; category: string; url: string; by: string; caption?: string; created: string; trip?: string; tripId?: string };
export const PHOTO_CATS = [
  { id: 'campsite', label: 'Campsite' },
  { id: 'firepit', label: 'Fire pit' },
  { id: 'thunderbox', label: 'Thunderbox' },
];

export const BASEMAPS = {
  Satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Imagery © Esri, Maxar, Earthstar Geographics', max: 19 },
  Topo: { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attr: '© OpenTopoMap (CC-BY-SA), © OpenStreetMap contributors', max: 17 },
  Streets: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap contributors', max: 19 },
} as const;

function difficultyColor(d: string) {
  const s = d.toUpperCase();
  if (/C4|FALL|PORTAGE/.test(s)) return '#7a1f1f';
  if (/C3/.test(s)) return '#c0392b';
  if (/C2/.test(s)) return '#e67e22';
  if (/C1/.test(s)) return '#f1c40f';
  return '#7fb3d5';
}

const pin = (color: string, label: string, cls = '') =>
  L.divIcon({ className: 'pin ' + cls, html: `<span style="background:${color}">${label}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });

export default function MapPage() {
  const { river, route, riverStore, store, me, nameOf, meta } = useTripCtx();
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const [selected, setSelected] = useState<{ kind: Feature['kind']; id: string } | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [adding, setAdding] = useState<null | 'rapid' | 'campsite' | 'poi' | 'me'>(null);
  const [tracking, setTracking] = useState(false);
  const [follow, setFollow] = useState(true);
  const [pos, setPos] = useState<{ p: LatLng; acc?: number; manual?: boolean; t?: number } | null>(null);
  const [offline, setOffline] = useState<string>('');
  const [base, setBase] = useState<keyof typeof BASEMAPS>('Satellite');

  const rapids = riverStore.list<Rapid>('rapid').sort((a, b) => a.order - b.order);
  const camps = riverStore.list<Camp>('campsite');
  const pois = riverStore.list<Poi>('poi');
  const line = route.line;
  const total = useMemo(() => chainage(line).at(-1) || 0, [line]);
  const kmOf = (p: LatLng) => locate(line, p).km;

  // ---- create map once
  useEffect(() => {
    if (!mapEl.current || map.current) return;
    const m = L.map(mapEl.current, { zoomControl: true, attributionControl: true });
    map.current = m;
    const layers = Object.fromEntries(Object.entries(BASEMAPS).map(([k, v]) => [k, L.tileLayer(v.url, { attribution: v.attr, maxZoom: v.max, subdomains: 'abc' })]));
    layers.Satellite.addTo(m);
    L.control.layers(layers, {}, { position: 'topright' }).addTo(m);
    m.on('baselayerchange', (e: any) => setBase(e.name));
    L.control.scale({ metric: true, imperial: false }).addTo(m);
    if (line.length) {
      L.polyline(line, { color: '#4fc3f7', weight: 5, opacity: 0.85 }).addTo(m);
      m.fitBounds(L.latLngBounds(line).pad(0.05));
    } else m.setView(river.weatherPoint, 10);
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- tap-to-add / tap-to-set-position
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      const p: LatLng = [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)];
      if (adding === 'me') {
        setTracking(false);
        setPos({ p, manual: true });
      } else if (adding === 'rapid') {
        const id = uid();
        riverStore.put('rapid', id, { name: 'New rapid', order: rapids.length + 1, difficulty: 'C1', description: '', pos: p, verified: true });
        setSelected({ kind: 'rapid', id });
      } else if (adding === 'campsite') {
        const id = uid();
        riverStore.put('campsite', id, { name: 'New campsite', description: '', pos: p, verified: true });
        setSelected({ kind: 'campsite', id });
      } else if (adding === 'poi') {
        const id = uid();
        riverStore.put('poi', id, { name: 'New point', type: 'parking', description: '', pos: p, verified: true });
        setSelected({ kind: 'poi', id });
      } else return;
      setAdding(null);
    };
    m.on('click', onClick);
    mapEl.current?.classList.toggle('crosshair', !!adding);
    return () => {
      m.off('click', onClick);
    };
  }, [adding, rapids.length, riverStore]);

  // ---- draw features
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    const add = (kind: Feature['kind'], id: string, p: LatLng, icon: L.DivIcon, title: string) => {
      const mk = L.marker(p, { icon, draggable: editMode, title }).addTo(g);
      mk.bindTooltip(escapeHtml(title), { direction: 'top', offset: [0, -12] });
      mk.on('click', () => setSelected({ kind, id }));
      mk.on('dragend', () => {
        const ll = mk.getLatLng();
        riverStore.patch(kind, id, { pos: [+ll.lat.toFixed(6), +ll.lng.toFixed(6)], verified: true });
      });
    };
    rapids.forEach((r, i) => add('rapid', r.id, r.pos, pin(difficultyColor(r.difficulty), String(i + 1), r.verified ? '' : 'unverified'), `${r.name} (${r.difficulty})`));
    camps.forEach((c) => add('campsite', c.id, c.pos, pin('#2e7d32', '⛺', c.verified ? '' : 'unverified'), c.name));
    pois.forEach((p) => add('poi', p.id, p.pos, pin(p.type === 'access' ? '#1f4e5f' : p.type === 'hazard' ? '#000' : '#6d4c41', p.type === 'access' ? 'P' : p.type === 'viewpoint' ? '★' : p.type === 'hazard' ? '!' : '•', p.verified ? '' : 'unverified'), p.name));
  }, [rapids, camps, pois, editMode, riverStore]);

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
  useEffect(() => { const t = setTimeout(() => map.current?.invalidateSize(), 60); return () => clearTimeout(t); }, [sideOpen]);

  // ---- where am I on the river?
  const here = pos ? locate(line, pos.p) : null;
  const ahead = here ? rapids.map((r) => ({ r, km: kmOf(r.pos) - here.km })).filter((x) => x.km > -0.05).sort((a, b) => a.km - b.km) : [];
  const campsAhead = here ? camps.map((c) => ({ c, km: kmOf(c.pos) - here.km })).filter((x) => x.km > 0).sort((a, b) => a.km - b.km) : [];

  const sel: Feature | null = selected
    ? selected.kind === 'rapid'
      ? (() => { const f = rapids.find((x) => x.id === selected.id); return f ? { kind: 'rapid', f } : null; })()
      : selected.kind === 'campsite'
        ? (() => { const f = camps.find((x) => x.id === selected.id); return f ? { kind: 'campsite', f } : null; })()
        : (() => { const f = pois.find((x) => x.id === selected.id); return f ? { kind: 'poi', f } : null; })()
    : null;

  const flyTo = (p: LatLng, kind: Feature['kind'], id: string) => {
    map.current?.setView(p, 15);
    setSelected({ kind, id });
  };

  const saveOffline = async () => {
    setOffline('Starting…');
    try {
      const n = await saveTilesForOffline(line, BASEMAPS[base].url, base === 'Topo' ? 16 : 16, (done, all) => setOffline(`Saving ${base} map: ${done} / ${all} tiles`));
      setOffline(`Saved ${n} ${base} tiles. This map now works without signal (keep the app installed).`);
    } catch (e: any) {
      setOffline('Could not save: ' + e.message);
    }
  };

  return (
    <div className="mapwrap">
      <section className="card sromaps">
      <h2>SRO Maps</h2>
      <div className="maptools">
        <button className={tracking ? 'filled' : 'tonal'} onClick={() => { setTracking(!tracking); setFollow(true); }}>
          {tracking ? '◉ Tracking GPS' : '◎ Track my GPS'}
        </button>
        {tracking && (
          <label className="check small">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow
          </label>
        )}
        {editMode && (
          <>
            <button className={adding === 'rapid' ? 'filled small' : 'outlined small'} onClick={() => setAdding(adding === 'rapid' ? null : 'rapid')}>+ Rapid</button>
            <button className={adding === 'campsite' ? 'filled small' : 'outlined small'} onClick={() => setAdding(adding === 'campsite' ? null : 'campsite')}>+ Campsite</button>
            <button className={adding === 'poi' ? 'filled small' : 'outlined small'} onClick={() => setAdding(adding === 'poi' ? null : 'poi')}>+ Point</button>
            <button className="text-btn small" onClick={() => { setEditMode(false); setAdding(null); }}>Done editing</button>
          </>
        )}
        <span className="spacer" />
        <Menu label="Map tools" items={[
          { icon: '📍', label: adding === 'me' ? 'Stop setting my position' : 'Set my position by tapping the map', onSelect: () => setAdding(adding === 'me' ? null : 'me') },
          { icon: '✎', label: editMode ? 'Stop editing the map' : 'Edit the map (rapids, campsites, points)', onSelect: () => setEditMode(!editMode) },
          { icon: '⬇', label: 'Save the map for offline use', onSelect: saveOffline },
        ]} />
      </div>
      {adding && <div className="hint">{adding === 'me' ? 'Tap the map where you are (or want to plan from).' : `Tap the map to place the new ${adding}.`}</div>}
      {editMode && !adding && <div className="hint">Drag markers to move them. Grey-ringed markers are approximate and still need checking against satellite view or a guidebook.</div>}
      {offline && <div className="hint">{offline}</div>}

      <div className={'map-body' + (here || sel ? ' has-side' : '')}>
      <div ref={mapEl} className="map" />
      {(here || sel) && <div className="map-side">

      {here && (
        <section className="card here">
          <div className="row spread">
            <strong>{pos?.manual ? 'Planning from' : 'You are'} at km {here.km.toFixed(1)} of {total.toFixed(1)}</strong>
            {here.offKm > 0.3 && <span className="tag warn">{fmtKm(here.offKm)} from the river line</span>}
          </div>
          <div className="muted">{fmtKm(Math.max(0, total - here.km))} to the take-out {pos?.acc ? `· GPS ±${Math.round(pos.acc)} m` : ''}</div>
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
        <FeatureSheet key={sel.f.id} feature={sel} edit={editMode} km={kmOf(sel.f.pos)} distFromMe={here ? kmOf(sel.f.pos) - here.km : null} onClose={() => setSelected(null)} />
      )}
      </div>}
      </div>
      </section>

      <MapImages />

      <section className="card">
        <h2>Rapids, downstream order</h2>
        <table className="tbl">
          <thead>
            <tr><th>#</th><th>Rapid</th><th>Class</th><th>km</th><th>Portage</th></tr>
          </thead>
          <tbody>
            {rapids.map((r, i) => (
              <tr key={r.id} onClick={() => flyTo(r.pos, 'rapid', r.id)} className="clickable">
                <td><span className="dot" style={{ background: difficultyColor(r.difficulty) }}>{i + 1}</span></td>
                <td>{r.name}{!r.verified && <span className="tag">approx.</span>}</td>
                <td>{r.difficulty}</td>
                <td>{kmOf(r.pos).toFixed(1)}</td>
                <td className="muted">{r.portage || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <DistancePlanner rapids={rapids} camps={camps} pois={pois} kmOf={kmOf} total={total} />

      <details className="card foldcard">
        <summary><h2>Campsites</h2><span className="chev" aria-hidden="true" /></summary>
        <ul className="info">
          {camps.sort((a, b) => kmOf(a.pos) - kmOf(b.pos)).map((c) => {
            const n = riverStore.list<Photo>('photo').filter((p) => p.campsiteId === c.id).length;
            return (
              <li key={c.id}>
                <button className="linkish" onClick={() => flyTo(c.pos, 'campsite', c.id)}><strong>{c.name}</strong></button>{' '}
                <span className="muted">km {kmOf(c.pos).toFixed(1)}{c.side ? ` · ${c.side}` : ''} {'·'} {n} photo{n === 1 ? '' : 's'}</span>
                <div className="muted">{c.description}</div>
              </li>
            );
          })}
        </ul>
      </details>
      <p className="muted small">
        Map positions marked "approx." were placed by hand and still need checking. Turn on Edit map and drag them into place using the satellite view, or paste coordinates from Google Maps into a rapid's details.
        {me ? '' : ' Pick your name at the top so your edits and photos are credited.'} Trip: {meta.name}. Signed in as {nameOf(me) || 'guest'}.
      </p>
      <span hidden>{store.version}</span>
    </div>
  );
}

function DistancePlanner({ rapids, camps, pois, kmOf, total }: { rapids: Rapid[]; camps: Camp[]; pois: Poi[]; kmOf: (p: LatLng) => number; total: number }) {
  const { route } = useTripCtx();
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
    <details className="card foldcard">
      <summary><h2>Distance planner</h2><span className="chev" aria-hidden="true" /></summary>
      <p className="muted">River distance between any two points. The map's river line is still simplified ({total.toFixed(1)} km vs about {route.paddleKm} km actually paddled), so distances read short until the line is traced properly.</p>
      <div className="row wrap">
        <select value={a} onChange={(e) => setA(e.target.value)}>{opts.map((o) => <option key={o.id} value={o.id}>{o.label} (km {o.km.toFixed(1)})</option>)}</select>
        <span>to</span>
        <select value={b} onChange={(e) => setB(e.target.value)}>{opts.map((o) => <option key={o.id} value={o.id}>{o.label} (km {o.km.toFixed(1)})</option>)}</select>
      </div>
      <p>
        <strong>{d.toFixed(1)} km</strong> {'·'} about {(d / speed).toFixed(1)} hours of paddling at{' '}
        <input className="tiny" type="number" min={1} max={10} step={0.5} value={speed} onChange={(e) => setSpeed(+e.target.value || 4)} /> km/h (not counting scouting and portages)
      </p>
    </details>
  );
}

function FeatureSheet({ feature, edit, km, distFromMe, onClose }: { feature: Feature; edit: boolean; km: number; distFromMe: number | null; onClose: () => void }) {
  const { riverStore } = useTripCtx();
  const f = feature.f as any;
  const set = (p: any) => riverStore.patch(feature.kind, f.id, p);
  const [coord, setCoord] = useState('');
  const comments = riverStore.list<{ targetId: string; text: string; by: string; created: string }>('comment').filter((c) => c.targetId === f.id).sort((a, b) => a.created.localeCompare(b.created));
  const field = (label: string, key: string, multiline = false) =>
    edit ? (
      <label>
        {label}
        <Editable value={f[key] || ''} onSave={(v) => set({ [key]: v })} multiline={multiline} />
      </label>
    ) : f[key] ? (
      <p><strong>{label}:</strong> {f[key]}</p>
    ) : null;

  return (
    <section className="card sheet">
      <div className="row spread">
        <h2>{edit ? <Editable value={f.name} onSave={(name) => set({ name })} /> : f.name}</h2>
        <button className="ghost" onClick={onClose}>{'✕'}</button>
      </div>
      <p className="muted">
        km {km.toFixed(1)}
        {distFromMe != null && ` · ${distFromMe >= 0 ? fmtKm(distFromMe) + ' downstream of you' : fmtKm(-distFromMe) + ' behind you'}`}
        {' · '}
        <a href={`https://www.google.com/maps/search/?api=1&query=${f.pos[0]},${f.pos[1]}`} target="_blank" rel="noreferrer">{f.pos[0].toFixed(5)}, {f.pos[1].toFixed(5)}</a>
        {!f.verified && <span className="tag">approx. position</span>}
      </p>
      <div className="form">
        {feature.kind === 'rapid' && (
          <>
            {field('Difficulty', 'difficulty')}
            {field('Portage', 'portage')}
            {field('Scouting', 'scout')}
            {field('Description', 'description', true)}
            {field('Hazards', 'hazards', true)}
            {edit && (
              <label>
                Order (downstream)
                <input type="number" value={f.order} onChange={(e) => set({ order: +e.target.value })} />
              </label>
            )}
            {f.links?.length > 0 && (
              <div>
                <strong>Maps and guides</strong>
                <ul>{f.links.map((l: any) => <li key={l.url + l.label}><a href={safeUrl(l.url)} target="_blank" rel="noreferrer">{l.label}</a></li>)}</ul>
              </div>
            )}
            {edit && <LinkAdder onAdd={(l) => set({ links: [...(f.links || []), l] })} />}
          </>
        )}
        {feature.kind === 'campsite' && (
          <>
            {field('Side', 'side')}
            {field('Description', 'description', true)}
          </>
        )}
        {feature.kind === 'poi' && (
          <>
            {edit && (
              <label>
                Type
                <select value={f.type} onChange={(e) => set({ type: e.target.value })}>
                  {['access', 'parking', 'outfitter', 'viewpoint', 'hazard'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
            )}
            {field('Description', 'description', true)}
          </>
        )}
        {edit && (
          <>
            <label>
              Paste coordinates or a Google Maps link to move it
              <div className="row">
                <input value={coord} placeholder="45.9842, -77.9930" onChange={(e) => setCoord(e.target.value)} />
                <button onClick={() => { const p = parseLatLng(coord); if (p) { set({ pos: p, verified: true }); setCoord(''); } else alert('Could not read those coordinates.'); }}>Move</button>
              </div>
            </label>
            <label className="check">
              <input type="checkbox" checked={!!f.verified} onChange={(e) => set({ verified: e.target.checked })} /> Position checked
            </label>
            <button className="danger small" onClick={() => { if (confirm(`Remove ${f.name} from the map for everyone?`)) { riverStore.remove(feature.kind, f.id); onClose(); } }}>Remove from map</button>
          </>
        )}
      </div>

      {feature.kind === 'campsite' && <CampPhotos campId={f.id} />}

      {comments.length > 0 && (
        <>
          <h3>Notes from earlier trips</h3>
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

function LinkAdder({ onAdd }: { onAdd: (l: { label: string; url: string }) => void }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  return (
    <div className="row wrap">
      <input placeholder="Link name (e.g. Open guide, video)" value={label} onChange={(e) => setLabel(e.target.value)} />
      <input placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button disabled={!/^https?:\/\//.test(url)} onClick={() => { onAdd({ label: label || url, url }); setLabel(''); setUrl(''); }}>Add link</button>
    </div>
  );
}

function CampPhotos({ campId }: { campId: string }) {
  const { riverStore, nameOf, me, meta, tripId } = useTripCtx();
  const [cat, setCat] = useState(PHOTO_CATS[0].id);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const photos = riverStore.list<Photo>('photo').filter((p) => p.campsiteId === campId);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const url = await uploadPhoto('river-' + riverStore.tripId.replace('river:', ''), file, `campsites/${campId}/${cat}`);
        riverStore.add('photo', { campsiteId: campId, category: cat, url, by: nameOf(me) || 'Guest', trip: meta.name, tripId, created: new Date().toISOString() });
      }
    } catch (e: any) {
      alert('Upload failed: ' + e.message);
    }
    setBusy(false);
  };
  return (
    <div>
      <h3>Photos</h3>
      {PHOTO_CATS.map((c) => {
        const ps = photos.filter((p) => p.category === c.id);
        return (
          <div key={c.id} className="photocat">
            <strong>{c.label}</strong> <span className="muted">({ps.length})</span>
            <div className="thumbs">
              {ps.map((p) => (
                <figure key={p.id} onClick={() => setView(p.url)}>
                  <img src={imgUrl(p.url)} alt={c.label} loading="lazy" />
                  <figcaption>{p.by}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        );
      })}
      <div className="row wrap">
        <select value={cat} onChange={(e) => setCat(e.target.value)}>{PHOTO_CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
        <label className="button">
          {busy ? 'Uploading…' : '📷 Add photo'}
          <input type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      {view && (
        <div className="lightbox" onClick={() => setView(null)}>
          <img src={view} alt="" />
        </div>
      )}
    </div>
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
  const upload = async (files: FileList | null) => {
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
        <h2>Uploaded maps</h2>
        <label className={'button filled small' + (busy ? ' disabled' : '')}>
          {busy ? 'Uploading…' : '+ Upload a map'}
          <input type="file" accept="image/*,application/pdf" multiple hidden disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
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
