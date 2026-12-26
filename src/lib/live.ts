/**
 * Live readings (water level, weather, fire danger) kept on the device: each successful load is
 * saved in localStorage, so the last readings still show with no cell service.
 */
import { useEffect, useState } from 'react';

export const CWFIS = 'https://cwfis.cfs.nrcan.gc.ca/geoserver/public/wms';
export const FIRE_CLASSES = ['Low', 'Moderate', 'High', 'Very high', 'Extreme'];
export const FIRE_COLORS = ['#2e7d32', '#1976d2', '#f9a825', '#ef6c00', '#c62828'];

export type Fire = { value: number | null; label: string | null };

/** Fire danger rating at a point from the Canadian Wildland Fire Information System (NRCan). */
export async function fetchFire([lat, lng]: [number, number]): Promise<Fire> {
  const d = 0.01;
  // v0.107: when the service answers but has no rating for this spot (usual outside fire season), that's
  // "no current danger", not an error. Only a service that can't be reached at all is an error.
  let answered = false;
  for (const layer of ['public:fdr_current', 'public:fdr']) {
    const q = new URLSearchParams({
      service: 'WMS', version: '1.1.1', request: 'GetFeatureInfo', layers: layer, query_layers: layer,
      srs: 'EPSG:4326', bbox: `${lng - d},${lat - d},${lng + d},${lat + d}`, width: '3', height: '3', x: '1', y: '1',
      info_format: 'application/json',
    });
    try {
      const j = await (await fetch(`${CWFIS}?${q}`)).json();
      answered = true;
      const props = j.features?.[0]?.properties || {};
      const raw = Object.values(props).find((v) => typeof v === 'number') as number | undefined;
      if (raw != null && raw >= 0) {
        // CWFIS classes: 0 Low, 1 Moderate, 2 High, 3 Very high, 4 Extreme
        return { value: raw, label: FIRE_CLASSES[Math.max(0, Math.min(4, Math.round(raw)))] };
      }
    } catch {
      /* try next layer */
    }
  }
  if (answered) return { value: -1, label: '' };
  throw new Error('Fire danger service unavailable');
}

export function cached<T>(key: string): { at: string; data: T } | null {
  try {
    return JSON.parse(localStorage.getItem('srtp:crit:' + key) || 'null');
  } catch {
    return null;
  }
}
export function keep(key: string, data: unknown) {
  try {
    localStorage.setItem('srtp:crit:' + key, JSON.stringify({ at: new Date().toISOString(), data }));
  } catch {
    /* storage full: skip */
  }
}

/** Load live data, falling back to (and showing) the last copy saved on this device. */
export function useLive<T>(key: string, load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; at: string | null; stale: boolean; error: string }>(() => {
    const c = cached<T>(key);
    return { data: c?.data ?? null, at: c?.at ?? null, stale: !!c, error: '' };
  });
  const run = () =>
    load()
      .then((data) => {
        keep(key, data);
        setState({ data, at: new Date().toISOString(), stale: false, error: '' });
      })
      .catch((e) => setState((s) => ({ ...s, error: String(e?.message || e) })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(), deps);
  return { ...state, reload: run };
}

export const ago = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 2 ? 'just now' : m < 120 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

/** "6:12 AM" from an Open-Meteo local time like 2026-07-10T06:12. */
export const clock = (t?: string) => {
  if (!t) return '—';
  const [h, m] = t.slice(11, 16).split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
