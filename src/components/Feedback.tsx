/**
 * The small "Ideas & bugs" button in the bottom-right corner of every page (v0.73), and the box it opens.
 *
 * Pressing it first takes a picture of what's on screen (drawn from the page itself, so nothing to install
 * and no permission to grant), then opens the box: Bug or Idea, how bad, a title and the words, with the
 * picture attached (untick to leave it off, or paste or pick your own instead). The app version, the page
 * and the device go along with it. The card lands on the board (#/feedback) with an ID like B-3 or I-7.
 */
import { cropImage } from './Cropper';
import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { Dialog } from './m3';
import { go, useHash } from '../lib/useHash';
import { FB_SEV, fbAdd, fbContext, isFbStaff, type FbType } from '../lib/feedback';

/** A picture of the part of the page you're looking at, as a JPEG data URL (or null if it can't be drawn). */
export async function capturePage(): Promise<string | null> {
  try {
    const { domToCanvas } = await import('modern-screenshot');
    const W = innerWidth, H = innerHeight, sx = scrollX, sy = scrollY;
    const scale = Math.min(1, 1400 / W);
    const full = await domToCanvas(document.documentElement, {
      scale,
      backgroundColor: '#ffffff',
      // Leave out the feedback button itself, and anything that can't be drawn without asking another site.
      filter: (n) => !(n instanceof HTMLElement && (n.classList.contains('fbfab') || n.classList.contains('fb-skip'))),
      fetch: { requestInit: { mode: 'cors' }, placeholderImage: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=' },
      timeout: 8000,
    });
    const out = document.createElement('canvas');
    out.width = Math.round(W * scale); out.height = Math.round(H * scale);
    const g = out.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
    g.drawImage(full, Math.round(sx * scale), Math.round(sy * scale), out.width, out.height, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}

/** Shrinks a picked or pasted picture to a reasonable size for the board. */
function fileToJpeg(f: File): Promise<string> {
  return new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => bad(new Error('That picture could not be read'));
    img.src = URL.createObjectURL(f);
  });
}

export function FeedbackButton() {
  const parts = useHash();
  const [open, setOpen] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ id: string } | null>(null);
  const onBoard = parts[0] === 'feedback' || parts[0] === 'shed-pick';
  const start = async () => {
    if (busy) return;
    setBusy(true);
    const pic = await capturePage();
    setShot(pic);
    setBusy(false);
    setOpen(true);
  };
  // The board's own + button opens the same box.
  useEffect(() => {
    const on = () => { setShot(null); setOpen(true); };
    window.addEventListener('srtp:fbOpen', on);
    return () => window.removeEventListener('srtp:fbOpen', on);
  }, []);
  return (
    <>
      {!onBoard && !open && (
        <button type="button" className={'fbfab' + (busy ? ' busy' : '')} onClick={start} aria-label="Send an idea or report a bug" title="Ideas & bugs">
          {busy ? <span className="fbfab-spin" aria-hidden="true" /> : (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z" /><path d="M12 7.5v4M12 13.6v.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          )}
        </button>
      )}
      {open && <FeedbackBox shot={shot} onClose={() => setOpen(false)} onSent={(id) => { setOpen(false); setToast({ id }); setTimeout(() => setToast(null), 6000); }} />}
      {toast && (
        <div className="fb-toast fb-skip" role="status">
          Thanks! Sent as <strong>{toast.id}</strong>.
          {!onBoard && isFbStaff() && <button type="button" className="text-btn" onClick={() => { setToast(null); window.open(location.href.split('#')[0] + '#/feedback', '_blank', 'noopener'); }}>See the board</button>}
        </div>
      )}
    </>
  );
}

function FeedbackBox({ shot, onClose, onSent }: { shot: string | null; onClose: () => void; onSent: (id: string) => void }) {
  const [type, setType] = useState<FbType>(() => (localStorage.getItem('srtp:fbType') === 'idea' ? 'idea' : 'bug'));
  const [sev, setSev] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [pic, setPic] = useState<string | null>(shot);
  const [usePic, setUsePic] = useState(!!shot);
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const ctx = useRef(fbContext()).current;
  const fileRef = useRef<HTMLInputElement>(null);
  const txt = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setTimeout(() => txt.current?.focus(), 80); }, []);
  const pickType = (t: FbType) => { setType(t); try { localStorage.setItem('srtp:fbType', t); } catch { /* ignore */ } };
  const addFile = async (f0?: File | null) => {
    if (!f0 || !f0.type.startsWith('image/')) return;
    const f = (await cropImage(f0))!;
    try { setPic(await fileToJpeg(f)); setUsePic(true); } catch (e) { setErr((e as Error).message); }
  };
  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.items].find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
    if (f) { e.preventDefault(); addFile(f); }
  };
  const send = async () => {
    if (sending) return;
    if (!title.trim() && !text.trim()) { setErr('Write something first.'); return; }
    setSending(true); setErr('');
    try {
      const c = await fbAdd({ type, sev: type === 'bug' ? sev : '', title: title.trim(), text: text.trim(), img: usePic && pic ? pic : undefined, ...ctx });
      onSent(c.id);
    } catch (e) {
      setErr((e as Error).message || 'Could not send. Try again.');
      setSending(false);
    }
  };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); pickType('bug'); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'i' || e.key === 'I')) { e.preventDefault(); pickType('idea'); }
    else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
  };
  return (
    <Dialog open title="Ideas & bugs" onClose={onClose} footer={<>
      <span className="spacer" />
      <button type="button" className="text-btn" onClick={onClose}>Cancel</button>
      <button type="button" className="filled" disabled={sending} onClick={send}>{sending ? 'Sending…' : 'Send'}</button>
    </>}>
      <div className="fbbox fb-skip" onPaste={onPaste}>
        <div className="seg fb-type" role="radiogroup" aria-label="Bug or idea">
          <button type="button" role="radio" aria-checked={type === 'bug'} className={type === 'bug' ? 'on' : ''} onClick={() => pickType('bug')}>🐞 Bug</button>
          <button type="button" role="radio" aria-checked={type === 'idea'} className={type === 'idea' ? 'on' : ''} onClick={() => pickType('idea')}>💡 Idea</button>
        </div>
        {type === 'bug' && (
          <div className="fb-sev" role="radiogroup" aria-label="How bad is it">
            {FB_SEV.map((s) => <button key={s.id} type="button" role="radio" aria-checked={sev === s.id} className={'chip' + (sev === s.id ? ' on' : '')} onClick={() => setSev(sev === s.id ? '' : s.id)}>{s.label}</button>)}
          </div>
        )}
        <label className="field"><span className="field-label">Title (optional)</span><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onKeyDown={keys} /></label>
        <label className="field"><span className="field-label">{type === 'bug' ? 'What went wrong?' : 'Your idea'}</span>
          <textarea ref={txt} value={text} maxLength={5000} rows={4} onChange={(e) => setText(e.target.value)} onKeyDown={keys}
            placeholder={type === 'bug' ? 'What you did, what happened, and what you expected' : 'What would make the planner better?'} />
        </label>
        <div className="fb-pic">
          {pic ? (
            <>
              <label className="check"><input type="checkbox" checked={usePic} onChange={(e) => setUsePic(e.target.checked)} /> Include this picture</label>
              <img src={pic} alt="Picture to send" className={usePic ? '' : 'off'} />
              <button type="button" className="text-btn small" onClick={() => fileRef.current?.click()}>Use a different picture</button>
            </>
          ) : (
            <button type="button" className="text-btn small" onClick={() => fileRef.current?.click()}>+ Add a picture</button>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { addFile(e.target.files?.[0]); e.target.value = ''; }} />
          <span className="muted small fb-pastehint">You can also paste a screenshot here.</span>
        </div>
        <p className="muted small fb-ctx">Also sent: {[ctx.ver, ctx.page, ctx.device].filter(Boolean).join(' · ')}</p>
        {err && <p className="error small" role="alert">{err}</p>}
        <p className="muted small fb-keys">Enter sends · Shift+Enter for a new line</p>
      </div>
    </Dialog>
  );
}
