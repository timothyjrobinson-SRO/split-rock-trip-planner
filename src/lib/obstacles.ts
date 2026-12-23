/**
 * What lies between two points on a route: km, rapids (Class I and above) and the portages you
 * have to make. Used by the Plan Your Trip stats bar and the Route planner's day lists.
 *
 * Required portages count falls, dams and weirs, rapids rated Class V or above, rapids whose notes
 * say portaging is recommended or mandatory, and portage trails that aren't just an optional
 * carry around a runnable rapid. Rapids without a rating are left out of the rapid count.
 */
import { riverById, type LatLng, type River } from '../data/rivers';
import { destinationById } from '../data/destinations';
import { locate, chainage } from './geo';

export type Obstacle = { id: string; kind: 'rapid' | 'falls' | 'dam' | 'portage'; name: string; km: number; difficulty?: string; cls?: number; lengthM?: number; portage?: string; required: boolean; reason?: string };
export type Stretch = { km: number; rapids: Obstacle[]; portages: Obstacle[]; estimated: boolean; loop?: boolean; unrated: number };

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
/** Class range of a difficulty like "C2", "C2-C3", "Class III", "CIV+". */
export function classRange(d?: string): [number, number] | null {
  if (!d) return null;
  const nums = [...d.toUpperCase().matchAll(/C(?:LASS\s*)?([1-6]|VI|IV|V|I{1,3})/g)].map((m) => (/\d/.test(m[1]) ? +m[1] : ROMAN[m[1]]));
  if (!nums.length) return null;
  return [Math.min(...nums), Math.max(...nums)];
}

const MUST = /portage (is )?(recommended|mandatory|required)|must (be )?portage|(mandatory|required|recommended) portage|do not run|unrunnable|always portage/i;
const WEIR = /\bweir\b/i;

/** The route line that best covers both points, with their km along it. */
function bestLine(river: River, a: LatLng, b: LatLng) {
  let best: { line: LatLng[]; ka: number; kb: number; off: number } | null = null;
  for (const r of river.routes) {
    if (r.line.length < 2) continue;
    const la = locate(r.line, a), lb = locate(r.line, b);
    const off = Math.max(la.offKm, lb.offKm);
    if (!best || off < best.off) best = { line: r.line, ka: la.km, kb: lb.km, off };
  }
  return best;
}

const near = (p: LatLng, q: LatLng, m: number) => Math.abs(p[0] - q[0]) * 111000 < m && Math.abs(p[1] - q[1]) * 111000 * Math.cos((p[0] * Math.PI) / 180) < m;

/** Everything between two places on a river, or null when there's no route line to measure along. */
export function stretchBetween(riverId: string, from: LatLng, to: LatLng): Stretch | null {
  const river = riverById(riverId);
  const bl = bestLine(river, from, to);
  if (!bl || bl.off > 3) return null;
  const lo = Math.min(bl.ka, bl.kb), hi = Math.max(bl.ka, bl.kb);
  const flat = !(river.paddling || ['whitewater']).includes('whitewater');
  const along = (p: LatLng) => { const l = locate(bl.line, p); return l.offKm < 0.6 && l.km >= lo - 0.05 && l.km <= hi + 0.05 ? l.km - lo : null; };

  const rapids: Obstacle[] = [];
  const required: Obstacle[] = [];
  for (const r of river.rapids) {
    const km = along(r.pos);
    if (km == null) continue;
    const cr = classRange(r.difficulty);
    const text = `${r.portage || ''} ${r.description || ''} ${r.hazards || ''} ${r.scout || ''}`;
    const o: Obstacle = { id: r.id, kind: 'rapid', name: r.name, km, difficulty: r.difficulty, cls: cr?.[0], portage: r.portage, required: false };
    // Unrated rapids are counted as estimated: anything marked a rapid is usually Class I or more.
    if (!cr || cr[0] >= 1) rapids.push(o);
    if (/fall|chute \(portage\)/i.test(r.difficulty)) required.push({ ...o, kind: 'falls', required: true, reason: 'Falls' });
    else if (cr && cr[1] >= 5) required.push({ ...o, required: true, reason: `Class ${cr[1] >= 6 ? 'VI' : 'V'}` });
    else if (MUST.test(text)) required.push({ ...o, required: true, reason: 'Portage recommended' });
    else if (WEIR.test(r.name)) required.push({ ...o, kind: 'dam', required: true, reason: 'Weir' });
  }
  for (const p of river.pois) {
    if (p.type !== 'hazard') continue;
    const km = along(p.pos);
    if (km == null) continue;
    const kind = /dam|weir|barrage/i.test(p.name) ? 'dam' : /fall|chute|cascade/i.test(p.name) ? 'falls' : null;
    if (kind) required.push({ id: p.id, kind, name: p.name, km, required: true, reason: kind === 'dam' ? 'Dam or weir' : 'Falls' });
  }
  const dest = destinationById(riverId);
  for (const f of dest?.features || []) {
    if ((f.type !== 'falls' && f.type !== 'dam') || !f.pos) continue;
    const km = along(f.pos as LatLng);
    if (km != null) required.push({ id: f.id, kind: f.type, name: f.name, km, required: true, reason: f.type === 'dam' ? 'Dam or weir' : 'Falls' });
  }
  // Portage trails from the destination data. On flat water every carry counts; on whitewater a
  // trail around a counted obstacle is that obstacle's portage, and one beside a runnable rapid is optional.
  for (const f of dest?.features || []) {
    if (f.type !== 'portage') continue;
    const pts = (f.line?.length ? f.line : f.pos ? [f.pos] : []) as LatLng[];
    if (!pts.length) continue;
    const kms = pts.map(along).filter((x): x is number => x != null);
    if (!kms.length) continue;
    const km = Math.min(...kms);
    const lengthM = f.lengthM ?? (f.line && f.line.length > 1 ? Math.round(chainage(f.line as LatLng[]).slice(-1)[0] * 1000) : undefined);
    const owner = required.find((o) => Math.abs(o.km - km) < 0.4);
    if (owner) { if (lengthM && !owner.lengthM) owner.lengthM = lengthM; continue; }
    const besideRapid = river.rapids.some((r) => pts.some((q) => near(q, r.pos, 400)));
    if (flat || !besideRapid) required.push({ id: f.id, kind: 'portage', name: f.name, km, lengthM, required: true, reason: 'Portage' });
    else {
      const rp = rapids.find((x) => Math.abs(x.km - km) < 0.6);
      if (rp && lengthM && !rp.lengthM) rp.lengthM = lengthM;
    }
  }
  // Rapids with a portage length in their notes ("About 345 m").
  for (const o of [...rapids, ...required]) if (!o.lengthM && o.portage) { const m = o.portage.match(/([\d,]+)\s*m\b/); if (m) o.lengthM = +m[1].replace(',', ''); }
  const byKm = (x: Obstacle, y: Obstacle) => x.km - y.km;
  // One required portage per spot (a falls and its trail are one carry).
  const portages = required.sort(byKm).filter((o, i, arr) => !arr.slice(0, i).some((p) => Math.abs(p.km - o.km) < 0.15));
  return { km: hi - lo, rapids: rapids.sort(byKm), portages, estimated: true, unrated: rapids.filter((r) => r.cls == null).length };
}

/** Same, by put-in and take-out ids from Plan Your Trip. */
export function routeStats(riverId: string, putInId: string, takeOutId: string): Stretch | null {
  const river = riverById(riverId);
  const pi = river.accessOptions.putIns.find((x) => x.id === putInId), to = river.accessOptions.takeOuts.find((x) => x.id === takeOutId);
  if (!pi || !to) return null;
  if (pi.id === to.id) {
    // A loop: use the route that starts and ends here.
    const r = river.routes.find((x) => x.putIn === pi.name && x.takeOut === to.name);
    return r && r.paddleKm ? { km: r.paddleKm, rapids: [], portages: [], estimated: true, loop: true, unrated: 0 } : null;
  }
  return stretchBetween(riverId, [pi.place.lat, pi.place.lng], [to.place.lat, to.place.lng]);
}
