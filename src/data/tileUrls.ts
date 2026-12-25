/** Map tile addresses shared by the map and the offline saver (no map code, so menus stay light). */
/** CARTO now needs a free key on every tile (since late 2026); it lives in public/config.js. */
export const CARTO_KEY: string = (((window as any).SRTP_CONFIG || {}).cartoKey || '').trim();
export const HAS_SRO_MAP = !!CARTO_KEY;
const key = `?key=${encodeURIComponent(CARTO_KEY)}`;
export const SRO_BASE = 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}@2x.png' + key;
export const SRO_LABELS = 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png' + key;
export const SRO_ATTR = '© OpenStreetMap contributors © CARTO';
export const SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const SATELLITE_ATTR = 'Imagery © Esri, Maxar, Earthstar Geographics';
/** The tiles each map style needs saved for offline use. */
export const OFFLINE_TILES: Record<'SRO' | 'Satellite', string[]> = { SRO: HAS_SRO_MAP ? [SRO_BASE, SRO_LABELS] : [], Satellite: [SATELLITE] };
