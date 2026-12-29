import { Comments } from './Comments';
import { useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { safeUrl } from '../lib/safe';
import { Dialog, TextField } from './m3';
import { EditIcon } from './ui';

/**
 * Google photo albums (v0.100), on the Post-trip page: a link to the trip's main album and one to the
 * "photo and video dump". Before a link is added, each is a button that shows a field for it. After,
 * it's a button that opens the album. Changing or removing a link is through the card's pencil only.
 */
type Albums = { main?: string; dump?: string };
const KINDS: { key: keyof Albums; label: string; add: string; open: string }[] = [
  { key: 'main', label: 'Main photo album', add: '+ Add the main photo album', open: 'Open the main photo album' },
  { key: 'dump', label: 'Photo and video dump', add: '+ Add the photo and video dump', open: 'Open the photo and video dump' },
];

export function PhotoAlbums() {
  const { store } = useTripCtx();
  const albums = store.get<Albums>('itin', 'albums') || {};
  const save = (p: Albums) => store.put('itin', 'albums', { ...(store.get<Albums>('itin', 'albums') || {}), ...p });
  const [adding, setAdding] = useState<keyof Albums | null>(null);
  const [draft, setDraft] = useState('');
  const [edit, setEdit] = useState(false);
  const any = !!(albums.main || albums.dump);
  const commit = () => {
    const url = safeUrl(draft.trim());
    if (!url) { alert('That doesn\'t look like a web address. Copy the album\'s share link from Google Photos and paste it here.'); return; }
    save({ [adding!]: url });
    setAdding(null); setDraft('');
  };
  return (
    <section className="card albums">
      <div className="info-head">
        <h2><span className="h-ic" aria-hidden="true">📷</span>Google photo albums</h2>
        {any && <button className="icon-btn edit-ic" aria-label="Change or remove the album links" title="Edit" onClick={() => setEdit(true)}><EditIcon /></button>}
      </div>
      <div className="album-rows">
        {KINDS.map((k) => {
          const url = safeUrl(albums[k.key]);
          if (url) return <a key={k.key} className="button filled album-open" href={url} target="_blank" rel="noreferrer">📷 {k.open} ↗</a>;
          if (adding === k.key) return (
            <div key={k.key} className="album-add">
              <label className="field"><span className="field-label">{k.label} link</span>
                <input type="url" inputMode="url" autoFocus value={draft} placeholder="https://photos.app.goo.gl/…" onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setAdding(null); setDraft(''); } }} />
              </label>
              <div className="row">
                <button className="filled small" onClick={commit} disabled={!draft.trim()}>Save</button>
                <button className="text-btn small" onClick={() => { setAdding(null); setDraft(''); }}>Cancel</button>
              </div>
            </div>
          );
          return <button key={k.key} className="tonal album-btn" onClick={() => { setAdding(k.key); setDraft(''); }}>{k.add}</button>;
        })}
      </div>
      <Dialog open={edit} onClose={() => setEdit(false)} title="Google photo albums" supporting="Change a link, or clear it to remove it.">
        <div className="info-form">
          {KINDS.map((k) => (
            <TextField key={k.key} label={k.label} value={albums[k.key]} inputMode="url" placeholder="https://photos.app.goo.gl/…"
              onSave={(v) => { const t = v.trim(); if (t && !safeUrl(t)) { alert('That doesn\'t look like a web address.'); return; } save({ [k.key]: t ? safeUrl(t) : '' }); }} />
          ))}
        </div>
      </Dialog>
      <Comments thread="post:albums" label="Google photo albums" />
    </section>
  );
}
