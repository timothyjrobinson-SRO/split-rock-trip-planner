/**
 * River reference data. This is the starting point for each river; the map's rapids and
 * campsites are copied into a shared "river" record set where the group can drag them into
 * the right place and edit details, so refinements are kept for every future trip.
 *
 * IMPORTANT: Positions below are APPROXIMATE (hand-placed, not surveyed) and are flagged in
 * the app as "unverified" until someone confirms them on the water or against a guidebook.
 */

import { DESTINATIONS, toRiver } from './destinations';

export type LatLng = [number, number];

export type RapidSeed = {
  id: string;
  name: string;
  order: number;
  difficulty: string; // e.g. "C2", "C2-C3", "Swift"
  portage?: string; // e.g. "345 m river left"
  scout?: string;
  description: string;
  hazards?: string;
  /** v0.93: how to run it, good water levels, and its length — shown in the map pop-up when filled in. */
  line?: string;
  levels?: string;
  length?: string;
  /** v0.96: an icon picked in the map editor (see ICONS in MapPage). */
  icon?: string;
  links?: { label: string; url: string }[];
  pos: LatLng;
  verified?: boolean;
};

export type CampsiteSeed = { id: string; name: string; side?: string; description: string; pos: LatLng; verified?: boolean; icon?: string };
export type PoiSeed = { id: string; name: string; type: 'access' | 'parking' | 'outfitter' | 'viewpoint' | 'hazard' | 'portage'; description: string; pos: LatLng; verified?: boolean; icon?: string };

export type Route = {
  id: string;
  name: string;
  putIn: string;
  takeOut: string;
  /** Where boats go in and come out on this route, with GPS (v0.99). */
  putInPlace?: { text: string; lat: number; lng: number };
  /** The shuttle's own start and end when they differ from the take-out and put-in (v0.114), e.g. a train. */
  shuttleFrom?: { text: string; lat: number; lng: number; url?: string };
  shuttleTo?: { text: string; lat: number; lng: number; url?: string };
  takeOutPlace?: { text: string; lat: number; lng: number };
  paddleKm: number;
  nights: string;
  shuttle: string;
  /** How many rapids the route has, e.g. "14 rapids class 2 and above" (v0.120). */
  rapidCount?: string;
  /** Driving directions between the take-out and the put-in (v0.112). */
  shuttleUrl?: string;
  summary: string;
  line: LatLng[]; // river centreline, upstream to downstream (approximate)
};

export type AccessOption = { id: string; name: string; place: { text: string; lat: number; lng: number }; typical?: boolean; note?: string;
  /** A train station you board at, not a spot on the water (v0.99). */
  train?: boolean;
  /** One-line facts (v0.15): access difficulty, shuttle, parking and whether it's flat water only. Unset values are worked out or shown as unknown. */
  access?: 'Easy' | 'Moderate' | 'Difficult'; shuttle?: 'required' | 'recommended' | 'none'; parking?: { paid: boolean; rule?: string }; flatOnly?: boolean };

export type InfoItem = { name: string; detail?: string; url?: string; phone?: string; unverified?: boolean };

export type River = {
  id: string;
  name: string;
  /** Kinds of paddling this destination suits. Missing means whitewater. */
  paddling?: ('whitewater' | 'flatwater')[];
  region: string;
  handbookUrl: string;
  routeUrl: string;
  summary: string;
  routes: Route[];
  gauge: { stationId: string; name: string; url: string; guidance: { label: string; minCms?: number; maxCms?: number; note: string }[] };
  weatherPoint: LatLng;
  outfitters: InfoItem[];
  rentals: InfoItem[];
  parking: InfoItem[];
  fees: InfoItem[];
  maps: InfoItem[];
  guides: InfoItem[];
  emergency: InfoItem[];
  /** Emergency services for the area, shown in the itinerary. */
  emergencyServices: { name: string; phone: string; detail?: string }[];
  /** How many portages a trip there usually needs (v0.110), filled into About the trip. */
  portageCount?: string;
  sarRegion: string;
  /** Where you leave vehicles, and what it costs. Used to count parking permits. */
  parkingRules: { place: string; paid: boolean; rule: string }[];
  accessPoints: { putIn: { text: string; lat: number; lng: number }; takeOut: { text: string; lat: number; lng: number } };
  /** Put-in and take-out choices offered by Plan a Trip. `typical` marks the usual pick. Positions approximate. */
  accessOptions: { putIns: AccessOption[]; takeOuts: AccessOption[] };
  rapids: RapidSeed[];
  campsites: CampsiteSeed[];
  pois: PoiSeed[];
};

const DROUGHT = { label: "George Drought, Petawawa River Whitewater Guide (Friends of Algonquin)", url: 'https://shop.algonquinpark.on.ca/' };
const SR_ROUTE = { label: 'Split Rock route page', url: 'https://www.splitrockoutdoors.ca/routes/petawawa' };

export const PETAWAWA: River = {
  id: 'petawawa',
  name: 'Petawawa River',
  paddling: ['whitewater'],
  region: 'Algonquin Provincial Park, Ontario',
  handbookUrl: 'https://www.splitrockoutdoors.ca/handbook',
  routeUrl: 'https://www.splitrockoutdoors.ca/routes/petawawa',
  summary:
    'Classic Algonquin whitewater: mostly drop-and-pool class 1 to 3 rapids, with longer continuous swifts and class 1 water in the last third (including Five Mile Rapid). Many scenes in Bill Mason’s Path of the Paddle were filmed here. Don’t miss the hike up The Natch bluff.',
  routes: [
    {
      id: 'travers-mcmanus',
      name: 'Lake Travers to McManus Lake',
      putIn: 'Lake Travers (Access Point 23), reached through the Sand Lake Gate on the park’s east side',
      takeOut: 'McManus Lake (Access Point 21)',
      paddleKm: 47.4,
      nights: '3 to 4',
      shuttle: '47 km (about 54 min)',
      summary: 'Less serious whitewater overall than the Cedar Lake start, but the river’s best rapids and fewer portages.',
      line: [
        [45.9555, -78.0742],
        [45.9612, -78.0520],
        [45.9690, -78.0330],
        [45.9768, -78.0135],
        [45.9842, -77.9930],
        [45.9890, -77.9705],
        [45.9925, -77.9460],
        [45.9985, -77.9235],
        [46.0042, -77.8990],
        [46.0085, -77.8735],
        [46.0110, -77.8470],
        [46.0102, -77.8205],
        [46.0068, -77.7950],
        [46.0035, -77.7700],
        [46.0002, -77.7465],
        [45.9960, -77.7230],
        [45.9905, -77.6990],
        [45.9842, -77.6765],
        [45.9768, -77.6545],
        [45.9690, -77.6330],
        [45.9618, -77.6140],
        [45.9560, -77.5965],
      ],
    },
    {
      id: 'cedar-mcmanus',
      name: 'Cedar Lake to McManus Lake',
      putIn: 'Brent campground (Brent Access), off Highway 17 north of the park',
      takeOut: 'McManus Lake (Access Point 21)',
      paddleKm: 88,
      nights: '4 to 6',
      shuttle: '138 km (about 2 hr 44 min)',
      summary: 'More complex whitewater and more portages. Map detail for the upper section is not built yet.',
      line: [],
    },
  ],
  gauge: {
    stationId: '02KB001',
    name: 'Petawawa River near Petawawa',
    url: 'https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=02KB001',
    guidance: [
      { label: 'Too low', maxCms: 13, note: 'Below about 13 cms (2.3 m on the online gauge) expect lots of scraping and lining.' },
      { label: 'Low but runnable', minCms: 13, maxCms: 25, note: 'Runnable, rocky. Expect to line or walk some sections.' },
      { label: 'Ideal', minCms: 25, maxCms: 40, note: '25 cms and up (2.45 m online gauge) is ideal.' },
      { label: 'High / pushy', minCms: 40, note: 'Above 40 cms feels much harder, with more of a big-water feel.' },
    ],
  },
  weatherPoint: [46.0, -77.82],
  outfitters: [
    { name: 'Algonquin Bound Outfitters', detail: 'Canoe and gear rentals, delivery shuttles', url: 'https://algonquinbound.com' },
    { name: 'Algonquin Portage Store & Outfitter', detail: 'Vehicle shuttles, rentals, bunkhouse the night before', url: 'https://algonquinportage.com' },
    { name: 'Dennis Blaedow', detail: 'Local shuttles (contact through Facebook)', url: 'https://www.facebook.com/dennis.blaedow' },
    { name: 'MHO Adventures', detail: 'Guided Petawawa trips', url: 'https://www.mhoadventures.com' },
  ],
  rentals: [
    { name: 'Algonquin Bound Outfitters', detail: 'Whitewater canoes, PFDs, helmets, throw bags', url: 'https://algonquinbound.com' },
    { name: 'Algonquin Portage Store & Outfitter', detail: 'Canoes and camping gear', url: 'https://algonquinportage.com' },
    { name: 'Algonquin Outfitters', detail: 'Outfitting packages', url: 'https://www.algonquinoutfitters.com' },
  ],
  parking: [
    { name: 'Lake Travers access (put-in)', detail: 'Parking at the access point; access road is bumpy but doable in most cars. Confirm overnight parking with the park.', url: 'https://www.algonquinpark.on.ca/visit/camping/lake-travers-access-point.php' },
    { name: 'McManus Lake access (take-out)', detail: 'Leave the shuttle vehicle here.', url: 'https://www.algonquinpark.on.ca/visit/camping/mcmanus-lake-access-point.php' },
    { name: 'Sand Lake Gate', detail: 'Permit office on the east side of the park, on the way in to Travers.' },
  ],
  fees: [
    { name: 'Backcountry camping permit', detail: 'Per person per night, booked through Ontario Parks. Template trip (6 people) paid $234.73 for campsites.', url: 'https://reservations.ontarioparks.ca' },
    { name: 'Vehicle permit', detail: 'Included with the backcountry permit for vehicles left at the access point; confirm current rules.', url: 'https://www.ontarioparks.ca/park/algonquin/fees' },
    { name: 'Shuttle', detail: 'Quote from the outfitter (vehicle or delivery shuttle).' },
  ],
  maps: [
    { name: "Jeff's Algonquin Maps: Algonquin East", url: 'https://www.mapsbyjeff.com/pages/algonquin' },
    { name: 'Chrismar Algonquin 4: North Central', url: 'https://www.chrismar.com' },
    { name: 'Split Rock Google My Maps', url: 'https://www.google.com/maps/d/viewer?mid=1rESK6lsjVGoTkpvQ4T_Zy1mp2Cs' },
  ],
  guides: [
    { name: DROUGHT.label, url: DROUGHT.url, detail: 'Spring flows move sediment and can change rapids, so some descriptions may be dated.' },
    { name: "Hap Wilson, Rivers of the Upper Ottawa Valley", url: 'https://www.hapwilson.com' },
    { name: "Passionate Paddler: Travers to McManus at low water (video)", url: 'https://youtu.be/JACGHafIN4c' },
    { name: 'Voyageur Tripper: Guide to canoeing the Petawawa', url: 'https://www.voyageurtripper.com/petawawa-river/' },
    { name: 'Split Rock Whitewater Handbook', url: 'https://www.splitrockoutdoors.ca/handbook' },
  ],
  emergency: [
    { name: 'Emergency', detail: 'Call 911. Carry a satellite messenger (e.g. Garmin inReach); there is no cell coverage on most of the river.' },
    { name: 'Algonquin Park', detail: 'Park information', phone: '705-633-5572' },
    { name: 'Live fire zone', detail: 'Below McManus the river enters CFB Petawawa: "No access, live artillery fire." Take out at McManus.' },
  ],
  emergencyServices: [
    { name: 'Emergency (police, fire, ambulance)', phone: '911', detail: 'Cell coverage is poor or absent on most of the river. Use a satellite messenger SOS if you have no signal.' },
    { name: 'Ontario Provincial Police (non-emergency)', phone: '1-888-310-1122', detail: 'The OPP leads ground search and rescue in Ontario. Call to report an overdue party.' },
    { name: 'JRCC Trenton (air search and rescue)', phone: '1-800-267-7270', detail: 'Joint Rescue Coordination Centre. Receives satellite and beacon (PLB/inReach) distress alerts for this region.' },
    { name: 'Algonquin Park', phone: '705-633-5572', detail: 'Park information and wardens.' },
    { name: 'Pembroke Regional Hospital, Emergency', phone: '613-732-2811', detail: '705 Mackay St, Pembroke. Nearest full hospital to the take-out.' },
    { name: 'Report a forest fire', phone: '310-FIRE (310-3473)' },
    { name: 'Health811 (nurse advice)', phone: '811' },
  ],
  sarRegion: 'Algonquin Provincial Park (east side), Ontario. Ground search: Ontario Provincial Police. Air search: JRCC Trenton. Nearest town: Petawawa / Pembroke (Renfrew County). Below McManus Lake is CFB Petawawa (live-fire range, no access).',
  parkingRules: [
    { place: 'Put-in', paid: true, rule: 'Algonquin access point: each vehicle left overnight needs a valid permit on the dashboard (comes with the backcountry camping permit; get it at the Sand Lake Gate).' },
    { place: 'Take-out', paid: true, rule: 'McManus Lake access point: same as the put-in, one permit per vehicle left overnight.' },
    { place: 'Outfitter yard', paid: false, rule: 'Outfitter shuttle yards usually charge parking in the shuttle price. Confirm when booking.' },
  ],
  accessPoints: {
    putIn: { text: 'Lake Travers Access Point 23, Algonquin Park', lat: 45.9555, lng: -78.0742 },
    takeOut: { text: 'McManus Lake Access Point 21, Algonquin Park', lat: 45.956, lng: -77.5965 },
  },
  // To confirm (To do): other put-ins and take-outs, and exact positions.
  accessOptions: {
    putIns: [
      { id: 'travers', name: 'Lake Travers (Access Point 23)', typical: true, access: 'Easy', parking: { paid: true, rule: 'Algonquin vehicle permit' }, place: { text: 'Lake Travers Access Point 23, Algonquin Park', lat: 45.9555, lng: -78.0742 }, note: 'The usual start. Reached through the Sand Lake Gate on the park’s east side. About 47 km to McManus.' },
      { id: 'cedar', name: 'Cedar Lake (Brent Access Point 29)', access: 'Easy', parking: { paid: true, rule: 'Algonquin vehicle permit' }, place: { text: 'Brent Access Point 29, Cedar Lake, Algonquin Park', lat: 46.0262, lng: -78.4844 }, note: 'Longer trip (about 88 km to McManus) with harder whitewater and more portages. Reached from Highway 17 near Deux Rivières.' },
    ],
    takeOuts: [
      { id: 'mcmanus', name: 'McManus Lake (Access Point 21)', typical: true, access: 'Easy', parking: { paid: true, rule: 'Algonquin vehicle permit' }, place: { text: 'McManus Lake Access Point 21, Algonquin Park', lat: 45.956, lng: -77.5965 }, note: 'The usual finish. Below here the river enters CFB Petawawa (no access).' },
    ],
  },
  rapids: [
    {
      id: 'big-thompson', name: 'Big Thompson Rapids', order: 1, difficulty: 'C2-C3', portage: 'About 345 m (good wide trail)',
      scout: 'Can be run without scouting at good levels; portage in low water.',
      description: 'Long but relatively forgiving. Good volume, several rocks and ledges with a clear line.',
      links: [DROUGHT, SR_ROUTE], pos: [45.9842, -77.9930],
    },
    {
      id: 'little-thompson', name: 'Little Thompson Rapids', order: 2, difficulty: 'C3', portage: 'Take-out river left on a sand beach',
      scout: 'Scout. Ledge on river right.',
      description: 'Short with a bigger drop than Big Thompson. Some groups line river left past the big drop at the top. A vertical rock throws a rooster tail in the main chute.',
      hazards: 'Rooster tail rock in main chute.', links: [DROUGHT], pos: [45.9925, -77.9460],
    },
    {
      id: 'grillade', name: 'Grillade Rapids', order: 3, difficulty: 'C1-C2',
      scout: 'Quick scout from the boats.',
      description: 'Wide, high-volume swift with submerged rocks. Trickier at low water.',
      links: [DROUGHT], pos: [46.0085, -77.8735],
    },
    {
      id: 'crooked-chute', name: 'Crooked Chute', order: 4, difficulty: 'C1 lead-in, then falls (portage)', portage: 'Crooked Chute portage from the campsite; easy with one steep section',
      scout: 'Three possible take-outs on the lead-in. Take out before the falls.',
      description: 'Runnable swift/C1 upstream section, middle section often lined river right, final drop is portaged. Ranger cabin nearby.',
      hazards: 'Falls at the bottom. Do not miss the take-out.', links: [DROUGHT], pos: [46.0102, -77.8205],
    },
    {
      id: 'rollway', name: 'Rollway Rapids', order: 5, difficulty: 'C2 (long)', portage: 'About 820 m river right; steep, slippery downstream end',
      scout: 'Scout. Strainers reported at the top.',
      description: 'Long class 2 with a rocky C1/C2 lower section. Pins reported in the lower section.',
      hazards: 'Strainers, pinning rocks.', links: [DROUGHT], pos: [46.0035, -77.7700],
    },
    {
      id: 'natch', name: 'The Natch Rapids', order: 6, difficulty: 'C2-C3 (two sets)', portage: 'First set: about 275 m, put-in river left on sandy beach',
      scout: 'Scout both sets.',
      description: 'Two sets close together. First has holes and a jagged rock on the river-right line; line river left or portage. Second set is usually run after a scout.',
      hazards: 'Holes in first set.', links: [DROUGHT, SR_ROUTE], pos: [45.9960, -77.7230],
    },
    {
      id: 'schooner', name: 'Schooner Rapids', order: 7, difficulty: 'C1 (upper and lower)', portage: 'Portages exist; often skipped at decent levels',
      description: 'Long stretch alternating swift and C1. Stay on the outside of bends to avoid shoals.',
      links: [DROUGHT], pos: [45.9842, -77.6765],
    },
    {
      id: 'five-mile', name: 'Five Mile Rapids', order: 8, difficulty: 'Swift to C1-C2 (about 4 km)',
      description: 'About 4 km of continuous swifts and C1. No scouting usually needed; watch for a submerged rock on a left-hand corner.',
      links: [DROUGHT], pos: [45.9690, -77.6330],
    },
  ],
  campsites: [
    { id: 'cs-travers-east', name: 'Lake Travers, east end', description: 'Lake sites near the outlet. Good first night if starting late.', pos: [45.9600, -78.0560] },
    { id: 'cs-big-thompson', name: 'Big Thompson', description: 'At the rapid. Reported small for larger groups.', pos: [45.9852, -77.9905] },
    { id: 'cs-little-thompson', name: 'Little Thompson beach', side: 'River left', description: 'Sand beach site at the take-out.', pos: [45.9935, -77.9440] },
    { id: 'cs-grillade', name: 'Grillade', description: 'Fine for hammocks, no real tent pads.', pos: [46.0092, -77.8710] },
    { id: 'cs-crooked-chute', name: 'Crooked Chute (two sites)', description: 'Wide open with trees, tent pads and river views. Good for big groups. Portage starts here.', pos: [46.0110, -77.8230] },
    { id: 'cs-natch-1', name: 'The Natch (first site)', side: 'River left', description: 'Near the Natch trailhead.', pos: [45.9968, -77.7200] },
    { id: 'cs-natch-2', name: 'The Natch (second site)', side: 'River left', description: '"Stellar campsite" per Split Rock. Natch lookout trail starts just past it.', pos: [45.9955, -77.7170] },
    { id: 'cs-whitson', name: 'Whitson Lake, west shore', description: 'Sand beach, steep root-filled climb, good spacing for hammocks and tents.', pos: [45.9600, -77.6090] },
  ],
  pois: [
    { id: 'poi-putin', name: 'Put-in: Lake Travers', type: 'access', description: 'Access Point 23.', pos: [45.9555, -78.0742] },
    { id: 'poi-takeout', name: 'Take-out: McManus Lake', type: 'access', description: 'Access Point 21. Do not continue downstream (military live-fire zone).', pos: [45.9560, -77.5965] },
    { id: 'poi-natch-trail', name: 'The Natch lookout trail', type: 'viewpoint', description: 'Unofficial trail, about 15 minutes up. Some rock scrambling. Two lookouts; keep going past the first.', pos: [45.9950, -77.7150] },
  ],
};

/** Petawawa keeps its hand-built record; every other destination comes from src/data/destinations. */
export const RIVERS: River[] = [PETAWAWA, ...DESTINATIONS.filter((d) => d.id !== PETAWAWA.id).map(toRiver)];
export const riversFor = (p: 'whitewater' | 'flatwater') => RIVERS.filter((r) => (r.paddling || ['whitewater']).includes(p));
export const riverById = (id: string) => RIVERS.find((r) => r.id === id) || PETAWAWA;

/**
 * A destination typed in by hand (v0.42), for anywhere not in the list. It has the trip's own name,
 * put-in and take-out, and none of the river guide details. Map spots default to central Ontario
 * until they're located.
 */
export function customRiver(name?: string, putIn?: string, takeOut?: string, at?: LatLng): River {
  const pos = at || ([45.6, -78.4] as LatLng);
  const p = (text: string) => ({ text, lat: pos[0], lng: pos[1] });
  const pi = p(putIn || 'Put-in'), to = p(takeOut || putIn || 'Take-out');
  return {
    id: 'custom', name: name || 'Destination', region: '', handbookUrl: '', routeUrl: '', summary: '',
    routes: [{ id: 'custom', name: name || 'Route', putIn: pi.text, takeOut: to.text, paddleKm: 0, nights: '', shuttle: '', summary: '', line: [] }],
    gauge: { stationId: '', name: '', url: '', guidance: [] },
    weatherPoint: pos, outfitters: [], rentals: [], parking: [], fees: [], maps: [], guides: [], emergency: [], emergencyServices: [], sarRegion: '', parkingRules: [],
    accessPoints: { putIn: pi, takeOut: to },
    accessOptions: { putIns: [{ id: 'custom-in', name: pi.text, place: pi, typical: true }], takeOuts: [{ id: 'custom-out', name: to.text, place: to, typical: true }] },
    rapids: [], campsites: [], pois: [],
  };
}
