import { useEffect, useRef, useState } from 'react';
import type { InfoItem } from '../data/rivers';
import { safeUrl } from '../lib/safe';

/** Text input that saves on blur, so typing doesn't spam the shared database. */
export function Editable({ value, onSave, multiline, placeholder, className }: { value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string; className?: string }) {
  const [v, setV] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value);
  }, [value]);
  const props = {
    value: v,
    placeholder,
    className,
    onFocus: () => (focused.current = true),
    onChange: (e: any) => setV(e.target.value),
    onBlur: () => {
      focused.current = false;
      if (v !== value) onSave(v);
    },
  };
  return multiline ? <textarea rows={Math.max(3, v.split('\n').length + 1)} {...props} /> : <input {...props} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />;
}

export function InfoList({ items }: { items: InfoItem[] }) {
  return (
    <ul className="info">
      {items.map((i) => (
        <li key={i.name}>
          {i.url ? (
            <a href={safeUrl(i.url)} target="_blank" rel="noreferrer">
              {i.name}
            </a>
          ) : (
            <strong>{i.name}</strong>
          )}
          {i.phone && (
            <>
              {' '}
              <a href={`tel:${i.phone}`}>{i.phone}</a>
            </>
          )}
          {i.unverified && <span className="tag" title="From a public listing; check before relying on it">check</span>}
          {i.detail && <div className="muted">{i.detail}</div>}
        </li>
      ))}
    </ul>
  );
}

export function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={safeUrl(p)} target="_blank" rel="noreferrer">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export const money = (n: number) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2);

export function PersonSelect({ value, onChange, people, placeholder = 'Unassigned' }: { value?: string; onChange: (v: string) => void; people: { id: string; name: string }[]; placeholder?: string }) {
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

export function dayLabel(start: string, day: number) {
  if (!start) return `Day ${day + 1}`;
  const d = new Date(start + 'T12:00:00');
  d.setDate(d.getDate() + day);
  return `Day ${day + 1} · ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
}
