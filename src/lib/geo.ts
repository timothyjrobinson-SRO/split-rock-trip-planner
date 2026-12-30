import { fmtDist } from './units';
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

/** A distance in the paddler's own units (v0.192: lib/units.ts). */
export const fmtKm = (km: number) => fmtDist(km);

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

/**
 * Distance between two points on the WGS84 ellipsoid, in kilometres (v0.189): Vincenty's inverse
 * formula, good to well under a metre. Falls back to the great-circle (haversine) distance on the
 * rare nearly-opposite points where Vincenty doesn't settle.
 */
export function geodesicKm(p1: LatLng, p2: LatLng): number {
  const a = 6378137, f = 1 / 298.257223563, b = (1 - f) * a;
  const rad = Math.PI / 180;
  const L = (p2[1] - p1[1]) * rad;
  const U1 = Math.atan((1 - f) * Math.tan(p1[0] * rad)), U2 = Math.atan((1 - f) * Math.tan(p2[0] * rad));
  const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1), sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);
  let lambda = L, prev, iter = 0;
  let sinSigma = 0, cosSigma = 0, sigma = 0, cosSqAlpha = 0, cos2SigmaM = 0;
  do {
    const sinL = Math.sin(lambda), cosL = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinL) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosL) ** 2);
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinL) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    prev = lambda;
    lambda = L + (1 - C) * f * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
  } while (Math.abs(lambda - prev) > 1e-12 && ++iter < 200);
  if (iter >= 200) {
    const dLat = (p2[0] - p1[0]) * rad, dLng = (p2[1] - p1[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(p1[0] * rad) * Math.cos(p2[0] * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
  }
  const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const dSigma = B * sinSigma * (cos2SigmaM + (B / 4) * (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) - (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
  return (b * A * (sigma - dSigma)) / 1000;
}
