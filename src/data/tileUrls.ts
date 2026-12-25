/** Map tile addresses shared by the map and the offline saver (no map code, so menus stay light). */
export const SRO_BASE = 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}@2x.png';
export const SRO_LABELS = 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png';
export const SRO_ATTR = '© OpenStreetMap contributors © CARTO';
export const SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const SATELLITE_ATTR = 'Imagery © Esri, Maxar, Earthstar Geographics';
/** The tiles each map style needs saved for offline use. */
export const OFFLINE_TILES = { SRO: [SRO_BASE, SRO_LABELS], Satellite: [SATELLITE] } as const;
