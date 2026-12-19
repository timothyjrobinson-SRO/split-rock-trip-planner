/** Profile pieces shared by the profile builder and the profile overview. */
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { paddlingPartners } from '../lib/newTrip';
import { useTrip } from '../lib/store';
import { decodeProfile, myProfileId, profileStore, skillSummary, type Profile } from '../lib/profile';
import { go } from '../lib/useHash';

/** The tents a paddler owns: name or model and how many it sleeps (v0.17, note 96). */
export function MyTents({ p, set, ro }: { p: Profile; set: (x: Partial<Profile>) => void; ro: boolean }) {
  const tents = p.tents || [];
  const upd = (id: string, x: Partial<NonNullable<Profile['tents']>[number]>) => set({ tents: tents.map((t) => (t.id === id ? { ...t, ...x } : t)) });
  return (
    <div className="mytents">
      {tents.map((t, i) => (
        <div key={t.id} className="row wrap tentline">
          <span className="muted">Tent {i + 1}</span>
          <input disabled={ro} value={t.name || ''} placeholder="Make and model, e.g. MSR Elixir 3" onChange={(e) => upd(t.id, { name: e.target.value })} />
          <label className="inline">Sleeps <input disabled={ro} className="tiny" type="number" min={1} value={t.sleeps ?? ''} onChange={(e) => upd(t.id, { sleeps: e.target.value === '' ? undefined : Math.max(1, +e.target.value) })} /></label>
          {!ro && <button className="ghost" aria-label="Take this tent off" onClick={() => set({ tents: tents.filter((x) => x.id !== t.id) })}>✕</button>}
        </div>
      ))}
      {!ro && <button onClick={() => set({ tents: [...tents, { id: 't' + Date.now().toString(36) }] })}>+ Add a tent</button>}
    </div>
  );
}

export function TripHistory({ p, editable, set }: { id: string; p: Profile; editable: boolean; set: (x: Partial<Profile>) => void }) {
  const [t, setT] = useState({ name: '', river: '', dates: '' });
  const trips = [...(p.trips || [])].sort((a, b) => (b.dates || '').localeCompare(a.dates || ''));
  return (
    <section className="card">
      <h3>Trips ({trips.length})</h3>
      <ul className="info">
        {trips.map((x, i) => (
          <li key={(x.tripId || x.name) + i}>
            {x.tripId ? <button className="linkish" onClick={() => go(`trip/${x.tripId}/deckplate`)}><strong>{x.name}</strong></button> : <strong>{x.name}</strong>}
            <span className="muted"> {[x.river, x.dates].filter(Boolean).join(' · ')}</span>
            {editable && !x.tripId && <button className="ghost small" onClick={() => set({ trips: (p.trips || []).filter((y) => y !== x) })}>{'✕'}</button>}
          </li>
        ))}
        {!trips.length && <li className="muted">Trips you join in the app are added automatically.</li>}
      </ul>
      {editable && (
        <>
          <h4>Add a past trip</h4>
          <div className="row wrap">
            <input placeholder="Trip (e.g. Dumoine 2024)" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
            <input placeholder="River / route" value={t.river} onChange={(e) => setT({ ...t, river: e.target.value })} />
            <input className="short" placeholder="Year or date" value={t.dates} onChange={(e) => setT({ ...t, dates: e.target.value })} />
            <button disabled={!t.name.trim()} onClick={() => { set({ trips: [...(p.trips || []), { ...t, name: t.name.trim() }] }); setT({ name: '', river: '', dates: '' }); }}>Add</button>
          </div>
        </>
      )}
    </section>
  );
}

/** Connect with the person whose profile you're looking at. */
export function ConnectButton({ id, name }: { id: string; name: string }) {
  const ps = useTrip(profileStore());
  const mine = myProfileId();
  const me = mine ? ps.get<Profile>('profile', mine) : undefined;
  if (!me || mine === id) return null;
  const on = me.connections?.includes(id);
  const toggle = () => ps.put('profile', mine, { ...me, connections: on ? me.connections!.filter((x) => x !== id) : [...(me.connections || []), id], updated: new Date().toISOString() });
  return <button className={on ? 'small' : 'primary small'} onClick={toggle}>{on ? `✓ Connected with ${name}` : `Connect with ${name}`}</button>;
}

/**
 * My connections in two groups: paddling partners (people you've tripped with, or added as a
 * partner) and friends (everyone else you're connected with). Plan Your Trip's name list shows
 * partners; friends come up as suggestions when you type.
 */
export function Connections({ p, set }: { p: Profile; set: (x: Partial<Profile>) => void }) {
  const ps = useTrip(profileStore());
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const mine = myProfileId();
  const tripped = mine ? paddlingPartners(mine) : {};
  const list = (p.connections || []).map((id) => ({ id, c: ps.get<Profile>('profile', id) }));
  const isPartner = (id: string) => !!tripped[id] || !!p.partners?.includes(id);
  const partners = list.filter((x) => isPartner(x.id));
  const friends = list.filter((x) => !isPartner(x.id));
  const add = () => {
    const d = decodeProfile(code);
    if (!d) return setErr('That isn\'t a profile link or code. Ask them to tap "Share profile" and send you the link.');
    if (d.id === myProfileId()) return setErr('That\'s your own profile.');
    const cur = ps.get<Profile>('profile', d.id);
    if (!cur || (d.p.updated || '') > (cur.updated || '')) ps.put('profile', d.id, d.p);
    if (!p.connections?.includes(d.id)) set({ connections: [...(p.connections || []), d.id] });
    setCode(''); setErr('');
  };
  const row = ({ id, c }: { id: string; c?: Profile }, partner: boolean) => (
    <li key={id} className="row spread">
      <button className="linkish row" onClick={() => go(`profile/${id}`)}><Avatar name={c?.name || '?'} photo={c?.photo} size={28} /> <strong>{c?.name || 'Profile not on this device'}</strong> {c && <span className="muted small">{tripped[id] ? `tripped together ${tripped[id]} time${tripped[id] === 1 ? '' : 's'}` : skillSummary(c)}</span>}</button>
      <span className="row">
        {!partner && <button className="small" onClick={() => set({ partners: [...(p.partners || []), id] })}>+ Paddling partner</button>}
        {partner && !tripped[id] && <button className="ghost small" title="Move back to friends" onClick={() => set({ partners: (p.partners || []).filter((x) => x !== id) })}>Move to friends</button>}
        <button className="ghost small" title="Remove connection" onClick={() => set({ connections: p.connections!.filter((x) => x !== id), partners: (p.partners || []).filter((x) => x !== id) })}>✕</button>
      </span>
    </li>
  );
  return (
    <section className="card connections">
      <h3>My connections ({list.length})</h3>
      <p className="muted small">Your contact details are shared only with your connections and the people on your trips.</p>
      <h4>Paddling partners ({partners.length})</h4>
      <p className="muted small">People you've tripped with, or added as a partner. They're listed when you add paddlers to a trip.</p>
      {partners.length > 0 ? <ul className="connlist">{partners.map((x) => row(x, true))}</ul> : <p className="muted small">None yet.</p>}
      <h4>Friends ({friends.length})</h4>
      <p className="muted small">Everyone else you're connected with. They're suggested as you type a paddler's name.</p>
      {friends.length > 0 ? <ul className="connlist">{friends.map((x) => row(x, false))}</ul> : <p className="muted small">None yet.</p>}
      <div className="row">
        <input placeholder="Paste someone's profile link or code to connect" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="primary" onClick={add} disabled={!code.trim()}>Connect</button>
      </div>
      {err && <p className="warn small">{err}</p>}
    </section>
  );
}
