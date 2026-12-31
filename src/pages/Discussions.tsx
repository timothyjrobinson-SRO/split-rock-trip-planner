/**
 * Discussions (v0.63): a small forum for the trip, under Trip plan.
 *
 * A topic record holds the title. Every post, the opening one included, is a trip comment
 * (kind "comment", thread "disc:<topic id>"), so posts sync like other comments, show under the
 * bell, count as unread, and go into the email digests. Posts carry formatted text (bold,
 * italics and underline only, cleaned before it is saved and again before it is shown) and photos,
 * which can be uploaded or pasted straight into the box.
 */
import { DriveButton } from '../components/DrivePick';
import { cropImages } from '../components/Cropper';
import { PostPhotos } from '../components/PhotoZoom';
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';
import { uploadPhoto } from '../lib/store';
import { imgUrl } from '../lib/safe';
import { Avatar } from '../components/Avatar';
import { TextField } from '../components/m3';
import { findMentions, jumpTo, markSeen, nest, useComments, useSeen, type Comment } from '../components/Comments';
import { Announcements, sortedPosts, unseenPostCount, useIsLeader, type Post as AnnPost } from './Dashboard';
import { ScheduledReminders } from '../components/ScheduledReminders';

type Topic = { id: string; title: string; author: string; authorName: string; created: string };
type Post = Comment & { id: string };

// ---------- Formatted text: only bold, italics, underline and line breaks survive ----------
const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P', 'A']);
export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (el: Element) => {
    for (const child of [...el.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE) { child.remove(); continue; }
      const c = child as Element;
      if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'SVG', 'MATH', 'IMG', 'VIDEO', 'AUDIO'].includes(c.tagName)) { c.remove(); continue; }
      walk(c);
      if (c.tagName === 'A') {
        // Links (v0.67): web and email addresses only; they open in a new tab.
        const href = (c.getAttribute('href') || '').trim();
        for (const a of [...c.attributes]) c.removeAttribute(a.name);
        if (/^(https?:\/\/|mailto:)/i.test(href)) { c.setAttribute('href', href); c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener noreferrer'); }
        else c.replaceWith(...c.childNodes);
      } else if (KEEP.has(c.tagName)) {
        for (const a of [...c.attributes]) c.removeAttribute(a.name);
      } else {
        c.replaceWith(...c.childNodes);
      }
    }
  };
  const root = doc.body.firstElementChild as Element;
  walk(root);
  return root.innerHTML.slice(0, 20000);
}
/** Web addresses typed as plain text become links (in already-cleaned HTML). */
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])|\b(www\.[^\s<]+[^\s<.,;:!?)\]'"])/gi;
function linkify(html: string) {
  if (!/https?:\/\/|www\./i.test(html)) return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild as Element;
  const walk = (el: Element) => {
    for (const n of [...el.childNodes]) {
      if (n.nodeType === Node.ELEMENT_NODE) { if ((n as Element).tagName !== 'A') walk(n as Element); continue; }
      if (n.nodeType !== Node.TEXT_NODE) continue;
      const t = n.textContent || '';
      URL_RE.lastIndex = 0;
      if (!URL_RE.test(t)) continue;
      URL_RE.lastIndex = 0;
      const frag = doc.createDocumentFragment();
      let last = 0;
      for (const m of t.matchAll(URL_RE)) {
        const i = m.index ?? 0;
        if (i > last) frag.append(t.slice(last, i));
        const a = doc.createElement('a');
        a.href = m[1] || 'https://' + m[2]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = m[0];
        frag.append(a);
        last = i + m[0].length;
      }
      if (last < t.length) frag.append(t.slice(last));
      n.replaceWith(frag);
    }
  };
  walk(root);
  return root.innerHTML;
}
const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Picks out @Name for people on the trip (in already-cleaned HTML). */
function markMentions(html: string, people: { name: string }[]) {
  const names = people.map((p) => p.name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !html.includes('@')) return html;
  const re = new RegExp('@(' + names.map((n) => escRe(escHtml(n))).join('|') + ')', 'gi');
  // Only in text, never inside a tag's attributes.
  return html.split(/(<[^>]*>)/).map((part) => (part.startsWith('<') ? part : part.replace(re, (m) => `<span class="cm-mention">${m}</span>`))).join('');
}
const plainOf = (html: string) => {
  const d = new DOMParser().parseFromString(html.replace(/<(br|\/div|\/p)>/gi, '\n$&'), 'text/html');
  return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
};

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};

function useTopicParam(name = 't') {
  const read = () => new URLSearchParams(location.hash.split('?')[1] || '').get(name) || '';
  const [t, setT] = useState(read);
  useEffect(() => {
    const on = () => setT(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return t;
}

export default function DiscussionsPage() {
  const topicId = useTopicParam();
  const focus = useTopicParam('p');
  const { store, tripId } = useTripCtx();
  // v0.108.4: Announcements is a special discussion of its own.
  if (topicId === 'announcements') return (
    <div className="stack disc">
      <button className="text-btn disc-back" onClick={() => go(`trip/${tripId}/discussions`)}>‹ All discussions</button>
      <Announcements focus={focus || undefined} />
    </div>
  );
  const topic = topicId ? store.get<Omit<Topic, 'id'>>('topic', topicId) : undefined;
  return topic ? <TopicView topic={{ ...topic, id: topicId }} /> : <TopicList />;
}

/**
 * Comments on cards around the app (v0.117): every card's comment thread in one list, newest
 * activity first. Tapping one opens that card's comments on its page. Resolved conversations
 * (v0.129) are listed in full below, with Reopen, which puts them back on their card.
 */
function CardThreads() {
  const { all, isUnread, isResolved } = useComments();
  const { store, people } = useTripCtx();
  const fromLink = useTopicParam() === 'cards';
  const [open, setOpen] = useState(fromLink);
  const [showResolved, setShowResolved] = useState(fromLink);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { if (fromLink) setTimeout(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200); }, [fromLink]);
  const live = all.filter((c) => !c.deleted && !c.thread.startsWith('disc:') && !isResolved(c));
  const threads = [...live.reduce((m, c) => m.set(c.thread, [...(m.get(c.thread) || []), c]), new Map<string, typeof live>()).values()]
    .map((list) => ({ last: list[list.length - 1], n: list.length, unread: list.filter(isUnread).length, label: list[list.length - 1].label || list[0].label }))
    .sort((a, b) => b.last.created.localeCompare(a.last.created));
  const resolved = all.filter((c) => !c.parentId && c.resolved && !c.thread.startsWith('disc:')).sort((a, b) => (b.resolved || '').localeCompare(a.resolved || ''));
  const unread = threads.reduce((n, t) => n + t.unread, 0);
  const photoOf = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  const reopen = (id: string) => store.patch('comment', id, { resolved: '', resolvedBy: '' });
  return (
    <section ref={box} className="card card-threads" id="card-threads">
      <button type="button" className="ct-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ct-ic" aria-hidden="true">💬</span>
        <span className="ct-title">Comments on cards{threads.length ? <span className="tag">{threads.length}</span> : null}{unread > 0 && <span className="cm-new">{unread} new</span>}</span>
        <span className="ct-sub muted small">The comment bars under cards around the app, all in one place.</span>
        <span className={"ct-chev" + (open ? " up" : "")} aria-hidden="true">▾</span>
      </button>
      {open && (threads.length ? (
        <ul className="ct-list">
          {threads.map((t) => (
            <li key={t.last.thread}>
              <button type="button" className={'ct-item' + (t.unread ? ' unread' : '')} onClick={() => jumpTo(t.last)}>
                <span className="ct-label">{t.label || 'A card'}{t.unread > 0 && <span className="cm-new">{t.unread} new</span>}</span>
                <span className="ct-snip">{t.last.authorName.split(' ')[0]}: {t.last.text.replace(/\s+/g, ' ').slice(0, 140)}</span>
                <span className="ct-meta muted small">{t.n} comment{t.n === 1 ? '' : 's'} · {ago(t.last.created)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="muted">No open comments on cards.</p>)}
      {open && resolved.length > 0 && (
        <div className="ct-resolved">
          <button type="button" className="text-btn small" aria-expanded={showResolved} onClick={() => setShowResolved(!showResolved)}>
            {showResolved ? 'Hide' : 'Show'} resolved ({resolved.length})
          </button>
          {showResolved && (
            <ul className="ct-res-list">
              {resolved.map((c) => {
                const replies = all.filter((r) => r.parentId === c.id && !r.deleted);
                return (
                  <li key={c.id} className="ct-res">
                    <div className="ct-res-head">
                      <span className="ct-label">{c.label || 'A card'}</span>
                      <span className="tag ok">✓ Resolved{c.resolvedBy ? ` by ${c.resolvedBy.split(' ')[0]}` : ''} · {ago(c.resolved!)}</span>
                    </div>
                    {[c, ...replies].map((x) => (
                      <div key={x.id} className={'ct-res-c' + (x.parentId ? ' reply' : '')}>
                        <Avatar name={x.authorName} photo={photoOf(x.author)} size={24} />
                        <div><strong>{x.authorName.split(' ')[0]}</strong> <span className="muted small">{ago(x.created)}</span><p>{x.deleted ? <em className="muted">Comment deleted</em> : x.text}</p></div>
                      </div>
                    ))}
                    <div className="row wrap">
                      <button type="button" className="outlined small" onClick={() => reopen(c.id)}>Reopen</button>
                      <span className="muted small">Puts it back on the card.</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

/** The Announcements discussion, always first in the list (v0.108.4). */
function AnnouncementsItem() {
  const { store, tripId, me, people } = useTripCtx();
  const posts = sortedPosts(store.list<AnnPost>('post'));
  const latest = [...posts].sort((a, b) => b.created.localeCompare(a.created))[0];
  const unseen = unseenPostCount(tripId, posts, me);
  const snip = latest ? (latest.title ? latest.title + ': ' : '') + (latest.body || '').replace(/[#*_>`[\]]/g, '').replace(/\s+/g, ' ').trim() : '';
  const photo = latest && (people.find((p) => p.id === latest.author) as { photo?: string } | undefined)?.photo;
  return (
    <ul className="disc-list disc-ann">
      <li>
        <button className={'disc-item' + (unseen ? ' unread' : '')} onClick={() => go(`trip/${tripId}/discussions?t=announcements`)}>
          {latest ? <Avatar name={latest.authorName} photo={photo} size={36} /> : <span className="disc-ann-ic" aria-hidden="true">📣</span>}
          <span className="disc-item-main">
            <span className="disc-item-title">Announcements<span className="disc-pin" aria-label="Pinned" title="Pinned">📌</span><span className="tag">Leaders</span>{unseen > 0 && <span className="cm-new">{unseen} new</span>}</span>
            <span className="disc-item-snip">{snip ? snip.slice(0, 160) + (snip.length > 160 ? '…' : '') : 'News, plans and reminders from the trip leaders. Nothing posted yet.'}</span>
            {latest && <span className="disc-item-meta">{posts.length} announcement{posts.length === 1 ? '' : 's'} · latest {ago(latest.created)} by {latest.authorName.split(' ')[0]}</span>}
          </span>
          <span className="disc-chev" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
  );
}

// ---------- The list of discussions ----------
function TopicList() {
  const { store, tripId, me, people } = useTripCtx();
  const leader = useIsLeader();
  const { all, isUnread } = useComments();
  const seen = useSeen(`${tripId}:${me}`);
  const [starting, setStarting] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const meP = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
  const allTopics = store.list<Omit<Topic, 'id'>>('topic').map((t) => {
    const posts = all.filter((c) => c.thread === 'disc:' + t.id && !c.deleted);
    const last = posts.at(-1);
    const unread = posts.filter(isUnread).length + (t.author !== me && t.created > (seen['disc:' + t.id] || '') && !posts.length ? 1 : 0);
    return { ...t, posts, last, unread, at: last?.created || t.created };
  }).sort((a, b) => b.at.localeCompare(a.at));
  // Search (v0.64): titles, every post's text, and who wrote it.
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (t: string) => words.every((w) => t.toLowerCase().includes(w));
  const topics = words.length
    ? allTopics.map((t) => {
      const inTitle = hit(t.title);
      const post = t.posts.find((p) => hit(`${p.text} ${p.authorName}`));
      return inTitle || post ? { ...t, match: !inTitle && post ? post : undefined } : null;
    }).filter(Boolean) as (typeof allTopics[number] & { match?: Post })[]
    : allTopics as (typeof allTopics[number] & { match?: Post })[];
  const closeSearch = () => { setSearching(false); setQ(''); };
  const photoOf = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  const open = (id: string) => go(`trip/${tripId}/discussions?t=${id}`);

  const start = (title: string, html: string, images: string[]) => {
    if (!meP) return;
    const created = new Date().toISOString();
    const id = store.add('topic', { title, author: meP.id, authorName: meP.name, created });
    if (typeof id === 'string') {
      postTo(store, { id, title }, tripId, meP, people, html, images);
      setStarting(false);
      open(id);
    } else setStarting(false);
  };

  return (
    <div className="stack disc">
      <div className="row spread wrap disc-head">
        <h2><span className="h-ic" aria-hidden="true">💬</span>Discussions</h2>
        <span className={'row disc-head-tools' + (searching ? ' searching' : '')}>
          {searching ? (
            <span className="disc-search">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M15 15l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <input type="search" autoFocus value={q} placeholder="Search discussions" aria-label="Search discussions" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') closeSearch(); }} />
              <button type="button" className="disc-search-x" aria-label="Close search" onClick={closeSearch}>✕</button>
            </span>
          ) : allTopics.length > 0 && (
            <button type="button" className="icon-btn disc-search-btn" aria-label="Search discussions" title="Search" onClick={() => setSearching(true)}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M15 15l5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          )}
          {meP && !starting && <button className="filled disc-new-btn" onClick={() => setStarting(true)}>+ New discussion</button>}
        </span>
      </div>
      {words.length > 0 && <p className="muted small disc-results">{topics.length ? `${topics.length} discussion${topics.length === 1 ? '' : 's'} found` : `Nothing found for "${q.trim()}".`}</p>}
      {!meP && <p className="ask-help">To post, choose who you are with the <strong>I am…</strong> button at the top.</p>}
      {starting && (
        <section className="card disc-new">
          <h3>New discussion</h3>
          <NewTopic onStart={start} onCancel={() => setStarting(false)} />
        </section>
      )}
      {!words.length && <AnnouncementsItem />}
      {!words.length && <CardThreads />}
      {!allTopics.length && !starting && (
        <section className="card"><p className="muted">No discussions yet. Start one for anything the crew should talk through: route options, food ideas, photos from last year.</p></section>
      )}
      {topics.length > 0 && (
        <ul className="disc-list">
          {topics.map((t) => {
            const first = t.posts[0];
            const replies = Math.max(0, t.posts.length - 1);
            const src = t.match || first;
            const snippet = src ? (t.match ? `${t.match.authorName.split(' ')[0]}: ` : '') + (src.text || '').replace(/\s+/g, ' ').slice(0, 160) : '';
            const pics = t.posts.reduce((n, p) => n + (p.images?.length || 0), 0);
            return (
              <li key={t.id}>
                <button className={'disc-item' + (t.unread ? ' unread' : '')} onClick={() => open(t.id)}>
                  <Avatar name={t.authorName} photo={photoOf(t.author)} size={36} />
                  <span className="disc-item-main">
                    <span className="disc-item-title">{t.title}{t.unread > 0 && <span className="cm-new">{t.unread} new</span>}</span>
                    {snippet && <span className="disc-item-snip">{snippet}{(src?.text || '').length > 160 ? '…' : ''}</span>}
                    <span className="disc-item-meta">
                      {t.authorName.split(' ')[0]} · {ago(t.created)}
                      {' · '}{replies} {replies === 1 ? 'reply' : 'replies'}
                      {pics > 0 && <> · {pics} photo{pics === 1 ? '' : 's'}</>}
                      {t.last && replies > 0 && <> · last reply {ago(t.last.created)} by {t.last.authorName.split(' ')[0]}</>}
                    </span>
                  </span>
                  <span className="disc-chev" aria-hidden="true">›</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {/* v0.195.1: leaders' scheduled reminders sit at the bottom; when one goes out it's posted in Announcements at the top. */}
      {leader && !words.length && <section className="card rmd-card"><ScheduledReminders /></section>}
    </div>
  );
}

function postTo(
  store: ReturnType<typeof useTripCtx>['store'], topic: { id: string; title: string }, tripId: string,
  meP: { id: string; name: string }, people: unknown[], html: string, images: string[], replyTo?: string,
) {
  const clean = cleanHtml(html);
  const text = plainOf(clean).slice(0, 4000) || (images.length ? `(${images.length} photo${images.length === 1 ? '' : 's'})` : '');
  const mentions = findMentions(text, people as { id: string; name: string }[], meP.id);
  store.add<Comment>('comment', {
    thread: 'disc:' + topic.id, label: `Discussion: ${topic.title}`, link: `#/trip/${tripId}/discussions?t=${topic.id}`,
    text, html: clean, images, author: meP.id, authorName: meP.name, created: new Date().toISOString(), ...(replyTo ? { replyTo } : {}), ...(mentions.length ? { mentions } : {}),
  });
}

function NewTopic({ onStart, onCancel }: { onStart: (title: string, html: string, images: string[]) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  return (
    <div className="stack-s">
      <TextField label="Title" value={title} onInput={setTitle} onSave={setTitle} placeholder="For example: Which route on day 3?" />
      <RichComposer actionLabel="Start discussion" needsTitle={!title.trim()} onCancel={onCancel} onPost={(html, images) => onStart(title.trim(), html, images)} placeholder="Write the first post. Paste or add photos if you like." />
    </div>
  );
}

// ---------- One discussion ----------
function TopicView({ topic }: { topic: Topic }) {
  const { store, tripId, me, people } = useTripCtx();
  const leader = useIsLeader();
  const { all, isUnread } = useComments();
  const thread = 'disc:' + topic.id;
  const posts = all.filter((c) => c.thread === thread) as Post[];
  const meP = people.find((p) => p.id === me) as { id: string; name: string; photo?: string } | undefined;
  const photoOf = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  const [view, setView] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [editing, setEditing] = useState('');
  const [replyingTo, setReplyingTo] = useState('');
  const [newTitle, setNewTitle] = useState(topic.title);
  useEffect(() => { markSeen(`${tripId}:${me}`, [thread]); }, [posts.length, tripId, me, thread]);
  // Opened from the bell: bring the post into view.
  useEffect(() => {
    const cid = sessionStorage.getItem('srtp:openComment');
    if (sessionStorage.getItem('srtp:openThread') !== thread) return;
    sessionStorage.removeItem('srtp:openThread');
    sessionStorage.removeItem('srtp:openComment');
    setTimeout(() => { const el = cid && document.getElementById('dp-' + cid); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('cm-flash'); setTimeout(() => el.classList.remove('cm-flash'), 2600); } }, 250);
  }, [thread]);
  // Only the person who wrote something can change it; they and trip leaders can delete it (v0.63.1).
  const mineTopic = topic.author === me;
  const canDelete = (author: string) => author === me || leader;
  const saveEdit = (p: Post, html: string, images: string[], first: boolean) => {
    if (first && mineTopic && newTitle.trim() && newTitle.trim() !== topic.title) {
      store.patch('topic', topic.id, { title: newTitle.trim() });
      posts.forEach((x) => store.patch('comment', x.id, { label: `Discussion: ${newTitle.trim()}` }));
    }
    const clean = cleanHtml(html);
    const text = plainOf(clean).slice(0, 4000) || (images.length ? `(${images.length} photo${images.length === 1 ? '' : 's'})` : '');
    store.patch('comment', p.id, { html: clean, text, images, edited: new Date().toISOString() });
    setEditing('');
  };
  // v0.197: posts in reading order. Posts to the discussion itself are level 0; answers to a post sit
  // under it, indented one level, and answers to those at most one more (see nest in Comments).
  const shown: { p: Post; depth: number; to?: string }[] = (() => {
    const ids = new Set(posts.map((x) => x.id));
    const parentOf = (x: Post) => (x.replyTo && ids.has(x.replyTo) ? x.replyTo : '');
    const rootOf = (x: Post): string => { let cur = x; const seen = new Set<string>(); while (parentOf(cur) && !seen.has(cur.id)) { seen.add(cur.id); cur = posts.find((y) => y.id === parentOf(cur))!; } return cur.id; };
    const out: { p: Post; depth: number; to?: string }[] = [];
    for (const top of posts.filter((x) => !parentOf(x))) {
      out.push({ p: top, depth: 0 });
      const under = posts.filter((x) => x.id !== top.id && rootOf(x) === top.id).map((x) => ({ ...x, replyTo: parentOf(x) === top.id ? undefined : x.replyTo }));
      for (const n of nest(under, top.id)) out.push({ p: posts.find((x) => x.id === n.r.id)!, depth: n.depth, to: n.to });
    }
    return out;
  })();
  const back = () => go(`trip/${tripId}/discussions`);
  return (
    <div className="stack disc">
      <button className="text-btn disc-back" onClick={back}>‹ All discussions</button>
      <section className="card disc-topic">
        <div className="disc-topic-head">
          <h2>{topic.title}</h2>
          {canDelete(topic.author) && (
            <span className="row">
              <button className="text-btn small danger" onClick={() => { if (confirm('Delete this whole discussion for everyone?')) { store.remove('topic', topic.id); posts.forEach((p) => store.patch('comment', p.id, { deleted: true })); back(); } }}>Delete</button>
            </span>
          )}
        </div>
        <ol className="disc-posts">
          {shown.map(({ p, depth, to }) => { const i = p.id === posts[0]?.id ? 0 : 1; return (
            <li key={p.id} id={'dp-' + p.id} className={'disc-post' + (i === 0 ? ' first' : '') + (depth ? ` reply d${depth}` : '') + (isUnread(p) ? ' unread' : '')}>
              <div className="disc-post-main">
                {/* v0.197: the photo sits in the post, beside the name. */}
                <div className="disc-post-meta"><Avatar name={p.authorName} photo={photoOf(p.author)} size={32} /><strong>{p.authorName}</strong> <span className="muted small">{ago(p.created)}{p.edited ? ' · edited' : ''}</span>{to && <span className="cm-to">replying to {(posts.find((x) => x.id === to)?.authorName || '').split(' ')[0]}</span>}
                  {!p.deleted && editing !== p.id && (
                    <span className="disc-acts">
                      {p.author === me && <button className="text-btn small" onClick={() => { setNewTitle(topic.title); setEditing(p.id); }}>Edit</button>}
                      {i > 0 && canDelete(p.author) && <button className="text-btn small" onClick={() => confirm('Delete this post?') && store.patch('comment', p.id, { deleted: true })}>Delete</button>}
                    </span>
                  )}
                </div>
                {p.deleted ? <p className="muted small">Post deleted</p> : editing === p.id ? (
                  <div className="disc-edit">
                    {i === 0 && mineTopic && <TextField label="Title" value={newTitle} onInput={setNewTitle} onSave={setNewTitle} />}
                    <RichComposer key={p.id} actionLabel="Save" initialHtml={p.html || p.text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!)).replace(/\n/g, '<br>')} initialImages={p.images} onCancel={() => setEditing('')} onPost={(html, images) => saveEdit(p, html, images, i === 0)} /></div>
                ) : (
                  <>
                    {p.html ? <div className="disc-text" dangerouslySetInnerHTML={{ __html: markMentions(linkify(cleanHtml(p.html)), people as { name: string }[]) }} /> : <div className="disc-text pre">{p.text}</div>}
                    {!!p.images?.length && <PostPhotos images={p.images.map((u) => imgUrl(u) || '').filter(Boolean)} />}
                    {/* v0.197: every reply can be answered directly. */}
                    {i > 0 && meP && replyingTo !== p.id && (
                      <div className="disc-reply-row"><button type="button" className="outlined small cm-reply-btn" onClick={() => setReplyingTo(p.id)}><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg> Reply</button></div>
                    )}
                    {i > 0 && meP && replyingTo === p.id && (
                      <div className="disc-inline-reply">
                        <RichComposer actionLabel="Reply" placeholder={`Reply to ${p.authorName.split(' ')[0]}`} onCancel={() => setReplyingTo('')}
                          onPost={(html, images) => { postTo(store, topic, tripId, meP, people, html, images, p.id); setReplyingTo(''); }} />
                      </div>
                    )}
                  </>
                )}
              </div>
            </li>
          ); })}
        </ol>
        {meP ? (
          <div className="disc-reply">
            <RichComposer actionLabel="Post reply" placeholder="Write a reply. Paste or add photos if you like." onPost={(html, images) => postTo(store, topic, tripId, meP, people, html, images)} />
          </div>
        ) : <p className="ask-help">To reply, choose who you are with the <strong>I am…</strong> button at the top.</p>}
      </section>
    </div>
  );
}

// ---------- The box you write in ----------
type Pic = { key: string; url?: string; preview: string; failed?: boolean };

export function RichComposer({ onPost, onCancel, actionLabel = 'Post', placeholder, needsTitle, initialHtml, initialImages }: {
  onPost: (html: string, images: string[]) => void; onCancel?: () => void; actionLabel?: string; placeholder?: string; needsTitle?: boolean;
  /** Editing a post (v0.63.1): start with its text and photos. */
  initialHtml?: string; initialImages?: string[];
}) {
  const { tripId } = useTripCtx();
  const ed = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(!initialHtml);
  const [pics, setPics] = useState<Pic[]>(() => (initialImages || []).map((u) => ({ key: u, url: u, preview: imgUrl(u, 400) || u })));
  useEffect(() => {
    if (initialHtml && ed.current) { ed.current.innerHTML = cleanHtml(initialHtml); setEmpty(!(ed.current.textContent || '').trim()); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const revoke = (p: Pic) => { if (p.preview.startsWith('blob:')) URL.revokeObjectURL(p.preview); };
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false });
  const [drag, setDrag] = useState(false);
  const busy = pics.some((p) => !p.url && !p.failed);
  // Tagging (v0.66): typing @ suggests people on the trip, like comments do.
  const { people, me } = useTripCtx();
  const [q, setQ] = useState<{ node: Text; start: number; end: number; text: string } | null>(null);
  const [hi, setHi] = useState(0);
  const matches = q ? (people as { id: string; name: string }[]).filter((p) => p.id !== me && p.name && (p.name.toLowerCase().startsWith(q.text) || p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q.text)))).slice(0, 6) : [];
  const look = () => {
    const sel = document.getSelection();
    const n = sel?.anchorNode;
    if (!sel || !n || n.nodeType !== Node.TEXT_NODE || !ed.current?.contains(n)) { setQ(null); return; }
    const off = sel.anchorOffset;
    const m = /(^|\s)@([^\s@]{0,24})$/.exec((n.textContent || '').slice(0, off));
    setQ(m ? { node: n as Text, start: off - m[2].length - 1, end: off, text: m[2].toLowerCase() } : null);
    setHi(0);
  };
  const pick = (p: { name: string }) => {
    if (!q) return;
    const r = document.createRange();
    r.setStart(q.node, q.start); r.setEnd(q.node, Math.min(q.end, q.node.length));
    r.deleteContents();
    const t = document.createTextNode('@' + p.name + '\u00a0');
    r.insertNode(t);
    const sel = document.getSelection();
    const after = document.createRange(); after.setStartAfter(t); after.collapse(true);
    sel?.removeAllRanges(); sel?.addRange(after);
    setQ(null); setEmpty(false);
    ed.current?.focus();
  };

  useEffect(() => {
    const on = () => {
      if (!ed.current || !ed.current.contains(document.getSelection()?.anchorNode || null)) return;
      setFmt({ bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline') });
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);

  const addFiles = async (files: File[]) => {
    const imgs = await cropImages(files.filter((f) => f.type.startsWith('image/')).slice(0, 10));
    for (const f of imgs) {
      const key = Math.random().toString(36).slice(2);
      const preview = URL.createObjectURL(f);
      setPics((ps) => [...ps, { key, preview }]);
      uploadPhoto(tripId, f, 'discussions', 1600)
        .then((url) => setPics((ps) => ps.map((p) => (p.key === key ? { ...p, url } : p))))
        .catch(() => setPics((ps) => ps.map((p) => (p.key === key ? { ...p, failed: true } : p))));
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const files = [...e.clipboardData.items].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean) as File[];
    e.preventDefault();
    if (files.length) { addFiles(files); return; }
    const text = e.clipboardData.getData('text/plain');
    // Pasting a web address over selected words links those words (v0.67).
    const sel = document.getSelection();
    if (sel && !sel.isCollapsed && /^\s*https?:\/\/\S+\s*$/i.test(text) && !/^\s*https?:\/\//i.test(sel.toString())) {
      document.execCommand('createLink', false, text.trim());
      return;
    }
    // Text comes in plain, so pasted pages don't bring their own styles.
    document.execCommand('insertText', false, text);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    setDrag(false);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  const cmd = (c: 'bold' | 'italic' | 'underline') => { ed.current?.focus(); document.execCommand(c); setFmt((f) => ({ ...f, [c]: document.queryCommandState(c) })); };
  const check = () => setEmpty(!(ed.current?.textContent || '').trim());
  const ready = (!empty || pics.some((p) => p.url)) && !busy && !needsTitle;
  const send = () => {
    if (!ready || !ed.current) return;
    onPost(ed.current.innerHTML, pics.filter((p) => p.url).map((p) => p.url!));
    ed.current.innerHTML = '';
    pics.forEach(revoke);
    setPics([]);
    setEmpty(true);
  };

  return (
    <div className={'rc' + (drag ? ' drag' : '')}>
      <div className="rc-tools" role="toolbar" aria-label="Formatting">
        <button type="button" className={'rc-b' + (fmt.bold ? ' on' : '')} aria-pressed={fmt.bold} title="Bold (Ctrl+B)" aria-label="Bold" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('bold')}><b>B</b></button>
        <button type="button" className={'rc-b' + (fmt.italic ? ' on' : '')} aria-pressed={fmt.italic} title="Italics (Ctrl+I)" aria-label="Italics" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('italic')}><i>I</i></button>
        <button type="button" className={'rc-b' + (fmt.underline ? ' on' : '')} aria-pressed={fmt.underline} title="Underline (Ctrl+U)" aria-label="Underline" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('underline')}><u>U</u></button>
        <button type="button" className="rc-b" title="Link: select words, then tap to add a web address" aria-label="Add a link" onMouseDown={(e) => e.preventDefault()} onClick={() => {
          const sel = document.getSelection();
          if (!ed.current || !sel || !ed.current.contains(sel.anchorNode)) { ed.current?.focus(); }
          const url = window.prompt('Web address for the link', 'https://');
          if (!url || !/^https?:\/\/\S+$/i.test(url.trim())) return;
          if (sel && !sel.isCollapsed) document.execCommand('createLink', false, url.trim());
          else document.execCommand('insertHTML', false, `<a href="${escHtml(url.trim())}">${escHtml(url.trim())}</a>&nbsp;`);
          check();
        }}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
        <span className="rc-sep" />
        <label className="rc-b rc-photo" title="Add photos">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M4 7h3l1.5-2h7L17 7h3v12H4z" /><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
          <span>Photo</span>
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles([...(e.target.files || [])]); e.target.value = ''; }} />
        </label>
        <DriveButton multiple onFiles={addFiles} className="rc-b rc-photo" label="Drive" />
        <span className="rc-hint">Paste pictures into the box. Paste a link over selected words to link them. Type @ to tag someone.</span>
      </div>
      <div
        ref={ed} className="rc-ed" contentEditable role="textbox" aria-multiline="true" aria-label={placeholder || 'Message'} data-ph={placeholder || ''} data-empty={empty || undefined}
        onInput={() => { check(); look(); }} onPaste={onPaste} onBlur={() => setTimeout(() => setQ(null), 150)} onDrop={onDrop} onDragOver={(e) => { if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) { e.preventDefault(); setDrag(true); } }} onDragLeave={() => setDrag(false)}
        onKeyDown={(e) => {
          if (q && matches.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi((hi + 1) % matches.length); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setHi((hi - 1 + matches.length) % matches.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[hi]); return; }
            if (e.key === 'Escape') { setQ(null); return; }
          }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
        }}
      />
      {q && matches.length > 0 && (
        <ul className="rc-tags" role="listbox" aria-label="Tag someone">
          {matches.map((p, k) => <li key={p.id} role="option" aria-selected={k === hi}><button type="button" className={k === hi ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>@{p.name}</button></li>)}
        </ul>
      )}
      {pics.length > 0 && (
        <div className="rc-pics">
          {pics.map((p) => (
            <div key={p.key} className={'rc-pic' + (p.url ? '' : p.failed ? ' failed' : ' loading')}>
              <img src={p.preview} alt="" />
              {!p.url && !p.failed && <span className="rc-pic-state">Uploading…</span>}
              {p.failed && <span className="rc-pic-state">Didn't upload</span>}
              <button type="button" className="rc-pic-x" aria-label="Remove photo" onClick={() => { revoke(p); setPics((ps) => ps.filter((x) => x.key !== p.key)); }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <div className="rc-foot">
        {needsTitle && <span className="muted small">Add a title first.</span>}
        <span className="spacer" />
        {onCancel && <button type="button" className="text-btn" onClick={onCancel}>Cancel</button>}
        <button type="button" className="filled" disabled={!ready} onClick={send}>{busy ? 'Uploading…' : actionLabel}</button>
      </div>
    </div>
  );
}
