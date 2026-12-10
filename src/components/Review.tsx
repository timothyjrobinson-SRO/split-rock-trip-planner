import { useEffect, useRef, useState } from 'react';
import { VERSION_LABEL } from '../version';
import { myProfileId, profileStore, type Profile } from '../lib/profile';
import { uid } from '../lib/store';

/**
 * Review mode: click anything on any screen and leave a note ("bigger font", "change the options").
 * Notes are pinned to the element, listed by screen, and can be copied as one list.
 * In the shared preview they are also saved to the artifact's database, so Claude can read them directly.
 */
export type ReviewNote = {
  id: string;
  n: number;
  hash: string;
  screen: string;
  path: string;
  what: string;
  where: string;
  kind: string[];
  text: string;
  who: string;
  at: string;
  version: string;
};

const KEY = 'srtp:reviewNotes';
const QUICK = ['Bigger text', 'Smaller text', 'Change the wording', 'Change the options', 'Change the colour', 'Move it', 'Remove it', 'Add something here', 'Something is wrong'];

const load = (): ReviewNote[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const store = (l: ReviewNote[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* storage unavailable */ } };

/** The artifact database, when the page runs as a shared preview (null otherwise). */
let dbPromise: Promise<any> | null = null;
function sharedDb(): Promise<any> {
  if (!dbPromise) {
    const c = (window as any).claude;
    dbPromise = c?.use ? Promise.race([c.use('db').catch(() => null), new Promise((r) => setTimeout(() => r(null), 10000))]) : Promise.resolve(null);
  }
  return dbPromise;
}
const inSharedPreview = () => !!(window as any).claude?.use;
/** Set in a reviewer's own copy (v0.17.1), so each note says who left it. */
const REVIEWER: string | undefined = (window as any).SRTP_REVIEWER || undefined;
const INTRO_KEY = 'srtp:reviewIntroSeen';

const isUi = (el: Element | null) => !!el?.closest('[data-review-ui]');
const clean = (s?: string | null, n = 70) => { const t = (s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/** A stable-enough CSS path to find the element again. */
function cssPath(el: Element): string {
  const parts: string[] = [];
  let e: Element | null = el;
  while (e && e !== document.body && e.id !== 'root') {
    const tag = e.tagName.toLowerCase();
    const parent: Element | null = e.parentElement;
    const same = parent ? Array.from(parent.children).filter((c) => c.tagName === e!.tagName) : [];
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(e) + 1})` : tag);
    e = parent;
  }
  return (e?.id === 'root' ? '#root > ' : '') + parts.join(' > ');
}

/** Plain-words description of an element: what it is and where it sits. */
function describe(el: Element): { what: string; where: string } {
  const tag = el.tagName.toLowerCase();
  const own = clean((el as HTMLInputElement).placeholder || el.getAttribute('aria-label') || (el as HTMLElement).innerText || (el as HTMLInputElement).value, 60);
  const kind =
    tag === 'button' || el.classList.contains('button') ? 'Button' :
    tag === 'a' ? 'Link' :
    tag === 'input' ? ((el as HTMLInputElement).type === 'checkbox' ? 'Checkbox' : 'Text box') :
    tag === 'select' ? 'Drop-down' :
    tag === 'textarea' ? 'Text box' :
    /^h[1-4]$/.test(tag) ? 'Heading' :
    tag === 'svg' || tag === 'img' || tag === 'canvas' ? 'Picture' :
    el.classList.contains('q') ? 'Question' :
    el.classList.contains('card') || tag === 'section' ? 'Section' :
    tag === 'label' ? 'Option' : tag === 'li' ? 'List item' : tag === 'nav' ? 'Menu' : 'Text';
  const q = clean(el.closest('.q')?.querySelector('.qlabel')?.textContent, 80);
  const sec = clean(el.closest('section, .card')?.querySelector('h1, h2, h3')?.textContent, 60);
  const where = [q && q !== own ? `question "${q}"` : '', sec && sec !== own ? `section "${sec}"` : ''].filter(Boolean).join(', in ');
  return { what: own ? `${kind}: "${own}"` : kind, where };
}

function screenName(): string {
  const words = (el: Element | null) => (el ? (el.children.length ? Array.from(el.childNodes).map((c) => c.textContent?.trim()).filter(Boolean).join(' ') : el.textContent) : '') || '';
  const sub = words(document.querySelector('.subtabs button.active'));
  const tab = words(document.querySelector('.tabs button.active'));
  if (tab) return clean([tab, sub].filter(Boolean).join(' › '), 80);
  const h = document.querySelector('#root h1, #root h2')?.textContent;
  const hash = location.hash.replace(/^#\/?/, '');
  if (!hash) return 'Home';
  if (hash.startsWith('plan-trip')) return 'Plan Your Trip';
  if (hash.startsWith('profile')) return 'Profile';
  return clean(h || hash, 60);
}

/** Pick the meaningful element for a click (the button, not the icon inside it). */
const pick = (t: Element) => (t.closest('svg') as Element | null) || t.closest('button, a, input, select, textarea, label, h1, h2, h3, h4, li, img, p, td, th, .tag, .pill') || t;

export function Review() {
  const [on, setOn] = useState(false);
  const [notes, setNotes] = useState<ReviewNote[]>(load);
  const [hover, setHover] = useState<DOMRect | null>(null);
  const [draft, setDraft] = useState<{ el: Element; note: Partial<ReviewNote> } | null>(null);
  const [list, setList] = useState(false);
  const [tick, setTick] = useState(0);
  const [shared, setShared] = useState<'unknown' | 'yes' | 'no'>(inSharedPreview() ? 'unknown' : 'no');
  const [copied, setCopied] = useState('');
  const [intro, setIntro] = useState(() => { try { return !!REVIEWER && !localStorage.getItem(INTRO_KEY); } catch { return !!REVIEWER; } });
  const closeIntro = (start: boolean) => { setIntro(false); try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* */ } if (start) setOn(true); };
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => { if (on && shared === 'unknown') sharedDb().then((db) => setShared(db ? 'yes' : 'no')); }, [on, shared]);
  // In the review copy, notes saved on another device (or before a reload) come back from the shared list.
  useEffect(() => {
    let live = true;
    sharedDb().then((db) => db?.collection('reviewNotes').get().then((snap: any) => {
      if (!live) return;
      const remote = (snap.docs || []).map((d: any) => d.data()).filter((x: any) => x && x.id) as ReviewNote[];
      if (!remote.length) return;
      setNotes((cur) => { const ids = new Set(cur.map((x) => x.id)); const merged = [...cur, ...remote.filter((x) => !ids.has(x.id))].sort((x, y) => x.n - y.n); store(merged); return merged; });
      setShared('yes');
    }).catch(() => undefined));
    return () => { live = false; };
  }, []);
  useEffect(() => { document.body.classList.toggle('reviewing', on); }, [on]);

  // While reviewing: outline what's under the pointer, and a click opens a note instead of using the app.
  useEffect(() => {
    if (!on) return;
    const move = (e: MouseEvent) => {
      if (draftRef.current) return;
      const t = e.target as Element;
      setHover(isUi(t) ? null : pick(t).getBoundingClientRect());
    };
    const click = (e: MouseEvent) => {
      const t = e.target as Element;
      if (isUi(t)) return;
      e.preventDefault();
      e.stopPropagation();
      if (draftRef.current) return;
      const el = pick(t);
      setHover(null);
      setDraft({ el, note: { kind: [], text: '' } });
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (draftRef.current) setDraft(null); else setOn(false); } };
    const stop = (e: Event) => { if (!isUi(e.target as Element)) { e.preventDefault(); e.stopPropagation(); } };
    document.addEventListener('mousemove', move, true);
    document.addEventListener('click', click, true);
    document.addEventListener('mousedown', stop, true);
    document.addEventListener('change', stop, true);
    document.addEventListener('keydown', key, true);
    const iv = setInterval(() => setTick((x) => x + 1), 800);
    const re = () => setTick((x) => x + 1);
    window.addEventListener('scroll', re, true);
    window.addEventListener('resize', re);
    return () => {
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('mousedown', stop, true);
      document.removeEventListener('change', stop, true);
      document.removeEventListener('keydown', key, true);
      clearInterval(iv);
      window.removeEventListener('scroll', re, true);
      window.removeEventListener('resize', re);
      setHover(null);
    };
  }, [on]);

  const persist = (l: ReviewNote[]) => { setNotes(l); store(l); };
  const save = () => {
    if (!draft) return;
    const { el, note } = draft;
    if (!(note.kind?.length || note.text?.trim())) { setDraft(null); return; }
    const existing = notes.find((x) => x.id === note.id);
    let full: ReviewNote;
    if (existing) {
      full = { ...existing, kind: note.kind || [], text: note.text || '', at: new Date().toISOString() };
      persist(notes.map((x) => (x.id === full.id ? full : x)));
    } else {
      const d = describe(el);
      const me = myProfileId() ? profileStore().get<Profile>('profile', myProfileId()) : undefined;
      full = { id: uid(), n: Math.max(0, ...notes.map((x) => x.n)) + 1, hash: location.hash || '#/', screen: screenName(), path: cssPath(el), what: d.what, where: d.where, kind: note.kind || [], text: note.text || '', who: REVIEWER || me?.name || '', at: new Date().toISOString(), version: VERSION_LABEL };
      persist([...notes, full]);
    }
    sharedDb().then((db) => db?.collection('reviewNotes').doc(full.id).set(full).catch(() => setShared('no')));
    setDraft(null);
  };
  const del = (id: string) => {
    persist(notes.filter((x) => x.id !== id));
    sharedDb().then((db) => db?.collection('reviewNotes').doc(id).delete().catch(() => undefined));
    if (draft?.note.id === id) setDraft(null);
  };

  const text = () => {
    const by = new Map<string, ReviewNote[]>();
    notes.forEach((x) => by.set(x.screen, [...(by.get(x.screen) || []), x]));
    const L = [`Split Rock Outdoors Trip Planner ${VERSION_LABEL}: review notes${REVIEWER ? ` from ${REVIEWER}` : ''} (${notes.length})`, ''];
    by.forEach((l, s) => {
      L.push(`## ${s}`);
      l.forEach((x) => L.push(`${x.n}. ${x.what}${x.where ? ` (in ${x.where})` : ''}: ${[...x.kind, x.text.trim()].filter(Boolean).join('. ')}`));
      L.push('');
    });
    return L.join('\n');
  };
  const copy = async () => {
    const t = text();
    const done = REVIEWER ? 'Copied. Paste it into an email to Jacob.' : 'Copied. Paste it into the chat.';
    try { await navigator.clipboard.writeText(t); setCopied(done); }
    catch {
      const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('data-review-ui', ''); document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); setCopied(done); } catch { setCopied('Copy was blocked: select the text below and copy it.'); }
      ta.remove();
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain' }));
    a.download = `trip-planner-review-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
  };

  // Pins for notes on this screen.
  const here = on ? notes.filter((x) => x.hash === (location.hash || '#/')) : [];
  const pins = here.map((x) => { let el: Element | null = null; try { el = document.querySelector(x.path); } catch { /* bad path */ } return { x, r: el?.getBoundingClientRect() }; });
  void tick;

  const box = draft?.el.getBoundingClientRect();
  const desc = draft ? (draft.note.id ? notes.find((x) => x.id === draft.note.id) : { ...describe(draft.el) }) : undefined;
  const popTop = box ? Math.min(Math.max(8, box.bottom + 8), window.innerHeight - 340) : 0;
  const popLeft = box ? Math.min(Math.max(8, box.left), window.innerWidth - 340) : 0;

  return (
    <>
      {intro && !on && (
        <div className="review-intro" data-review-ui role="dialog" aria-label="How to review">
          <h3>Hi {REVIEWER}, thanks for reviewing the Split Rock Outdoors Trip Planner</h3>
          <p>This is an early test version ({VERSION_LABEL}) with an example trip. Nothing you do here changes a real trip.</p>
          <ol>
            <li>Look around. Open the Petawawa example trip and try things as if you were on it.</li>
            <li>When something should change, press <strong>💬 Review</strong> (bottom left), click the thing, pick a quick note or write your own, and press Save note.</li>
            <li>Press <strong>✓ Done reviewing</strong> to use the app again. Your notes stay pinned where you left them.</li>
          </ol>
          <p className="small muted">Your notes save as you go and reach Jacob with your name on them. If the notes list says they're only on this device, press Copy all at the end and email them to Jacob.</p>
          <div className="row wrap">
            <button className="primary" onClick={() => closeIntro(false)}>Start looking around</button>
            <button onClick={() => closeIntro(true)}>Start reviewing now</button>
          </div>
        </div>
      )}
      <div className="review-bar" data-review-ui>
        {on && <button className="small" onClick={() => setList(!list)}>📋 Notes ({notes.length})</button>}
        <button className={'review-fab' + (on ? ' on' : '')} onClick={() => { setOn(!on); setDraft(null); }} title="Review mode: click anything to leave a note">
          {on ? '✓ Done reviewing' : '💬 Review'}
        </button>
      </div>
      {on && !draft && <div className="review-hint" data-review-ui>Review mode: click anything to leave a note. Press Esc or "Done reviewing" to use the app again.</div>}
      {on && hover && !draft && <div className="review-hover" style={{ top: hover.top - 3, left: hover.left - 3, width: hover.width + 6, height: hover.height + 6 }} />}
      {on && box && <div className="review-hover sel" style={{ top: box.top - 3, left: box.left - 3, width: box.width + 6, height: box.height + 6 }} />}
      {pins.map(({ x, r }) => r && r.width + r.height > 0 && (
        <button key={x.id} data-review-ui className="review-pin" style={{ top: Math.max(2, r.top - 10), left: Math.max(2, r.right - 12) }} title={[...x.kind, x.text].filter(Boolean).join('. ')}
          onClick={() => { let el: Element | null = null; try { el = document.querySelector(x.path); } catch { /* */ } if (el) setDraft({ el, note: { id: x.id, kind: x.kind, text: x.text } }); }}>{x.n}</button>
      ))}
      {draft && desc && (
        <div className="review-pop" data-review-ui style={{ top: popTop, left: popLeft }}>
          <div className="small"><strong>{desc.what}</strong>{desc.where ? <span className="muted"> · in {desc.where}</span> : null}</div>
          <div className="chips">
            {QUICK.map((k) => <button key={k} className={'chip' + (draft.note.kind?.includes(k) ? ' on' : '')} onClick={() => setDraft({ ...draft, note: { ...draft.note, kind: draft.note.kind?.includes(k) ? draft.note.kind.filter((y) => y !== k) : [...(draft.note.kind || []), k] } })}>{k}</button>)}
          </div>
          <textarea autoFocus rows={3} placeholder="Your note, e.g. make this the first option, or use plainer words" value={draft.note.text || ''} onChange={(e) => setDraft({ ...draft, note: { ...draft.note, text: e.target.value } })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }} />
          <div className="row wrap">
            <button className="primary small" onClick={save}>Save note</button>
            {!draft.note.id && draft.el.parentElement && draft.el.parentElement.id !== 'root' && <button className="small" onClick={() => setDraft({ ...draft, el: draft.el.parentElement! })}>Select the area around it</button>}
            {draft.note.id && <button className="small danger" onClick={() => del(draft.note.id!)}>Delete</button>}
            <button className="ghost small" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      )}
      {on && list && (
        <div className="review-list" data-review-ui>
          <div className="row spread"><strong>Review notes ({notes.length})</strong><button className="ghost small" onClick={() => setList(false)}>✕</button></div>
          {shared === 'yes' && <p className="small ok-text">{REVIEWER ? 'Your notes save as you go and reach Jacob directly. You don\'t need to copy or send them.' : 'Notes save to the shared review list, so Claude can read them. You don\'t need to copy them.'}</p>}
          {shared !== 'yes' && <p className="muted small">{REVIEWER ? 'Notes are saved on this device. When you finish, press Copy all and paste them into an email to Jacob.' : 'Notes are saved on this device. Press Copy all and paste them into the chat.'}</p>}
          {!notes.length && <p className="muted small">No notes yet. Click anything on any screen.</p>}
          <ol className="small">
            {notes.map((x) => (
              <li key={x.id} value={x.n}>
                <span className="muted">{x.screen} · </span>{x.what}: <strong>{[...x.kind, x.text.trim()].filter(Boolean).join('. ')}</strong>
                <span className="row">
                  {x.hash !== (location.hash || '#/') && <button className="linkish small" onClick={() => { location.hash = x.hash; }}>Go to screen</button>}
                  <button className="linkish small" onClick={() => del(x.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ol>
          {notes.length > 0 && (
            <div className="row wrap">
              <button className="primary small" onClick={copy}>Copy all</button>
              {!inSharedPreview() && <button className="small" onClick={download}>Download as a file</button>}
              <button className="ghost small" onClick={() => { if (confirm('Delete all review notes?')) { notes.forEach((x) => sharedDb().then((db) => db?.collection('reviewNotes').doc(x.id).delete().catch(() => undefined))); persist([]); } }}>Clear all</button>
            </div>
          )}
          {copied && <p className="small">{copied}</p>}
        </div>
      )}
    </>
  );
}
