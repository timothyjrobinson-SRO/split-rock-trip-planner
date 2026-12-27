/**
 * Destination data model (schemaVersion 1).
 *
 * One JSON file per destination (river, lake route or park) in this folder. A destination has
 * access points, routes between them, map features (rapids, portages, campsites, falls, hazards...)
 * and resources. Every access point and feature records where it came from and whether someone
 * has checked it on the water, so curated data, imported maps and user edits can live side by side.
 *
 * Positions are [lat, lng], the same as LatLng in ../rivers.ts.
 */
export type LatLng = [number, number];

export type SourceKind =
  | 'splitrock-page' // a pin linked from a splitrockoutdoors.ca route page
  | 'splitrock-map' // a placemark on a Split Rock Google My Maps map
  | 'ontario-parks' // ontarioparks.ca public map data
  | 'trip-report'
  | 'user'; // added or moved by someone in the app

export type Source = { kind: SourceKind; url?: string; retrieved?: string; by?: string };

export type Paddling = 'whitewater' | 'flatwater';
export type DestinationKind = 'river' | 'lake-route' | 'park';

export type GaugeBand = { label: string; minCms?: number; maxCms?: number; note: string };
export type Gauge = {
  name: string;
  url: string;
  /** wateroffice = Environment Canada real-time (the app can read these live). Others are links only. */
  provider: 'wateroffice' | 'grca' | 'cehq' | 'orrpb' | 'opg' | 'cwdv' | string;
  stationId?: string;
  /** True when the gauge is on a different stretch and only hints at conditions. */
  proxy?: boolean;
  guidance?: GaugeBand[];
  source?: string;
  note?: string;
};

export type Parking = { paid: boolean; rule: string };

export type AccessPoint = {
  id: string;
  name: string;
  kind: 'put-in' | 'take-out' | 'both' | 'train' | 'parking' | 'permit' | 'poi';
  pos?: LatLng;
  /** Street address or a search string, for points without coordinates yet. */
  address?: string;
  geocode?: string;
  mapUrl?: string;
  note?: string;
  parking?: Parking;
  /** One-line facts shown in Plan Your Trip (v0.15). */
  access?: 'Easy' | 'Moderate' | 'Difficult';
  shuttle?: 'required' | 'recommended' | 'none';
  flatOnly?: boolean;
  source: Source;
  verified: boolean;
};

export type Nights = { min: number; max: number };

export type DestinationRoute = {
  id: string;
  name: string;
  putIn?: string; // AccessPoint id
  takeOut?: string; // AccessPoint id
  altPutIns?: string[];
  altTakeOuts?: string[];
  loop?: boolean;
  dayTrip?: boolean;
  /** The usual choice: Plan a Trip preselects it. */
  typical?: boolean;
  paddleKm?: number;
  paddleKmNote?: string;
  nights?: Nights;
  /** How many rapids, as shown in About the trip (v0.120). */
  rapidCount?: string;
  shuttle?: { km?: number; minutes?: number; note?: string; /** Driving directions for the shuttle (v0.112). */ url?: string;
    /** Where the shuttle starts and ends, as access point ids, when it isn't take-out to put-in (v0.114). */
    from?: string; to?: string };
  portages?: string;
  rapids?: string;
  skill?: string;
  season?: string;
  summary?: string;
  /** Paddling line from put-in to take-out. lineKm is its measured length. */
  line?: LatLng[];
  lineKm?: number;
  lineSource?: string;
  lineNote?: string;
  source?: string;
};

export type FeatureType =
  | 'rapid' | 'falls' | 'dam' | 'portage' | 'campsite' | 'access' | 'parking' | 'train'
  | 'hazard' | 'poi' | 'lodging' | 'trail' | 'segment' | 'shuttle' | 'evacuation' | 'area';

export type Feature = {
  id: string;
  type: FeatureType;
  name: string;
  pos?: LatLng; // points
  line?: LatLng[]; // portages, paddling segments, shuttle and evacuation routes
  km?: number; // measured length of a line
  statedKm?: number; // length written on the map
  lengthM?: number; // portage length (stated, else measured)
  difficulty?: string; // e.g. "C2", "C2-C3"
  description?: string;
  /** Named only by type on the source map ("Rapid", "Campsite"). */
  unnamed?: boolean;
  group?: string; // layer on the source map
  // campsites
  siteNumber?: string;
  area?: string;
  facilities?: string[];
  access?: 'water' | 'road' | 'walk-in';
  capacity?: number;
  source: Source;
  verified: boolean;
};

export type InfoItem = { name: string; detail?: string; url?: string; phone?: string; pos?: LatLng; unverified?: boolean };

export type Resources = Partial<Record<
  'outfitters' | 'rentals' | 'shuttles' | 'maps' | 'guides' | 'tripReports' | 'media' | 'fees' | 'hiking' | 'fishing' | 'towns' | 'tides',
  InfoItem[]
>>;

export type Destination = {
  schemaVersion: 1;
  id: string;
  name: string;
  kind: DestinationKind;
  paddling: Paddling[];
  region: string;
  province: 'ON' | 'QC' | string;
  summary: string;
  skill?: string;
  season?: string;
  links?: { splitRock?: string; handbook?: string; splitRockMaps?: string[] };
  booking?: { system?: string; url?: string; phone?: string; model: 'site-specific' | 'registration' | 'zone' | 'first-come' | 'day-use' | 'none'; notes?: string };
  gauges: Gauge[];
  gaugeNote?: string;
  weatherPoint?: LatLng;
  accessPoints: AccessPoint[];
  accessNote?: string;
  routes: DestinationRoute[];
  routesNote?: string;
  features: Feature[];
  campsiteAreas?: { series: string; name: string; note: string; confirmed: boolean }[];
  campsiteNote?: string;
  resources: Resources;
  hazards?: string[];
  notes?: string[];
  gearNotes?: string[];
  portageNotes?: string[];
  emergencyServices?: { name: string; phone: string; detail?: string; unverified?: boolean }[];
  /** How many portages a trip usually needs, e.g. "2 required" (v0.110). */
  portageCount?: string;
  sarRegion?: string;
  provenance: { status: 'curated' | 'community' | 'private'; curator?: string; owner?: string; builtOn: string; sources: string[]; licence?: string };
};
