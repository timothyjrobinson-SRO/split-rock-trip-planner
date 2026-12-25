import type { LatLng } from '../data/rivers';
import { tilesAlong, warm } from './offlineTiles';

/**
 * Saves the topo map (v0.94) along the route for use with no signal: the map's vector pieces
 * (OpenFreeMap), the elevation pieces behind the hill shading and contours (AWS Terrain Tiles)
 * and the lettering. The service worker keeps them (vite.config.ts, "topo-tiles").
 */
const OFM = 'https://tiles.openfreemap.org/planet';
const DEM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
const FONTS = ['Noto Sans Regular', 'Noto Sans Italic', 'Noto Sans Bold'];
const RANGES = ['0-255', '256-511', '8192-8447'];

export async function saveTopoForOffline(line: LatLng[], progress: (done: number, all: number) => void) {
  if (!line.length) throw new Error('This route has no map line yet.');
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
    throw new Error('Offline maps need the installed app (open it from your home screen, or reload once).');
  }
  // The current map build's tile address comes from this small file.
  const tj = await (await fetch(OFM, { mode: 'cors' })).json();
  const tpl: string = tj.tiles?.[0];
  if (!tpl) throw new Error('The map service did not answer.');
  const maxZ = Math.min(14, tj.maxzoom || 14);
  const fill = (t: string, [z, x, y]: [number, number, number]) => t.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  const vector = tilesAlong(line, 6, maxZ).map((c) => fill(tpl, c));
  const dem = tilesAlong(line, 6, 12).map((c) => fill(DEM, c));
  const glyphs = FONTS.flatMap((f) => RANGES.map((r) => `https://tiles.openfreemap.org/fonts/${encodeURIComponent(f)}/${r}.pbf`));
  const all = [...glyphs, ...vector, ...dem];
  if (all.length > 9000) throw new Error(`That would be ${all.length} map pieces; too many. Try a shorter route.`);
  return warm(all, 'cors', progress);
}
