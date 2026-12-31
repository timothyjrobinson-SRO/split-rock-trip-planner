import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DialogButton } from './m3';
import { Comments, ThreadBadge } from './Comments';
import type { InfoItem } from '../data/rivers';
import { safeUrl } from '../lib/safe';

/** Text input that saves on blur, so typing doesn't spam the shared database. */
/** The small pencil shown next to saved content. */
/** A painter's palette (Edit theme, v0.201). */
export function PaletteIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" /></svg>;
}

export function EditIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>;
}

/**
 * Saved content reads as text with a small edit pencil; the input appears only after someone
 * chooses to edit. Empty values show the input straight away, ready to fill in.
 */
export function ViewOrEdit({ display, empty, editing, setEditing, children, label }: {
  display: ReactNode; empty: boolean; editing: boolean; setEditing: (v: boolean) => void; children: ReactNode; label?: string;
}) {
  if (editing || empty) return <>{children}</>;
  return (
    <span className="viewval">
      <span className="vv-text" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) return; setEditing(true); }}>{display}</span>
      <button type="button" className="edit-ic" aria-label={label ? `Edit ${label}` : 'Edit'} title="Edit" onClick={() => setEditing(true)}><EditIcon /></button>
    </span>
  );
}

export function Editable({ value, onSave, multiline, placeholder, className }: { value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string; className?: string }) {
  const [v, setV] = useState(value);
  const [editing, setEditing] = useState(false);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(value);
  }, [value]);
  const props = {
    value: v,
    placeholder,
    className,
    autoFocus: editing,
    onFocus: () => (focused.current = true),
    onChange: (e: any) => setV(e.target.value),
    onBlur: () => {
      focused.current = false;
      setEditing(false);
      if (v !== value) onSave(v);
    },
  };
  return (
    <ViewOrEdit empty={!value} editing={editing} setEditing={setEditing} label={placeholder}
      display={multiline ? <span className="prewrap"><Linkify text={value} /></span> : <Linkify text={value} />}>
      {multiline ? <textarea rows={Math.max(3, v.split('\n').length + 1)} {...props} /> : <input {...props} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />}
    </ViewOrEdit>
  );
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

export function Linkify({ text }: { text?: string | number }) {
  // v0.133: web addresses in any note turn into links (http, https or www.). Trailing punctuation
  // stays outside the link, and clicking a link doesn't start editing the field.
  const str = text == null ? '' : String(text);
  const parts = str.split(/((?:https?:\/\/|www\.)[^\s<]+)/gi);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p ? <span key={i}>{p}</span> : null;
        const m = p.match(/^(.*?)([.,;:!?)\]'"]*)$/);
        const url = m ? m[1] : p;
        const tail = m ? m[2] : '';
        const href = /^www\./i.test(url) ? 'https://' + url : url;
        return <span key={i}><a href={safeUrl(href)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{url}</a>{tail}</span>;
      })}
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

/**
 * A person picker that looks like text (v0.102): the name, or "+ Pick" in pink, with the native list
 * opening on tap. The select sits invisibly over the text, so there's no always-visible field.
 */
export function PersonPick({ value, onChange, people, empty = '+ Pick', label }: { value?: string; onChange: (v: string) => void; people: { id: string; name: string }[]; empty?: string; label: string }) {
  const name = people.find((p) => p.id === value)?.name;
  return (
    <label className={'personpick' + (name ? ' set' : '')}>
      <span>{name ? name.split(' ')[0] : empty}</span><span className="pp-caret" aria-hidden="true">▾</span>
      <select aria-label={label} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Nobody yet</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  );
}

export function dayLabel(start: string, day: number) {
  if (!start) return `Day ${day + 1}`;
  const d = new Date(start + 'T12:00:00');
  d.setDate(d.getDate() + day);
  return `Day ${day + 1} · ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
}

// ---------- Layout building blocks (v0.19 redesign) ----------

/**
 * A page section: a clear heading, an optional one-line lead, and the content.
 * `collapsible` sections start closed unless `defaultOpen`, and show `summary` while closed.
 */
export function Section({ title, icon, lead, actions, children, collapsible, defaultOpen, summary, className, id, thread }: {
  title: ReactNode; icon?: string; lead?: ReactNode; actions?: ReactNode; children?: ReactNode;
  collapsible?: boolean; defaultOpen?: boolean; summary?: ReactNode; className?: string; id?: string;
  /** Adds a collapsed comments drop-down at the bottom: [thread key, label shown in notifications]. */
  thread?: [string, string];
}) {
  const talk = thread ? <Comments thread={thread[0]} label={thread[1]} /> : null;
  const head = (
    <>
      <span className="sec-title">{icon && <span className="sec-icon" aria-hidden="true">{icon}</span>}{title}</span>
      {collapsible && summary !== undefined && <span className="sec-summary">{summary}</span>}
      {collapsible && thread && <ThreadBadge thread={thread[0]} />}
    </>
  );
  if (collapsible) {
    return (
      <details className={'card sec collapsible ' + (className || '')} open={defaultOpen} id={id}>
        <summary className="sec-head"><h2>{head}</h2><span className="chev" aria-hidden="true" /></summary>
        <div className="sec-body">
          {lead && <p className="lead">{lead}</p>}
          {children}
          {actions && <div className="sec-actions">{actions}</div>}
          {talk}
        </div>
      </details>
    );
  }
  return (
    <section className={'card sec ' + (className || '')} id={id}>
      <div className="sec-head"><h2>{head}</h2>{actions && <div className="sec-actions top">{actions}</div>}</div>
      {lead && <p className="lead">{lead}</p>}
      {children}
      {talk}
    </section>
  );
}

/**
 * Advanced options and explanations: a quiet text button that opens them in a dialog, so the page
 * itself only shows what most people need. `defaultOpen` keeps them inline instead (used when the
 * options are the next thing to fill in, e.g. trip dates that aren't set yet).
 */
export function More({ label = 'More options', children, defaultOpen, hint }: { label?: ReactNode; children: ReactNode; defaultOpen?: boolean; hint?: ReactNode }) {
  if (defaultOpen) {
    return (
      <details className="more" open>
        <summary><span className="more-label">{label}</span>{hint && <span className="more-hint">{hint}</span>}</summary>
        <div className="more-body">{children}</div>
      </details>
    );
  }
  return (
    <div className="more">
      <DialogButton className="text-btn more-btn" label={<>{label}{hint && <span className="more-hint">{hint}</span>}</>} title={label} wide>
        {children}
      </DialogButton>
    </div>
  );
}

/** A form field: label above, optional help below the label, then the control. */
export function Field({ label, help, children, optional }: { label: ReactNode; help?: ReactNode; children: ReactNode; optional?: boolean }) {
  return (
    <label className="field">
      <span className="field-label">{label}{optional && <span className="opt"> (optional)</span>}</span>
      {help && <span className="field-help">{help}</span>}
      {children}
    </label>
  );
}

/** The standard Split Rock wave loader. */
export function Loader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="sro-loader" role="status" aria-label={label}>
      <svg viewBox="0 0 132 44" aria-hidden="true"><path className="lw" d="M-4,12 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw b" d="M-4,24 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw c" d="M-4,36 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /></svg>
    </div>
  );
}

/** Wording for the credit pop-up. It must stay true for this app. */
export const CREDIT_TEXT = "This tool was designed by SRO using Anthropic's Claude to code it.";

/** "How was this made?" credit, standard on every public Split Rock tool. */
export function Credit({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="credit" ref={box}>
      <button type="button" className="credit-link" aria-haspopup="dialog" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>How was this made?</button>
      {open && (
        <div className="credit-pop" role="dialog" aria-label="How this was made">
          <button type="button" className="credit-close" aria-label="Close" onClick={() => setOpen(false)}>&times;</button>
          {text}
        </div>
      )}
    </div>
  );
}
