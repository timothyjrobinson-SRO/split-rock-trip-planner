/**
 * Comments: a discussion thread inside a card, collapsed by default.
 * While collapsed, the header shows how many comments there are and a pink "N new" badge for
 * comments this person hasn't seen. Opening the thread marks it read on this device.
 * The bell in the top bar lists every unread comment on the trip.
 *
 * Comments are trip records (kind "comment"), so they sync through the shared Sheet, work
 * offline, and feed the email digests sent by the Sheet's script (apps-script/Code.gs).
 */
import { readState, updateReadState } from '../lib/readState';
import { isOwner } from '../lib/defaults';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { appLinkLabel } from '../lib/appLinks';
import { Avatar } from './Avatar';
import { Dialog } from './m3';

export type Comment = {
  thread: string;       // which card, e.g. "gear:Camp Gear"
  label: string;        // human name of the card, for the bell and emails
  link: string;         // the page it lives on, e.g. "#/trip/<id>/gear"
  text: string;
  author: string;       // trip person id
  authorName: string;
  parentId?: string;    // the top comment of the conversation (replies always point here)
  /** v0.197: the reply this one answers, when it answers a reply rather than the top comment. */
  replyTo?: string;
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
    const label = m[1] || appLinkLabel(href) || m[3] || m[4];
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
// v0.133: read state lives in the trip data per person (lib/readState), so it follows the account.
const split = (scope: string) => { const i = scope.indexOf(':'); return [scope.slice(0, i), scope.slice(i + 1)] as const; };
export function markMentionsSeen(scope: string, ids: string[]) {
  if (!ids.length) return;
  const [t, m] = split(scope);
  updateReadState(t, m, { mentions: ids });
  listeners.forEach((l) => l());
}
/** Comments that tag this person, and which of those they haven't opened yet. */
export function useMentions() {
  const { tripId, me } = useTripCtx();
  const { all } = useComments();
  const seen = readState(tripId, me || '').mentions || [];
  const mine = me ? all.filter((c) => !c.deleted && c.author !== me && c.mentions?.includes(me)) : [];
  return { mentions: mine, unseen: mine.filter((c) => !seen.includes(c.id)) };
}
/** Open a comment's thread on its page and scroll to the comment. */
export function jumpTo(c: C) {
  sessionStorage.setItem('srtp:openThread', c.thread);
  sessionStorage.setItem('srtp:openComment', c.id);
  // v0.203.8: a task's comments live in its window on the to-do board, wherever they were written.
  const trip = /^#?\/?trip\/([^/?]+)/.exec(c.link)?.[1];
  go(c.thread.startsWith('task:') && trip ? `trip/${trip}/todo` : c.link.replace(/^#\/?/, ''));
  // Already on that page: the thread is mounted, so tell it to open.
  setTimeout(() => window.dispatchEvent(new Event('srtp:openThread')), 60);
}

// ---------- What each person has read (per trip, per thread) ----------
const listeners = new Set<() => void>();
export function markSeen(scope: string, threads: string[]) {
  const [t, m] = split(scope);
  updateReadState(t, m, { threads });
  listeners.forEach((l) => l());
}
export function useSeen(scope: string) {
  const [t, m] = split(scope);
  useTripCtx(); // re-render when the trip data (and so the read state) changes
  return readState(t, m).threads || {};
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

  const post = (raw: string, parentId?: string, replyTo?: string) => {
    const t = raw.trim();
    if (!t || !meP) return;
    const text = t.slice(0, 4000);
    const mentions = findMentions(text, people as Person[], meP.id);
    store.add<Comment>('comment', { thread, label, link: location.hash.split('?')[0], text, author: meP.id, authorName: meP.name, parentId, ...(replyTo ? { replyTo } : {}), created: new Date().toISOString(), ...(mentions.length ? { mentions } : {}) });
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
            {/* v0.197: every reply can be answered. Answers show indented under the reply they answer, two
                levels deep at most: deeper answers sit at the second level, in time order, with who they answer. */}
            {nest(list.filter((r) => r.parentId === c.id), c.id).map(({ r, depth, to }) => (
              <div key={r.id} className={'cm-reply' + (depth > 1 ? ' cm-reply2' : '')}>
                <CommentItem c={r} photo={photoOf(r.author)} mine={r.author === me} unread={isUnread(r)} replyingTo={to ? list.find((x) => x.id === to)?.authorName : undefined}
                  onReply={meP ? (t) => post(t, c.id, r.id) : undefined} />
              </div>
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

/**
 * Replies in reading order with how far to indent each (v0.197): a reply to the top comment is level 1;
 * answers to it, and answers to those, are level 2 (never deeper), each after the reply it answers.
 * `to` names the reply being answered when the indent alone doesn't show it (answers to level-2 replies).
 */
export function nest<T extends { id: string; created: string; replyTo?: string }>(replies: T[], rootId: string): { r: T; depth: number; to?: string }[] {
  const ids = new Set(replies.map((r) => r.id));
  const parentOf = (r: T) => (r.replyTo && r.replyTo !== rootId && ids.has(r.replyTo) ? r.replyTo : '');
  const byTime = [...replies].sort((a, b) => a.created.localeCompare(b.created));
  const level1 = byTime.filter((r) => !parentOf(r));
  const out: { r: T; depth: number; to?: string }[] = [];
  for (const top of level1) {
    out.push({ r: top, depth: 1 });
    // Everything under this reply, at any depth, shown at level 2 in time order.
    const under = new Set([top.id]);
    let grew = true;
    while (grew) { grew = false; for (const r of byTime) if (!under.has(r.id) && under.has(parentOf(r))) { under.add(r.id); grew = true; } }
    for (const r of byTime) if (r.id !== top.id && under.has(r.id)) out.push({ r, depth: 2, to: parentOf(r) !== top.id ? parentOf(r) : undefined });
  }
  return out;
}

function CommentItem({ c, photo, mine, unread, onReply, onResolve, moveTargets, onMoveUnder, replyingTo }: { c: C; photo?: string; mine: boolean; unread: boolean; onReply?: (t: string) => void; onResolve?: () => void; moveTargets?: C[]; onMoveUnder?: (to: string) => void; replyingTo?: string }) {
  const { store, people } = useTripCtx();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  if (c.deleted) return <div className="cm-item deleted"><span className="ask-help">Comment deleted</span></div>;
  return (
    <div className={'cm-item' + (unread ? ' unread' : '')} id={'cm-' + c.id}>
      {/* v0.197: the photo sits in the card, beside the name. */}
      <div className="cm-main">
        <div className="cm-meta"><Avatar name={c.authorName} photo={photo} size={28} /><strong>{c.authorName}</strong> <span>{ago(c.created)}{c.edited ? ' · edited' : ''}</span>{replyingTo && <span className="cm-to">replying to {replyingTo.split(' ')[0]}</span>}{unread && <span className="cm-dot" aria-label="new" />}</div>
        {editing
          ? <Composer initial={c.text} actionLabel="Save" onPost={(t) => { const text = t.trim().slice(0, 4000); store.patch<Comment>('comment', c.id, { text, edited: new Date().toISOString(), mentions: [...new Set([...(c.mentions || []), ...findMentions(text, people as Person[], c.author)])] }); setEditing(false); }} onCancel={() => setEditing(false)} />
          : <p className="cm-text"><LinkedText text={c.text} people={people as Person[]} /></p>}
        {!editing && (
          <div className="cm-actions">
            {/* v0.132: Reply is a real button, so it's the obvious way to answer. */}
            {onReply && <button type="button" className="outlined small cm-reply-btn" onClick={() => setReplying(!replying)}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg> Reply</button>}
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
  const { unread, all, isResolved } = useComments();
  const { mentions, unseen } = useMentions();
  const seen = useSeen(`${tripId}:${me}`);
  const rs = readState(tripId, me || '');
  const [open, setOpen] = useState(false);
  const seenPosts = rs.posts || [];
  const dismissed = new Set(rs.dismissed || []);
  const posts = store.list<{ id: string; title?: string; body?: string; author: string; authorName: string; created: string }>('post');
  const topics = store.list<{ id: string; title: string; author: string; authorName: string; created: string }>('topic');
  const clean = (t?: string) => (t || '').replace(/<[^>]+>/g, ' ').replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim();

  // v0.133: one list of notifications, each with a key so it can be dismissed. NEW = not read yet;
  // OLD = read in the last few weeks. Read and dismissed are kept per person in the trip data.
  type N = { key: string; icon: string; head: ReactNode; sup?: string; time: string; isNew: boolean; open: () => void; read: () => void; tag?: boolean };
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const items: N[] = [];
  const tagIds = new Set(mentions.map((c) => c.id));
  for (const c of mentions) items.push({
    key: 'm:' + c.id, icon: '@', tag: true, head: <><strong>{c.authorName}</strong> tagged you on {c.label}</>, sup: clean(c.text), time: c.created,
    isNew: unseen.some((u) => u.id === c.id), open: () => { markMentionsSeen(`${tripId}:${me}`, [c.id]); jumpTo(c); }, read: () => markMentionsSeen(`${tripId}:${me}`, [c.id]),
  });
  for (const p of posts) if (p.author !== me) items.push({
    key: 'p:' + p.id, icon: '📣', head: <><strong>{p.authorName}</strong>{p.title ? `: ${p.title}` : ' posted an announcement'}</>, sup: clean(p.body), time: p.created,
    isNew: !seenPosts.includes(p.id), open: () => { updateReadState(tripId, me || '', { posts: [p.id] }); sessionStorage.setItem('srtp:openAnn', p.id); go(`trip/${tripId}/home`); setTimeout(() => window.dispatchEvent(new Event('srtp:openAnn')), 80); }, read: () => updateReadState(tripId, me || '', { posts: [p.id] }),
  });
  for (const t of topics) if (t.author !== me && !all.some((c) => c.thread === 'disc:' + t.id)) items.push({
    key: 't:' + t.id, icon: '🗨', head: <><strong>{t.authorName}</strong> started “{t.title}”</>, time: t.created,
    isNew: t.created > (seen['disc:' + t.id] || ''), open: () => { markSeen(`${tripId}:${me}`, ['disc:' + t.id]); go(`trip/${tripId}/discussions?t=${t.id}`); }, read: () => markSeen(`${tripId}:${me}`, ['disc:' + t.id]),
  });
  for (const c of all) if (!c.deleted && c.author !== me && !tagIds.has(c.id) && !isResolved(c)) {
    const isNew = unread.includes(c);
    if (!isNew && c.created < since) continue;
    items.push({
      key: 'c:' + c.id, icon: c.thread.startsWith('disc:') ? '🗨' : '💬', head: <><strong>{c.authorName}</strong> {c.thread.startsWith('disc:') ? 'in' : 'on'} {c.label}</>, sup: clean(c.text), time: c.created,
      isNew, open: () => jumpTo(c), read: () => markSeen(`${tripId}:${me}`, [c.thread]),
    });
  }
  const live = items.filter((n) => !dismissed.has(n.key)).sort((x, y) => y.time.localeCompare(x.time));
  const fresh = live.filter((n) => n.isNew);
  const old = live.filter((n) => !n.isNew && n.time >= since).slice(0, 30);
  const count = fresh.length;
  const dismiss = (keys: string[]) => me && updateReadState(tripId, me, { dismissed: keys });
  const readAll = () => {
    markSeen(`${tripId}:${me}`, [...new Set([...unread.map((c) => c.thread), ...topics.map((t) => 'disc:' + t.id)])]);
    markMentionsSeen(`${tripId}:${me}`, unseen.map((c) => c.id));
    if (me) updateReadState(tripId, me, { posts: posts.map((p) => p.id) });
  };
  const row = (n: N) => (
    <div key={n.key} className={'notif-row' + (n.isNew ? ' unread' : '')}>
      <button type="button" className={'li notif' + (n.tag ? ' mention m' : '')} onClick={() => { setOpen(false); n.open(); }}>
        <span className={'li-lead' + (n.tag ? ' at' : '')} aria-hidden="true">{n.icon}</span>
        <span className="li-text">
          <span className="li-head">{n.head}</span>
          {n.sup && <span className="li-sup">{n.sup}</span>}
          <span className="notif-time">{ago(n.time)}</span>
        </span>
        {n.isNew && <span className="cm-dot" aria-label="new" />}
      </button>
      <button type="button" className="icon-btn sm notif-x" aria-label="Dismiss" title="Dismiss" onClick={() => { n.read(); dismiss([n.key]); }}>✕</button>
    </div>
  );
  return (
    <>
      <button type="button" className={'icon-btn bell' + (count ? ' ringing' : '')} aria-label={count ? `${count} new notifications${unseen.length ? `, including ${unseen.length} where you were tagged` : ''}` : 'Notifications'} onClick={() => setOpen(true)}>
        <span className="bell-ic" aria-hidden="true">🔔</span>{count > 0 && <span className={'bell-badge' + (unseen.length ? ' tagged' : '')}>{count > 99 ? '99+' : count}</span>}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Notifications" supporting={count ? `${count} new thing${count === 1 ? '' : 's'} on this trip` : 'Nothing new.'}>
        {(fresh.length > 0 || old.length > 0) && (
          <div className="row wrap notif-top">
            {fresh.length > 0 && <button type="button" className="outlined small" onClick={readAll}>Mark all as read</button>}
            <button type="button" className="text-btn small" onClick={() => { readAll(); dismiss(live.map((n) => n.key)); }}>Dismiss all</button>
          </div>
        )}
        {fresh.length > 0 && (
          <>
            <h3 className="notif-sec new">New</h3>
            <div className="m3-list notif-list">{fresh.slice(0, 40).map(row)}</div>
          </>
        )}
        {old.length > 0 && (
          <>
            <h3 className="notif-sec old">Old</h3>
            <div className="m3-list notif-list old">{old.map(row)}</div>
          </>
        )}
        {!fresh.length && !old.length && <p className="ask-help">You're all caught up. New announcements, discussions and comments on any card show up here.</p>}
        <div className="row">
          <button type="button" className="text-btn" onClick={() => { setOpen(false); sessionStorage.setItem('srtp:openTopic', 'notify'); go('profile'); }}>Email notification settings</button>
        </div>
        {!me && <p className="ask-help">Choose who you are with <strong>I am…</strong> so your own comments don't count as new.</p>}
      </Dialog>
    </>
  );
}
