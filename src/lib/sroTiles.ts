import L from 'leaflet';

/**
 * The SRO map style (v0.93): a plain, label-free street map (CARTO "Positron", from OpenStreetMap)
 * redrawn in the Split Rock colours. Each tile is loaded, then every pixel's lightness is mapped
 * onto a scale of brand shades: water becomes soft navy-blue, land a very light pink-white,
 * roads white, and the darkest lines navy. Place names come from a second, label-only layer,
 * recoloured navy. Recolouring happens here in the app (not with a CSS filter), so it looks the
 * same on every browser, iPads included, and works on tiles saved for offline use.
 */

import { SRO_ATTR, SRO_BASE, SRO_LABELS } from '../data/tileUrls';

type Stop = [number, [number, number, number]];
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Lightness (0–255) → colour, by straight lines between the stops. */
function lut(stops: Stop[]) {
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    let k = 0;
    while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
    const [a, ca] = stops[k], [b, cb] = stops[k + 1];
    const t = Math.min(1, Math.max(0, (v - a) / (b - a || 1)));
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(ca[c] + (cb[c] - ca[c]) * t);
  }
  return out;
}

// Positron's colours, by lightness: outlines and tracks ~0.55–0.75, water ~0.85, parks ~0.91,
// land ~0.98, roads 1.0. Each band gets its own brand shade.
const BASE_LUT = lut([
  [0, hex('#0F1253')],
  [0.62, hex('#3a3f8f')],
  [0.8, hex('#7d84c4')],
  [0.86, hex('#a9b0e0')], // water: soft navy-blue
  [0.9, hex('#e9dbe8')],
  [0.935, hex('#f5e9f1')], // parks and woods: the faintest pink
  [0.975, hex('#fbf8fa')], // land
  [1, hex('#ffffff')], // roads
]);
// Labels: dark text → navy, white halo stays white.
const LABEL_LUT = lut([
  [0, hex('#0F1253')],
  [0.6, hex('#2b3080')],
  [1, hex('#ffffff')],
]);

function recolour(img: ImageBitmap | HTMLImageElement, table: Uint8ClampedArray, size: number) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i] * 54 + p[i + 1] * 183 + p[i + 2] * 19) >> 8;
    const j = l * 3;
    p[i] = table[j]; p[i + 1] = table[j + 1]; p[i + 2] = table[j + 2];
  }
  g.putImageData(d, 0, 0);
  return c;
}

const sub = 'abcd';
const tileUrl = (tpl: string, z: number, x: number, y: number) =>
  tpl.replace('{s}', sub[Math.abs(x + y) % sub.length]).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** A Leaflet layer of recoloured tiles. If a tile can't be recoloured (no CORS), it shows as it is. */
function recolouredLayer(tpl: string, table: Uint8ClampedArray, opts: L.GridLayerOptions) {
  const Layer = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const wrap = document.createElement('div');
      const size = 512;
      const url = tileUrl(tpl, coords.z, coords.x, coords.y);
      fetch(url, { mode: 'cors' })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then((b) => createImageBitmap(b))
        .then((bmp) => {
          const c = recolour(bmp, table, size);
          c.style.width = '100%'; c.style.height = '100%';
          wrap.appendChild(c);
          done(undefined, wrap);
        })
        .catch(() => {
          const img = document.createElement('img');
          img.src = url;
          img.style.width = '100%'; img.style.height = '100%';
          img.onload = () => done(undefined, wrap);
          img.onerror = () => done(new Error('tile'), wrap);
          wrap.appendChild(img);
        });
      return wrap;
    },
  });
  return new (Layer as any)(opts) as L.GridLayer;
}

/** The SRO-styled map: recoloured base plus navy place names, as one switchable layer. */
export function sroLayer(): L.LayerGroup {
  const base = recolouredLayer(SRO_BASE, BASE_LUT, { maxZoom: 19, attribution: SRO_ATTR, className: 'sro-base' });
  const labels = recolouredLayer(SRO_LABELS, LABEL_LUT, { maxZoom: 19, pane: 'sroLabels', className: 'sro-labels' });
  return L.layerGroup([base, labels]);
}
