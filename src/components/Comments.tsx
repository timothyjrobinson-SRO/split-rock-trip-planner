/**
 * Comments: a discussion thread inside a card, collapsed by default.
 * While collapsed, the header shows how many comments there are and a pink "N new" badge for
 * comments this person hasn't seen. Opening the thread marks it read on this device.
 * The bell in the top bar lists every unread comment on the trip.
 *
 * Comments are trip records (kind "comment"), so they sync through the shared Sheet, work
 * offline, and feed the email digests sent by the Sheet's script (apps-script/Code.gs).
 */
import { isOwner } from '../lib/defaults';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { Avatar } from './Avatar';
import { Dialog } from './m3';

export type Comment = {
  thread: string;       // which card, e.g. "gear:Camp Gear"
  label: string;        // human name of the card, for the bell and emails
  link: string;         // the page it lives on, e.g. "#/trip/<id>/gear"
  text: string;
  author: string;       // trip person id
  authorName: string;
  parentId?: string;    // replies are one level deep
  created: string;
  edited?: string;
  deleted?: boolean;
  /** People tagged with @Name (v0.33). They get an alert under the bell. */
  mentions?: string[];
  /**
   * Resolved (v0.129), on a top-level comment: the conversation (with its replies) leaves the
   * card's comment bar and stays in Discussions › Comments on cards, where it can be reopened.
   */
  resolved?: string;
  resolvedBy?: string;
  /** Discussions (v0.63): formatted text (bold, italics, underline only) and photos. `text` stays plain for the bell and emails. */
  html?: string;
  images?: string[];
};
type C = Comment & { id: string };
type Person = { id: string; name: string; photo?: string };

// ---------- @mentions (v0.33) ----------
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Who a comment tags: anyone whose full name follows an @. */
export function findMentions(text: string, people: Person[], author?: string) {
  const low = text.toLowerCase();
  return people.filter((p) => p.id !== author && p.name && low.includes('@' + p.name.toLowerCase())).map((p) => p.id);
}
/** Links in comments (v0.67): [text](https://…) from pasting a link over selected words, and bare web addresses. */
const LINK_RE = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|\b(www\.[^\s<]+[^\s<.,;:!?)\]'"])/gi;
function LinkedText({ text, people }: { text: string; people: Person[] }) {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(LINK_RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(<MentionText key={k++} text={text.slice(last, i)} people={people} />);
    const href = m[2] || m[3] || (m[4] ? 'https://' + m[4] : '');
    const label = m[1] || m[3] || m[4];
    out.push(<a key={k++} href={href} target="_blank" rel="noopener noreferrer">{label}</a>);
    last = i + m[0].length;
  }
  if (last < text.length) out.push(<MentionText key={k++} text={text.slice(last)} people={people} />);
  return <>{out}</>;
}
/** Pasting a web address over selected words in a plain text box links those words: [words](address). */
export function pasteLinkOver(el: HTMLTextAreaElement | HTMLInputElement, pasted: string): string | null {
  const url = pasted.trim();
  const a = el.selectionStart ?? 0, b = el.selectionEnd ?? 0;
  if (a === b || !/^https?:\/\/\S+$/i.test(url)) return null;
  const sel = el.value.slice(a, b);
  if (/^https?:\/\//i.test(sel.trim())) return null;
  // Spaces at the edges of the selection stay outside the link.
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(sel)!;
  if (!m[2]) return null;
  return el.value.slice(0, a) + m[1] + `[${m[2].replace(/[[\]]/g, '')}](${url})` + m[3] + el.value.slice(b);
}

/** Comment text with each @Name picked out. */
function MentionText({ text, people }: { text: string; people: Person[] }) {
  const names = people.map((p) => p.name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes('@')) return <>{text}</>;
  const re = new RegExp('(@(?:' + names.map(esc).join('|') + '))', 'gi');
  return <>{text.split(re).map((part, i) => (i % 2 ? <span key={i} className="cm-mention">{part}</span> : part))}</>;
}
const mSeenKey = (scope: string) => `srtp:mseen:${scope}`;
function readMSeen(scope: string): string[] {
  try { return JSON.parse(localStorage.getItem(mSeenKey(scope)) || '[]'); } catch { return []; }
}
let mCache: { scope: string; raw: string | null; val: string[] } = { scope: '', raw: null, val: [] };
function mSnapshot(scope: string) {
  const raw = localStorage.getItem(mSeenKey(scope));
  if (mCache.scope !== scope || mCache.raw !== raw) mCache = { scope, raw, val: readMSeen(scope) };
  return mCache.val;
}
export function markMentionsSeen(scope: string, ids: string[]) {
  if (!ids.length) return;
  const next = [...new Set([...readMSeen(scope), ...ids])].slice(-500);
  try { localStorage.setItem(mSeenKey(scope), JSON.stringify(next)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
/** Comments that tag this person, and which of those they haven't opened yet. */
export function useMentions() {
  const { tripId, me } = useTripCtx();
  const { all } = useComments();
  const seen = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => mSnapshot(`${tripId}:${me}`));
  const mine = me ? all.filter((c) => !c.deleted && c.author !== me && c.mentions?.includes(me)) : [];
  return { mentions: mine, unseen: mine.filter((c) => !seen.includes(c.id)) };
}
/** Open a comment's thread on its page and scroll to the comment. */
export function jumpTo(c: C) {
  sessionStorage.setItem('srtp:openThread', c.thread);
  sessionStorage.setItem('srtp:openComment', c.id);
  go(c.link.replace(/^#\/?/, ''));
  // Already on that page: the thread is mounted, so tell it to open.
  setTimeout(() => window.dispatchEvent(new Event('srtp:openThread')), 60);
}

// ---------- What this device has read (per trip, per thread) ----------
/** Read state is kept per trip and per person, so people sharing a device don't clear each other's badges. */
const seenKey = (scope: string) => `srtp:seen:${scope}`;
const listeners = new Set<() => void>();
function readSeen(tripId: string): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(seenKey(tripId)) || '{}'); } catch { return {}; }
}
let seenCache: { trip: string; raw: string | null; val: Record<string, string> } = { trip: '', raw: null, val: {} };
function seenSnapshot(tripId: string) {
  const raw = localStorage.getItem(seenKey(tripId));
  if (seenCache.trip !== tripId || seenCache.raw !== raw) seenCache = { trip: tripId, raw, val: readSeen(tripId) };
  return seenCache.val;
}
export function markSeen(tripId: string, threads: string[]) {
  const s = readSeen(tripId);
  const now = new Date().toISOString();
  threads.forEach((t) => (s[t] = now));
  try { localStorage.setItem(seenKey(tripId), JSON.stringify(s)); } catch { /* storage full: unread state just won't persist */ }
  listeners.forEach((l) => l());
}
export function useSeen(tripId: string) {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => seenSnapshot(tripId));
}

/** Every live comment on the trip, oldest first, plus which ones are unread for this person. */
export function useComments() {
  const { store, tripId, me } = useTripCtx();
  const seen = useSeen(`${tripId}:${me}`);
  const all = store.list<Comment>('comment').filter((c) => !c.deleted || store.list<Comment>('comment').some((r) => r.parentId === c.id && !r.deleted)) as C[];
  all.sort((a, b) => a.created.localeCompare(b.created));
  // v0.129: a comment belongs to a resolved conversation when its top-level comment is resolved.
  const byId = new Map(all.map((c) => [c.id, c]));
  const isResolved = (c: C) => !!(c.parentId ? byId.get(c.parentId)?.resolved : c.resolved);
  const isUnread = (c: C) => !c.deleted && c.author !== me && c.created > (seen[c.thread] || '') && !isResolved(c);
  return { all, isUnread, isResolved, unread: all.filter(isUnread) };
}

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

// ---------- The thread inside a card ----------
/** How many live comments a thread has, and how many this person hasn't seen (for icons and badges). */
export function useThreadCount(thread: string) {
  const { all, isUnread, isResolved } = useComments();
  const list = all.filter((c) => c.thread === thread && !isResolved(c));
  return { count: list.filter((c) => !c.deleted).length, unread: list.filter(isUnread).length };
}

/**
 * The thread inside a card. `inline` (v0.63) shows just the thread, already open, with no bar:
 * for rows that have their own comment icon (tasks).
 */
export function Comments({ thread, label, inline }: { thread: string; label: string; inline?: boolean }) {
  const { store, tripId, me, people } = useTripCtx();
  const { all, isUnread, isResolved } = useComments();
  // v0.129: resolved conversations leave the card; they live on in Discussions › Comments on cards.
  const canResolve = !thread.startsWith('disc:');
  const resolvedTop = canResolve ? all.filter((c) => c.thread === thread && !c.parentId && c.resolved && !c.deleted) : [];
  const list = all.filter((c) => c.thread === thread && !(canResolve && isResolved(c)));
  const live = list.filter((c) => !c.deleted);
  const newCount = list.filter(isUnread).length;
  const [openState, setOpen] = useState(false);
  const open = inline || openState;
  const box = useRef<HTMLDetailsElement>(null);
  const meP = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
  const photoOf = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;

  // Opened from the bell or an email link: open this thread and bring it into view.
  useEffect(() => {
    const check = () => {
      if (sessionStorage.getItem('srtp:openThread') !== thread) return;
      sessionStorage.removeItem('srtp:openThread');
      const cid = sessionStorage.getItem('srtp:openComment');
      sessionStorage.removeItem('srtp:openComment');
      setOpen(true);
      setTimeout(() => {
        const el = cid ? document.getElementById('cm-' + cid) : null;
        (el || box.current)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (el) { el.classList.add('cm-flash'); setTimeout(() => el.classList.remove('cm-flash'), 2600); }
      }, 250);
    };
    check();
    window.addEventListener('srtp:openThread', check);
    return () => window.removeEventListener('srtp:openThread', check);
  }, [thread]);
  // While open, everything in it counts as read (including comments that arrive meanwhile).
  useEffect(() => {
    if (!open) return;
    markSeen(`${tripId}:${me}`, [thread]);
    if (me) markMentionsSeen(`${tripId}:${me}`, list.filter((c) => c.mentions?.includes(me)).map((c) => c.id));
  }, [open, list.length, tripId, me, thread]);

  const post = (raw: string, parentId?: string) => {
    const t = raw.trim();
    if (!t || !meP) return;
    const text = t.slice(0, 4000);
    const mentions = findMentions(text, people as Person[], meP.id);
    store.add<Comment>('comment', { thread, label, link: location.hash.split('?')[0], text, author: meP.id, authorName: meP.name, parentId, created: new Date().toISOString(), ...(mentions.length ? { mentions } : {}) });
  };
  const top = list.filter((c) => !c.parentId);
  // v0.132: the app owner can drag a comment onto another to make it (and its replies) a reply there,
  // for when someone pressed "Add a comment" when they meant Reply. There's also a "Move under" menu.
  const owner = isOwner();
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ id: string; kids: string[] } | null>(null);
  const makeReply = (id: string, to: string) => {
    const kids = list.filter((r) => r.parentId === id).map((r) => r.id);
    store.patch<Comment>('comment', id, { parentId: to });
    kids.forEach((k) => store.patch<Comment>('comment', k, { parentId: to }));
    setMoved({ id, kids });
  };
  const undoMove = () => {
    if (!moved) return;
    store.patch<Comment>('comment', moved.id, { parentId: '' });
    moved.kids.forEach((k) => store.patch<Comment>('comment', k, { parentId: moved.id }));
    setMoved(null);
  };
  // v0.114: someone tagged me here and I haven't opened this panel since: a pulsing pink alert.
  const { unseen: unseenTags } = useMentions();
  const tagged = !open && unseenTags.some((c) => c.thread === thread);

  const body = (
      <div className="cm-body">
        {!top.length && <p className="ask-help">No comments yet. Questions, ideas or a heads-up about this part of the trip go here, and the crew is notified.</p>}
        {moved && <p className="cm-moved small" role="status">Moved as a reply. <button type="button" className="text-btn small" onClick={undoMove}>Undo</button></p>}
        {top.map((c) => (
          <div key={c.id} className={'cm-thread' + (dropOn === c.id ? ' drop-on' : '') + (owner && !c.deleted ? ' cm-draggable' : '')}
            draggable={owner && !c.deleted}
            onDragStart={owner ? (e) => { setDragId(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); } : undefined}
            onDragEnd={owner ? () => { setDragId(null); setDropOn(null); } : undefined}
            onDragOver={owner ? (e) => { if (dragId && dragId !== c.id) { e.preventDefault(); setDropOn(c.id); } } : undefined}
            onDragLeave={owner ? () => setDropOn((x) => (x === c.id ? null : x)) : undefined}
            onDrop={owner ? (e) => { e.preventDefault(); if (dragId && dragId !== c.id) makeReply(dragId, c.id); setDragId(null); setDropOn(null); } : undefined}>
            <CommentItem c={c} photo={photoOf(c.author)} mine={c.author === me} unread={isUnread(c)} onReply={meP ? (t) => post(t, c.id) : undefined}
              onResolve={canResolve && meP && !c.deleted ? () => store.patch<Comment>('comment', c.id, { resolved: new Date().toISOString(), resolvedBy: meP.name }) : undefined}
              moveTargets={owner ? top.filter((x) => x.id !== c.id && !x.deleted) : undefined} onMoveUnder={(to) => makeReply(c.id, to)} />
            {list.filter((r) => r.parentId === c.id).map((r) => (
              <div key={r.id} className="cm-reply"><CommentItem c={r} photo={photoOf(r.author)} mine={r.author === me} unread={isUnread(r)} /></div>
            ))}
          </div>
        ))}
        {meP ? <Composer onPost={(t) => post(t)} placeholder="Add a comment" who={meP} /> : <p className="ask-help">To comment, choose who you are with the <strong>I am…</strong> button at the top.</p>}
        {resolvedTop.length > 0 && (
          <p className="cm-resolved-note muted small">
            {resolvedTop.length} resolved comment{resolvedTop.length === 1 ? '' : 's'} {resolvedTop.length === 1 ? 'is' : 'are'} kept in{' '}
            <a href={`#/trip/${tripId}/discussions?t=cards`}>Discussions › Comments on cards</a>, where {resolvedTop.length === 1 ? 'it' : 'they'} can be reopened.
          </p>
        )}
      </div>
  );
  if (inline) return <div className="cm-inline">{body}</div>;
  return (
    <details ref={box} className="comments" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        <span className="cm-icon" aria-hidden="true">💬</span>
        <span className="cm-title">
          {live.length ? `Comments (${live.length})` : 'Comments'}
          {/* v0.129: "new" sits right beside the word Comments. */}
          {newCount > 0 && <span className="cm-new" aria-label={`${newCount} new`}>{newCount} new</span>}
          {tagged && <span className="cm-tagged" role="img" aria-label="You were tagged here" title="You were tagged in a comment here">!</span>}
        </span>
        <span className="chev" aria-hidden="true" />
      </summary>
      {body}
    </details>
  );
}

function CommentItem({ c, photo, mine, unread, onReply, onResolve, moveTargets, onMoveUnder }: { c: C; photo?: string; mine: boolean; unread: boolean; onReply?: (t: string) => void; onResolve?: () => void; moveTargets?: C[]; onMoveUnder?: (to: string) => void }) {
  const { store, people } = useTripCtx();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  if (c.deleted) return <div className="cm-item deleted"><span className="ask-help">Comment deleted</span></div>;
  return (
    <div className={'cm-item' + (unread ? ' unread' : '')} id={'cm-' + c.id}>
      <Avatar name={c.authorName} photo={photo} size={32} />
      <div className="cm-main">
        <div className="cm-meta"><strong>{c.authorName}</strong> <span>{ago(c.created)}{c.edited ? ' · edited' : ''}</span>{unread && <span className="cm-dot" aria-label="new" />}</div>
        {editing
          ? <Composer initial={c.text} actionLabel="Save" onPost={(t) => { const text = t.trim().slice(0, 4000); store.patch<Comment>('comment', c.id, { text, edited: new Date().toISOString(), mentions: [...new Set([...(c.mentions || []), ...findMentions(text, people as Person[], c.author)])] }); setEditing(false); }} onCancel={() => setEditing(false)} />
          : <p className="cm-text"><LinkedText text={c.text} people={people as Person[]} /></p>}
        {!editing && (
          <div className="cm-actions">
            {/* v0.132: Reply is a real button, so it's the obvious way to answer. */}
            {onReply && <button type="button" className="outlined small cm-reply-btn" onClick={() => setReplying(!replying)}><span aria-hidden="true">{'\u21A9\uFE0E'}</span> Reply</button>}
            {mine && <button type="button" className="text-btn small" onClick={() => setEditing(true)}>Edit</button>}
            {mine && <button type="button" className="text-btn small" onClick={() => setConfirmDel(true)}>Delete</button>}
            {onResolve && <button type="button" className="text-btn small cm-resolve" onClick={onResolve} title="Moves this comment and its replies to Discussions, where it can be reopened">✓ Resolved</button>}
            {moveTargets && moveTargets.length > 0 && onMoveUnder && (
              <select className="cm-move" aria-label="Move this comment under another as a reply" value="" onChange={(e) => e.target.value && onMoveUnder(e.target.value)}>
                <option value="">Move under…</option>
                {moveTargets.map((t) => <option key={t.id} value={t.id}>{t.authorName.split(' ')[0]}: {t.text.slice(0, 40)}</option>)}
              </select>
            )}
          </div>
        )}
        {replying && onReply && <Composer placeholder={`Reply to ${c.authorName.split(' ')[0]}`} actionLabel="Reply" onPost={(t) => { onReply(t); setReplying(false); }} onCancel={() => setReplying(false)} autoFocus />}
      </div>
      <Dialog open={confirmDel} onClose={() => setConfirmDel(false)} title="Delete this comment?" actionLabel="Delete" action={() => { store.patch<Comment>('comment', c.id, { deleted: true, text: '' }); setConfirmDel(false); }}>
        <p className="ask-help">Replies stay, under a "Comment deleted" note.</p>
      </Dialog>
    </div>
  );
}

function Composer({ onPost, onCancel, initial = '', placeholder = 'Add a comment', actionLabel = 'Post', who, autoFocus }: {
  onPost: (t: string) => void; onCancel?: () => void; initial?: string; placeholder?: string; actionLabel?: string; who?: { name: string; photo?: string }; autoFocus?: boolean;
}) {
  const { people, me } = useTripCtx();
  const [t, setT] = useState(initial);
  const [q, setQ] = useState<{ start: number; text: string } | null>(null);
  const [hi, setHi] = useState(0);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ta.current?.focus(); }, [autoFocus]);
  // Grow with the text.
  // v0.132: grow with the text, counting the border, so no scroll bar shows until it's very long.
  const fit = () => {
    const el = ta.current;
    if (!el || !el.offsetParent) return;
    el.style.height = 'auto';
    const h = el.scrollHeight + (el.offsetHeight - el.clientHeight);
    el.style.height = Math.min(h, 240) + 'px';
    el.style.overflowY = h > 240 ? 'auto' : 'hidden';
  };
  useEffect(fit, [t]);
  useEffect(() => {
    // The box can start inside a closed comment bar; size it again once it's visible.
    const el = ta.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (el.offsetWidth) fit(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => { if (!t.trim()) return; onPost(t); setT(''); setQ(null); };
  // Typing @ suggests people on the trip.
  const look = (val: string, caret: number) => {
    const m = /(^|\s)@([^\s@]{0,24})$/.exec(val.slice(0, caret));
    setQ(m ? { start: caret - m[2].length - 1, text: m[2].toLowerCase() } : null);
    setHi(0);
  };
  const matches = q ? (people as Person[]).filter((p) => p.id !== me && p.name && p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q.text)) || (q && p.name?.toLowerCase().startsWith(q.text) && p.id !== me)).slice(0, 6) : [];
  const pick = (p: Person) => {
    if (!q) return;
    const caret = ta.current?.selectionStart ?? t.length;
    const next = t.slice(0, q.start) + '@' + p.name + ' ' + t.slice(caret);
    setT(next);
    setQ(null);
    const pos = q.start + p.name.length + 2;
    requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(pos, pos); });
  };
  return (
    <div className="cm-composer">
      {who && <Avatar name={who.name} photo={who.photo} size={32} />}
      <div className="cm-input">
        <textarea ref={ta} rows={1} value={t} placeholder={placeholder === 'Add a comment' ? 'Add a comment (type @ to tag someone)' : placeholder} aria-label={placeholder}
          onChange={(e) => { setT(e.target.value); look(e.target.value, e.target.selectionStart); }}
          onPaste={(e) => { const next = pasteLinkOver(e.currentTarget, e.clipboardData.getData('text/plain')); if (next != null) { e.preventDefault(); setT(next); } }}
          onBlur={() => setTimeout(() => setQ(null), 150)}
          onKeyDown={(e) => {
            if (q && matches.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi((hi + 1) % matches.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setHi((hi - 1 + matches.length) % matches.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[hi]); return; }
              if (e.key === 'Escape') { setQ(null); return; }
            }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); }
          }} />
        {q && matches.length > 0 && (
          <ul className="cm-suggest" role="listbox" aria-label="Tag someone">
            {matches.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === hi}>
                <button type="button" className={i === hi ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
                  <Avatar name={p.name} photo={p.photo} size={24} /> {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {(t.trim() || onCancel) && (
          <div className="cm-actions end">
            {onCancel && <button type="button" className="text-btn small" onClick={onCancel}>Cancel</button>}
            <button type="button" className="filled small" disabled={!t.trim()} onClick={send}>{actionLabel}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** "💬 2 new" for a collapsed card header, so new comments show even when the card is closed. */
export function ThreadBadge({ thread }: { thread: string }) {
  const { all, isUnread } = useComments();
  const n = all.filter((c) => c.thread === thread && isUnread(c)).length;
  return n ? <span className="cm-new" aria-label={`${n} new comment${n === 1 ? '' : 's'}`}>💬 {n} new</span> : null;
}

// ---------- Bell: every unread comment on the trip ----------
/**
 * The bell (v0.126): everything new that may need you, in one list: where you were tagged, new
 * announcements, new discussions and posts, and new comments on cards. While anything is new the
 * bell rings every few seconds and its badge pulses, so it catches the eye.
 */
export function NotificationBell() {
  const { tripId, me, store } = useTripCtx();
  const { unread, all } = useComments();
  const { mentions, unseen } = useMentions();
  const seen = useSeen(`${tripId}:${me}`);
  const [open, setOpen] = useState(false);
  // Announcements not yet opened on this device (the same record the Discussions page keeps).
  let seenPosts: string[] = [];
  try { seenPosts = JSON.parse(localStorage.getItem('srtp:seenPosts:' + tripId) || '[]'); } catch { /* storage off */ }
  const posts = store.list<{ id: string; title?: string; body?: string; author: string; authorName: string; created: string }>('post').sort((x, y) => y.created.localeCompare(x.created));
  const newPosts = posts.filter((p) => p.author !== me && !seenPosts.includes(p.id));
  // Discussions started by others that haven't been opened yet and have no replies (replies count as comments).
  const topics = store.list<{ id: string; title: string; author: string; authorName: string; created: string }>('topic');
  const newTopics = topics.filter((t) => t.author !== me && t.created > (seen['disc:' + t.id] || '') && !all.some((c) => c.thread === 'disc:' + t.id)).sort((x, y) => y.created.localeCompare(x.created));
  const recent = (unread.length ? unread : all.filter((c) => !c.deleted)).slice().reverse().slice(0, 30);
  const tags = mentions.slice().reverse().slice(0, 10);
  const shownRecent = recent.filter((c) => !tags.some((m) => m.id === c.id));
  const discNew = shownRecent.filter((c) => c.thread.startsWith('disc:'));
  const cardNew = shownRecent.filter((c) => !c.thread.startsWith('disc:'));
  const count = unread.length + unseen.filter((c) => !unread.some((u) => u.id === c.id)).length + newPosts.length + newTopics.length;
  const jump = (c: C) => {
    setOpen(false);
    if (me) markMentionsSeen(`${tripId}:${me}`, [c.id]);
    jumpTo(c);
  };
  const clean = (t?: string) => (t || '').replace(/<[^>]+>/g, ' ').replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim();
  const item = (c: C, icon: string, head: ReactNode, isNew: boolean, extra = '') => (
    <button key={extra + c.id} type="button" className={'li notif' + extra + (isNew ? ' unread' : '')} onClick={() => jump(c)}>
      <span className={'li-lead' + (icon === '@' ? ' at' : '')} aria-hidden="true">{icon}</span>
      <span className="li-text">
        <span className="li-head">{head}</span>
        <span className="li-sup">{clean(c.text)}</span>
        <span className="notif-time">{ago(c.created)}</span>
      </span>
      {isNew && <span className="cm-dot" aria-label="new" />}
    </button>
  );
  return (
    <>
      <button type="button" className={'icon-btn bell' + (count ? ' ringing' : '')} aria-label={count ? `${count} new notifications${unseen.length ? `, including ${unseen.length} where you were tagged` : ''}` : 'Notifications'} onClick={() => setOpen(true)}>
        <span className="bell-ic" aria-hidden="true">🔔</span>{count > 0 && <span className={'bell-badge' + (unseen.length ? ' tagged' : '')}>{count > 99 ? '99+' : count}</span>}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Notifications" supporting={count ? `${count} new thing${count === 1 ? '' : 's'} on this trip` : 'Nothing new. Here are the latest comments.'}>
        {tags.length > 0 && (
          <>
            <h3 className="notif-head">You were tagged</h3>
            <div className="m3-list notif-list">{tags.map((c) => item(c, '@', <><strong>{c.authorName}</strong> tagged you on {c.label}</>, unseen.some((u) => u.id === c.id), ' mention m'))}</div>
          </>
        )}
        {newPosts.length > 0 && (
          <>
            <h3 className="notif-head">New announcements</h3>
            <div className="m3-list notif-list">
              {newPosts.slice(0, 10).map((p) => (
                <button key={'p' + p.id} type="button" className="li notif unread" onClick={() => { setOpen(false); go(`trip/${tripId}/discussions?t=announcements&p=${p.id}`); }}>
                  <span className="li-lead" aria-hidden="true">📣</span>
                  <span className="li-text">
                    <span className="li-head"><strong>{p.authorName}</strong>{p.title ? `: ${p.title}` : ' posted an announcement'}</span>
                    <span className="li-sup">{clean(p.body)}</span>
                    <span className="notif-time">{ago(p.created)}</span>
                  </span>
                  <span className="cm-dot" aria-label="new" />
                </button>
              ))}
            </div>
          </>
        )}
        {(newTopics.length > 0 || discNew.length > 0) && (
          <>
            <h3 className="notif-head">Discussions</h3>
            <div className="m3-list notif-list">
              {newTopics.slice(0, 10).map((t) => (
                <button key={'t' + t.id} type="button" className="li notif unread" onClick={() => { setOpen(false); go(`trip/${tripId}/discussions?t=${t.id}`); }}>
                  <span className="li-lead" aria-hidden="true">🗨</span>
                  <span className="li-text">
                    <span className="li-head"><strong>{t.authorName}</strong> started “{t.title}”</span>
                    <span className="notif-time">{ago(t.created)}</span>
                  </span>
                  <span className="cm-dot" aria-label="new" />
                </button>
              ))}
              {discNew.map((c) => item(c, '🗨', <><strong>{c.authorName}</strong> in {c.label}</>, unread.includes(c)))}
            </div>
          </>
        )}
        {cardNew.length > 0 && (
          <>
            <h3 className="notif-head">{unread.some((c) => !c.thread.startsWith('disc:')) ? 'New comments' : 'Latest comments'}</h3>
            <div className="m3-list notif-list">{cardNew.map((c) => item(c, '💬', <><strong>{c.authorName}</strong> on {c.label}</>, unread.includes(c)))}</div>
          </>
        )}
        {!recent.length && !newPosts.length && !newTopics.length && <p className="ask-help">Nothing yet. New announcements, discussions and comments on any card show up here.</p>}
        <div className="row">
          {count > 0 && <button type="button" className="outlined" onClick={() => {
            markSeen(`${tripId}:${me}`, [...new Set([...unread.map((c) => c.thread), ...newTopics.map((t) => 'disc:' + t.id)])]);
            markMentionsSeen(`${tripId}:${me}`, unseen.map((c) => c.id));
            try { localStorage.setItem('srtp:seenPosts:' + tripId, JSON.stringify([...new Set([...seenPosts, ...posts.map((p) => p.id)])])); } catch { /* storage off */ }
            setOpen(false);
          }}>Mark all as read</button>}
          <button type="button" className="text-btn" onClick={() => { setOpen(false); sessionStorage.setItem('srtp:openTopic', 'notify'); go('profile'); }}>Email notification settings</button>
        </div>
        {!me && <p className="ask-help">Choose who you are with <strong>I am…</strong> so your own comments don't count as new.</p>}
      </Dialog>
    </>
  );
}
