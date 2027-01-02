import L from 'leaflet';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import mlcontour from 'maplibre-contour';

/**
 * "Paddler's Topo" (v0.94): the SRO route-map style from splitrockoutdoors.ca, reused here.
 * A vector map (OpenFreeMap: free, no key, no usage limits) drawn by MapLibre inside the Leaflet map,
 * with soft greens, blue water, hill shading and contour lines worked out from free elevation
 * tiles (AWS Terrain Tiles). Loaded only when a map is opened, so the rest of the app stays light.
 */

export const OFM = 'https://tiles.openfreemap.org/planet';
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const DEM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';

let demSource: any = null;
function makeDem() {
  if (demSource) return demSource;
  demSource = new (mlcontour as any).DemSource({ url: DEM, encoding: 'terrarium', maxzoom: 12, worker: true, cacheSize: 100, timeoutMs: 10000 });
  demSource.setupMaplibre(maplibregl);
  return demSource;
}

function style(dem: any): any {
  const C = {
    land: '#EEF0E3', wood: '#E1E8D2', wetland: '#E4EBDD', park: '#DCE5C9', parkEdge: '#B9C79F', town: '#E7E3D4',
    water: '#9ACBDC', waterEdge: '#5E9DB5', river: '#7DB7CC', waterText: '#2C6A80',
    contour: '#C6CBAD', contourMajor: '#AAB08E', contourText: '#8E9479',
    road: '#D9B69B', roadCase: '#F7F3EA', roadMinor: '#E5D3C3', trail: '#A8977F', rail: '#B9B7AE',
    border: '#A2A88B', text: '#3E4A36', halo: '#F3F4EA', parkText: '#6F7E5C'
  };
  const name = ['coalesce', ['get', 'name_en'], ['get', 'name']];
  const lines = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  const points = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false];
  const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel'];
  const roadClass = (list: string[]) => ['all', notTunnel, ['match', ['get', 'class'], list, true, false]];

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: {
        type: 'vector', url: 'https://tiles.openfreemap.org/planet',
        attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
      },
      dem: { type: 'raster-dem', encoding: 'terrarium', tiles: [dem.sharedDemProtocolUrl], maxzoom: 12, tileSize: 256,
        attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank">AWS Terrain Tiles</a>' },
      contours: {
        type: 'vector', maxzoom: 15,
        tiles: [dem.contourProtocolUrl({
          multiplier: 1,
          thresholds: { 8: [50, 250], 10: [25, 100], 12: [20, 100], 14: [10, 50] },
          contourLayer: 'contours', elevationKey: 'ele', levelKey: 'level', extent: 4096, buffer: 1
        })]
      }
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': C.land } },
      { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'],
        paint: { 'fill-color': C.wood, 'fill-opacity': .85 } },
      { id: 'wetland', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 10, filter: ['==', ['get', 'class'], 'wetland'],
        paint: { 'fill-color': C.wetland } },
      { id: 'towns', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 9,
        filter: ['match', ['get', 'class'], ['residential', 'suburb', 'neighbourhood'], true, false], paint: { 'fill-color': C.town } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
        paint: { 'fill-color': C.park, 'fill-opacity': .55 } },
      { id: 'park-edge', type: 'line', source: 'omt', 'source-layer': 'park', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
        paint: { 'line-color': C.parkEdge, 'line-width': 1, 'line-dasharray': [3, 2] } },
      { id: 'hillshade', type: 'hillshade', source: 'dem',
        paint: { 'hillshade-exaggeration': .32, 'hillshade-shadow-color': '#6E7A5C', 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#A4AD8C' } },
      { id: 'contour-minor', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['==', ['get', 'level'], 0],
        paint: { 'line-color': C.contour, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .4, 13, .8] } },
      { id: 'contour-major', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0],
        paint: { 'line-color': C.contourMajor, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .8, 13, 1.3] } },

      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': C.water } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', minzoom: 8,
        paint: { 'line-color': C.waterEdge, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .4, 14, 1], 'line-opacity': .7 } },
      { id: 'river', type: 'line', source: 'omt', 'source-layer': 'waterway', filter: ['all', notTunnel, ['==', ['get', 'class'], 'river']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.river, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 6, .6, 10, 1.8, 15, 5] } },
      { id: 'stream', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 10, filter: ['all', notTunnel, ['!=', ['get', 'class'], 'river']],
        paint: { 'line-color': C.river, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, .4, 15, 1.6] } },

      { id: 'border-province', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': C.border, 'line-width': 1, 'line-dasharray': [4, 2, 1, 2] } },
      { id: 'border-country', type: 'line', source: 'omt', 'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': C.border, 'line-width': 1.6, 'line-dasharray': [5, 2] } },

      { id: 'trail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: roadClass(['path', 'track']), paint: { 'line-color': C.trail, 'line-width': 1.1, 'line-dasharray': [2, 1.5] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10,
        filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': C.rail, 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12,
        filter: roadClass(['minor', 'service']), layout: { 'line-cap': 'round' },
        paint: { 'line-color': C.roadMinor, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, .6, 16, 3] } },
      { id: 'road-secondary', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 9,
        filter: roadClass(['secondary', 'tertiary']), layout: { 'line-cap': 'round' },
        paint: { 'line-color': C.roadMinor, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, .6, 15, 4] } },
      { id: 'road-major-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 6,
        filter: roadClass(['motorway', 'trunk', 'primary']), layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.roadCase, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2, 10, 4, 15, 10] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 6,
        filter: roadClass(['motorway', 'trunk', 'primary']), layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .9, 10, 2.2, 15, 6.5] } },

      { id: 'contour-label', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 11, filter: ['>', ['get', 'level'], 0],
        layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
          'text-font': ['Noto Sans Regular'], 'text-size': 9.5 },
        paint: { 'text-color': C.contourText, 'text-halo-color': C.land, 'text-halo-width': 1.4 } },
      { id: 'road-label', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 12,
        filter: ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false],
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 10 },
        paint: { 'text-color': '#8D735E', 'text-halo-color': C.halo, 'text-halo-width': 1.4 } },
      { id: 'river-label', type: 'symbol', source: 'omt', 'source-layer': 'waterway', minzoom: 8.5, filter: lines,
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 13], 'text-letter-spacing': .08, 'symbol-spacing': 320 },
        paint: { 'text-color': C.waterText, 'text-halo-color': C.halo, 'text-halo-width': 1.5 } },
      { id: 'lake-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: points,
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 11.5, 'text-max-width': 8, 'text-letter-spacing': .05 },
        paint: { 'text-color': C.waterText, 'text-halo-color': 'rgba(154,203,220,.6)', 'text-halo-width': 1.2 } },
      { id: 'lake-label-line', type: 'symbol', source: 'omt', 'source-layer': 'water_name', filter: lines,
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-letter-spacing': .1 },
        paint: { 'text-color': C.waterText, 'text-halo-color': 'rgba(154,203,220,.6)', 'text-halo-width': 1.2 } },
      { id: 'park-label', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 6.5, filter: points,
        layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 11, 'text-transform': 'uppercase',
          'text-letter-spacing': .18, 'text-max-width': 10 },
        paint: { 'text-color': C.parkText, 'text-halo-color': C.halo, 'text-halo-width': 1.2 } },
      { id: 'village-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 10, filter: ['==', ['get', 'class'], 'village'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11 },
        paint: { 'text-color': C.text, 'text-halo-color': C.halo, 'text-halo-width': 1.5 } },
      { id: 'town-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 6.5, filter: ['==', ['get', 'class'], 'town'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 11, 12, 14] },
        paint: { 'text-color': C.text, 'text-halo-color': C.halo, 'text-halo-width': 1.6 } },
      { id: 'city-label', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, filter: ['==', ['get', 'class'], 'city'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 10, 16] },
        paint: { 'text-color': C.text, 'text-halo-color': C.halo, 'text-halo-width': 1.8 } },
      { id: 'province-label', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 7, filter: ['==', ['get', 'class'], 'state'],
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-transform': 'uppercase', 'text-letter-spacing': .3 },
        paint: { 'text-color': '#8E9479', 'text-halo-color': C.halo, 'text-halo-width': 1.2 } }
    ]
  };
}

/** The topo style on its own, for a plain MapLibre map (v0.157: the trip header's background). */
export const topoStyle = () => style(makeDem());

/**
 * The background map (v0.205.7): the same country with many more contour lines (every 10 m at the
 * zooms a trip fits in, a heavier line every 50 m), the water and hill shading, and nothing else: no
 * place names, labels, roads, rails or borders.
 */
export function topoLinesStyle() {
  const dem = makeDem();
  const st = style(dem);
  st.sources.contours.tiles = [dem.contourProtocolUrl({
    multiplier: 1,
    thresholds: { 5: [40, 200], 7: [20, 100], 8: [10, 50], 10: [10, 50], 12: [5, 25], 14: [5, 25] },
    contourLayer: 'contours', elevationKey: 'ele', levelKey: 'level', extent: 4096, buffer: 1
  })];
  const drop = /label|road|rail|trail|border|park-edge|towns/;
  st.layers = st.layers.filter((l: any) => l.type !== 'symbol' && !drop.test(l.id)).map((l: any) => {
    if (l.id === 'contour-minor') return { ...l, paint: { 'line-color': '#9CA286', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .45, 10, .7, 13, .9] } };
    if (l.id === 'contour-major') return { ...l, paint: { 'line-color': '#7C8366', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .9, 10, 1.3, 13, 1.6] } };
    if (l.id === 'hillshade') return { ...l, paint: { ...l.paint, 'hillshade-exaggeration': .22 } };
    return l;
  });
  return st;
}

/** The topo map as a Leaflet layer. */
export function topoLayer(): L.Layer {
  return maplibreGL({
    style: style(makeDem()),
    attributionControl: false,
    attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · Terrain: AWS Terrain Tiles',
  } as any) as unknown as L.Layer;
}
