/**
 * Destinations: curated JSON in this folder, plus destinations people add on their device.
 *
 * - DESTINATIONS: every curated destination, sorted by name.
 * - destinationById(id), destinationsFor('flatwater' | 'whitewater')
 * - toRiver(dest): converts a destination into the River shape used across the app (../rivers.ts),
 *   so Plan a Trip, the itinerary, Conditions and the map can use it without changes.
 * - User destinations: saveUserDestination() keeps them on this device until shared hosting
 *   (Supabase) is set up; see DATA-PLAN.md.
 */
import type { River, RapidSeed, CampsiteSeed, PoiSeed, AccessOption, InfoItem as RiverInfo } from '../rivers';
import type { Destination, AccessPoint, DestinationRoute, Feature, InfoItem } from './types';

export type { Destination } from './types';

const files = import.meta.glob<Destination>('./*.json', { eager: true, import: 'default' });

export const DESTINATIONS: Destination[] = Object.values(files)
  .filter((d) => d && d.schemaVersion === 1)
  .sort((a, b) => a.name.localeCompare(b.name));

const USER_KEY = 'sr.destinations.user';

export function userDestinations(): Destination[] {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveUserDestination(d: Destination) {
  const list = userDestinations().filter((x) => x.id !== d.id);
  list.push({ ...d, provenance: { ...d.provenance, status: d.provenance?.status || 'private' } });
  localStorage.setItem(USER_KEY, JSON.stringify(list));
}

export const allDestinations = (): Destination[] => [...DESTINATIONS, ...userDestinations().filter((u) => !DESTINATIONS.some((d) => d.id === u.id))];

export const destinationById = (id: string) => allDestinations().find((d) => d.id === id);

export const destinationsFor = (p: 'whitewater' | 'flatwater') => allDestinations().filter((d) => d.paddling.includes(p));

// ---------------------------------------------------------------- adapter to River

const nightsText = (r: DestinationRoute) =>
  r.dayTrip && (!r.nights || r.nights.max === 0) ? 'Day trip' : r.nights ? (r.nights.min === r.nights.max ? `${r.nights.min}` : `${r.nights.min} to ${r.nights.max}`) : '';

const shuttleText = (r: DestinationRoute) => {
  const s = r.shuttle;
  if (!s) return r.loop ? 'None (loop)' : '';
  const t = s.minutes ? ` (about ${s.minutes >= 60 ? `${Math.floor(s.minutes / 60)} hr ${s.minutes % 60 ? `${s.minutes % 60} min` : ''}`.trim() : `${s.minutes} min`})` : '';
  return [s.km ? `${s.km} km${t}` : '', s.note || ''].filter(Boolean).join('. ');
};

const info = (x: InfoItem): RiverInfo => ({ name: x.name, detail: x.detail, url: x.url, phone: x.phone });

const option = (a: AccessPoint, typical: boolean): AccessOption | null =>
  a.pos ? { id: a.id, name: a.name, typical, train: a.kind === 'train', note: a.note, parking: a.parking, access: a.access, shuttle: a.shuttle, flatOnly: a.flatOnly, place: { text: a.address || a.name, lat: a.pos[0], lng: a.pos[1] } } : null;

const portageNote = (f: Feature, all: Feature[]) => {
  if (!f.pos) return undefined;
  const near = all.find((p) => p.type === 'portage' && p.line && p.line.some((q) => Math.abs(q[0] - f.pos![0]) < 0.004 && Math.abs(q[1] - f.pos![1]) < 0.006));
  return near ? (near.lengthM ? `${near.lengthM} m portage` : near.name) : undefined;
};

const DEFAULT_EMERGENCY: Record<string, River['emergencyServices']> = {
  ON: [
    { name: 'Emergency (police, fire, ambulance)', phone: '911', detail: 'Cell coverage may be poor. Use a satellite messenger SOS with no signal.' },
    { name: 'Ontario Provincial Police (non-emergency)', phone: '1-888-310-1122', detail: 'Leads ground search and rescue in Ontario. Call to report an overdue party.' },
    { name: 'JRCC Trenton (air search and rescue)', phone: '1-800-267-7270' },
    { name: 'Report a forest fire', phone: '310-FIRE (310-3473)' },
    { name: 'Health811 (nurse advice)', phone: '811' },
  ],
  QC: [
    { name: 'Emergency (police, fire, ambulance)', phone: '911', detail: 'Cell coverage may be poor. Use a satellite messenger SOS with no signal.' },
    { name: 'Sûreté du Québec', phone: '310-4141 (or *4141 from a cell)', detail: 'Provincial police; leads ground search in Quebec.' },
    { name: 'JRCC Trenton (air search and rescue)', phone: '1-800-267-7270' },
    { name: 'SOPFEU (report a forest fire)', phone: '1-800-463-3389' },
    { name: 'Info-Santé (nurse advice)', phone: '811' },
  ],
};

export function toRiver(d: Destination): River {
  const acc = new Map(d.accessPoints.map((a) => [a.id, a]));
  const typicalRoute = d.routes.find((r) => r.typical) || d.routes[0];
  const putIns = d.accessPoints.filter((a) => ['put-in', 'both', 'train'].includes(a.kind));
  const takeOuts = d.accessPoints.filter((a) => ['take-out', 'both'].includes(a.kind));
  const putIn = (typicalRoute?.putIn && acc.get(typicalRoute.putIn)) || putIns[0];
  const takeOut = (typicalRoute?.takeOut && acc.get(typicalRoute.takeOut)) || takeOuts[0] || putIn;
  const gauges = d.gauges || [];
  const live = gauges.find((g) => g.provider === 'wateroffice' && g.stationId);
  const linkGauge = live || gauges[0];
  const place = (a?: AccessPoint) => ({ text: a ? a.address || a.name : d.name, lat: a?.pos?.[0] ?? d.weatherPoint?.[0] ?? 0, lng: a?.pos?.[1] ?? d.weatherPoint?.[1] ?? 0 });
  const R = d.resources || {};
  const parking = d.accessPoints.filter((a) => a.parking).map((a) => ({ name: a.name, detail: a.parking!.rule }));
  const rapids: RapidSeed[] = d.features
    .filter((f) => f.type === 'rapid' && f.pos)
    .map((f, i) => ({ id: f.id, name: f.name, order: i + 1, difficulty: f.difficulty || 'Unrated', portage: portageNote(f, d.features), description: f.description || (f.unnamed ? 'Marked on the Split Rock map without a name.' : ''), pos: f.pos!, verified: f.verified }));
  const campsites: CampsiteSeed[] = d.features
    .filter((f) => f.type === 'campsite' && f.pos)
    .map((f) => ({ id: f.id, name: f.name, description: [f.area, f.description].filter(Boolean).join('. '), pos: f.pos!, verified: f.verified }));
  const poiType = (f: Feature): PoiSeed['type'] => (f.type === 'access' || f.type === 'train' ? 'access' : f.type === 'parking' ? 'parking' : f.type === 'hazard' || f.type === 'falls' || f.type === 'dam' ? 'hazard' : 'viewpoint');
  const pois: PoiSeed[] = [
    ...d.accessPoints.filter((a) => a.pos).map((a) => ({ id: 'ap-' + a.id, name: a.name, type: (a.kind === 'parking' ? 'parking' : 'access') as PoiSeed['type'], description: a.note || '', pos: a.pos!, verified: a.verified })),
    ...d.features.filter((f) => f.pos && ['falls', 'dam', 'hazard', 'poi', 'parking', 'train'].includes(f.type)).map((f) => ({ id: f.id, name: f.name, type: poiType(f), description: f.description || '', pos: f.pos!, verified: f.verified })),
  ];
  return {
    id: d.id,
    name: d.name,
    paddling: d.paddling,
    region: d.region,
    handbookUrl: d.links?.handbook || 'https://www.splitrockoutdoors.ca/handbook',
    routeUrl: d.links?.splitRock || d.provenance.sources[0] || '',
    summary: d.summary,
    routes: d.routes.map((r) => ({
      id: r.id,
      name: r.name,
      putIn: (r.putIn && acc.get(r.putIn)?.name) || '',
      takeOut: (r.takeOut && acc.get(r.takeOut)?.name) || '',
      // v0.99: where boats actually go in and come out on this route, with GPS (used by the emergency plan).
      putInPlace: r.putIn && acc.get(r.putIn)?.pos ? place(acc.get(r.putIn)) : undefined,
      takeOutPlace: r.takeOut && acc.get(r.takeOut)?.pos ? place(acc.get(r.takeOut)) : undefined,
      paddleKm: r.paddleKm ?? r.lineKm ?? 0,
      nights: nightsText(r),
      shuttle: shuttleText(r),
      shuttleUrl: r.shuttle?.url,
      rapidCount: r.rapidCount,
      shuttleFrom: r.shuttle?.from && acc.get(r.shuttle.from) ? { ...place(acc.get(r.shuttle.from)), url: acc.get(r.shuttle.from)!.mapUrl } : undefined,
      shuttleTo: r.shuttle?.to && acc.get(r.shuttle.to) ? { ...place(acc.get(r.shuttle.to)), url: acc.get(r.shuttle.to)!.mapUrl } : undefined,
      summary: [r.summary, r.portages && `Portages: ${r.portages}`].filter(Boolean).join(' '),
      line: r.line || [],
    })),
    gauge: {
      stationId: live?.stationId || '',
      name: linkGauge?.name || d.gaugeNote || 'No water gauge for this destination',
      url: linkGauge?.url || '',
      guidance: (live || linkGauge)?.guidance || [],
    },
    weatherPoint: d.weatherPoint || (putIn?.pos as [number, number]) || [0, 0],
    outfitters: (R.outfitters || []).map(info),
    rentals: (R.rentals || []).map(info),
    parking,
    fees: (R.fees || []).map(info),
    maps: (R.maps || []).map(info),
    guides: [...(R.guides || []), ...(R.tripReports || []), ...(R.media || [])].map(info),
    emergency: [
      { name: 'Emergency', detail: 'Call 911. Carry a satellite messenger; cell coverage is often poor or absent.' },
      ...(d.hazards || []).map((h) => ({ name: 'Hazard', detail: h })),
    ],
    emergencyServices: d.emergencyServices || DEFAULT_EMERGENCY[d.province] || DEFAULT_EMERGENCY.ON,
    portageCount: d.portageCount,
    sarRegion: d.sarRegion || `${d.region}. Ground search: ${d.province === 'QC' ? 'Sûreté du Québec' : 'Ontario Provincial Police'}. Air search: JRCC Trenton.`,
    parkingRules: [
      { place: 'Put-in', paid: putIn?.parking?.paid ?? false, rule: putIn?.parking?.rule || 'Confirm overnight parking before the trip.' },
      { place: 'Take-out', paid: takeOut?.parking?.paid ?? false, rule: takeOut?.parking?.rule || 'Confirm overnight parking before the trip.' },
    ],
    accessPoints: { putIn: place(putIn), takeOut: place(takeOut) },
    accessOptions: {
      putIns: putIns.map((a) => option(a, a.id === putIn?.id)).filter((x): x is AccessOption => !!x),
      takeOuts: takeOuts.map((a) => option(a, a.id === takeOut?.id)).filter((x): x is AccessOption => !!x),
    },
    rapids,
    campsites,
    pois,
  };
}
