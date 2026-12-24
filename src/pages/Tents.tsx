import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { Comments } from '../components/Comments';
import { Avatar } from '../components/Avatar';
import { EditIcon } from '../components/ui';
import { Dialog } from '../components/m3';

export type Tent = { id: string; ownerId: string; capacity: number; occupants: string[]; name?: string };

/**
 * Everyone who asked for their own tent (profile: "I need my own tent") gets one. Someone who isn't
 * coming (declined, or following as an observer) gets none, and loses the one made for them (v0.81.3).
 */
export function useOwnTents() {
  const { store, people } = useTripCtx();
  const tents = store.list<Tent & { own?: boolean }>('tent');
  const coming = (p: { id: string; rsvp?: string }) => p.rsvp !== 'no';
  const crew = new Set((people as { id: string; rsvp?: string }[]).filter(coming).map((p) => p.id));
  useEffect(() => {
    if (store.readOnly) return;
    // Not coming: their automatic own tent goes, and they come out of any tent spot.
    for (const t of tents) {
      if (t.own && t.capacity === 1 && !crew.has(t.ownerId)) { store.remove('tent', t.id); continue; }
      const occ = t.occupants.filter((o) => crew.has(o));
      if (occ.length !== t.occupants.length) store.patch('tent', t.id, { occupants: occ });
    }
    for (const p of people as { id: string; ownTent?: boolean; rsvp?: string }[]) {
      if (!p.ownTent || !coming(p) || tents.some((t) => t.ownerId === p.id && t.capacity === 1) || store.get('tentNoAuto', p.id)) continue;
      // Take them out of any shared tent first.
      tents.filter((t) => t.occupants.includes(p.id)).forEach((t) => store.patch('tent', t.id, { occupants: t.occupants.filter((o) => o !== p.id) }));
      store.add('tent', { ownerId: p.id, capacity: 1, occupants: [p.id], own: true });
    }
  }, [people.length, tents.length, [...crew].join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return tents;
}

/** Removes a tent. A removed "own tent" is not added back automatically for that person (v0.75). */
export function removeTent(store: ReturnType<typeof useTripCtx>['store'], t: Tent & { own?: boolean }) {
  store.remove('tent', t.id);
  if (t.own || t.capacity === 1) store.put('tentNoAuto', t.ownerId, { at: Date.now() });
}

/** A leader's quick edit of a tent from outside the Tents page (the Shared gear list). */
export function TentEditDialog({ t, onClose }: { t: Tent | null; onClose: () => void }) {
  const { store, people, nameOf } = useTripCtx();
  const [name, setName] = useState('');
  const [owner, setOwner] = useState('');
  const [cap, setCap] = useState(2);
  useEffect(() => { if (t) { setName(t.name || ''); setOwner(t.ownerId); setCap(t.capacity); } }, [t]);
  const save = () => {
    if (!t) return;
    store.patch('tent', t.id, { name: name.trim() || undefined, ownerId: owner, capacity: cap, occupants: t.occupants.slice(0, cap) });
    onClose();
  };
  return (
    <Dialog open={!!t} onClose={onClose} title="Edit tent" actionLabel="Save" action={save}>
      <div className="boatform">
        <label className="field"><span className="field-label">Tent name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t ? `${nameOf(t.ownerId)}'s tent` : ''} maxLength={60} />
        </label>
        <div className="form-row">
          <label className="field grow"><span className="field-label">Whose tent</span>
            <select value={owner} onChange={(e) => setOwner(e.target.value)}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="field"><span className="field-label">Sleeps</span>
            <input className="tiny" type="number" min={1} max={8} value={cap} onChange={(e) => setCap(Math.max(1, Math.min(8, +e.target.value || 1)))} />
          </label>
        </div>
      </div>
    </Dialog>
  );
}

/** A simple line tent, in the app's black-and-white icon style. */
export function TentIcon({ size = 40 }: { size?: number }) {
  return (
    <svg className="tenticon" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M24 7 L5 40 H43 Z" />
      <path d="M24 7 L24 40" opacity=".35" />
      <path d="M24 18 L16.5 40 M24 18 L31.5 40" />
      <path d="M2 40 H46" />
    </svg>
  );
}

/** One tent: names shown as text, with a single pencil that turns the whole card into fields. */
function TentCard({ t, assign }: { t: Tent; assign: (t: Tent, spot: number, who: string) => void }) {
  const { store, people, me, nameOf } = useTripCtx();
  const [edit, setEdit] = useState(false);
  const photo = (id?: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  const title = t.name?.trim() || `${nameOf(t.ownerId)}'s tent`;
  return (
    <section className={'card tentcard' + (edit ? ' editing' : '')}>
      <div className="tentcard-head">
        <TentIcon />
        <div className="grow">
          <h3>{title}</h3>
          <span className="muted small">{t.name?.trim() ? `${nameOf(t.ownerId)}'s · ` : ''}{t.occupants.length} of {t.capacity} spots filled</span>
        </div>
        {!edit && <button type="button" className="icon-btn sm" aria-label={`Edit ${title}`} title="Edit" onClick={() => setEdit(true)}><EditIcon /></button>}
      </div>
      {!edit ? (
        <ul className="tentnames">
          {Array.from({ length: t.capacity }, (_, i) => {
            const who = t.occupants[i];
            return (
              <li key={i}>
                {who ? <Avatar name={nameOf(who)} photo={photo(who)} size={28} /> : <span className="spot-empty" aria-hidden="true" />}
                <span className={who ? '' : 'muted'}>{who ? nameOf(who) : 'Open spot'}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="tentedit">
          <label className="field"><span className="field-label">Tent name</span>
            <input value={t.name || ''} placeholder={`${nameOf(t.ownerId)}'s tent`} maxLength={60} onChange={(e) => store.patch('tent', t.id, { name: e.target.value })} />
          </label>
          <div className="form-row">
            <label className="field grow"><span className="field-label">Whose tent</span>
              <select value={t.ownerId} onChange={(e) => store.patch('tent', t.id, { ownerId: e.target.value })}>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">Sleeps</span>
              <input className="tiny" type="number" min={1} max={8} value={t.capacity} onChange={(e) => { const c = Math.max(1, Math.min(8, +e.target.value || 1)); store.patch('tent', t.id, { capacity: c, occupants: t.occupants.slice(0, c) }); }} />
            </label>
          </div>
          {Array.from({ length: t.capacity }, (_, i) => (
            <label key={i} className="field"><span className="field-label">Spot {i + 1}</span>
              <select value={t.occupants[i] || ''} onChange={(e) => assign(t, i, e.target.value)}>
                <option value="">Open spot</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          ))}
          <div className="row spread wrap">
            <button type="button" className="text-btn danger" onClick={() => removeTent(store, t)}>Remove tent</button>
            <button type="button" className="filled" onClick={() => setEdit(false)}>Done</button>
          </div>
        </div>
      )}
      {!edit && me && !t.occupants.includes(me) && t.occupants.length < t.capacity && <button className="text-btn small" onClick={() => assign(t, t.occupants.length, me)}>Put me here</button>}
    </section>
  );
}

/** Tents: who sleeps where. Anyone can add their tent and say how many it holds. */
export default function Tents() {
  const { store, people, me, meta, nameOf } = useTripCtx();
  const tents = useOwnTents();
  const [adding, setAdding] = useState(false);
  const [owner, setOwner] = useState(me || '');
  const [tname, setTname] = useState('');
  const [cap, setCap] = useState(2);
  const placed = new Set(tents.flatMap((t) => t.occupants));
  // Hammockers (Welcome, v0.17) don't need a tent spot.
  const hammocks = people.filter((p) => store.get<{ hammock?: boolean }>('travel', p.id)?.hammock);
  const unplaced = people.filter((p) => !placed.has(p.id) && !(p as { placeholder?: boolean }).placeholder && !hammocks.some((h) => h.id === p.id));
  const assign = (t: Tent, spot: number, who: string) => {
    // A person sleeps in one tent: take them out of any other.
    if (who) tents.filter((x) => x.id !== t.id && x.occupants.includes(who)).forEach((x) => store.patch('tent', x.id, { occupants: x.occupants.filter((o) => o !== who) }));
    const occ = [...t.occupants.filter((o) => o !== who)];
    if (who) occ.splice(spot, 0, who);
    else occ.splice(spot, 1);
    store.patch('tent', t.id, { occupants: occ.slice(0, t.capacity) });
  };
  const addTent = () => {
    if (!owner) return;
    tents.filter((x) => x.occupants.includes(owner)).forEach((x) => store.patch('tent', x.id, { occupants: x.occupants.filter((o) => o !== owner) }));
    store.add('tent', { ownerId: owner, capacity: cap, occupants: [owner], ...(tname.trim() ? { name: tname.trim() } : {}) });
    setAdding(false);
    setTname('');
  };
  return (
    <div className="stack">
      <section className="card">
        <h2>⛺ Tents</h2>
        {hammocks.length > 0 && <p className="small">🪢 Hammocking: {hammocks.map((h) => h.name).join(', ')}. They don't need a tent spot.</p>}
        <p className="muted">{meta.tents === 'individual' ? 'This trip is set up for individual tents: everyone brings their own. You can still share below.' : 'Add your tent and how many it sleeps, then fill the spots. Anyone who needs their own tent (from their profile) gets one automatically.'}</p>
        {unplaced.length > 0 && (
          <div className="needspot">
            <h3>Still need a spot</h3>
            <ul>{unplaced.map((p) => <li key={p.id}><Avatar name={p.name} photo={(p as { photo?: string }).photo} size={28} /> {p.name}</li>)}</ul>
          </div>
        )}
        {tents.length > 0 && !unplaced.length && <p className="ok">Everyone has a spot.</p>}
        <div className="row"><button className="filled" onClick={() => { setOwner(me || ''); setTname(''); setCap(2); setAdding(true); }}>Add a tent</button></div>
        <Dialog open={adding} onClose={() => setAdding(false)} title="Add a tent" actionLabel="Add tent" action={addTent}>
          <div className="boatform">
            <label className="field"><span className="field-label">Tent name</span>
              <input value={tname} onChange={(e) => setTname(e.target.value)} placeholder="e.g. MSR Hubba Hubba (optional)" maxLength={60} autoFocus />
            </label>
            <div className="form-row">
              <label className="field grow"><span className="field-label">Whose tent</span>
                <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                  <option value="">Choose…</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="field"><span className="field-label">Sleeps</span>
                <input className="tiny" type="number" min={1} max={8} value={cap} onChange={(e) => setCap(Math.max(1, Math.min(8, +e.target.value || 1)))} />
              </label>
            </div>
            {!owner && <p className="muted small">Choose whose tent it is to add it.</p>}
          </div>
        </Dialog>
        <Comments thread="tents" label="Tent arrangements" />
      </section>
      <div className="tentgrid">
        {tents.map((t) => <TentCard key={t.id} t={t} assign={assign} />)}
      </div>
      {!tents.length && <p className="muted">No tents yet.</p>}
    </div>
  );
}
