import { useMemo, useState, type ReactNode } from 'react';
import { useTripCtx, type Meta } from '../lib/trip';
import { tripCalendar, calendarRange } from '../lib/calendar';
import { go } from '../lib/useHash';
import { FIRE_CLASSES, FIRE_COLORS, ago, fetchFire, useLive, type Fire } from '../lib/live';
import { WMO, fetchGauge, fetchWeather, type Day } from './Conditions';
import { useItin } from '../lib/useItin';
import { hasCoords } from '../lib/places';
import { tripTasks, assignees, complete, isDone, setDone, type GroupTask } from '../lib/tasks';
import { Avatar } from '../components/Avatar';
import { RichText } from '../components/RichText';
import { Comments } from '../components/Comments';
import { Dialog, Menu } from '../components/m3';
import { EditIcon, Loader } from '../components/ui';
import { ImageIcon, useImageUpload } from '../components/ImagePicker';
import { INFO_SECTIONS, sectionFilled, useTripInfo } from './TripInfo';
import { safeUrl, imgUrl, coverFor } from '../lib/safe';
import { useMyRole } from '../lib/membership';
import type { Rec } from '../lib/store';
import type { Tent } from './Tents';
import type { Receipt } from './Costs';

/**
 * The trip's home page (v0.23): a dashboard of where the trip stands. Every card links to
 * the page it summarizes. Trip leaders post announcements here, with pictures.
 */

type Post = { title?: string; body: string; images: string[]; author: string; authorName: string; created: string; edited?: string; pinned?: boolean };
type Meal = { day: number; slot: string; recipeId?: string | null; title?: string; cooks: string[]; skip?: string; planner?: string };
type GearItem = { name: string; group?: string; need?: number; qty?: number; removed?: boolean };
type GearStatus = { gearId: string; personId: string; status: string };

const page = (tripId: string, tab: string) => `trip/${tripId}/${tab}`;

export function useIsLeader() {
  const { me, meta, people, tripId } = useTripCtx();
  const role = useMyRole(tripId);
  // With Google accounts on, the Sheet says who leads. Otherwise: the planner, or a crew role naming a leader.
  if (role !== 'open') return role === 'leader';
  const p = people.find((x) => x.id === me);
  return !!me && (me === meta.plannerId || /lead|planner|organi[sz]er/i.test(p?.role || ''));
}

export default function Dashboard() {
  return (
    <div className="dash">
      <Hero />
      <Announcements />
      <ProgressTiles />
      <div className="dash-grid">
        <div className="dash-main">
          <TodoCard />
          <RecentUpdates />
        </div>
        <aside className="dash-side">
          <WeatherCard />
          <FireCard />
          <WaterCard />
          <AtAGlance />
        </aside>
      </div>
    </div>
  );
}

// ---------- Hero with the trip photo ----------

function countdown(meta: Meta) {
  const cal = tripCalendar(meta);
  const first = cal.find((d) => d.iso)?.iso;
  const last = [...cal].reverse().find((d) => d.iso)?.iso;
  if (!first || !last) return { text: 'Dates not set yet', tone: 'muted' };
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const days = (iso: string) => Math.round((new Date(iso + 'T12:00:00').getTime() - today.getTime()) / 86400000);
  const toStart = days(first);
  const toEnd = days(last);
  if (toStart > 1) return { text: `${toStart} days to go`, tone: 'primary', big: String(toStart), unit: toStart === 1 ? 'day to go' : 'days to go' };
  if (toStart === 1) return { text: 'Leaving tomorrow', tone: 'primary', big: '1', unit: 'day to go' };
  if (toEnd >= 0) { const i = -toStart; return { text: `Trip day ${i + 1} of ${cal.length}`, tone: 'live', big: String(i + 1), unit: `of ${cal.length} days` }; }
  return { text: 'Trip finished', tone: 'muted' };
}

function Hero() {
  const { meta, store, tripId, people } = useTripCtx();
  const { info } = useTripInfo();
  const leader = useIsLeader();
  const cover = coverFor(meta.cover, meta.name);
  const setCover = (url: string) => store.put('meta', 'trip', { ...(store.get<Meta>('meta', 'trip') || meta), cover: url });
  const up = useImageUpload(tripId, 'covers', setCover);
  const cal = tripCalendar(meta);
  const cd = countdown(meta);
  const crew = people as { id: string; name: string; photo?: string }[];
  const [broken, setBroken] = useState('');
  const src = cover && broken !== cover ? imgUrl(cover) : '';
  return (
    <section className={'dash-hero' + (src ? ' has-cover' : '') + (up.over ? ' dragover' : '')} {...(leader ? up.handlers : {})} tabIndex={leader ? 0 : undefined} aria-label="Trip summary">
      <div className="hero-cover">
        {src ? <img src={src} alt="" onError={() => setBroken(cover || '')} /> : (
          <div className="cover-empty">
            {leader ? <button className="tonal" onClick={up.choose}><ImageIcon /> {broken ? 'Add the trip photo again' : 'Add a trip photo'}</button> : <span aria-hidden="true">🛶</span>}
            {leader && <span className="small muted">{broken ? "The trip photo didn't load. " : ''}or paste or drop a picture here</span>}
          </div>
        )}
        {up.busy > 0 && <div className="cover-busy"><Loader /></div>}
        {leader && src && (
          <Menu label="Trip photo" className="icon-btn cover-edit" icon={<EditIcon />} items={[
            { label: 'Change the photo', onSelect: up.choose },
            { label: 'Remove the photo', danger: true, onSelect: () => setCover('') },
          ]} />
        )}
        {up.fileInput}
      </div>
      <div className="hero-body">
        <p className="overline">{[info.river, info.region].filter(Boolean).join(' · ') || 'Trip home'}</p>
        <h1 className="hero-name">{meta.name}</h1>
        <p className="hero-dates">{calendarRange(cal) || 'Dates to be decided'}</p>
        <div className="hero-meta">
          {cd.big ? (
            <div className={'countdown ' + cd.tone}><strong>{cd.big}</strong><span>{cd.unit}</span></div>
          ) : <span className={'tag ' + (cd.tone === 'muted' ? '' : 'ok')}>{cd.text}</span>}
          <button className="crew-stack" onClick={() => go(page(tripId, 'roster'))} aria-label={`${crew.length} paddlers. Open Crew.`}>
            {crew.slice(0, 6).map((p) => <Avatar key={p.id} name={p.name} photo={p.photo} size={32} />)}
            {crew.length > 6 && <span className="more">+{crew.length - 6}</span>}
            <span className="crew-n">{crew.length} paddler{crew.length === 1 ? '' : 's'}</span>
          </button>
        </div>
        {up.error && <p className="warn small">{up.error}</p>}
      </div>
    </section>
  );
}

// ---------- Progress tiles ----------

function Ring({ pct }: { pct: number }) {
  const r = 22, c = 2 * Math.PI * r;
  const done = pct >= 100;
  return (
    <svg className={'ring' + (done ? ' done' : '')} viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r={r} className="ring-bg" />
      {pct > 0 && <circle cx="28" cy="28" r={r} className="ring-fg" strokeDasharray={`${(c * Math.min(100, pct)) / 100} ${c}`} transform="rotate(-90 28 28)" />}
      <text x="28" y="28" dy="0.35em" textAnchor="middle">{done ? '✓' : `${pct}%`}</text>
    </svg>
  );
}

function useProgress() {
  const { store, meta, people, nameOf, tripId } = useTripCtx();
  const { info } = useTripInfo();
  // Meals: every meal slot on a river day that has a recipe, a dish, or is marked not needed.
  const meals = store.list<Meal>('meal');
  const slots = Math.max(1, (meta.days || 1) * (meta.slots?.length || 4));
  const planned = meals.filter((m) => m.day >= 0 && m.day < (meta.days || 1) && (m.recipeId || m.title?.trim() || m.skip)).length;
  // Group gear: an item is covered once enough people have ticked it.
  const gear = store.list<GearItem>('gear').filter((g) => !g.removed && g.group === 'communal');
  const st = store.list<GearStatus>('gearStatus').filter((s) => s.status === 'have' || s.status === 'lend');
  const covered = gear.filter((g) => st.filter((s) => s.gearId === g.id).length >= Math.max(1, g.need ?? g.qty ?? 1)).length;
  // Pre-trip checklist.
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre');
  const tasksDone = tasks.filter((t) => complete(store, t, people)).length;
  // Tents: everyone has a spot.
  const tents = store.list<Tent>('tent');
  const housed = new Set(tents.flatMap((t) => [t.ownerId, ...t.occupants])).size;
  const infoDone = INFO_SECTIONS.filter((s) => sectionFilled(info, s)).length;
  const pct = (a: number, b: number) => (b ? Math.round((a * 100) / b) : 0);
  return [
    { id: 'menu', label: 'Meals planned', pct: pct(planned, slots), detail: `${planned} of ${slots} meals`, to: page(tripId, 'menu') },
    { id: 'gear', label: 'Group gear covered', pct: pct(covered, gear.length), detail: gear.length ? `${covered} of ${gear.length} items` : 'No group gear yet', to: page(tripId, 'gear') },
    { id: 'tasks', label: 'Pre-trip tasks done', pct: pct(tasksDone, tasks.length), detail: tasks.length ? `${tasksDone} of ${tasks.length} tasks` : 'No tasks yet', to: page(tripId, 'pretrip') },
    { id: 'tents', label: 'Paddlers in a tent', pct: pct(Math.min(housed, people.length), people.length), detail: `${Math.min(housed, people.length)} of ${people.length} paddlers`, to: page(tripId, 'tents') },
    { id: 'info', label: 'Trip info filled in', pct: pct(infoDone, INFO_SECTIONS.length), detail: `${infoDone} of ${INFO_SECTIONS.length} sections`, to: page(tripId, 'overview') },
  ];
}

function ProgressTiles() {
  const tiles = useProgress();
  const overall = Math.round(tiles.reduce((a, t) => a + t.pct, 0) / tiles.length);
  return (
    <section className="dash-progress" aria-label="Planning progress">
      <div className="prog-overall card">
        <p className="overline">Planning progress</p>
        <p className="prog-big">{overall}<span>%</span></p>
        <div className="lin-prog" role="progressbar" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100} aria-label="Overall planning progress"><span style={{ width: overall + '%' }} /></div>
        <p className="small muted">{overall >= 100 ? 'Everything is ready.' : overall >= 70 ? 'Nearly there.' : overall >= 30 ? 'Coming along.' : 'Just getting started.'}</p>
      </div>
      {tiles.map((t) => (
        <button key={t.id} className="prog-tile card" onClick={() => go(t.to)}>
          <Ring pct={t.pct} />
          <span className="pt-text"><strong>{t.label}</strong><span className="small muted">{t.detail}</span></span>
        </button>
      ))}
    </section>
  );
}

// ---------- Announcements ----------

function Announcements() {
  const { store, me, nameOf } = useTripCtx();
  const leader = useIsLeader();
  const posts = store.list<Post>('post').sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || b.created.localeCompare(a.created));
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const shown = all ? posts : posts.slice(0, 3);
  return (
    <section className="card dash-card announce" id="announcements">
      <div className="dc-head">
        <h2>Announcements</h2>
        {posts.length > 0 && <span className="tag">{posts.length}</span>}
      </div>
      {leader && <Composer key="new" onDone={() => undefined} />}
      {!posts.length && <p className="muted empty-note">{leader ? 'Post news, plans and reminders for the crew. Paste a picture straight into the box.' : 'No announcements yet. Trip leaders post news and reminders here.'}</p>}
      <ol className="posts">
        {shown.map((p) => {
          const mine = p.author === me;
          return (
            <li key={p.id} className={'post' + (p.pinned ? ' pinned' : '')}>
              {editing === p.id ? <Composer post={p} onDone={() => setEditing(null)} /> : (
                <>
                  <header className="post-head">
                    <Avatar name={p.authorName || nameOf(p.author)} size={36} />
                    <div className="post-who">
                      <strong>{p.authorName || nameOf(p.author)}</strong>
                      <span className="small muted">{ago(p.created)}{p.edited ? ' · edited' : ''}{p.pinned ? ' · 📌 Pinned' : ''}</span>
                    </div>
                    {(leader || mine) && (
                      <Menu label="Announcement actions" items={[
                        ...(mine || leader ? [{ label: 'Edit', onSelect: () => setEditing(p.id) }] : []),
                        ...(leader ? [{ label: p.pinned ? 'Unpin' : 'Pin to the top', onSelect: () => store.patch('post', p.id, { pinned: !p.pinned }) }] : []),
                        { label: 'Delete', danger: true, onSelect: () => setDel(p.id) },
                      ]} />
                    )}
                  </header>
                  {p.title && <h3 className="post-title">{p.title}</h3>}
                  <RichText text={p.body} />
                  <Gallery images={p.images || []} />
                  <Comments thread={'post:' + p.id} label={p.title || 'Announcement'} />
                </>
              )}
            </li>
          );
        })}
      </ol>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete this announcement?" actionLabel="Delete" action={() => { if (del) store.remove('post', del); setDel(null); }}>
        <p>It disappears for everyone on the trip, along with its pictures.</p>
      </Dialog>
      {posts.length > 3 && <button className="text-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${posts.length} announcements`}</button>}
    </section>
  );
}

function Composer({ post, onDone }: { post?: Post & { id: string }; onDone: () => void }) {
  const { store, me, nameOf, tripId } = useTripCtx();
  const [title, setTitle] = useState(post?.title || '');
  const [body, setBody] = useState(post?.body || '');
  const [images, setImages] = useState<string[]>(post?.images || []);
  const [open, setOpen] = useState(!!post);
  const up = useImageUpload(tripId, 'announcements', (url) => { setImages((l) => [...l, url]); setOpen(true); });
  const canPost = (body.trim() || images.length) && !up.busy;
  const save = () => {
    if (!canPost) return;
    if (post) store.patch('post', post.id, { title: title.trim(), body: body.trim(), images, edited: new Date().toISOString() });
    else store.add<Post>('post', { title: title.trim(), body: body.trim(), images, author: me, authorName: nameOf(me), created: new Date().toISOString() });
    setTitle(''); setBody(''); setImages([]); setOpen(false);
    onDone();
  };
  const cancel = () => { setTitle(post?.title || ''); setBody(post?.body || ''); setImages(post?.images || []); setOpen(false); onDone(); };
  return (
    <div className={'composer' + (open ? ' open' : '') + (up.over ? ' dragover' : '')} {...up.handlers}>
      {open && <input className="composer-title" placeholder="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Headline" />}
      <textarea
        className="composer-body" value={body} rows={open ? 4 : 1}
        placeholder={post ? '' : 'Share an update with the crew…'} aria-label="Announcement"
        onFocus={() => setOpen(true)} onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }}
      />
      {(images.length > 0 || up.busy > 0) && (
        <div className="thumbs">
          {images.map((u, i) => (
            <span key={u + i} className="thumb">
              <img src={imgUrl(u)} alt="" />
              <button className="thumb-x" aria-label="Remove this picture" onClick={() => setImages((l) => l.filter((_, k) => k !== i))}>✕</button>
            </span>
          ))}
          {Array.from({ length: up.busy }, (_, i) => <span key={'b' + i} className="thumb busy"><span className="spinner" aria-label="Uploading" /></span>)}
        </div>
      )}
      {up.error && <p className="warn small">{up.error}</p>}
      {open && (
        <div className="composer-bar">
          <button className="icon-btn" onClick={up.choose} aria-label="Add pictures" title="Add pictures (or paste them)"><ImageIcon /></button>
          <span className="small muted hint">Paste or drop pictures here</span>
          <span className="spacer" />
          <button className="text-btn" onClick={cancel}>Cancel</button>
          <button className="filled" disabled={!canPost} onClick={save}>{post ? 'Save' : 'Post'}</button>
        </div>
      )}
      {up.fileInput}
    </div>
  );
}

function Gallery({ images }: { images: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const list = images.map((u) => imgUrl(u)).filter(Boolean) as string[];
  if (!list.length) return null;
  return (
    <>
      <div className={'gallery n' + Math.min(list.length, 4)}>
        {list.slice(0, 4).map((u, i) => (
          <button key={u + i} className="g-img" onClick={() => setOpen(i)} aria-label={`Open picture ${i + 1} of ${list.length}`}>
            <img src={u} alt="" loading="lazy" />
            {i === 3 && list.length > 4 && <span className="g-more">+{list.length - 4}</span>}
          </button>
        ))}
      </div>
      <Dialog open={open != null} onClose={() => setOpen(null)} title={`Picture ${(open ?? 0) + 1} of ${list.length}`} wide>
        {open != null && (
          <div className="lightbox">
            <img src={list[open]} alt="" />
            {list.length > 1 && (
              <div className="row center">
                <button className="outlined" disabled={open === 0} onClick={() => setOpen(open - 1)}>Previous</button>
                <button className="outlined" disabled={open === list.length - 1} onClick={() => setOpen(open + 1)}>Next</button>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}

// ---------- Running to-do list ----------

function TodoCard() {
  const { store, people, nameOf, me, tripId } = useTripCtx();
  const [text, setText] = useState('');
  const tasks = tripTasks(store, people, nameOf).filter((t) => t.stage === 'pre');
  const open = tasks.filter((t) => !complete(store, t, people));
  const mineFirst = [...open].sort((a, b) => Number(assignees(b, people).includes(me)) - Number(assignees(a, people).includes(me)));
  const shown = mineFirst.slice(0, 7);
  const add = () => {
    const t = text.trim();
    if (!t) return;
    const order = store.list<{ order: number }>('task').reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
    store.add('task', { text: t, done: false, order, stage: 'pre', everyone: false });
    setText('');
  };
  const doneFor = (t: GroupTask) => (t.who === 'group' ? isDone(store, t) : isDone(store, t, me));
  const canTick = (t: GroupTask) => t.who === 'group' || assignees(t, people).includes(me);
  return (
    <section className="card dash-card">
      <div className="dc-head">
        <h2>Group to do list</h2>
        <span className="tag">{open.length} open</span>
        <span className="spacer" />
        <button className="text-btn" onClick={() => go(page(tripId, 'pretrip'))}>All tasks</button>
      </div>
      {shown.length ? (
        <ul className="todo">
          {shown.map((t) => {
            const who = assignees(t, people);
            const mine = who.includes(me);
            return (
              <li key={t.id} className={mine ? 'mine' : ''}>
                {canTick(t) ? (
                  <label className="check"><input type="checkbox" checked={doneFor(t)} onChange={(e) => setDone(store, t, t.who === 'group' ? undefined : me, e.target.checked)} /><span>{t.text}</span></label>
                ) : <span className="todo-other"><span className="dot" aria-hidden="true" />{t.text}</span>}
                <span className="todo-who small muted">{t.who === 'group' ? 'Anyone' : t.who === 'all' ? 'Everyone' : who.map((x) => nameOf(x).split(' ')[0]).join(', ')}{mine && <span className="tag primary">You</span>}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="muted empty-note">{tasks.length ? 'All caught up. Nice work.' : 'No tasks yet.'}</p>}
      {open.length > shown.length && <p className="small muted">And {open.length - shown.length} more.</p>}
      <form className="todo-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a task for the group" aria-label="New task" />
        <button className="tonal" disabled={!text.trim()}>Add</button>
      </form>
    </section>
  );
}

// ---------- Recent updates ----------

const KINDS: Record<string, { what: string; tab: string; icon: string }> = {
  post: { what: 'posted an announcement', tab: 'home', icon: '📣' },
  comment: { what: 'commented', tab: '', icon: '💬' },
  meal: { what: 'updated the menu', tab: 'menu', icon: '🍳' },
  shopExtra: { what: 'updated the shopping list', tab: 'menu', icon: '🛒' },
  gear: { what: 'changed the gear list', tab: 'gear', icon: '🎒' },
  gearStatus: { what: 'ticked gear they are bringing', tab: 'gear', icon: '🎒' },
  task: { what: 'added a task', tab: 'pretrip', icon: '✅' },
  taskDone: { what: 'finished a task', tab: 'pretrip', icon: '✅' },
  receipt: { what: 'added a cost', tab: 'costs', icon: '💵' },
  payment: { what: 'recorded a payment', tab: 'costs', icon: '💵' },
  tent: { what: 'changed the tents', tab: 'tents', icon: '⛺' },
  note: { what: 'wrote a note', tab: 'notes', icon: '📝' },
  info: { what: 'updated the trip info', tab: 'overview', icon: '🏞' },
  itin: { what: 'changed the itinerary', tab: 'itinerary', icon: '🧭' },
  riverDay: { what: 'changed the route plan', tab: 'route', icon: '〰' },
  stop: { what: 'changed the stops on the way', tab: 'pretrip', icon: '🚗' },
  travel: { what: 'updated travel plans', tab: 'pretrip', icon: '🚗' },
  person: { what: 'updated the crew', tab: 'roster', icon: '👥' },
  reservation: { what: 'updated reservations', tab: 'reservations', icon: '📋' },
  boatAns: { what: 'answered the boats question', tab: 'boats', icon: '🛶' },
  boatLoad: { what: 'changed boats and seats', tab: 'boats', icon: '🛶' },
  decision: { what: 'made a trip decision', tab: 'deckplate', icon: '🧭' },
  poll: { what: 'voted on a trip decision', tab: 'deckplate', icon: '🗳' },
  meta: { what: 'changed the trip basics', tab: 'deckplate', icon: '🛶' },
};

function RecentUpdates() {
  const { store, nameOf, tripId } = useTripCtx();
  const [n, setN] = useState(6);
  const items = useMemo(() => {
    const out: { rec: Rec; count: number }[] = [];
    for (const r of store.recent(300)) {
      const k = KINDS[r.kind];
      if (!k || !r.updated_by) continue;
      const last = out[out.length - 1];
      // Fold a run of the same kind of change by the same person into one line.
      if (last && last.rec.kind === r.kind && last.rec.updated_by === r.updated_by && Math.abs(new Date(last.rec.updated_at).getTime() - new Date(r.updated_at).getTime()) < 3600000) { last.count++; continue; }
      out.push({ rec: r, count: 1 });
      if (out.length >= 30) break;
    }
    return out;
  }, [store.recent(1)[0]?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = (r: Rec) => {
    if (r.kind === 'comment') {
      const c = r.data as { link?: string; thread?: string };
      return c.link ? `${c.link}?thread=${encodeURIComponent(c.thread || '')}` : page(tripId, 'home');
    }
    if (r.kind === 'post') return page(tripId, 'home');
    return page(tripId, KINDS[r.kind].tab);
  };
  const label = (r: Rec, count: number) => {
    if (r.kind === 'comment') { const c = r.data as { label?: string }; return `commented${c.label ? ` on ${c.label}` : ''}`; }
    if (r.kind === 'post') { const p = r.data as Post; return `posted ${p.title ? `"${p.title}"` : 'an announcement'}`; }
    return KINDS[r.kind].what + (count > 1 ? ` (${count} changes)` : '');
  };
  return (
    <section className="card dash-card">
      <div className="dc-head"><h2>Recent updates</h2></div>
      {!items.length ? <p className="muted empty-note">Changes the crew makes will show up here.</p> : (
        <ol className="feed">
          {items.slice(0, n).map(({ rec, count }) => (
            <li key={rec.kind + rec.id + rec.updated_at}>
              <button className="feed-row" onClick={() => go(link(rec))}>
                <span className="feed-ic" aria-hidden="true">{KINDS[rec.kind].icon}</span>
                <span className="feed-text"><strong>{nameOf(rec.updated_by) || 'Someone'}</strong> {label(rec, count)}</span>
                <span className="feed-when small muted">{ago(rec.updated_at)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {items.length > n && <button className="text-btn" onClick={() => setN(n + 10)}>Show more</button>}
    </section>
  );
}

// ---------- Conditions ----------

function usePoint(): [number, number] {
  const { river } = useTripCtx();
  const { setup } = useItin();
  return setup.putIn && hasCoords(setup.putIn) ? [setup.putIn.lat!, setup.putIn.lng!] : river.weatherPoint;
}

function SideCard({ title, to, children, className = '' }: { title: string; to?: string; children: ReactNode; className?: string }) {
  return (
    <section className={'card dash-card side ' + className}>
      <div className="dc-head">
        <h2>{title}</h2>
        <span className="spacer" />
        {to && <button className="text-btn" onClick={() => go(to)}>Details</button>}
      </div>
      {children}
    </section>
  );
}

function WeatherCard() {
  const { tripId } = useTripCtx();
  const pt = usePoint();
  const wx = useLive<Day[]>(`wx:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchWeather(pt), [pt[0], pt[1]]);
  const days = wx.data?.slice(0, 4) || [];
  const now = days[0];
  return (
    <SideCard title="Weather" to={page(tripId, 'critical')} className="wxcard">
      {!wx.data && !wx.error && <Loader />}
      {wx.error && !wx.data && <p className="muted small">Forecast unavailable right now.</p>}
      {now && (
        <>
          <div className="wx-now">
            <span className="wx-ic" aria-hidden="true">{(WMO[now.code] || '').split(' ')[0]}</span>
            <span className="wx-temp">{Math.round(now.max)}°</span>
            <span className="wx-desc"><strong>{(WMO[now.code] || '').split(' ').slice(1).join(' ') || 'Today'}</strong><span className="small muted">Low {Math.round(now.min)}° · {now.pop}% rain · wind {Math.round(now.wind)} km/h</span></span>
          </div>
          <div className="wx-days">
            {days.slice(1).map((d) => (
              <div key={d.date} className="wx-day">
                <span className="small muted">{new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span aria-hidden="true">{(WMO[d.code] || '').split(' ')[0]}</span>
                <span className="small"><strong>{Math.round(d.max)}°</strong> {Math.round(d.min)}°</span>
              </div>
            ))}
          </div>
          {wx.at && <p className="tiny muted">Updated {ago(wx.at)}</p>}
        </>
      )}
    </SideCard>
  );
}

function FireCard() {
  const { store, tripId } = useTripCtx();
  const pt = usePoint();
  const fire = useLive<Fire>(`fire:${pt[0].toFixed(2)},${pt[1].toFixed(2)}`, () => fetchFire(pt), [pt[0], pt[1]]);
  const logs = store.list<{ rating: string; ban: boolean; note: string; at: string }>('fireLog').sort((a, b) => b.at.localeCompare(a.at));
  const posted = logs[0];
  const label = posted?.rating || fire.data?.label || '';
  const idx = FIRE_CLASSES.indexOf(label);
  return (
    <SideCard title="Fire danger" to={page(tripId, 'critical')} className="firecard">
      {!label && !fire.error && !fire.data && <Loader />}
      {label ? (
        <>
          <div className="fire-row">
            <span className="fire-badge" style={{ background: idx >= 0 ? FIRE_COLORS[idx] : '#5d6275' }}>{label}</span>
            {posted?.ban && <span className="tag bad">Fire ban</span>}
          </div>
          <div className="fire-scale" aria-hidden="true">{FIRE_CLASSES.map((c, i) => <span key={c} style={{ background: FIRE_COLORS[i], opacity: i === idx ? 1 : 0.25 }} />)}</div>
          <p className="tiny muted">{posted ? `Posted by the crew ${ago(posted.at)}` : 'Canadian Wildland Fire Information System'}</p>
        </>
      ) : (fire.error || (fire.data && !fire.data.label)) && <p className="muted small">No rating for this spot right now.</p>}
    </SideCard>
  );
}

function WaterCard() {
  const { river, tripId } = useTripCtx();
  const { info } = useTripInfo();
  const st = (info.gaugeId || river.gauge.stationId || '').trim();
  const g = useLive(`gauge:${st}`, () => fetchGauge(st), [st]);
  if (!st) return null;
  const flow = g.data?.latest?.flow;
  const level = g.data?.latest?.level;
  return (
    <SideCard title="Water level" to={page(tripId, 'overview')} className="watercard">
      {!g.data && !g.error && <Loader />}
      {g.data?.latest ? (
        <div className="water-now">
          <span className="water-num">{flow != null ? flow.toFixed(1) : level != null ? level.toFixed(2) : '—'}</span>
          <span className="small muted">{flow != null ? 'm³/s' : 'm'}{flow != null && level != null ? ` · ${level.toFixed(2)} m` : ''}</span>
        </div>
      ) : g.error && <p className="muted small">The gauge isn't reporting right now.</p>}
      <p className="tiny muted">{info.gaugeName || `Station ${st}`}{g.at ? ` · ${ago(g.at)}` : ''}</p>
    </SideCard>
  );
}

// ---------- At a glance ----------

function AtAGlance() {
  const { store, people, me, tripId } = useTripCtx();
  const { info } = useTripInfo();
  const receipts = store.list<Receipt>('receipt');
  const total = receipts.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const myShare = receipts.reduce((a, r) => a + (r.split?.includes(me) ? (Number(r.amount) || 0) / Math.max(1, r.split.length) : 0), 0);
  const notes = store.list('note').length;
  const committed = (people as { committed?: boolean }[]).filter((p) => p.committed !== false).length;
  const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
  const rows: { label: string; value: string; to: string }[] = [
    { label: 'Crew', value: `${committed} committed${people.length > committed ? `, ${people.length - committed} maybe` : ''}`, to: 'roster' },
    { label: 'Route', value: [info.putIn, info.takeOut].filter(Boolean).join(' → ') || 'Not set', to: 'route' },
    { label: 'Costs so far', value: total ? `${money(total)}${me && myShare ? ` · your share ${money(myShare)}` : ''}` : 'None yet', to: 'costs' },
    { label: 'Notes', value: notes ? `${notes} note${notes === 1 ? '' : 's'}` : 'None yet', to: 'notes' },
  ];
  return (
    <SideCard title="At a glance">
      <ul className="glance">
        {rows.map((r) => (
          <li key={r.label}>
            <button onClick={() => go(page(tripId, r.to))}>
              <span className="small muted">{r.label}</span>
              <span className="gl-val">{r.value}</span>
              <span className="li-chev" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </SideCard>
  );
}
