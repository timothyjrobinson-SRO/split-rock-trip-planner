/**
 * Regional resources added in v0.15: paddling outfitters, rental and shuttle companies, commercial
 * maps and guidebooks, grouped by region and matched to each destination. Compiled from public
 * listings (Destination Ontario, Paddling Magazine, Northern Ontario Travel, Bonjour Québec,
 * Chrismar) in November 2026. Items marked unverified still need a check of hours, services and
 * distance before a trip. Book links are searches, not shop pages.
 */
import type { InfoItem } from './rivers';

type Region = 'algonquin' | 'ottawa-qc' | 'georgian-bay' | 'north' | 'grand' | 'kawartha';

export const REGION_OF: Record<string, Region> = {
  petawawa: 'algonquin', 'barron-canyon': 'algonquin', opeongo: 'algonquin', york: 'algonquin', madawaska: 'algonquin',
  dumoine: 'ottawa-qc', noire: 'ottawa-qc',
  massasauga: 'georgian-bay', french: 'georgian-bay', magnetawan: 'georgian-bay',
  missinaibi: 'north', 'north-french': 'north', kattawagami: 'north', spanish: 'north', 'donald-lake': 'north',
  grand: 'grand', 'elora-gorge': 'grand', nith: 'grand', credit: 'grand', saugeen: 'grand',
  mississagua: 'kawartha',
};

const book = (title: string) => `https://www.google.com/search?tbm=bks&q=${encodeURIComponent(title)}`;
const u = true;

/** Outfitters, rentals, shuttles and paddling stores within roughly 50 to 100 km. */
export const LOCAL_OUTFITTERS: Record<Region, InfoItem[]> = {
  algonquin: [
    { name: 'Algonquin Bound Outfitters', detail: 'Madawaska and the East Gate. Canoe rentals, delivery, shuttles.', url: 'https://algonquinbound.com' },
    { name: 'Algonquin Portage & Outfitters', detail: 'Pembroke area (Achray and the east side). Rentals, shuttles, store.', url: 'https://algonquinportage.com' },
    { name: 'Algonquin Outfitters', detail: 'Oxtongue Lake, Huntsville, Opeongo and Brent stores. Rentals and outfitting.', url: 'https://www.algonquinoutfitters.com' },
    { name: 'Brent Store (Cedar Lake)', detail: 'Store and rentals at the Brent access, north side of the park.', url: 'https://algonquinpark.on.ca/visit/park_lodges_outfitters/brent-store.php', unverified: u },
    { name: 'Friends of Algonquin Park: outfitter directory', detail: 'The park’s list of licensed outfitters and guides.', url: 'https://www.algonquinpark.on.ca/service/ser_guides.html' },
  ],
  'ottawa-qc': [
    { name: 'Esprit Rafting (whitewater.ca)', detail: 'Davidson, Quebec. Shuttles for the Dumoine, Noire and Coulonge; rentals.', url: 'https://whitewater.ca/shuttle-services' },
    { name: 'Les Guides de la Vallée Dumoine', detail: 'Dumoine valley outfitter.', url: 'https://www.bonjourquebec.com/en/listing/lodging/outfitters/les-guides-de-la-vallee-dumoine-enr-6447998', unverified: u },
    { name: 'Aventure Rivière Sauvage', detail: 'Outaouais. Canoe rentals and river trips.', url: 'https://tourismeoutaouais.com/en/where-to-sleep/aventure-riviere-sauvage', unverified: u },
    { name: 'Algonquin Portage & Outfitters', detail: 'Pembroke, across the Ottawa River.', url: 'https://algonquinportage.com' },
  ],
  'georgian-bay': [
    { name: 'White Squall Paddling Centre', detail: 'Parry Sound (Nobel). Canoe and kayak rentals, paddling store.', url: 'https://www.novacraft.com/our-dealers/white-squall/', unverified: u },
    { name: 'Killarney Outfitters', detail: 'Killarney. Rentals, outfitting and store (French River and Killarney).', url: 'https://municipalityofkillarney.ca/business-directory/shopping/stores/killarney-outfitters-2', unverified: u },
    { name: 'Destination Ontario: park outfitters list', detail: 'Outfitters by provincial park.', url: 'https://www.destinationontario.com/en-ca/articles/outfitters-and-equipment-rentals-for-ontarios-provincial-and-national-parks' },
  ],
  north: [
    { name: 'Northern Ontario Travel: canoe and kayak rentals', detail: 'Outfitters and shuttles across the north, by area.', url: 'https://northernontario.travel/paddling/canoe-kayak-rentals-in-ontario-what-you-need-to-know-and-who-can-help' },
    { name: 'Missinaibi River trip guide (outfitters and shuttles)', detail: 'Lists the outfitters that run Mattice and Moosonee shuttles.', url: 'https://www.northernontario.travel/paddling/missinaibi-river-canoe-trip' },
    { name: 'Smoothwater Outfitters', detail: 'Temagami. Vehicle and canoe shuttles in the northeast.', url: 'https://smoothwater.com/temagami-shuttles', unverified: u },
  ],
  grand: [
    { name: 'Grand Experiences', detail: 'Paris. Canoe and kayak rentals and shuttles on the Grand.', url: 'https://www.discoverbrantford.ca/media-manager/media-pages/discover-brantford-tourism-directory/grand-experiences/', unverified: u },
    { name: 'Elora Paddle Company', detail: 'Elora. Rentals for the Gorge and upper Grand.', unverified: u },
    { name: 'Grand River Conservation Authority: paddling', detail: 'Routes, access points and the outfitter list.', url: 'https://www.grandriver.ca/en/outdoor-recreation/Routes-and-access-points.aspx' },
  ],
  kawartha: [
    { name: 'Destination Ontario: park outfitters list', detail: 'Outfitters near Kawartha Highlands.', url: 'https://www.destinationontario.com/en-ca/articles/outfitters-and-equipment-rentals-for-ontarios-provincial-and-national-parks' },
  ],
};

export type MapItem = { name: string; detail?: string; url?: string; price?: string; kind: 'print' | 'online' | 'print and online'; unverified?: boolean };

const TOPO: MapItem = { name: 'Toporama (Natural Resources Canada)', detail: 'Free 1:50,000 topographic maps online, to view or print.', url: 'https://atlas.gc.ca/toporama/en/index.html', kind: 'online' };
const FOA: MapItem = { name: 'Friends of Algonquin Park: Canoe Routes of Algonquin Park', detail: 'The official park canoe routes map.', url: 'https://www.algonquinpark.on.ca/virtual/canoe_routes_map', kind: 'print' };
const JEFF = (part: string, url: string): MapItem => ({ name: `Maps by Jeff: ${part}`, detail: 'Detailed paddling map with portages and campsites.', url, price: '$24.95 at MEC', kind: 'print and online' });
const CHRIS = (name: string, code: string, price: string): MapItem => ({ name: `Chrismar Adventure Map: ${name} (${code})`, detail: 'Waterproof map. The publisher showed it sold out in Nov 2026: check stock.', url: 'https://chrismar.com/collections/ontario-river-maps', price, kind: 'print' });

/**
 * Maps that cover each destination's routes (only real maps, print or online). Prices are filled in
 * where the seller lists one; "check" means the price wasn't confirmed.
 */
export const MAPS_BY_DEST: Record<string, MapItem[]> = {
  petawawa: [CHRIS('Algonquin 4, North Central/Petawawa River', 'AM0168', '$16.95'), FOA, JEFF('North Algonquin', 'https://www.mec.ca/en/product/6039-210/maps-by-jeff-north-algonquin-paddlers-map'), JEFF('East Algonquin', 'https://www.mec.ca/en/product/6039-209/maps-by-jeff-east-algonquin-paddlers-map'), { name: 'Backroad Mapbooks: Algonquin Provincial Park waterproof map', price: '$24.95 at MEC', url: 'https://www.mec.ca/en/product/6042-962/backroad-mapbooks-algonquin-provincial-park-ontario-waterproof-map', kind: 'print' }, TOPO],
  'barron-canyon': [FOA, JEFF('East Algonquin', 'https://www.mec.ca/en/product/6039-209/maps-by-jeff-east-algonquin-paddlers-map'), TOPO],
  york: [FOA, JEFF('South Algonquin', 'https://www.mec.ca/en/product/6039-211/maps-by-jeff-south-algonquin-paddlers-map'), TOPO],
  french: [{ name: 'Chrismar: French River Provincial Park (OM0106)', url: 'https://chrismar.com/products/french-river-provincial-park-om0106', price: '$18.95 (out of stock Nov 2026)', kind: 'print' }, JEFF('West French River', 'https://www.mec.ca/en/product/6039-214/maps-by-jeff-west-french-river-paddlers-map'), JEFF('East French River', 'https://www.mec.ca/en/product/6039-215/maps-by-jeff-east-french-river-padders-map'), TOPO],
  missinaibi: [CHRIS('Missinaibi 1, Lakes Area', 'AM0915', '$16.95'), CHRIS('Missinaibi 2, Missinaibi Lake to Mattice', 'AM0923', '$16.95'), CHRIS('Missinaibi 3, Mattice to Moosonee', 'AM0931', '$16.95'), TOPO],
  spanish: [CHRIS('Spanish River Provincial Park & Area', 'AM0745', '$15.95'), TOPO],
  'donald-lake': [CHRIS('Temagami 5, Chiniguchi Area', 'AM0869', '$16.95'), TOPO],
  grand: [{ name: 'Grand River Conservation Authority: canoe routes and access points', detail: 'Free online map of launches and take-outs.', url: 'https://www.grandriver.ca/en/outdoor-recreation/Routes-and-access-points.aspx', kind: 'online' }, TOPO],
  nith: [{ name: 'Grand River Conservation Authority: canoe routes and access points', detail: 'Covers the Nith (a Grand tributary).', url: 'https://www.grandriver.ca/en/outdoor-recreation/Routes-and-access-points.aspx', kind: 'online' }, TOPO],
  'elora-gorge': [{ name: 'Grand River Conservation Authority: canoe routes and access points', url: 'https://www.grandriver.ca/en/outdoor-recreation/Routes-and-access-points.aspx', kind: 'online' }, TOPO],
};
export const mapsFor = (riverId: string, fromData: { name: string; detail?: string; url?: string }[]): MapItem[] => {
  const extra = MAPS_BY_DEST[riverId] || [TOPO];
  // Data maps first (they were picked for this route); skip "maps" that are really articles.
  const data = fromData.filter((m) => !/best canoe maps|google my maps/i.test(m.name) && !extra.some((e) => (/chrismar|adventure map/i.test(m.name) && /chrismar/i.test(e.name)) || (/jeff/i.test(m.name) && /jeff/i.test(e.name)))).map((m) => ({ ...m, kind: 'print and online' as const }));
  const all = [...data, ...extra];
  return all.filter((x, i) => all.findIndex((y) => y.name.toLowerCase() === x.name.toLowerCase() || (!!x.url && y.url === x.url)) === i);
};

/** Guidebooks for the region (after the Split Rock resources). */
export const LOCAL_GUIDES: Record<Region, InfoItem[]> = {
  algonquin: [
    { name: 'A Paddler’s Guide to Algonquin Park (Kevin Callan)', url: book('A Paddler’s Guide to Algonquin Park Kevin Callan') },
    { name: 'Canoeing Ontario’s Rivers (Ron Reid and Janet Grand)', url: book('Canoeing Ontario’s Rivers Reid Grand') },
  ],
  'ottawa-qc': [
    { name: 'Rivers of the Upper Ottawa Valley (Hap Wilson)', detail: 'Covers the Dumoine, Noire and Coulonge.', url: book('Rivers of the Upper Ottawa Valley Hap Wilson') },
  ],
  'georgian-bay': [
    { name: 'A Paddler’s Guide to the Rivers of Ontario and Quebec (Kevin Callan)', url: book('A Paddler’s Guide to the Rivers of Ontario and Quebec Callan') },
    { name: 'Canoeing Ontario’s Rivers (Ron Reid and Janet Grand)', url: book('Canoeing Ontario’s Rivers Reid Grand') },
  ],
  north: [
    { name: 'Missinaibi: Journey to the Northern Sky (Hap Wilson)', url: book('Missinaibi Journey to the Northern Sky Hap Wilson') },
    { name: 'Canoeing Ontario’s Rivers (Ron Reid and Janet Grand)', url: book('Canoeing Ontario’s Rivers Reid Grand') },
  ],
  grand: [
    { name: 'Canoeing Ontario’s Rivers (Ron Reid and Janet Grand)', url: book('Canoeing Ontario’s Rivers Reid Grand') },
  ],
  kawartha: [
    { name: 'A Paddler’s Guide to the Rivers of Ontario and Quebec (Kevin Callan)', url: book('A Paddler’s Guide to the Rivers of Ontario and Quebec Callan') },
  ],
};

/** Local (non-911) numbers: wildfire reporting, non-emergency police, search and rescue. */
export const LOCAL_EMERGENCY: Record<'ON' | 'QC', InfoItem[]> = {
  ON: [
    { name: 'Report a forest fire (Ontario)', phone: '310-FIRE (310-3473)' },
    { name: 'Ontario Provincial Police (non-emergency)', phone: '1-888-310-1122', detail: 'Leads ground search and rescue in Ontario. Call to report an overdue party.' },
    { name: 'JRCC Trenton (air search and rescue)', phone: '1-800-267-7270', detail: 'Receives satellite and beacon distress alerts for this region.' },
    { name: 'Health811 (nurse advice)', phone: '811' },
  ],
  QC: [
    { name: 'SOPFEU (report a forest fire, Quebec)', phone: '1-800-463-3389' },
    { name: 'Sûreté du Québec (non-emergency)', phone: '310-4141 (or *4141 from a cell)', detail: 'Provincial police; leads ground search in Quebec.' },
    { name: 'JRCC Trenton (air search and rescue)', phone: '1-800-267-7270', detail: 'Receives satellite and beacon distress alerts for this region.' },
    { name: 'Info-Santé (nurse advice)', phone: '811' },
  ],
};

const dedupe = (xs: InfoItem[]) => xs.filter((x, i) => xs.findIndex((y) => y.name.toLowerCase() === x.name.toLowerCase() || (!!x.url && y.url === x.url)) === i);
export const withRegion = (riverId: string, base: InfoItem[], table: Record<Region, InfoItem[]>) => dedupe([...base, ...(table[REGION_OF[riverId]] || [])]);
