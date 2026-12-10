import type { LatLng } from '../data/rivers';

const R = 6371; // km
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: LatLng, b: LatLng) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Cumulative km at each vertex of the line. */
export function chainage(line: LatLng[]) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + haversine(line[i - 1], line[i]));
  return out;
}

/**
 * Projects a point onto the river line. Returns the km along the river and the distance
 * (km) from the line, so we can tell "you're 300 m off the river" from "you're on it".
 */
export function locate(line: LatLng[], p: LatLng) {
  if (line.length < 2) return { km: 0, offKm: Infinity, snapped: p };
  const ch = chainage(line);
  // Local equirectangular projection is plenty accurate at river scale.
  const kx = 111.32 * Math.cos(rad(p[0]));
  const ky = 110.57;
  let best = { km: 0, offKm: Infinity, snapped: p as LatLng };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const ax = (a[1] - p[1]) * kx, ay = (a[0] - p[0]) * ky;
    const bx = (b[1] - p[1]) * kx, by = (b[0] - p[0]) * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const cx = ax + t * dx, cy = ay + t * dy;
    const d = Math.hypot(cx, cy);
    if (d < best.offKm) {
      best = { km: ch[i - 1] + t * (ch[i] - ch[i - 1]), offKm: d, snapped: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] };
    }
  }
  return best;
}

export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);

/** Accepts "45.98, -77.99", Google Maps URLs (@lat,lng or ?q=lat,lng) or "45°58'N 77°59'W" style. */
export function parseLatLng(text: string): LatLng | null {
  const t = text.trim();
  const at = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || t.match(/[?&](?:q|ll|query)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (at) return [parseFloat(at[1]), parseFloat(at[2])];
  const plain = t.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (plain) return [parseFloat(plain[1]), parseFloat(plain[2])];
  const dms = [...t.matchAll(/(\d+)°\s*(\d+)?'?\s*(\d+(?:\.\d+)?)?"?\s*([NSEW])/gi)];
  if (dms.length === 2) {
    const v = dms.map((m) => {
      const n = +m[1] + (+m[2] || 0) / 60 + (+m[3] || 0) / 3600;
      return /[SW]/i.test(m[4]) ? -n : n;
    });
    return [v[0], v[1]];
  }
  return null;
}
