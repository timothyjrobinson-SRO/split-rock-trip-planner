import { Linkify } from './ui';
import { QuarterDateTime, QuarterTime } from './TimePick';
import { useEffect, useState } from 'react';
import { geocode, hasCoords, placeUrl, type Place } from '../lib/places';
import type { YN } from '../lib/itinerary';
import { ViewOrEdit } from './ui';

/** One question card. Planner questions get a badge and show who answered. */
export function Q({ label, pq, by, hint, children }: { label: string; pq?: boolean; by?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className={'q' + (pq ? ' pq' : '')}>
      <div className="qlabel">
        {pq && <span className="pqtag" title="Planner question: the Planner sets this, but anyone can fill it in if it's blank">Planner</span>}
        {(() => { const m = /^(\d+)\.\s+(.*)$/.exec(label); return m ? <><span className="qnum" aria-hidden="true">{m[1]}</span><span>{m[2]}</span></> : <span>{label}</span>; })()}
        {by && <span className="muted small"> · answered by {by}</span>}
      </div>
      {hint && <div className="muted small">{hint}</div>}
      <div className="qbody">{children}</div>
    </div>
  );
}

export function YesNo({ value, onChange }: { value?: YN; onChange: (v: YN) => void }) {
  return (
    <div className="yn">
      <button className={value === 'yes' ? 'on yes' : ''} onClick={() => onChange(value === 'yes' ? '' : 'yes')}>Yes</button>
      <button className={value === 'no' ? 'on no' : ''} onClick={() => onChange(value === 'no' ? '' : 'no')}>No</button>
    </div>
  );
}

export function Choice({ value, options, onChange }: { value?: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o} className={'chip' + (value === o ? ' on' : '')} onClick={() => onChange(value === o ? '' : o)}>{o}</button>
      ))}
    </div>
  );
}

/**
 * A location: type an address or place name (or paste a Google Maps link), use the phone's
 * location, or pick a known spot. It's looked up on the map so routes and distances work.
 */
export function PlaceField({ value, onChange, presets = [], placeholder = 'Address, town or place name', noLocate }: { value?: Place; onChange: (p: Place) => void; presets?: Place[]; placeholder?: string; noLocate?: boolean }) {
  const [text, setText] = useState(value?.text || '');
  const [status, setStatus] = useState('');
  useEffect(() => setText(value?.text || ''), [value?.text]);
  const find = async (t = text) => {
    if (!t.trim()) return;
    setStatus('Looking up…');
    try {
      const pos = await geocode(t);
      if (pos) {
        onChange({ text: t.trim(), lat: pos[0], lng: pos[1] });
        setStatus('');
      } else {
        onChange({ text: t.trim() });
        setStatus("Couldn't find that on the map. Try adding the town, or paste a Google Maps link.");
      }
    } catch {
      onChange({ text: t.trim() });
      setStatus('Saved. (Map lookup is unavailable right now; it will still work as a Google Maps search.)');
    }
  };
  const here = () => {
    if (!navigator.geolocation) return setStatus('Location not available on this device.');
    setStatus('Getting your location…');
    navigator.geolocation.getCurrentPosition(
      (g) => {
        const p = { text: `${g.coords.latitude.toFixed(5)}, ${g.coords.longitude.toFixed(5)}`, lat: g.coords.latitude, lng: g.coords.longitude };
        setText(p.text);
        onChange(p);
        setStatus('');
      },
      (e) => setStatus('Could not get location: ' + e.message),
    );
  };
  return (
    <div className="placefield">
      <div className="row">
        <input value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => text !== (value?.text || '') && find()} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        {!noLocate && <button className="small" title="Use my current location" onClick={here}>📍</button>}
      </div>
      {presets.length > 0 && (
        <div className="chips">
          {presets.map((p) => (
            <button key={p.text} className={'chip' + (value?.text === p.text ? ' on' : '')} onClick={() => { setText(p.text); onChange(p); setStatus(''); }}>{p.text}</button>
          ))}
        </div>
      )}
      <div className="small">
        {hasCoords(value) ? <a href={placeUrl(value)} target="_blank" rel="noreferrer">✓ On the map</a> : value?.text ? <span className="warn">Not located yet</span> : null}
        {status && <span className="muted"> {status}</span>}
      </div>
    </div>
  );
}

/** Email check: something@something.tld */
export const emailError = (v: string) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : 'Enter a full email address, like name@example.com.');
/** Phone check: 10 digits (a leading 1 is allowed). Saved as 613-555-0100. */
export const phoneError = (v: string) => {
  const d = v.replace(/\D/g, '');
  return !v.trim() || d.length === 10 || (d.length === 11 && d[0] === '1') ? null : 'Enter a 10-digit phone number, like 613-555-0100.';
};
export const formatPhone = (v: string) => {
  const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : v.trim();
};

/** How a saved value reads when it isn't being edited. */
function showValue(v: string, type: string) {
  if (!v) return v;
  if (type === 'date') { const d = new Date(v + 'T12:00:00'); return isNaN(+d) ? v : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
  if (type === 'datetime-local') { const d = new Date(v); return isNaN(+d) ? v : d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  if (type === 'time') { const [h, m] = v.split(':').map(Number); if (isNaN(h)) return v; const d = new Date(); d.setHours(h, m || 0); return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  return <Linkify text={v} />;
}

/**
 * A saved answer reads as text with a pencil; tap to edit. Empty answers show the input.
 * Saves when the field is left.
 */
export function Field({ value, onSave, placeholder, type = 'text', className, validate }: { value?: string | number; onSave: (v: string) => void; placeholder?: string; type?: string; className?: string; validate?: (v: string) => string | null }) {
  const [v, setV] = useState(value == null ? '' : String(value));
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => setV(value == null ? '' : String(value)), [value]);
  const saved = value == null ? '' : String(value);
  // Times and dates with times use 15-minute pickers, saved as soon as they change.
  if (type === 'time' || type === 'datetime-local') {
    const pick = type === 'time'
      ? <QuarterTime className={className} value={saved} autoFocus={editing} onChange={(nv) => { setEditing(false); if (nv !== saved) onSave(nv); }} />
      : <QuarterDateTime className={className} value={saved} autoFocus={editing} onChange={(nv) => { if (nv !== saved) onSave(nv); }} />;
    return (
      <ViewOrEdit empty={!saved} editing={editing} setEditing={setEditing} label={placeholder} display={showValue(saved, type)}>
        {type === 'datetime-local' && editing ? <span className="qdt-wrap">{pick}<button type="button" className="text-btn small" onClick={() => setEditing(false)}>Done</button></span> : pick}
      </ViewOrEdit>
    );
  }
  const input = (
    <input className={className + (err ? ' invalid' : '')} type={type} value={v} placeholder={placeholder} aria-invalid={!!err} autoFocus={editing}
      onChange={(e) => { setV(e.target.value); if (err && validate && !validate(e.target.value)) setErr(null); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      onBlur={() => {
        const e = validate?.(v) || null;
        setErr(e);
        if (e) return;
        setEditing(false);
        if (v !== saved) onSave(type === 'tel' ? formatPhone(v) : v);
      }} />
  );
  const field = !validate ? input : <span className="fieldwrap">{input}{err && <span className="warn small fielderr">{err}</span>}</span>;
  return <ViewOrEdit empty={!saved || !!err} editing={editing} setEditing={setEditing} label={placeholder} display={showValue(saved, type)}>{field}</ViewOrEdit>;
}

/** Share a place or route to the phone's navigation app (or copy the link on a computer). */
export function NavButtons({ url, label = 'Open in Google Maps', title }: { url: string; label?: string; title?: string }) {
  const [copied, setCopied] = useState(false);
  if (!url) return null;
  return (
    <span className="navbtns">
      <a className="button small primary" href={url} target="_blank" rel="noreferrer">🧭 {label}</a>
      <button
        className="small"
        onClick={async () => {
          if (navigator.share) {
            try { await navigator.share({ title: title || 'Directions', url }); return; } catch { /* fall back to copy */ }
          }
          await navigator.clipboard?.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      >
        {copied ? 'Link copied' : '📲 Send to phone'}
      </button>
    </span>
  );
}
