import type { LatLng } from '../data/rivers';
import { locate } from './geo';

const lon2x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const x2lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const y2lat = (y: number, z: number) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

/** The map tiles (z, x, y) in a corridor along the river: everything nearby when zoomed out, a narrow band close in. */
export function tilesAlong(line: LatLng[], minZoom: number, maxZoom: number): [number, number, number][] {
  const lats = line.map((p) => p[0]);
  const lngs = line.map((p) => p[1]);
  const pad = 0.02;
  const box = { n: Math.max(...lats) + pad, s: Math.min(...lats) - pad, e: Math.max(...lngs) + pad, w: Math.min(...lngs) - pad };
  const out: [number, number, number][] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const corridorKm = z <= 12 ? Infinity : z <= 14 ? 3 : 1.2;
    for (let x = lon2x(box.w, z); x <= lon2x(box.e, z); x++)
      for (let y = lat2y(box.n, z); y <= lat2y(box.s, z); y++) {
        if (corridorKm !== Infinity && locate(line, [y2lat(y + 0.5, z), x2lon(x + 0.5, z)]).offKm > corridorKm) continue;
        out.push([z, x, y]);
      }
  }
  return out;
}

/** Fetches a list of addresses a few at a time, so the service worker keeps a copy of each. */
export async function warm(urls: string[], mode: RequestMode, progress: (done: number, all: number) => void) {
  let done = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift()!;
      try { await fetch(u, { mode }); } catch { /* skip */ }
      progress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return urls.length;
}

/**
 * Pre-downloads map tiles in a corridor along the river so the map works with no signal.
 * Tiles land in the service worker's "map-tiles" cache (see vite.config.ts).
 * Kept deliberately small (corridor only, max zoom 16) to respect tile providers' usage rules.
 */
export async function saveTilesForOffline(line: LatLng[], template: string, maxZoom: number, progress: (done: number, all: number) => void) {
  if (!line.length) throw new Error('This route has no map line yet.');
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
    throw new Error('Offline maps need the installed app (open it from your home screen, or reload once).');
  }
  const lats = line.map((p) => p[0]);
  const lngs = line.map((p) => p[1]);
  const pad = 0.02;
  const box = { n: Math.max(...lats) + pad, s: Math.min(...lats) - pad, e: Math.max(...lngs) + pad, w: Math.min(...lngs) - pad };
  const urls: string[] = [];
  for (let z = 9; z <= maxZoom; z++) {
    const corridorKm = z <= 12 ? Infinity : z <= 14 ? 3 : 1.2;
    for (let x = lon2x(box.w, z); x <= lon2x(box.e, z); x++)
      for (let y = lat2y(box.n, z); y <= lat2y(box.s, z); y++) {
        if (corridorKm !== Infinity) {
          const c: LatLng = [y2lat(y + 0.5, z), x2lon(x + 0.5, z)];
          if (locate(line, c).offKm > corridorKm) continue;
        }
        // The same server letter the map itself asks for, so the saved copy is the one it looks up.
        const subs = /cartocdn/.test(template) ? 'abcd' : 'abc';
        const s = subs[(x + y) % subs.length];
        urls.push(template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)).replace('{s}', s));
      }
  }
  if (urls.length > 6000) throw new Error(`That would be ${urls.length} tiles; too many. Try a shorter route.`);
  let done = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const u = queue.shift()!;
      try {
        // SRO-style tiles are recoloured in the app, which needs a readable (CORS) copy.
        await fetch(u, { mode: /cartocdn/.test(u) ? 'cors' : 'no-cors' });
      } catch {
        /* skip */
      }
      progress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return urls.length;
}
