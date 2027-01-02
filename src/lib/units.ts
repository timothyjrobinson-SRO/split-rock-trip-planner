/**
 * Units (v0.192): kilometres and metres by default; miles and feet for anyone who picks them in their
 * profile (Measurements). Every distance and wind speed shown in the app goes through these.
 */
import { myProfileId, profileStore } from './profile';

export type Units = 'metric' | 'imperial';
export function myUnits(): Units {
  try {
    const id = myProfileId();
    const p = id ? profileStore().get<{ units?: Units }>('profile', id) : undefined;
    return p?.units === 'imperial' ? 'imperial' : 'metric';
  } catch { return 'metric'; }
}
const MI = 0.621371;
const trim = (n: number, d: number) => n.toFixed(d);

/** A distance: 850 m / 3.4 km, or 900 ft / 2.1 mi. `digits` is for the km or mi figure. */
export function fmtDist(km: number, digits = 1): string {
  if (!isFinite(km)) return '';
  if (myUnits() === 'imperial') {
    const mi = km * MI;
    if (mi < 0.25) return `${Math.round((km * 3280.84) / 10) * 10} ft`;
    return `${trim(mi, digits)} mi`;
  }
  return km < 1 ? `${Math.round(km * 1000)} m` : `${trim(km, digits)} km`;
}
/** A distance rounded to whole units, for estimates ("about 344 km"). */
export const fmtDistRound = (km: number) => (myUnits() === 'imperial' ? `${Math.round(km * MI)} mi` : `${Math.round(km)} km`);
/** Just the unit word for distances. */
export const distUnit = () => (myUnits() === 'imperial' ? 'mi' : 'km');
/** A speed (wind, paddling): km/h or mph. */
export function fmtSpeed(kmh: number): string {
  return myUnits() === 'imperial' ? `${Math.round(kmh * MI)} mph` : `${Math.round(kmh)} km/h`;
}
export const speedUnit = () => (myUnits() === 'imperial' ? 'mph' : 'km/h');
export const toDisplaySpeed = (kmh: number) => (myUnits() === 'imperial' ? kmh * MI : kmh);
export const fromDisplaySpeed = (v: number) => (myUnits() === 'imperial' ? v / MI : v);
/** A spot along the river: "km 65.6" (or "mi 40.8"). */
export const fmtAt = (km: number) => (myUnits() === 'imperial' ? `mi ${(km * MI).toFixed(1)}` : `km ${km.toFixed(1)}`);
export const toDisplayDist = (km: number) => (myUnits() === 'imperial' ? km * MI : km);
/** A distance someone typed in km ("85", "80-90", "About 85"), with its unit. Text that already names a unit is left as it is. */
export function withDistUnit(typed: string): string {
  const t = typed.trim();
  if (!/\d$/.test(t) || /\d\s*(km|kilomet|mi\b|mile)/i.test(t)) return t;
  const own = myUnits() === 'imperial' ? t.replace(/\d[\d,]*(\.\d+)?/g, (n) => String(Math.round(Number(n.replace(/,/g, '')) * MI))) : t;
  return `${own} ${distUnit()}`;
}
