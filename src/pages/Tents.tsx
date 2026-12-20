import { useEffect, useState } from 'react';
import { useTripCtx } from '../lib/trip';
import { Comments } from '../components/Comments';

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

/** Overhead view of a tent: a mat and sleeping bag for each spot, labelled with names. */
export function TentDrawing({ capacity, names }: { capacity: number; names: (string | undefined)[] }) {
  const mat = 30, gap = 6, pad = 18;
  const W = pad * 2 + capacity * mat + (capacity - 1) * gap;
  const H = 150;
  return (
    <svg className="tentsvg" viewBox={`-30 0 ${W + 60} ${H + 20}`} role="img" aria-label={`Tent for ${capacity}`}>
      {/* vestibules and fly */}
      <path d={`M0 22 L${W / 2} -0 L${W} 22 Z`} fill="#0b6da3" fillOpacity={0.25} stroke="#0b6da3" />
      <path d={`M0 ${H - 2} L${W / 2} ${H + 20} L${W} ${H - 2} Z`} fill="#0b6da3" fillOpacity={0.25} stroke="#0b6da3" />
      <rect x={0} y={20} width={W} height={H - 20} rx={14} fill="#e9c53a" fillOpacity={0.22} stroke="#b88a10" strokeWidth={2} />
      <line x1={0} y1={20} x2={W} y2={H} stroke="#b88a10" strokeOpacity={0.35} />
      <line x1={W} y1={20} x2={0} y2={H} stroke="#b88a10" strokeOpacity={0.35} />
      {Array.from({ length: capacity }, (_, i) => {
        const x = pad + i * (mat + gap);
        const nm = names[i];
        return (
          <g key={i}>
            <rect x={x} y={32} width={mat} height={H - 44} rx={6} fill={nm ? '#3f8f4a' : '#fff'} fillOpacity={nm ? 0.35 : 0.6} stroke={nm ? '#2e6b37' : '#999'} strokeDasharray={nm ? undefined : '4 3'} />
            {nm && (
              <>
                <path d={`M${x + 4} 52 Q ${x + mat / 2} 40 ${x + mat - 4} 52 L ${x + mat - 7} ${H - 18} Q ${x + mat / 2} ${H - 12} ${x + 7} ${H - 18} Z`} fill="#ea2088" fillOpacity={0.85} stroke="#0a0f5c" />
                <circle cx={x + mat / 2} cy={46} r={8} fill="#f2c9a0" stroke="#0a0f5c" />
                <text x={x + mat / 2} y={H / 2 + 22} fontSize={10} fill="#fff" fontWeight={700} textAnchor="middle" transform={`rotate(-90 ${x + mat / 2} ${H / 2 + 22})`}>{nm.split(' ')[0].slice(0, 10)}</text>
              </>
            )}
            {!nm && <text x={x + mat / 2} y={H / 2 + 10} fontSize={9} fill="#888" textAnchor="middle" transform={`rotate(-90 ${x + mat / 2} ${H / 2 + 10})`}>open spot</text>}
          </g>
        );
      })}
    </svg>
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
          const names = Array.from({ length: t.capacity }, (_, i) => (t.occupants[i] ? nameOf(t.occupants[i]) : undefined));
          return (
            <section className="card tentcard" key={t.id}>
              <div className="row spread wrap">
                <strong>{nameOf(t.ownerId)}'s tent</strong>
                <span className="muted small">{t.occupants.length} of {t.capacity}</span>
              </div>
              <TentDrawing capacity={t.capacity} names={names} />
              <div className="tentspots">
                {Array.from({ length: t.capacity }, (_, i) => (
                  <select key={i} value={t.occupants[i] || ''} aria-label={`Spot ${i + 1}`} onChange={(e) => assign(t, i, e.target.value)}>
                    <option value="">Open spot</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                ))}
              </div>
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
