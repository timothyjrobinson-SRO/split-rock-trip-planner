import { useState } from 'react';
import { Editable, Linkify } from '../components/ui';
import { uploadPhoto } from '../lib/store';
import { useTripCtx } from '../lib/trip';
import { safeUrl } from '../lib/safe';

export type Note = { title: string; body: string; author: string; created: string; tag?: string; photos?: string[]; edited?: string };
const TAGS = ['Planning', 'On the river', 'Rapids', 'Campsites', 'Food', 'Gear', 'Trip report'];

export default function Notes() {
  const { store, me, nameOf, tripId } = useTripCtx();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [draft, setDraft] = useState({ title: '', body: '', tag: 'Planning' });
  const [edit, setEdit] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const allCount = store.list<Note>('note').length;
  const notes = store
    .list<Note>('note')
    .filter((n) => (!tag || n.tag === tag) && (n.title + n.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.created.localeCompare(a.created));
  const add = () => {
    if (!draft.title.trim() && !draft.body.trim()) return;
    store.add('note', { ...draft, title: draft.title.trim() || draft.body.slice(0, 40), author: me, created: new Date().toISOString() });
    setDraft({ title: '', body: '', tag: draft.tag });
    setWriting(false);
  };
  return (
    <div className="stack">
      {!writing ? (
        <div className="row"><button className="primary" onClick={() => setWriting(true)}>+ New note</button></div>
      ) : (
      <section className="card formcard">
        <h2>New note</h2>
        <div className="form">
          <input placeholder="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <textarea rows={4} placeholder="Write anything: plans, ideas, what happened today…" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          <div className="row">
            <select value={draft.tag} onChange={(e) => setDraft({ ...draft, tag: e.target.value })}>{TAGS.map((t) => <option key={t}>{t}</option>)}</select>
            <button className="primary" onClick={add}>Save note</button>
            <button className="ghost" onClick={() => setWriting(false)}>Cancel</button>
          </div>
        </div>
      </section>
      )}
      {allCount > 3 && <section className="card">
        <div className="row wrap">
          <input placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All tags</option>{TAGS.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
      </section>}
      {!allCount && <div className="empty"><strong>No notes yet</strong>Plans, ideas, or what happened today. Everyone on the trip can read them.</div>}
      {notes.map((n) => (
        <section className="card note" key={n.id}>
          <div className="row spread">
            <h3>{edit === n.id ? <Editable value={n.title} onSave={(title) => store.patch('note', n.id, { title, edited: new Date().toISOString() })} /> : n.title}</h3>
            {n.tag && <span className="tag">{n.tag}</span>}
          </div>
          <p className="muted small">{nameOf(n.author) || 'Someone'} {'·'} {new Date(n.created).toLocaleString()}{n.edited ? ' (edited)' : ''}</p>
          {edit === n.id ? (
            <Editable multiline value={n.body} onSave={(body) => store.patch('note', n.id, { body, edited: new Date().toISOString() })} />
          ) : (
            <p className="prewrap"><Linkify text={n.body} /></p>
          )}
          {n.photos?.length ? <div className="thumbs">{n.photos.map((p) => <a key={p} href={safeUrl(p)} target="_blank" rel="noreferrer"><img src={safeUrl(p)} alt="" /></a>)}</div> : null}
          <div className="row">
            <button className="ghost small" onClick={() => setEdit(edit === n.id ? null : n.id)}>{edit === n.id ? 'Done' : 'Edit'}</button>
            <label className="button ghost small">
              Add photo
              <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) store.patch('note', n.id, { photos: [...(n.photos || []), await uploadPhoto(tripId, f, 'notes')] }); }} />
            </label>
            <button className="ghost small" onClick={() => confirm('Delete this note?') && store.remove('note', n.id)}>Delete</button>
          </div>
        </section>
      ))}
    </div>
  );
}
