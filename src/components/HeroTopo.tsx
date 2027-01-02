/**
 * Topo map behind a trip's home header (v0.157, trial on the Missinaibi trip). The trip's own river,
 * from put-in to take-out, drawn with the app's "Paddler's Topo" map and washed into one pale
 * lavender tint with a slight blur, like the map behind the handbook banner on splitrockoutdoors.ca.
 * The route itself is drawn a little darker so it stands out.
 *
 * The map is drawn once, saved as a picture in the browser's Cache Storage, and shown from there on
 * later visits (and offline). Drawing it needs the map service, so offline with nothing saved it just
 * stays empty. To undo the trial: take the trip out of TOPO_HERO_TRIPS (or empty the set).
 */
import { useEffect, useRef, useState } from 'react';
import type { LatLng } from '../data/rivers';

/**
 * Parallax for every picture behind the header (v0.158; sooner and stronger in v0.201): as the page
 * scrolls, the picture drifts at half the speed of the page, starting from the first pixel of
 * scrolling (it used to wait until the header reached the top of the window). Skipped when the
 * device asks for less motion. Sets --topo-shift on the element; the CSS moves the picture by it.
 */
export function useParallax(ref: React.RefObject<HTMLElement | null>, dep?: unknown) {
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let rest: number | null = null; // where the header sits with the page scrolled to the top
    const move = () => {
      raf = 0;
      const top = el.getBoundingClientRect().top;
      if (rest === null || top > rest) rest = top;
      el.style.setProperty('--topo-shift', `${Math.round((rest - top) * 0.5)}px`);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(move); };
    move();
    document.addEventListener('scroll', on, { capture: true, passive: true });
    window.addEventListener('resize', on);
    return () => { document.removeEventListener('scroll', on, { capture: true }); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const TOPO_HERO_TRIPS = new Set(['fe0dd0a70e5f44359647']);
const CACHE = 'srtp-hero-topo';
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

/** The saved map picture for this river line, if it has been drawn on this device (for previews). */
export async function savedTopo(tripId: string, line: LatLng[]): Promise<string | null> {
  const pts = line.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  try {
    if (!('caches' in window)) return null;
    const hit = await (await caches.open(CACHE)).match(`${location.origin}/__hero-topo/${tripId}/v2-${hash(JSON.stringify(pts))}`);
    return hit ? URL.createObjectURL(await hit.blob()) : null;
  } catch { return null; }
}

export function HeroTopo({ tripId, line, lines }: { tripId: string; line: LatLng[]; lines?: boolean }) {
  const pts = line.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  // v0.205.7: `lines` draws the contour-lines-only background map (its own saved picture).
  const key = `${location.origin}/__hero-topo/${tripId}/${lines ? 'lines1' : 'v2'}-${hash(JSON.stringify(pts))}`;
  const [img, setImg] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useParallax(wrap, img);
  useEffect(() => {
    if (pts.length < 2) return;
    let off = false;
    let map: { remove: () => void } | null = null;
    let timer = 0;
    (async () => {
      try {
        if ('caches' in window) {
          const hit = await (await caches.open(CACHE)).match(key);
          if (hit) { const u = URL.createObjectURL(await hit.blob()); if (!off) setImg(u); return; }
        }
      } catch { /* no cache: draw it */ }
      // Only where it shows (wide screens): a hidden, zero-size map would save a blank picture.
      if (off || !navigator.onLine || !box.current || box.current.clientWidth < 300) return;
      const [{ default: maplibregl }, { topoStyle, topoLinesStyle }] = await Promise.all([import('maplibre-gl'), import('../lib/topoMap')]);
      if (off || !box.current) return;
      const lngs = pts.map((p) => p[1]), lats = pts.map((p) => p[0]);
      const m = new maplibregl.Map({
        container: box.current, style: lines ? topoLinesStyle() : topoStyle(), interactive: false, attributionControl: false,
        preserveDrawingBuffer: true, fadeDuration: 0,
      } as any);
      map = m;
      // Fit the whole route, then step back a little more (v0.158) so there's country around it.
      m.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 30, duration: 0 });
      m.setZoom(Math.max(3, m.getZoom() - 0.9));
      m.on('load', () => {
        m.addSource('trip-route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map((p) => [p[1], p[0]]) } } });
        m.addLayer({ id: 'trip-route', type: 'line', source: 'trip-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#2b2f6b', 'line-width': 3, 'line-opacity': 0.55 } });
      });
      // When every tile has arrived, keep a picture of it and let the live map go.
      const keep = () => {
        if (off) return;
        window.clearTimeout(timer);
        const canvas = m.getCanvas();
        canvas.toBlob(async (blob) => {
          if (!blob || off) return;
          try { if ('caches' in window) await (await caches.open(CACHE)).put(key, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch { /* shown, just not saved */ }
          setImg(URL.createObjectURL(blob));
          m.remove(); map = null;
        }, 'image/jpeg', 0.86);
      };
      m.on('load', () => m.once('idle', keep));
      timer = window.setTimeout(() => { /* slow tiles: leave the live map showing, unsaved */ }, 30000);
    })();
    return () => { off = true; window.clearTimeout(timer); map?.remove(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pts.length < 2) return null;
  return (
    <div className="hero-topo" aria-hidden="true" data-key={key} ref={wrap}>
      {img ? <img src={img} alt="" /> : <div ref={box} className="hero-topo-map" />}
    </div>
  );
}
