/**
 * Comments: a discussion thread inside a card, collapsed by default.
 * While collapsed, the header shows how many comments there are and a pink "N new" badge for
 * comments this person hasn't seen. Opening the thread marks it read on this device.
 * The bell in the top bar lists every unread comment on the trip.
 *
 * Comments are trip records (kind "comment"), so they sync through the shared Sheet, work
 * offline, and feed the email digests sent by the Sheet's script (apps-script/Code.gs).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
};
type C = Comment & { id: string };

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
function useSeen(tripId: string) {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => seenSnapshot(tripId));
}

/** Every live comment on the trip, oldest first, plus which ones are unread for this person. */
export function useComments() {
  const { store, tripId, me } = useTripCtx();
  const seen = useSeen(`${tripId}:${me}`);
  const all = store.list<Comment>('comment').filter((c) => !c.deleted || store.list<Comment>('comment').some((r) => r.parentId === c.id && !r.deleted)) as C[];
  all.sort((a, b) => a.created.localeCompare(b.created));
  const isUnread = (c: C) => !c.deleted && c.author !== me && c.created > (seen[c.thread] || '');
  return { all, isUnread, unread: all.filter(isUnread) };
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
export function Comments({ thread, label }: { thread: string; label: string }) {
  const { store, tripId, me, people } = useTripCtx();
  const { all, isUnread } = useComments();
  const list = all.filter((c) => c.thread === thread);
  const live = list.filter((c) => !c.deleted);
  const newCount = list.filter(isUnread).length;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  const meP = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
  const photoOf = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;

  // Opened from the bell or an email link: open this thread and bring it into view.
  useEffect(() => {
    const check = () => {
      if (sessionStorage.getItem('srtp:openThread') !== thread) return;
      sessionStorage.removeItem('srtp:openThread');
      setOpen(true);
      setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
    };
    check();
    window.addEventListener('srtp:openThread', check);
    return () => window.removeEventListener('srtp:openThread', check);
  }, [thread]);
  // While open, everything in it counts as read (including comments that arrive meanwhile).
  useEffect(() => { if (open) markSeen(`${tripId}:${me}`, [thread]); }, [open, list.length, tripId, me, thread]);

  const post = (text: string, parentId?: string) => {
    const t = text.trim();
    if (!t || !meP) return;
    store.add<Comment>('comment', { thread, label, link: location.hash.split('?')[0], text: t.slice(0, 4000), author: meP.id, authorName: meP.name, parentId, created: new Date().toISOString() });
  };
  const top = list.filter((c) => !c.parentId);

  return (
    <details ref={box} className="comments" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>
        <span className="cm-icon" aria-hidden="true">💬</span>
        <span className="cm-title">{live.length ? `Comments (${live.length})` : 'Comments'}</span>
        {newCount > 0 && <span className="cm-new" aria-label={`${newCount} new`}>{newCount} new</span>}
        <span className="chev" aria-hidden="true" />
      </summary>
      <div className="cm-body">
        {!top.length && <p className="ask-help">No comments yet. Questions, ideas or a heads-up about this part of the trip go here, and the crew is notified.</p>}
        {top.map((c) => (
          <div key={c.id} className="cm-thread">
            <CommentItem c={c} photo={photoOf(c.author)} mine={c.author === me} unread={isUnread(c)} onReply={meP ? (t) => post(t, c.id) : undefined} />
            {list.filter((r) => r.parentId === c.id).map((r) => (
              <div key={r.id} className="cm-reply"><CommentItem c={r} photo={photoOf(r.author)} mine={r.author === me} unread={isUnread(r)} /></div>
            ))}
          </div>
        ))}
        {meP ? <Composer onPost={(t) => post(t)} placeholder="Add a comment" who={meP} /> : <p className="ask-help">To comment, choose who you are with the <strong>I am…</strong> button at the top.</p>}
      </div>
    </details>
  );
}

function CommentItem({ c, photo, mine, unread, onReply }: { c: C; photo?: string; mine: boolean; unread: boolean; onReply?: (t: string) => void }) {
  const { store } = useTripCtx();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  if (c.deleted) return <div className="cm-item deleted"><span className="ask-help">Comment deleted</span></div>;
  return (
    <div className={'cm-item' + (unread ? ' unread' : '')}>
      <Avatar name={c.authorName} photo={photo} size={32} />
      <div className="cm-main">
        <div className="cm-meta"><strong>{c.authorName}</strong> <span>{ago(c.created)}{c.edited ? ' · edited' : ''}</span>{unread && <span className="cm-dot" aria-label="new" />}</div>
        {editing
          ? <Composer initial={c.text} actionLabel="Save" onPost={(t) => { store.patch<Comment>('comment', c.id, { text: t.trim().slice(0, 4000), edited: new Date().toISOString() }); setEditing(false); }} onCancel={() => setEditing(false)} />
          : <p className="cm-text">{c.text}</p>}
        {!editing && (
          <div className="cm-actions">
            {onReply && <button type="button" className="text-btn small" onClick={() => setReplying(!replying)}>Reply</button>}
            {mine && <button type="button" className="text-btn small" onClick={() => setEditing(true)}>Edit</button>}
            {mine && <button type="button" className="text-btn small" onClick={() => setConfirmDel(true)}>Delete</button>}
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
  const [t, setT] = useState(initial);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ta.current?.focus(); }, [autoFocus]);
  // Grow with the text.
  useEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 240) + 'px'; } }, [t]);
  const send = () => { if (!t.trim()) return; onPost(t); setT(''); };
  return (
    <div className="cm-composer">
      {who && <Avatar name={who.name} photo={who.photo} size={32} />}
      <div className="cm-input">
        <textarea ref={ta} rows={1} value={t} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setT(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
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
export function NotificationBell() {
  const { tripId, me } = useTripCtx();
  const { unread, all } = useComments();
  const [open, setOpen] = useState(false);
  const recent = (unread.length ? unread : all.filter((c) => !c.deleted)).slice().reverse().slice(0, 30);
  const jump = (c: C) => {
    setOpen(false);
    sessionStorage.setItem('srtp:openThread', c.thread);
    go(c.link.replace(/^#\/?/, ''));
    // Already on that page: the thread is mounted, so tell it to open.
    setTimeout(() => window.dispatchEvent(new Event('srtp:openThread')), 60);
  };
  return (
    <>
      <button type="button" className="icon-btn bell" aria-label={unread.length ? `${unread.length} unread comments` : 'Comments and notifications'} onClick={() => setOpen(true)}>
        🔔{unread.length > 0 && <span className="bell-badge">{unread.length > 99 ? '99+' : unread.length}</span>}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Notifications" supporting={unread.length ? `${unread.length} new comment${unread.length === 1 ? '' : 's'} on this trip` : 'No new comments. Here are the latest ones.'}>
        {!recent.length && <p className="ask-help">No comments on this trip yet. Every card with a 💬 Comments drop-down can hold a discussion.</p>}
        <div className="m3-list notif-list">
          {recent.map((c) => (
            <button key={c.id} type="button" className={'li notif' + (unread.includes(c) ? ' unread' : '')} onClick={() => jump(c)}>
              <span className="li-lead" aria-hidden="true">💬</span>
              <span className="li-text">
                <span className="li-head"><strong>{c.authorName}</strong> on {c.label}</span>
                <span className="li-sup">{c.text}</span>
                <span className="notif-time">{ago(c.created)}</span>
              </span>
              {unread.includes(c) && <span className="cm-dot" aria-label="new" />}
            </button>
          ))}
        </div>
        <div className="row">
          {unread.length > 0 && <button type="button" className="outlined" onClick={() => markSeen(`${tripId}:${me}`, [...new Set(unread.map((c) => c.thread))])}>Mark all as read</button>}
          <button type="button" className="text-btn" onClick={() => { setOpen(false); sessionStorage.setItem('srtp:openTopic', 'notify'); go('profile'); }}>Email notification settings</button>
        </div>
        {!me && <p className="ask-help">Choose who you are with <strong>I am…</strong> so your own comments don't count as new.</p>}
      </Dialog>
    </>
  );
}
