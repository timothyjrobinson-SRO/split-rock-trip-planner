/** The whole trip as a list of days: travel to the river, days on the water, travel home. */
import type { Meta } from './trip';

export type CalDay = { kind: 'to' | 'river' | 'home'; label: string; date?: string; iso?: string };

const fmt = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const shift = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d; };

export function tripCalendar(meta: Pick<Meta, 'startDate' | 'days' | 'travelBefore' | 'travelAfter' | 'tripType'>): CalDay[] {
  const out: CalDay[] = [];
  const tb = Math.max(0, meta.travelBefore || 0);
  const ta = Math.max(0, meta.travelAfter || 0);
  const at = (n: number) => (meta.startDate ? { date: fmt(shift(meta.startDate, n)), iso: shift(meta.startDate, n).toISOString().slice(0, 10) } : {});
  for (let i = 0; i < tb; i++) out.push({ kind: 'to', label: tb === 1 ? 'Travel to the river' : `Travel to the river (day ${i + 1} of ${tb})`, ...at(i - tb) });
  const river = meta.tripType === 'Day Trip' ? 1 : Math.max(1, meta.days || 1);
  for (let i = 0; i < river; i++) {
    const label = meta.tripType === 'Day Trip' ? 'Day on the water'
      : i === 0 ? 'On the water, day 1 (put in)' : i === river - 1 ? `On the water, day ${i + 1} (take out)` : `On the water, day ${i + 1}`;
    out.push({ kind: 'river', label, ...at(i) });
  }
  for (let i = 0; i < ta; i++) out.push({ kind: 'home', label: ta === 1 ? 'Travel home' : `Travel home (day ${i + 1} of ${ta})`, ...at(river + i) });
  return out;
}

/** "Fri, Jun 5 to Tue, Jun 9", or '' when there are no dates yet. */
export function calendarRange(days: CalDay[]) {
  const d = days.filter((x) => x.date);
  if (!d.length) return '';
  return d.length === 1 ? d[0].date! : `${d[0].date} to ${d[d.length - 1].date}`;
}
