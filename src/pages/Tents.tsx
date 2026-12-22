import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { Comments } from '../components/Comments';
import { Avatar } from '../components/Avatar';
import { EditIcon } from '../components/ui';

export type Tent = { id: string; ownerId: string; capacity: number; occupants: string[]; name?: string };

/** Everyone who asked for their own tent (profile: "I need my own tent") gets one. */
export function useOwnTents() {
  const { store, people } = useTripCtx();
  const tents = store.list<Tent>('tent');
  useEffect(() => {
    for (const p of people as { id: string; ownTent?: boolean }[]) {
      if (!p.ownTent || tents.some((t) => t.ownerId === p.id && t.capacity === 1)) continue;
      // Take them out of any shared tent first.
      tents.filter((t) => t.occupants.includes(p.id)).forEach((t) => store.patch('tent', t.id, { occupants: t.occupants.filter((o) => o !== p.id) }));
      store.add('tent', { ownerId: p.id, capacity: 1, occupants: [p.id], own: true });
    }
  }, [people.length, tents.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return tents;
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

/** One spot in a tent: the name as text, with a pencil to change who sleeps there. */
function TentSpot({ who, label, onPick }: { who?: string; label: string; onPick: (id: string) => void }) {
  const { people, nameOf } = useTripCtx();
  const [edit, setEdit] = useState(false);
  const photo = (people.find((p) => p.id === who) as { photo?: string } | undefined)?.photo;
  return (
    <li className="seatline">
      {edit ? (
        <select autoFocus aria-label={label} value={who || ''} onChange={(e) => { onPick(e.target.value); setEdit(false); }} onBlur={() => setEdit(false)} onKeyDown={(e) => { if (e.key === 'Escape') setEdit(false); }}>
          <option value="">Open spot</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      ) : (
        <>
          {who ? <Avatar name={nameOf(who)} photo={photo} size={28} /> : <span className="spot-empty" aria-hidden="true" />}
          <span className={who ? 'seatwho' : 'seatwho muted'}>{who ? nameOf(who) : 'Open spot'}</span>
          <button type="button" className="icon-btn sm" aria-label={`Change ${label.toLowerCase()}`} title="Change" onClick={() => setEdit(true)}><EditIcon /></button>
        </>
      )}
    </li>
  );
}

/** Tent Arrangements: who sleeps where. Anyone can add their tent and say how many it holds. */
export default function Tents() {
  const { store, people, me, meta, nameOf } = useTripCtx();
  const tents = useOwnTents();
  const [owner, setOwner] = useState(me || '');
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
    store.add('tent', { ownerId: owner, capacity: cap, occupants: [owner] });
  };
  return (
    <div className="stack">
      <section className="card">
        <h2>⛺ Tent Arrangements</h2>
        {hammocks.length > 0 && <p className="small">🪢 Hammocking: {hammocks.map((h) => h.name).join(', ')}. They don't need a tent spot.</p>}
        <p className="muted">{meta.tents === 'individual' ? 'This trip is set up for individual tents: everyone brings their own. You can still share below.' : 'Add your tent and how many it sleeps, then fill the spots. Anyone who needs their own tent (from their profile) gets one automatically.'}</p>
        <div className="row wrap">
          <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Whose tent">
            <option value="">Whose tent?</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <label className="small">sleeps <input className="tiny" type="number" min={1} max={8} value={cap} onChange={(e) => setCap(Math.max(1, Math.min(8, +e.target.value || 1)))} /></label>
          <button className="primary small" disabled={!owner} onClick={addTent}>+ Add tent</button>
        </div>
        {unplaced.length > 0 && <p className="small">Still need a spot: {unplaced.map((p) => p.name).join(', ')}</p>}
        {tents.length > 0 && !unplaced.length && <p className="small ok">Everyone has a spot. 🎉</p>}
        <Comments thread="tents" label="Tent arrangements" />
      </section>
      <div className="tentgrid">
        {tents.map((t) => {
          return (
            <section className="card tentcard" key={t.id}>
              <div className="tentcard-head">
                <TentIcon />
                <div>
                  <h3>{nameOf(t.ownerId)}'s tent</h3>
                  <span className="muted small">{t.occupants.length} of {t.capacity} spots filled</span>
                </div>
              </div>
              <ul className="tentspots">
                {Array.from({ length: t.capacity }, (_, i) => <TentSpot key={i} who={t.occupants[i]} label={`Spot ${i + 1}`} onPick={(id) => assign(t, i, id)} />)}
              </ul>
              <div className="row wrap small">
                <label>Sleeps <input className="tiny" type="number" min={1} max={8} value={t.capacity} onChange={(e) => { const c = Math.max(1, Math.min(8, +e.target.value || 1)); store.patch('tent', t.id, { capacity: c, occupants: t.occupants.slice(0, c) }); }} /></label>
                {me && !t.occupants.includes(me) && t.occupants.length < t.capacity && <button className="small" onClick={() => assign(t, t.occupants.length, me)}>Put me here</button>}
                <button className="ghost small" onClick={() => store.remove('tent', t.id)}>Remove tent</button>
              </div>
            </section>
          );
        })}
      </div>
      {!tents.length && <p className="muted">No tents yet.</p>}
    </div>
  );
}
