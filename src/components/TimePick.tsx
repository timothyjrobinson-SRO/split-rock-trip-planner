/**
 * Time pickers in 15-minute steps (v0.40). Browsers' own time pickers offer every minute, so these
 * use a plain list instead: 12:00 AM, 12:15 AM … 11:45 PM. Values stay in the same formats as before
 * ("HH:MM" for a time, "YYYY-MM-DDTHH:MM" for a date and time), so saved answers keep working.
 */
const QUARTERS: { v: string; label: string }[] = Array.from({ length: 96 }, (_, i) => {
  const h = Math.floor(i / 4), m = (i % 4) * 15;
  const v = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return { v, label: timeLabel(v) };
});

export function timeLabel(v: string) {
  const [h, m] = v.split(':').map(Number);
  if (isNaN(h)) return v;
  const ap = h < 12 ? 'AM' : 'PM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m || 0).padStart(2, '0')} ${ap}`;
}

export function QuarterTime({ value, onChange, className, label = 'Time', autoFocus, onBlur }: {
  value?: string; onChange: (v: string) => void; className?: string; label?: string; autoFocus?: boolean; onBlur?: () => void;
}) {
  const v = (value || '').slice(0, 5);
  const odd = v && !QUARTERS.some((q) => q.v === v);
  return (
    <select className={'qtime ' + (className || '')} value={v} aria-label={label} autoFocus={autoFocus} onBlur={onBlur} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a time…</option>
      {odd && <option value={v}>{timeLabel(v)}</option>}
      {QUARTERS.map((q) => <option key={q.v} value={q.v}>{q.label}</option>)}
    </select>
  );
}

/** A date and a 15-minute time. A date alone saves with 9:00 AM until a time is chosen. */
export function QuarterDateTime({ value, onChange, className, autoFocus }: { value?: string; onChange: (v: string) => void; className?: string; autoFocus?: boolean }) {
  const [d, t] = (value || '').split('T');
  return (
    <span className={'qdatetime ' + (className || '')}>
      <input type="date" value={d || ''} aria-label="Date" autoFocus={autoFocus} onChange={(e) => onChange(e.target.value ? `${e.target.value}T${(t || '09:00').slice(0, 5)}` : '')} />
      <QuarterTime value={t} onChange={(nt) => onChange(d ? `${d}T${nt || '09:00'}` : '')} />
    </span>
  );
}
