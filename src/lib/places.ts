/**
 * Places, routing links and nearby stores. Uses free, key-less services so the app works
 * without accounts: OpenStreetMap Nominatim (address lookup) and Overpass (stores near a route).
 * Directions open in Google Maps (or the phone's own navigation app).
 */
import type { LatLng } from '../data/rivers';
import { haversine, parseLatLng } from './geo';

export type Place = { text: string; lat?: number; lng?: number };

export const hasCoords = (p?: Place | null): p is Place & { lat: number; lng: number } => !!p && typeof p.lat === 'number' && typeof p.lng === 'number';
export const ll = (p: Place & { lat: number; lng: number }): LatLng => [p.lat, p.lng];

const geoCache = new Map<string, LatLng | null>();

/** Address, place name, coordinates or a Google Maps link -> coordinates. */
export async function geocode(text: string): Promise<LatLng | null> {
  const t = text.trim();
  if (!t) return null;
  const direct = parseLatLng(t);
  if (direct) return direct;
  if (geoCache.has(t)) return geoCache.get(t)!;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ca,us&q=${encodeURIComponent(t)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Address lookup failed');
  const j = await res.json();
  const out: LatLng | null = j[0] ? [parseFloat(j[0].lat), parseFloat(j[0].lon)] : null;
  geoCache.set(t, out);
  return out;
}

/** Text Google Maps understands best for a stop: coordinates when we have them, else the text. */
const q = (p: Place) => (hasCoords(p) ? `${p.lat.toFixed(6)},${p.lng.toFixed(6)}` : p.text);

/** Google Maps driving directions with stops in order (opens the app on phones). */
export function directionsUrl(stops: Place[]) {
  const s = stops.filter((x) => x && (x.text || hasCoords(x)));
  if (s.length < 2) return s[0] ? placeUrl(s[0]) : '';
  const origin = s[0];
  const dest = s[s.length - 1];
  const mid = s.slice(1, -1).slice(0, 9); // Google allows up to 9 waypoints in a URL
  const params = new URLSearchParams({ api: '1', origin: q(origin), destination: q(dest), travelmode: 'driving' });
  if (mid.length) params.set('waypoints', mid.map(q).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}

export function placeUrl(p: Place) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q(p))}`;
}

/** Rough road distance and time between points (straight line x 1.3 at 80 km/h). Good enough for planning. */
export function driveEstimate(points: LatLng[]) {
  let km = 0;
  for (let i = 1; i < points.length; i++) km += haversine(points[i - 1], points[i]) * 1.3;
  return { km, minutes: (km / 80) * 60 };
}

export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
};

/** Orders pick-ups so the driver doesn't zig-zag: nearest next stop, finishing at the destination. */
export function orderPickups<T extends { pos: LatLng }>(start: LatLng, pickups: T[]): T[] {
  const left = [...pickups];
  const out: T[] = [];
  let cur = start;
  while (left.length) {
    left.sort((a, b) => haversine(cur, a.pos) - haversine(cur, b.pos));
    const next = left.shift()!;
    out.push(next);
    cur = next.pos;
  }
  return out;
}

/** Extra distance a driver adds to collect someone on the way to the destination. */
export const detour = (from: LatLng, via: LatLng, to: LatLng) => haversine(from, via) + haversine(via, to) - haversine(from, to);

// ---------- Gear stops and pie stops (OpenStreetMap) ----------
export type Store = { id: string; name: string; kind: string; pos: LatLng; address?: string; website?: string; phone?: string; hours?: string; near?: string; km?: number };

const GEAR_TAGS = ['shop=outdoor', 'shop=sports', 'shop=boat', 'shop=fishing', 'shop=hunting', 'shop=camping'];
const FOOD_TAGS = ['shop=supermarket', 'shop=greengrocer', 'shop=bakery', 'shop=farm', 'shop=butcher', 'shop=deli', 'shop=convenience', 'amenity=marketplace'];

/**
 * Stores within `radiusKm` of each search point. For gear stops the points are samples along each
 * driver's route; for pie stops they are the meeting place, shuttle point and put-in.
 */
export async function findStores(type: 'gear' | 'food', points: { pos: LatLng; label: string }[], radiusKm: number): Promise<Store[]> {
  if (!points.length) return [];
  const tags = type === 'gear' ? GEAR_TAGS : FOOD_TAGS;
  const around = points.map((p) => `around:${Math.round(radiusKm * 1000)},${p.pos[0].toFixed(5)},${p.pos[1].toFixed(5)}`);
  const parts = around.flatMap((a) => tags.map((t) => {
    const [k, v] = t.split('=');
    return `nwr["${k}"="${v}"]["name"](${a});`;
  }));
  const query = `[out:json][timeout:25];(${parts.join('')});out center tags 200;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!res.ok) throw new Error('Store search is busy, try again in a minute');
  const j = await res.json();
  const seen = new Set<string>();
  const out: Store[] = [];
  for (const e of j.elements || []) {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (lat == null || !e.tags?.name) continue;
    const key = e.tags.name.toLowerCase() + Math.round(lat * 100) + Math.round(lng * 100);
    if (seen.has(key)) continue;
    seen.add(key);
    const pos: LatLng = [lat, lng];
    const nearest = points.map((p) => ({ p, d: haversine(p.pos, pos) })).sort((a, b) => a.d - b.d)[0];
    if (type === 'food' && e.tags.shop === 'convenience' && !/market|general|grocer|food/i.test(e.tags.name)) continue;
    const t = e.tags;
    out.push({
      id: `${e.type}/${e.id}`,
      name: t.name,
      kind: (t.shop || t.amenity || '').replace(/_/g, ' '),
      pos,
      address: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' '),
      website: t.website || t['contact:website'],
      phone: t.phone || t['contact:phone'],
      hours: t.opening_hours,
      near: nearest.p.label,
      km: nearest.d,
    });
  }
  return out.sort((a, b) => (a.km || 0) - (b.km || 0));
}

/** Evenly spaced sample points along a straight-line route, used to look for stores along the drive. */
export function samplesAlong(points: LatLng[], everyKm = 35): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const n = Math.max(1, Math.ceil(haversine(a, b) / everyKm));
    for (let k = 0; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
