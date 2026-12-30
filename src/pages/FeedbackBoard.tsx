/**
 * The ideas & bugs board (#/feedback, v0.73), modelled on the Catch that eddy board.
 *
 * Cards: one column per status. List: a sortable table, with select-several for the owner. Copy for Claude
 * (owner): picks statuses and types and copies them as plain text to paste into a chat with Claude; its
 * "After a fix" box marks the IDs Claude fixed as "Fixed: please check" for a version. Everyone can vote
 * "me too", comment, and on fixed cards say "Works now" or "Still broken". Only the owner changes a card.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { go } from '../lib/useHash';
import { APP_VERSION } from '../version';
import {
  FB_CLOSED, FB_SEV, FB_STATUS, fbBulk, fbComment, fbDelete, fbImage, fbList, fbOnline, fbSetDigest, fbUpdate, fbVote, headOf, statusOf,
  type FbCard, type FbStatus, setFbStaff } from '../lib/feedback';
import { account } from '../lib/auth';

const ago = (ms: number) => {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
};
const sevRank = (s: string) => ({ breaking: 0, annoying: 1, small: 2 } as Record<string, number>)[s] ?? 3;
const idNum = (id: string) => parseInt(id.slice(2), 10) || 0;
type View = 'cards' | 'list' | 'copy';

export default function FeedbackBoard() {
  const [items, setItems] = useState<FbCard[]>([]);
  const [owner, setOwner] = useState(false);
  const [digest, setDigest] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [view, setView] = useState<View>('cards');
  const [typeF, setTypeF] = useState<'all' | 'bug' | 'idea'>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');
  const [closed, setClosed] = useState(false);
  const [openId, setOpenId] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const me = account()?.name || localStorage.getItem('srtp:fbName') || '';

  const load = async () => {
    try { const r = await fbList(); setItems(r.items); setOwner(r.owner); if (r.owner) setFbStaff(true); setDigest(r.digest); setErr(''); }
    catch (e) { setErr((e as Error).message); }
    setLoading(false);
  };
  useEffect(() => {
    load();
    const on = () => load();
    window.addEventListener('srtp:fb', on);
    const t = setInterval(load, 60000);
    return () => { window.removeEventListener('srtp:fb', on); clearInterval(t); };
  }, []);
  const put = (c: FbCard) => setItems((a) => a.map((x) => (x.id === c.id ? c : x)));
  // v0.121: the owner drags cards between columns to change their status.
  const [dropOn, setDropOn] = useState('');
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 6000); return () => clearTimeout(t); }, [toast]);
  // Grab and drag the empty space to scroll the board (mouse and pen; fingers already scroll).
  const board = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; l: number; t: number; id: number } | null>(null);
  const panStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.fbx-card, button, select, input, a, label')) return;
    const b = board.current; if (!b) return;
    pan.current = { x: e.clientX, y: e.clientY, l: b.scrollLeft, t: b.scrollTop, id: e.pointerId };
    b.setPointerCapture(e.pointerId); b.classList.add('panning');
  };
  const panMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = pan.current, b = board.current; if (!p || !b) return;
    b.scrollLeft = p.l - (e.clientX - p.x); b.scrollTop = p.t - (e.clientY - p.y);
  };
  const panEnd = () => { pan.current = null; board.current?.classList.remove('panning'); };
  const move = async (c: FbCard, st: string) => {
    setDropOn('');
    if (!st || st === c.status) return;
    put({ ...c, status: st as FbStatus });
    try { put(await fbUpdate(c.id, { status: st as FbStatus })); } catch (e) { put(c); alert((e as Error).message); }
  };

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = items.filter((c) => (typeF === 'all' || c.type === typeF)
      && words.every((w) => `${c.id} ${c.title} ${c.text} ${c.from} ${c.page}`.toLowerCase().includes(w)));
    const by: Record<string, (a: FbCard, b: FbCard) => number> = {
      new: (a, b) => b.created - a.created, old: (a, b) => a.created - b.created, votes: (a, b) => b.votes.length - a.votes.length || b.created - a.created,
      sev: (a, b) => sevRank(a.sev) - sevRank(b.sev) || b.created - a.created, upd: (a, b) => b.updated - a.updated,
      id: (a, b) => a.type.localeCompare(b.type) || idNum(a.id) - idNum(b.id),
    };
    return list.sort(by[sort] || by.new);
  }, [items, typeF, q, sort, closed, view]);
  // The owner always has a Done column to drop finished cards on; its cards only list with Show closed (v0.121).
  const cols = FB_STATUS.filter((s) => closed || !FB_CLOSED.includes(s.id) || (owner && s.id === 'done'));
  const open = items.find((c) => c.id === openId);

  const count = view === 'cards' ? shown.filter((c) => cols.some((s) => s.id === c.status) && (closed || !FB_CLOSED.includes(c.status))).length : shown.length;

  // v0.174: full window, in the look of the Catch that eddy board (white page, underlined tabs, grey
  // columns with pinned headings, a pink + to add a card, and a side drawer for a card's details).
  return (
    <div className={'fbx' + (view === 'cards' ? ' fbx-cardsmode' : '')}>
      <header className="fbx-top">
        <div>
          <h1>Ideas &amp; bugs</h1>
          <p className="fbx-sub">SRO Trip planner. Found something broken, or have an idea? Press the pink +, or the speech bubble on any page (it takes a picture of the page for you). Vote "me too" on cards you agree with.</p>
        </div>
        <div className="fbx-me">
          {me && <span>Signed in as <b>{me}</b></span>}
          <button type="button" className="fbx-link" onClick={() => go('')}>Back to the planner</button>
        </div>
      </header>
      {!fbOnline() && <p className="fbx-note">You're not signed in, so cards here are only saved in this browser.</p>}
      {owner && fbOnline() && (
        <label className="fbx-tog fbx-digest"><input type="checkbox" checked={digest} onChange={async (e) => { try { setDigest(await fbSetDigest(e.target.checked)); } catch (x) { alert((x as Error).message); } }} /> Email me new cards once a day</label>
      )}

      <div className="fbx-tabs" role="tablist">
        {(['cards', 'list', ...(owner ? ['copy'] : [])] as View[]).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'cards' ? 'Cards' : v === 'list' ? 'List' : 'Copy for Claude'}</button>
        ))}
      </div>
      {view !== 'copy' && (
        <div className="fbx-bar">
          <div className="fbx-seg" role="radiogroup" aria-label="Type">
            {(['all', 'bug', 'idea'] as const).map((t) => <button key={t} type="button" role="radio" aria-checked={typeF === t} className={typeF === t ? 'on' : ''} onClick={() => setTypeF(t)}>{t === 'all' ? 'All' : t === 'bug' ? '🐞 Bugs' : '💡 Ideas'}</button>)}
          </div>
          <input type="search" className="fbx-inp fbx-search" placeholder="Search cards" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards" />
          <select className="fbx-sel" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="new">Newest first</option><option value="old">Oldest first</option><option value="votes">Most votes</option>
            <option value="sev">Worst first</option><option value="upd">Recently changed</option><option value="id">By ID</option>
          </select>
          {view === 'cards' && <label className="fbx-tog"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Show closed</label>}
          <span className="fbx-count">{count} card{count === 1 ? '' : 's'}</span>
        </div>
      )}

      {loading && <div className="sro-loader" role="status" aria-label="Loading"><svg viewBox="0 0 132 44" aria-hidden="true"><path className="lw" d="M-4,12 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw b" d="M-4,24 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw c" d="M-4,36 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /></svg></div>}
      {err && <p className="error" role="alert">{err}</p>}

      {!loading && view === 'cards' && (
        // The board scrolls in its own box, so the column headings stay pinned; every column is as tall as the
        // longest one, so a card can be dropped anywhere in it; dragging the empty space with a mouse scrolls.
        <div className="fbx-board" ref={board} onPointerDown={panStart} onPointerMove={panMove} onPointerUp={panEnd} onPointerCancel={panEnd}>
          {cols.map((s) => {
            const list = shown.filter((c) => c.status === s.id);
            const hide = !closed && FB_CLOSED.includes(s.id);
            return (
              <section key={s.id} className={'fbx-col' + (dropOn === s.id ? ' drop' : '')} data-status={s.id}>
                <h3><span className="fbx-sw" style={{ background: s.fg }} />{s.label} <span className="fbx-n">{hide ? '' : list.length}</span></h3>
                {!hide && list.map((c) => <CardTile key={c.id} c={c} me={me} onOpen={() => setOpenId(c.id)} drag={owner ? (st) => move(c, st) : undefined} onOver={setDropOn}
                  onDone={owner && !FB_CLOSED.includes(c.status) ? () => { const was = c.status; move(c, 'done'); setToast({ msg: `${c.id} marked Done.`, undo: () => move({ ...c, status: 'done' }, was) }); } : undefined} />)}
                {hide ? <p className="fbx-empty">Drop a card here when it's done. Tick Show closed to see them.</p>
                  : !list.length && <p className="fbx-empty">Nothing here.</p>}
              </section>
            );
          })}
        </div>
      )}
      {toast && <div className="fbx-toast" role="status">{toast.msg}{toast.undo && <button type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}</div>}

      {!loading && view === 'list' && (
        <section className="fbx-listwrap">
          {owner && sel.size > 0 && (
            <div className="fbx-bulk">
              <strong>{sel.size} selected</strong>
              <select className="fbx-sel" defaultValue="" onChange={async (e) => { const st = e.target.value as FbStatus; if (!st) return; const out = await fbBulk([...sel], { status: st }); out.forEach(put); setSel(new Set()); e.target.value = ''; }}>
                <option value="">Move to…</option>
                {FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <button type="button" className="fbx-btn sm danger" onClick={async () => { if (!confirm(`Delete ${sel.size} card${sel.size === 1 ? '' : 's'}?`)) return; const gone = await fbDelete([...sel]); setItems((a) => a.filter((c) => !gone.includes(c.id))); setSel(new Set()); }}>Delete selected</button>
              <button type="button" className="fbx-link" onClick={() => setSel(new Set())}>Clear</button>
            </div>
          )}
          <div className="fbx-scroll">
            <table className="fbx-list">
              <thead><tr>
                {owner && <th><input type="checkbox" aria-label="Select all" checked={sel.size > 0 && sel.size === shown.length} onChange={(e) => setSel(e.target.checked ? new Set(shown.map((c) => c.id)) : new Set())} /></th>}
                <th>ID</th><th>Card</th><th>Status</th><th>From</th><th>Votes</th><th>Added</th>
              </tr></thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} onClick={() => setOpenId(c.id)} className="r">
                    {owner && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${c.id}`} checked={sel.has(c.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(c.id); else n.delete(c.id); setSel(n); }} /></td>}
                    <td><IdChip c={c} /></td>
                    <td className="tt">{headOf(c)}</td>
                    <td><StatusPill s={c.status} /></td>
                    <td>{c.from}</td>
                    <td>{c.votes.length || ''}</td>
                    <td className="fbx-dim">{ago(c.created)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!shown.length && <p className="fbx-empty">No cards match.</p>}
        </section>
      )}

      {!loading && view === 'copy' && owner && <CopyView items={items} onFixed={(out) => out.forEach(put)} />}

      <button type="button" className="fbx-fab" aria-label="Add an idea or a bug" title="Add an idea or a bug" onClick={() => window.dispatchEvent(new Event('srtp:fbOpen'))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
      </button>
      {open && <CardPanel c={open} owner={owner} me={me} onChange={put} onDeleted={(id) => { setItems((a) => a.filter((x) => x.id !== id)); setOpenId(''); }} onClose={() => setOpenId('')} />}
    </div>
  );
}

function IdChip({ c }: { c: FbCard }) {
  return <span className={'fbx-idc ' + c.type}>{c.id}</span>;
}

function StatusPill({ s }: { s: string }) {
  const st = statusOf(s);
  return <span className="fbx-stp" style={{ color: st.fg, background: st.bg }}>{st.label}</span>;
}

function CardTile({ c, me, onOpen, drag, onOver, onDone }: { c: FbCard; me: string; onOpen: () => void; drag?: (status: string) => void; onOver?: (status: string) => void; onDone?: () => void }) {
  const sev = FB_SEV.find((s) => s.id === c.sev);
  const mine = !!me && c.votes.includes(me);
  // Dragging (v0.121): press and move a card, a copy follows the pointer, and letting go over a
  // column moves the card there. A press without moving still opens it. Works with mouse and touch.
  const st = useRef<{ x: number; y: number; ghost?: HTMLElement; moved: boolean; id: number } | null>(null);
  const colAt = (x: number, y: number) => (document.elementsFromPoint(x, y).find((e) => (e as HTMLElement).dataset?.status) as HTMLElement | undefined)?.dataset.status || '';
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.button > 0 || (e.target as HTMLElement).closest('button, select, label')) return;
    st.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  };
  const moveP = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = st.current; if (!d || !drag) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(d.id);
      const r = e.currentTarget.getBoundingClientRect();
      const g = e.currentTarget.cloneNode(true) as HTMLElement;
      g.className += ' fb-ghost'; g.style.width = r.width + 'px';
      document.body.appendChild(g); d.ghost = g;
      e.currentTarget.classList.add('fb-dragging');
    }
    if (d.ghost) { d.ghost.style.left = e.clientX - 20 + 'px'; d.ghost.style.top = e.clientY - 20 + 'px'; }
    onOver?.(colAt(e.clientX, e.clientY));
    // Scroll the columns sideways near the edges on small screens.
    const cols = e.currentTarget.closest('.fbx-board') as HTMLElement | null;
    if (cols) { if (e.clientX > window.innerWidth - 40) cols.scrollLeft += 12; else if (e.clientX < 40) cols.scrollLeft -= 12; }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = st.current; st.current = null;
    if (!d || !d.moved) return;
    d.ghost?.remove();
    e.currentTarget.classList.remove('fb-dragging');
    drag?.(colAt(e.clientX, e.clientY));
  };
  const body = c.title && c.text && c.text !== c.title ? c.text : '';
  return (
    <div role="button" tabIndex={0} className={'fbx-card ' + c.type + (drag ? ' can-drag' : '')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      onClick={(e) => { if ((e.target as HTMLElement).closest('button, select, label')) return; if (e.currentTarget.dataset.justDragged) { delete e.currentTarget.dataset.justDragged; return; } onOpen(); }}
      onPointerDown={down} onPointerMove={moveP} onPointerUp={(e) => { if (st.current?.moved) e.currentTarget.dataset.justDragged = '1'; up(e); }}
      onPointerCancel={(e) => { st.current?.ghost?.remove(); e.currentTarget.classList.remove('fb-dragging'); st.current = null; onOver?.(''); }}>
      <span className="fbx-h">
        <IdChip c={c} />
        {sev && <span className="fbx-sev"><i style={{ background: sev.color }} />{sev.label}</span>}
        {c.pic && <span aria-label="Has a picture" title="Has a picture">🖼</span>}
        {onDone && <button type="button" className="fbx-cdone" title={`Mark ${c.id} done`} aria-label={`Mark ${c.id} done`} onClick={(e) => { e.stopPropagation(); onDone(); }}>✓ Done</button>}
      </span>
      <span className="fbx-t">{headOf(c)}</span>
      {body && <span className="fbx-p">{body}</span>}
      <span className="fbx-f">
        <span>{c.from}</span><span>{ago(c.created)}</span>
        {c.votes.length > 0 && <span className={mine ? 'fbx-mine' : ''}>{mine ? '✓ ' : '▲ '}{c.votes.length}</span>}
        {c.comments.length > 0 && <span>💬 {c.comments.length}</span>}
        {c.fixedIn && <span>fixed in {c.fixedIn}</span>}
      </span>
      {drag && (
        // Phones and touch screens: a Move to menu, since dragging on a small screen is fiddly.
        <label className="fbx-mv" onClick={(e) => e.stopPropagation()}><span>Move to</span>
          <select className="fbx-sel" value={c.status} aria-label={`Move ${c.id} to another column`} onChange={(e) => drag(e.target.value)}>{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        </label>
      )}
    </div>
  );
}

function CardPanel({ c, owner, me, onChange, onDeleted, onClose }: { c: FbCard; owner: boolean; me: string; onChange: (c: FbCard) => void; onDeleted: (id: string) => void; onClose: () => void }) {
  const [pic, setPic] = useState('');
  const [zoom, setZoom] = useState(false);
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(c.title);
  const [text, setText] = useState(c.text);
  useEffect(() => { setPic(''); if (c.pic) fbImage(c.pic).then(setPic).catch(() => setPic('')); }, [c.pic]);
  const act = async (f: () => Promise<FbCard>) => { setBusy(true); try { onChange(await f()); } catch (e) { alert((e as Error).message); } setBusy(false); };
  const mine = !!me && c.votes.includes(me);
  const sev = FB_SEV.find((s) => s.id === c.sev);
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (zoom) setZoom(false); else onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [zoom, onClose]);
  const post = () => { if (!say.trim()) return; act(() => fbComment(c.id, say.trim())); setSay(''); };
  return (
    <>
      <div className={'fbx-shade' + (shown ? ' on' : '')} onClick={onClose} />
      <aside className={'fbx-drawer' + (shown ? ' on' : '')} role="dialog" aria-modal="true" aria-label={`${c.id}: ${headOf(c)}`}>
        <button type="button" className="fbx-dx" aria-label="Close" onClick={onClose}>×</button>
        <div className="fbx-dh">
          <IdChip c={c} /><StatusPill s={c.status} />
          {sev && <span className="fbx-sev"><i style={{ background: sev.color }} />{sev.label}</span>}
          {c.fixedIn && <span>Fixed in {c.fixedIn}</span>}
          {c.dupOf && <span>Same as {c.dupOf}</span>}
        </div>
        {edit ? (
          <div className="fbx-edit">
            <input className="fbx-inp" value={title} placeholder="Title" aria-label="Title" onChange={(e) => setTitle(e.target.value)} />
            <textarea className="fbx-inp" rows={6} value={text} aria-label="Text" onChange={(e) => setText(e.target.value)} />
            <div className="fbx-acts"><button type="button" className="fbx-btn sm" onClick={() => { act(() => fbUpdate(c.id, { title, text })); setEdit(false); }}>Save</button><button type="button" className="fbx-btn sm ghost" onClick={() => setEdit(false)}>Cancel</button></div>
          </div>
        ) : (
          <>
            <h2 className="fbx-dt">{headOf(c)}</h2>
            {c.title && c.text && c.text !== c.title && <div className="fbx-dbody">{c.text}</div>}
            {owner && <button type="button" className="fbx-link" onClick={() => { setTitle(c.title); setText(c.text); setEdit(true); }}>Edit the text</button>}
          </>
        )}
        {c.pic && (pic ? <button type="button" className="fbx-dimg" onClick={() => setZoom(true)} aria-label="Open the picture"><img src={pic} alt="" /></button> : <p className="fbx-dim">Loading the picture…</p>)}
        <dl className="fbx-ctx">
          <dt>From</dt><dd>{c.from || '—'}</dd>
          <dt>Added</dt><dd>{new Date(c.created).toLocaleString(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd>
          {c.ver && <><dt>Version</dt><dd>{c.ver}</dd></>}
          {c.page && <><dt>Page</dt><dd>{c.page}</dd></>}
          {c.device && <><dt>Device</dt><dd>{c.device}</dd></>}
        </dl>
        <div className="fbx-acts">
          <button type="button" className={'fbx-btn sm ghost fbx-vote' + (mine ? ' on' : '')} disabled={busy} onClick={() => act(() => fbVote(c.id))}>{mine ? '✓ Me too' : 'Me too'}{c.votes.length ? ` · ${c.votes.length}` : ''}</button>
          {c.status === 'check' && <>
            <button type="button" className="fbx-btn sm ghost" disabled={busy} onClick={() => act(() => fbComment(c.id, 'Works now', 'works'))}>✓ Works now</button>
            <button type="button" className="fbx-btn sm ghost" disabled={busy} onClick={() => act(() => fbComment(c.id, 'Still broken', 'broken'))}>✗ Still broken</button>
          </>}
        </div>
        {c.votes.length > 0 && <p className="fbx-dim">Me too: {c.votes.join(', ')}</p>}
        <h3 className="fbx-sect">Comments</h3>
        {!c.comments.length && <p className="fbx-dim">No comments yet.</p>}
        {c.comments.map((m, i) => (
          <div key={i} className={'fbx-cm ' + m.kind + (m.owner ? ' owner' : '')}>
            <div className="by"><b>{m.by}</b>{m.owner && ' · owner'} · {ago(m.at)}</div>
            <div className="tx">{m.kind === 'works' ? '✓ Works now' : m.kind === 'broken' ? '✗ Still broken' : ''}{m.kind !== 'comment' && m.text && m.text !== 'Works now' && m.text !== 'Still broken' ? ': ' : ''}{m.kind === 'comment' || (m.text !== 'Works now' && m.text !== 'Still broken') ? m.text : ''}</div>
          </div>
        ))}
        <div className="fbx-say">
          <textarea className="fbx-inp" rows={2} value={say} placeholder="Add a comment" aria-label="Add a comment" onChange={(e) => setSay(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); post(); } }} />
          <button type="button" className="fbx-btn sm" disabled={!say.trim() || busy} onClick={post}>Post</button>
        </div>
        {owner && (
          <div className="fbx-own">
            <h3 className="fbx-sect">Owner</h3>
            <div className="g">
              <label htmlFor="fbx-st">Status</label>
              <select id="fbx-st" className="fbx-sel" value={c.status} onChange={(e) => act(() => fbUpdate(c.id, { status: e.target.value as FbStatus }))}>{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
              <label htmlFor="fbx-ty">Type</label>
              <select id="fbx-ty" className="fbx-sel" value={c.type} onChange={(e) => act(() => fbUpdate(c.id, { type: e.target.value as 'bug' | 'idea' }))}><option value="bug">Bug</option><option value="idea">Idea</option></select>
              <label htmlFor="fbx-fx">Fixed in</label>
              <input id="fbx-fx" className="fbx-inp" defaultValue={c.fixedIn} placeholder={`v${APP_VERSION}`} onBlur={(e) => e.target.value !== c.fixedIn && act(() => fbUpdate(c.id, { fixedIn: e.target.value }))} />
              {c.status === 'dup' && <><label htmlFor="fbx-dp">Same as</label><input id="fbx-dp" className="fbx-inp" defaultValue={c.dupOf} placeholder="B-3" onBlur={(e) => e.target.value !== c.dupOf && act(() => fbUpdate(c.id, { dupOf: e.target.value }))} /></>}
            </div>
            <button type="button" className="fbx-btn sm danger" onClick={async () => { if (confirm(`Delete ${c.id}?`)) { await fbDelete([c.id]); onDeleted(c.id); } }}>Delete this card</button>
          </div>
        )}
      </aside>
      {zoom && pic && <div className="fbx-zoom" onClick={() => setZoom(false)}><img src={pic} alt="" /></div>}
    </>
  );
}

function CopyView({ items, onFixed }: { items: FbCard[]; onFixed: (out: FbCard[]) => void }) {
  const [sts, setSts] = useState<FbStatus[]>(['new', 'planned']);
  const [type, setType] = useState<'all' | 'bug' | 'idea'>('all');
  const [withCm, setWithCm] = useState(true);
  const [withCtx, setWithCtx] = useState(true);
  const [ids, setIds] = useState('');
  const [fixSt, setFixSt] = useState<FbStatus>('check');
  const [ver, setVer] = useState(`v${APP_VERSION}`);
  const [msg, setMsg] = useState('');
  const pick = items.filter((c) => sts.includes(c.status) && (type === 'all' || c.type === type)).sort((a, b) => a.type.localeCompare(b.type) || idNum(a.id) - idNum(b.id));
  const text = [
    `SRO Trip planner: ideas & bugs (${pick.length} card${pick.length === 1 ? '' : 's'}, app v${APP_VERSION})`,
    ...pick.map((c) => [
      `${c.id} [${c.type === 'bug' ? 'Bug' : 'Idea'}${c.sev ? ', ' + (FB_SEV.find((s) => s.id === c.sev)?.label || c.sev) : ''}${c.votes.length ? `, ${c.votes.length} me too` : ''}] ${headOf(c)}`,
      c.title && c.text && c.text !== c.title ? c.text.split('\n').map((l) => '  ' + l).join('\n') : '',
      withCtx ? `  (from ${c.from}${c.page ? ' · ' + c.page : ''}${c.ver ? ' · ' + c.ver : ''}${c.device ? ' · ' + c.device : ''}${c.pic ? ' · has a picture' : ''})` : '',
      withCm && c.comments.length ? c.comments.map((m) => `  - ${m.by}: ${m.kind === 'comment' ? m.text : m.kind === 'works' ? 'works now' : 'still broken'}`).join('\n') : '',
    ].filter(Boolean).join('\n')),
  ].join('\n\n');
  return (
    <section className="fbx-copy">
      <h2>Copy for Claude</h2>
      <div className="fbx-chips">{FB_STATUS.map((s) => <button key={s.id} type="button" className={'fbx-chip' + (sts.includes(s.id) ? ' on' : '')} onClick={() => setSts(sts.includes(s.id) ? sts.filter((x) => x !== s.id) : [...sts, s.id])}>{s.label}</button>)}</div>
      <div className="fbx-copyopts">
        <div className="fbx-seg">{(['all', 'bug', 'idea'] as const).map((t) => <button key={t} type="button" className={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === 'all' ? 'All' : t === 'bug' ? '🐞 Bugs' : '💡 Ideas'}</button>)}</div>
        <label className="fbx-tog"><input type="checkbox" checked={withCtx} onChange={(e) => setWithCtx(e.target.checked)} /> Who, page and device</label>
        <label className="fbx-tog"><input type="checkbox" checked={withCm} onChange={(e) => setWithCm(e.target.checked)} /> Comments</label>
        <button type="button" className="fbx-btn sm pink" onClick={async () => { await navigator.clipboard?.writeText(text); setMsg(`Copied ${pick.length} card${pick.length === 1 ? '' : 's'}`); setTimeout(() => setMsg(''), 2500); }}>Copy all</button>
        {msg && <span className="fbx-dim">{msg}</span>}
      </div>
      <textarea className="fbx-out" readOnly value={text} rows={12} />
      <div className="fbx-fixbox">
        <b>After a fix</b>
        <span className="fbx-dim">Paste the IDs Claude says it fixed (like "B-3, I-7") and press Apply.</span>
        <div className="fbx-fixrow">
          <input className="fbx-inp" value={ids} onChange={(e) => setIds(e.target.value)} placeholder="B-3, I-7" aria-label="Card IDs" />
          <select className="fbx-sel" value={fixSt} onChange={(e) => setFixSt(e.target.value as FbStatus)} aria-label="Mark as">{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <input value={ver} onChange={(e) => setVer(e.target.value)} aria-label="Fixed in version" className="fbx-inp fbx-ver" />
          <button type="button" className="fbx-btn sm" disabled={!ids.trim()} onClick={async () => {
            const list = ids.toUpperCase().match(/[BI]-\d+/g) || [];
            if (!list.length) return;
            const out = await fbBulk(list, { status: fixSt, ...(fixSt === 'check' || fixSt === 'done' ? { fixedIn: ver } : {}) });
            onFixed(out); setIds(''); setMsg(`Updated ${out.length} card${out.length === 1 ? '' : 's'}`); setTimeout(() => setMsg(''), 2500);
          }}>Apply</button>
        </div>
      </div>
    </section>
  );
}
