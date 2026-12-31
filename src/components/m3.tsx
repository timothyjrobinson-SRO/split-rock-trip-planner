/**
 * Material 3 building blocks, styled by src/design.css (see DESIGN-POLICY.md).
 * Dialog: full-screen on phones, centred on bigger screens. Menu: overflow (⋮) menu.
 * ListItem: one/two-line rows that open something. TextField: outlined field with a floating label.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatPhone } from './itin';

// ---------- Dialog ----------
let openDialogs = 0;
/** Open dialogs, newest last (v0.98): only the top one answers Esc and keeps Tab inside it. */
const dialogStack: symbol[] = [];

/**
 * A dialog for anything that isn't needed on the page itself: advanced options, editing a
 * section, adding a record. Phones get a full-screen dialog with a close button and one action
 * in the top bar; bigger screens get a centred dialog with its actions at the bottom.
 */
export function Dialog({ open, onClose, title, children, action, actionLabel = 'Done', supporting, wide, footer, closeX, xOnly }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode;
  /** Own buttons in place of the standard ones (step-by-step forms). */
  footer?: ReactNode;
  /** The confirming action. Defaults to closing (everything saves as you go). */
  action?: () => void; actionLabel?: string; supporting?: ReactNode; wide?: boolean;
  /** Show the close ✕ in the top corner on every screen size, not only on phones. */
  closeX?: boolean;
  /** v0.203.2: nothing to confirm (everything saves as you go): just the ✕, no Done/Close button. */
  xOnly?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    openDialogs++;
    const me = Symbol('dialog');
    dialogStack.push(me);
    document.documentElement.classList.add('dialog-open');
    const prev = document.activeElement as HTMLElement | null;
    // Focus the first field, or the dialog itself, once it's on screen.
    requestAnimationFrame(() => {
      const first = box.current?.querySelector<HTMLElement>('.dlg-body input:not([type=hidden]), .dlg-body select, .dlg-body textarea');
      (first || box.current)?.focus({ preventScroll: true });
    });
    const key = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== me) return;
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && box.current) {
        const f = [...box.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute('disabled') && x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      const i = dialogStack.indexOf(me);
      if (i >= 0) dialogStack.splice(i, 1);
      openDialogs--;
      if (!openDialogs) document.documentElement.classList.remove('dialog-open');
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const confirm = () => {
    (document.activeElement as HTMLElement | null)?.blur(); // commit the field being typed in
    setTimeout(() => (action ? action() : onClose()), 0);
  };
  return createPortal(
    <div className="dlg-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={'dlg' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="dlg-head">
          <button type="button" className={'icon-btn dlg-close' + (footer || closeX || xOnly ? ' always' : '')} aria-label="Close" onClick={onClose}>✕</button>
          <h2 id={titleId}>{title}</h2>
          {!footer && !xOnly && <button type="button" className="text-btn dlg-action-top" onClick={confirm}>{actionLabel}</button>}
        </header>
        {supporting && <p className="dlg-supporting">{supporting}</p>}
        <div className="dlg-body">{children}</div>
        {xOnly ? null : footer ? <footer className="dlg-foot custom">{footer}</footer> : (
          <footer className="dlg-foot">
            {action && <button type="button" className="text-btn" onClick={onClose}>Cancel</button>}
            <button type="button" className="filled" onClick={confirm}>{actionLabel}</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A button that opens a dialog with its content: the standard way to tuck advanced options away. */
export function DialogButton({ label, title, children, className = 'outlined', supporting, wide, icon }: {
  label: ReactNode; title: ReactNode; children: ReactNode; className?: string; supporting?: ReactNode; wide?: boolean; icon?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{icon && <span aria-hidden="true">{icon}</span>}{label}</button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} supporting={supporting} wide={wide}>{children}</Dialog>
    </>
  );
}

// ---------- Menu ----------
export type MenuItem = { label: ReactNode; onSelect: () => void; icon?: string; danger?: boolean; hidden?: boolean };

/** Overflow menu (⋮): secondary actions that would otherwise crowd a header or a card. */
export function Menu({ items, label = 'More actions', icon = '⋮', className = 'icon-btn' }: { items: MenuItem[]; label?: string; icon?: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', click);
    document.addEventListener('keydown', key);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('.menu-item')?.focus());
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key); };
  }, [open]);
  const shown = items.filter((i) => !i.hidden);
  if (!shown.length) return null;
  return (
    <div className="menu-wrap" ref={wrap}>
      <button type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}</button>
      {open && (
        <div className="menu" role="menu" onKeyDown={(e) => {
          const els = [...(e.currentTarget.querySelectorAll<HTMLElement>('.menu-item'))];
          const i = els.indexOf(document.activeElement as HTMLElement);
          if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
          if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
        }}>
          {shown.map((it, i) => (
            <button key={i} type="button" role="menuitem" className={'menu-item' + (it.danger ? ' danger' : '')} onClick={() => { setOpen(false); it.onSelect(); }}>
              {it.icon && <span className="mi-icon" aria-hidden="true">{it.icon}</span>}<span>{it.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Lists ----------
/** A list row: leading icon, headline, supporting text, and a trailing status. Opens something on tap. */
export function ListItem({ icon, headline, supporting, trailing, onClick, href }: {
  icon?: ReactNode; headline: ReactNode; supporting?: ReactNode; trailing?: ReactNode; onClick?: () => void; href?: string;
}) {
  const inner = (
    <>
      {icon && <span className="li-lead" aria-hidden="true">{icon}</span>}
      <span className="li-text"><span className="li-head">{headline}</span>{supporting && <span className="li-sup">{supporting}</span>}</span>
      {trailing !== undefined && <span className="li-trail">{trailing}</span>}
      {(onClick || href) && <span className="li-chev" aria-hidden="true" />}
    </>
  );
  if (href) return <a className="li" href={href}>{inner}</a>;
  if (onClick) return <button type="button" className="li" onClick={onClick}>{inner}</button>;
  return <div className="li">{inner}</div>;
}

export function List({ children, label }: { children: ReactNode; label?: ReactNode }) {
  return (
    <div className="m3-list-group">
      {label && <h3 className="list-label">{label}</h3>}
      <div className="m3-list" role="list">{children}</div>
    </div>
  );
}

// ---------- Text field ----------
/**
 * Outlined text field with a floating label and supporting text. Saves on blur, so typing is
 * never interrupted; validation shows under the field. Pass `autoComplete` so browsers can fill it.
 */
export function TextField({ label, value, onSave, onInput, type = 'text', supporting, validate, autoComplete, inputMode, required, multiline, placeholder }: {
  label: string; value?: string | number; onSave: (v: string) => void; onInput?: (v: string) => void; type?: string; supporting?: ReactNode;
  validate?: (v: string) => string | null; autoComplete?: string; inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'url' | 'search';
  required?: boolean; multiline?: boolean; placeholder?: string;
}) {
  const [v, setV] = useState(value == null ? '' : String(value));
  const [err, setErr] = useState<string | null>(null);
  const id = useId();
  useEffect(() => setV(value == null ? '' : String(value)), [value]);
  const commit = () => {
    const e = v.trim() ? validate?.(v) || null : null;
    setErr(e);
    const out = type === 'tel' && v.trim() ? formatPhone(v) : v;
    if (!e && out !== String(value ?? '')) onSave(out.trim());
  };
  const common = {
    id, value: v, placeholder: placeholder || ' ', 'aria-invalid': !!err || undefined, 'aria-describedby': supporting || err ? id + '-s' : undefined,
    autoComplete, onChange: (e: { target: { value: string } }) => { setV(e.target.value); onInput?.(e.target.value); if (err && validate && !validate(e.target.value)) setErr(null); },
    onBlur: commit,
  };
  return (
    <div className={'tf' + (err ? ' error' : '') + (multiline ? ' multi' : '') + (placeholder ? ' has-ph' : '')}>
      {multiline ? <textarea {...common} rows={3} /> : <input {...common} type={type} inputMode={inputMode} />}
      <label htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>
      {(err || supporting) && <div className="tf-sup" id={id + '-s'}>{err || supporting}</div>}
    </div>
  );
}

// ---------- Progress ----------
export function LinearProgress({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return <div className="lin-prog" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: pct + '%' }} /></div>;
}
