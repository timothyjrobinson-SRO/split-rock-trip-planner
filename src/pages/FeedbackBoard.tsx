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
import { Dialog } from '../components/m3';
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
    if ((e.target as HTMLElement).closest('.fb-tile, button, select, input, a, label')) return;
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

  return (
    <div className={'shell fbboard' + (view === 'cards' ? ' fb-cardsmode' : '')}>
      <main className="page stack">
        <section className="card fb-head">
          <div className="row spread wrap">
            <div>
              <p className="eyebrow">Trip planner</p>
              <h1>Ideas & bugs</h1>
            </div>
            <span className="row wrap">
              <button className="filled" onClick={() => window.dispatchEvent(new Event('srtp:fbOpen'))}>+ New card</button>
              <button className="ghost small" onClick={() => go('')}>Home</button>
            </span>
          </div>
          <p className="muted small">Found something broken, or have an idea? Add a card with the button here, or the pink speech bubble in the corner of any page (it takes a picture of the page for you). Vote "me too" on cards you agree with.</p>
          {!fbOnline() && <p className="ask-help small">You're not signed in, so cards here are only saved in this browser.</p>}
          {owner && fbOnline() && (
            <label className="check small"><input type="checkbox" checked={digest} onChange={async (e) => { try { setDigest(await fbSetDigest(e.target.checked)); } catch (x) { alert((x as Error).message); } }} /> Email me new cards once a day</label>
          )}
        </section>

        <div className="fb-bar">
          <div className="sectabs fb-tabs" role="tablist">
            {(['cards', 'list', ...(owner ? ['copy'] : [])] as View[]).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v === 'cards' ? 'Cards' : v === 'list' ? 'List' : 'Copy for Claude'}</button>
            ))}
          </div>
          {view !== 'copy' && (
            <div className="row wrap fb-filters">
              <div className="seg" role="radiogroup" aria-label="Type">
                {(['all', 'bug', 'idea'] as const).map((t) => <button key={t} type="button" role="radio" aria-checked={typeF === t} className={typeF === t ? 'on' : ''} onClick={() => setTypeF(t)}>{t === 'all' ? 'All' : t === 'bug' ? '🐞 Bugs' : '💡 Ideas'}</button>)}
              </div>
              <input type="search" className="fb-search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards" />
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                <option value="new">Newest first</option><option value="old">Oldest first</option><option value="votes">Most votes</option>
                <option value="sev">Worst first</option><option value="upd">Recently changed</option><option value="id">By ID</option>
              </select>
              {view === 'cards' && <label className="check small"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Show closed</label>}
            </div>
          )}
        </div>

        {loading && <div className="sro-loader" role="status" aria-label="Loading"><svg viewBox="0 0 132 44" aria-hidden="true"><path className="lw" d="M-4,12 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw b" d="M-4,24 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /><path className="lw c" d="M-4,36 q11,-8 22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0 t22,0" /></svg></div>}
        {err && <p className="error" role="alert">{err}</p>}

        {!loading && view === 'cards' && (
          // v0.122, after the Catch that eddy board: the board scrolls in its own box under the filters, so the
          // column headings stay in sight; every column is as tall as the box (or the longest column), so a card
          // can be dropped anywhere in it; and dragging the empty space with a mouse scrolls the board.
          <div className="fb-cols" ref={board} onPointerDown={panStart} onPointerMove={panMove} onPointerUp={panEnd} onPointerCancel={panEnd}>
            {cols.map((s) => {
              const list = shown.filter((c) => c.status === s.id);
              const hide = !closed && FB_CLOSED.includes(s.id);
              return (
                <section key={s.id} className={'fb-col' + (dropOn === s.id ? ' drop-on' : '')} data-status={s.id}>
                  <h3><span className="fb-sw" style={{ background: s.fg }} />{s.label} <span className="fb-n">{list.length}</span></h3>
                  {!hide && list.map((c) => <CardTile key={c.id} c={c} me={me} onOpen={() => setOpenId(c.id)} drag={owner ? (st) => move(c, st) : undefined} onOver={setDropOn}
                    onDone={owner && !FB_CLOSED.includes(c.status) ? () => { const was = c.status; move(c, 'done'); setToast({ msg: `${c.id} marked Done.`, undo: () => move({ ...c, status: 'done' }, was) }); } : undefined} />)}
                  {hide ? <p className="muted small fb-empty">Drop a card here when it's done. Tick Show closed to see them.</p>
                    : !list.length && <p className="muted small fb-empty">Nothing here.</p>}
                </section>
              );
            })}
          </div>
        )}
        {toast && <div className="fb-toast" role="status">{toast.msg}{toast.undo && <button type="button" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button>}</div>}

        {!loading && view === 'list' && (
          <section className="card fb-listcard">
            {owner && sel.size > 0 && (
              <div className="row wrap fb-selbar">
                <strong>{sel.size} selected</strong>
                <select defaultValue="" onChange={async (e) => { const st = e.target.value as FbStatus; if (!st) return; const out = await fbBulk([...sel], { status: st }); out.forEach(put); setSel(new Set()); e.target.value = ''; }}>
                  <option value="">Move to…</option>
                  {FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <button className="text-btn danger" onClick={async () => { if (!confirm(`Delete ${sel.size} card${sel.size === 1 ? '' : 's'}?`)) return; const gone = await fbDelete([...sel]); setItems((a) => a.filter((c) => !gone.includes(c.id))); setSel(new Set()); }}>Delete selected</button>
                <button className="text-btn" onClick={() => setSel(new Set())}>Clear</button>
              </div>
            )}
            <div className="tablewrap">
              <table className="tbl fb-table">
                <thead><tr>
                  {owner && <th><input type="checkbox" aria-label="Select all" checked={sel.size > 0 && sel.size === shown.length} onChange={(e) => setSel(e.target.checked ? new Set(shown.map((c) => c.id)) : new Set())} /></th>}
                  <th>ID</th><th>Card</th><th>Status</th><th>From</th><th>Votes</th><th>Added</th>
                </tr></thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.id} onClick={() => setOpenId(c.id)} className="fb-row">
                      {owner && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${c.id}`} checked={sel.has(c.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(c.id); else n.delete(c.id); setSel(n); }} /></td>}
                      <td className="mono">{c.id}</td>
                      <td>{c.type === 'bug' ? '🐞' : '💡'} {headOf(c)}</td>
                      <td><StatusPill s={c.status} /></td>
                      <td>{c.from}</td>
                      <td>{c.votes.length || ''}</td>
                      <td className="muted small">{ago(c.created)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!shown.length && <p className="muted">No cards match.</p>}
          </section>
        )}

        {!loading && view === 'copy' && owner && <CopyView items={items} onFixed={(out) => out.forEach(put)} />}
      </main>
      {open && <CardPanel c={open} owner={owner} me={me} onChange={put} onDeleted={(id) => { setItems((a) => a.filter((x) => x.id !== id)); setOpenId(''); }} onClose={() => setOpenId('')} />}
    </div>
  );
}

function StatusPill({ s }: { s: string }) {
  const st = statusOf(s);
  return <span className="fb-pill" style={{ color: st.fg, background: st.bg }}>{st.label}</span>;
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
    const cols = e.currentTarget.closest('.fb-cols') as HTMLElement | null;
    if (cols) { if (e.clientX > window.innerWidth - 40) cols.scrollLeft += 12; else if (e.clientX < 40) cols.scrollLeft -= 12; }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = st.current; st.current = null;
    if (!d || !d.moved) return;
    d.ghost?.remove();
    e.currentTarget.classList.remove('fb-dragging');
    drag?.(colAt(e.clientX, e.clientY));
  };
  return (
    <div role="button" tabIndex={0} className={'fb-tile ' + c.type + (drag ? ' can-drag' : '')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      onClick={(e) => { if ((e.target as HTMLElement).closest('button, select, label')) return; if (e.currentTarget.dataset.justDragged) { delete e.currentTarget.dataset.justDragged; return; } onOpen(); }}
      onPointerDown={down} onPointerMove={moveP} onPointerUp={(e) => { if (st.current?.moved) e.currentTarget.dataset.justDragged = '1'; up(e); }}
      onPointerCancel={(e) => { st.current?.ghost?.remove(); e.currentTarget.classList.remove('fb-dragging'); st.current = null; onOver?.(''); }}>
      <span className="fb-tile-top">
        <span className="mono">{c.id}</span>
        {onDone && <button type="button" className="fb-cdone" title={`Mark ${c.id} done`} aria-label={`Mark ${c.id} done`} onClick={(e) => { e.stopPropagation(); onDone(); }}>✓ Done</button>}
        {sev && <span className="fb-sevdot" style={{ background: sev.color }} title={sev.label} />}
        {c.pic && <span aria-label="Has a picture" title="Has a picture">🖼</span>}
      </span>
      <strong className="fb-tile-title">{c.type === 'bug' ? '🐞' : '💡'} {headOf(c)}</strong>
      <span className="fb-tile-meta">{c.from} · {ago(c.created)}{c.votes.length ? ` · ${mine ? '✓ ' : ''}${c.votes.length} me too` : ''}{c.comments.length ? ` · 💬 ${c.comments.length}` : ''}{c.fixedIn ? ` · fixed in ${c.fixedIn}` : ''}</span>
      {drag && (
        // Phones and touch screens: a Move to menu, since dragging on a small screen is fiddly.
        <label className="fb-mv" onClick={(e) => e.stopPropagation()}><span>Move to</span>
          <select value={c.status} aria-label={`Move ${c.id} to another column`} onChange={(e) => drag(e.target.value)}>{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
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
  return (
    <Dialog open title={`${c.id} · ${c.type === 'bug' ? 'Bug' : 'Idea'}`} onClose={onClose} footer={<>
      {owner && <button type="button" className="text-btn danger" onClick={async () => { if (confirm(`Delete ${c.id}?`)) { await fbDelete([c.id]); onDeleted(c.id); } }}>Delete</button>}
      <span className="spacer" />
      <button type="button" className="filled" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); onClose(); }}>Done</button>
    </>}>
      <div className="fb-panel">
        <div className="row wrap"><StatusPill s={c.status} />{c.sev && <span className="muted small">{FB_SEV.find((s) => s.id === c.sev)?.label}</span>}{c.fixedIn && <span className="muted small">Fixed in {c.fixedIn}</span>}{c.dupOf && <span className="muted small">Same as {c.dupOf}</span>}</div>
        {edit ? (
          <div className="stack-s">
            <label className="field"><span className="field-label">Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="field"><span className="field-label">Text</span><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
            <div className="row"><button className="filled small" onClick={() => { act(() => fbUpdate(c.id, { title, text })); setEdit(false); }}>Save</button><button className="text-btn small" onClick={() => setEdit(false)}>Cancel</button></div>
          </div>
        ) : (
          <>
            <h3 className="fb-ptitle">{headOf(c)}{owner && <button className="text-btn small" onClick={() => { setTitle(c.title); setText(c.text); setEdit(true); }}>Edit</button>}</h3>
            {c.title && c.text && c.text !== c.title && <p className="fb-ptext">{c.text}</p>}
          </>
        )}
        {c.pic && (pic ? <button type="button" className="fb-ppic" onClick={() => setZoom(true)} aria-label="Open the picture"><img src={pic} alt="" /></button> : <p className="muted small">Loading the picture…</p>)}
        <p className="muted small">From {c.from} · {new Date(c.created).toLocaleString(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}{c.ver ? ` · ${c.ver}` : ''}{c.page ? ` · ${c.page}` : ''}{c.device ? ` · ${c.device}` : ''}</p>
        <div className="row wrap">
          <button type="button" className={mine ? 'tonal small' : 'outlined small'} disabled={busy} onClick={() => act(() => fbVote(c.id))}>{mine ? '✓ Me too' : 'Me too'}{c.votes.length ? ` · ${c.votes.length}` : ''}</button>
          {c.status === 'check' && <>
            <button type="button" className="outlined small" disabled={busy} onClick={() => act(() => fbComment(c.id, 'Works now', 'works'))}>✓ Works now</button>
            <button type="button" className="outlined small" disabled={busy} onClick={() => act(() => fbComment(c.id, 'Still broken', 'broken'))}>✗ Still broken</button>
          </>}
        </div>
        {c.votes.length > 0 && <p className="muted small">Me too: {c.votes.join(', ')}</p>}
        {owner && (
          <div className="fb-owner">
            <label className="field"><span className="field-label">Status</span>
              <select value={c.status} onChange={(e) => act(() => fbUpdate(c.id, { status: e.target.value as FbStatus }))}>{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </label>
            <label className="field"><span className="field-label">Type</span>
              <select value={c.type} onChange={(e) => act(() => fbUpdate(c.id, { type: e.target.value as 'bug' | 'idea' }))}><option value="bug">Bug</option><option value="idea">Idea</option></select>
            </label>
            <label className="field"><span className="field-label">Fixed in</span><input defaultValue={c.fixedIn} placeholder={`v${APP_VERSION}`} onBlur={(e) => e.target.value !== c.fixedIn && act(() => fbUpdate(c.id, { fixedIn: e.target.value }))} /></label>
            {c.status === 'dup' && <label className="field"><span className="field-label">Same as</span><input defaultValue={c.dupOf} placeholder="B-3" onBlur={(e) => e.target.value !== c.dupOf && act(() => fbUpdate(c.id, { dupOf: e.target.value }))} /></label>}
          </div>
        )}
        <h4>Comments</h4>
        {!c.comments.length && <p className="muted small">No comments yet.</p>}
        <ul className="fb-comments">
          {c.comments.map((m, i) => (
            <li key={i} className={m.kind}>
              <strong>{m.by}</strong>{m.owner && <span className="fb-ownertag">owner</span>} <span className="muted small">{ago(m.at)}</span>
              <div>{m.kind === 'works' ? '✓ Works now' : m.kind === 'broken' ? '✗ Still broken' : ''}{m.kind !== 'comment' && m.text && m.text !== 'Works now' && m.text !== 'Still broken' ? ': ' : ''}{m.kind === 'comment' || (m.text !== 'Works now' && m.text !== 'Still broken') ? m.text : ''}</div>
            </li>
          ))}
        </ul>
        <div className="row fb-say">
          <input value={say} placeholder="Add a comment" onChange={(e) => setSay(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && say.trim()) { act(() => fbComment(c.id, say.trim())); setSay(''); } }} aria-label="Add a comment" />
          <button type="button" className="tonal small" disabled={!say.trim() || busy} onClick={() => { act(() => fbComment(c.id, say.trim())); setSay(''); }}>Post</button>
        </div>
      </div>
      {zoom && pic && <div className="lightbox" onClick={() => setZoom(false)}><img src={pic} alt="" /></div>}
    </Dialog>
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
    <section className="card fb-copy">
      <h2>Copy for Claude</h2>
      <div className="chips">{FB_STATUS.map((s) => <button key={s.id} type="button" className={'chip' + (sts.includes(s.id) ? ' on' : '')} onClick={() => setSts(sts.includes(s.id) ? sts.filter((x) => x !== s.id) : [...sts, s.id])}>{s.label}</button>)}</div>
      <div className="row wrap">
        <div className="seg">{(['all', 'bug', 'idea'] as const).map((t) => <button key={t} type="button" className={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === 'all' ? 'All' : t === 'bug' ? '🐞 Bugs' : '💡 Ideas'}</button>)}</div>
        <label className="check small"><input type="checkbox" checked={withCtx} onChange={(e) => setWithCtx(e.target.checked)} /> Who, page and device</label>
        <label className="check small"><input type="checkbox" checked={withCm} onChange={(e) => setWithCm(e.target.checked)} /> Comments</label>
        <button className="filled small" onClick={async () => { await navigator.clipboard?.writeText(text); setMsg(`Copied ${pick.length} card${pick.length === 1 ? '' : 's'}`); setTimeout(() => setMsg(''), 2500); }}>Copy all</button>
        {msg && <span className="muted small">{msg}</span>}
      </div>
      <textarea className="fb-out" readOnly value={text} rows={12} />
      <div className="fb-fixbox">
        <h3>After a fix</h3>
        <p className="muted small">Paste the IDs Claude says it fixed (like "B-3, I-7") and press Apply.</p>
        <div className="row wrap">
          <input value={ids} onChange={(e) => setIds(e.target.value)} placeholder="B-3, I-7" aria-label="Card IDs" />
          <select value={fixSt} onChange={(e) => setFixSt(e.target.value as FbStatus)} aria-label="Mark as">{FB_STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <input value={ver} onChange={(e) => setVer(e.target.value)} aria-label="Fixed in version" className="fb-ver" />
          <button className="tonal small" disabled={!ids.trim()} onClick={async () => {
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
