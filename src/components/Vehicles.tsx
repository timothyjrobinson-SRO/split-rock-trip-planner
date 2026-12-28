import { ScrollTabs } from './ScrollTabs';
import { useState } from 'react';
import { Field, YesNo } from './itin';
import { uid } from '../lib/store';
import { profileStore, type Profile, type Trailer, type Vehicle } from '../lib/profile';
import { boatTitle } from './Fleet';

type Set = (part: Partial<Profile>) => void;

/** "Honda Pilot (grey, ABCD 123)" */
export const vehicleLabel = (v?: Vehicle) => (v ? `${v.makeModel || 'Vehicle'}${[v.colour, v.plate].filter(Boolean).length ? ` (${[v.colour, v.plate].filter(Boolean).join(', ')})` : ''}` : '');
export const trailerLabel = (t?: Trailer, owner?: string) => (t ? t.name || `${owner ? `${owner.split(' ')[0]}'s ` : ''}trailer` : '');

/** The fields for one vehicle. Used on the profile and when a driver adds one on a trip. */
export function VehicleFields({ v, onChange }: { v: Vehicle; onChange: (p: Partial<Vehicle>) => void }) {
  return (
    <div className="grid2 tight vehiclefields">
      <label className="small">Make and model<Field value={v.makeModel} placeholder="e.g. Toyota Sienna" onSave={(makeModel) => onChange({ makeModel: makeModel.trim() })} /></label>
      <label className="small">Colour<Field value={v.colour} placeholder="e.g. Grey" onSave={(colour) => onChange({ colour: colour.trim() })} /></label>
      <label className="small">Licence plate<Field value={v.plate} placeholder="e.g. ABCD 123" onSave={(plate) => onChange({ plate: plate.trim() })} /></label>
      <label className="small">Passenger capacity <span className="muted">(not counting the driver)</span><Field type="number" className="tiny" value={v.passengers} onSave={(x) => onChange({ passengers: Math.max(0, +x || 0) })} /></label>
      <label className="small">Rooftop capacity <span className="muted">(boats)</span><Field type="number" className="tiny" value={v.roofBoats} onSave={(x) => onChange({ roofBoats: Math.max(0, +x || 0) })} /></label>
      <div className="small">Can it tow a trailer?<YesNo value={v.canTow} onChange={(canTow) => onChange({ canTow })} />
        {v.canTow === 'yes' && <Field value={v.towing} placeholder="Towing capacity, e.g. 1,500 kg" onSave={(towing) => onChange({ towing: towing.trim() })} />}
      </div>
    </div>
  );
}

export function TrailerFields({ t, onChange }: { t: Trailer; onChange: (p: Partial<Trailer>) => void }) {
  return (
    <div className="grid2 tight vehiclefields">
      <label className="small">Name<Field value={t.name} placeholder="e.g. Split Rock Outdoor trailer" onSave={(name) => onChange({ name: name.trim() })} /></label>
      <label className="small">Boat capacity<Field type="number" className="tiny" value={t.boats} onSave={(x) => onChange({ boats: Math.max(0, +x || 0) })} /></label>
      <label className="small">Gear space <span className="muted">(an estimate comes later)</span><Field value={t.gearSpace} placeholder="e.g. 6 bags" onSave={(gearSpace) => onChange({ gearSpace: gearSpace.trim() })} /></label>
      <label className="small">Where it's kept<Field value={t.location} placeholder="Address" onSave={(location) => onChange({ location: location.trim() })} /></label>
      <div className="lendq">
        <span>Are you willing to lend this trailer?</span>
        <YesNo value={t.lend ? 'yes' : t.lend === false ? 'no' : undefined} onChange={(v) => onChange({ lend: v === 'yes' })} />
        <span className="muted small">Only your paddling partners can ask to borrow it.</span>
      </div>
    </div>
  );
}

/** Profile: vehicles, with a trailer tab under them. */
export function MyVehicles({ p, set }: { p: Profile; set: Set }) {
  const vs = p.vehicles || [];
  const ts = p.trailers || [];
  const putV = (id: string, x: Partial<Vehicle>) => set({ vehicles: vs.map((v) => (v.id === id ? { ...v, ...x } : v)) });
  const putT = (id: string, x: Partial<Trailer>) => set({ trailers: ts.map((t) => (t.id === id ? { ...t, ...x } : t)) });
  const [tab, setTab] = useState<'vehicles' | 'trailers'>('vehicles');
  return (
    <section className="card myvehicles">
      <h3>My vehicles and trailers</h3>
      <p className="muted small">Drivers pick a vehicle from here for each trip, so the group knows the seats, roof space and towing.</p>
      <ScrollTabs className="sectabs" role="tablist" aria-label="Vehicles and trailers">
        <button className={tab === 'vehicles' ? 'active' : ''} onClick={() => setTab('vehicles')}>🚙 Vehicles ({vs.length})</button>
        <button className={tab === 'trailers' ? 'active' : ''} onClick={() => setTab('trailers')}>🛻 Trailers ({ts.length})</button>
      </ScrollTabs>
      {tab === 'vehicles' && (
        <>
          {vs.map((v) => (
            <div key={v.id} className="vehicle">
              <div className="row spread"><strong>{vehicleLabel(v)}</strong><button className="ghost small" onClick={() => set({ vehicles: vs.filter((x) => x.id !== v.id) })}>Delete</button></div>
              <VehicleFields v={v} onChange={(x) => putV(v.id, x)} />
            </div>
          ))}
          <button className="small" onClick={() => set({ vehicles: [...vs, { id: uid() }] })}>+ Add a vehicle</button>
        </>
      )}
      {tab === 'trailers' && (
        <>
          {!vs.some((v) => v.canTow === 'yes') && <p className="muted small">None of your vehicles can tow yet. You can still add a trailer to lend.</p>}
          {ts.map((t) => (
            <div key={t.id} className="vehicle">
              <div className="row spread"><strong>{trailerLabel(t, p.name)}</strong><button className="ghost small" onClick={() => set({ trailers: ts.filter((x) => x.id !== t.id) })}>Delete</button></div>
              <TrailerFields t={t} onChange={(x) => putT(t.id, x)} />
            </div>
          ))}
          <button className="small" onClick={() => set({ trailers: [...ts, { id: uid() }] })}>+ Add a trailer</button>
        </>
      )}
    </section>
  );
}

/** Profile: what you'd lend to paddling partners. */
export function Lending({ p, set }: { p: Profile; set: Set }) {
  const fleet = p.fleet || [];
  // v0.131: the same answer as "willing to lend" on each boat in My fleet; both stay in step.
  const on = (id: string) => { const b = fleet.find((x) => x.id === id); return b?.lend ? b.lend === 'yes' : !!p.lendBoats?.includes(id); };
  const toggle = (id: string) => {
    const v = !on(id);
    set({ fleet: fleet.map((x) => (x.id === id ? { ...x, lend: v ? 'yes' : 'no' } : x)), lendBoats: v ? [...new Set([...(p.lendBoats || []), id])] : (p.lendBoats || []).filter((x) => x !== id) });
  };
  return (
    <section className="card">
      <h3>Lending</h3>
      <p className="muted small">Only your paddling partners see this. Paddlers who need a boat on a trip see who is willing to lend one.</p>
      <div className="q">
        <div className="qlabel">Willing to lend boats</div>
        {fleet.length ? (
          <div className="chips">{fleet.filter((b) => !b.club).map((b) => <button key={b.id} className={'chip' + (on(b.id) ? ' on' : '')} onClick={() => toggle(b.id)}>{boatTitle(p.name, b)}</button>)}</div>
        ) : <p className="muted small">Add boats to My fleet first.</p>}
      </div>
      <div className="q">
        <div className="qlabel">Willing to lend gear</div>
        <Field value={p.lendGear} placeholder="e.g. spare PFD, 4-person tent, throw bag" onSave={(lendGear) => set({ lendGear: lendGear.trim() })} />
      </div>
    </section>
  );
}

/**
 * Trip: a driver picks one of their saved vehicles or adds one. A new vehicle is not saved to the
 * profile on its own: the driver is asked first.
 */
export function VehiclePicker({ profileId, value, onPick }: { profileId?: string; value?: Vehicle; onPick: (v: Vehicle) => void }) {
  const ps = profileStore();
  const prof = profileId ? ps.get<Profile>('profile', profileId) : undefined;
  const saved = prof?.vehicles || [];
  const [adding, setAdding] = useState<Vehicle | null>(null);
  const [ask, setAsk] = useState<Vehicle | null>(null);
  const isSaved = (v?: Vehicle) => !!v && saved.some((x) => x.id === v.id);
  return (
    <div className="vehiclepicker">
      <div className="chips">
        {saved.map((v) => <button key={v.id} className={'chip' + (value?.id === v.id ? ' on' : '')} onClick={() => onPick(v)}>{vehicleLabel(v)}</button>)}
        {value && !isSaved(value) && <span className="chip on">{vehicleLabel(value)}</span>}
        <button className="chip" onClick={() => setAdding({ id: uid() })}>+ Add a vehicle</button>
      </div>
      {adding && (
        <div className="vehicle">
          <VehicleFields v={adding} onChange={(x) => setAdding({ ...adding, ...x })} />
          <div className="row">
            <button className="primary small" disabled={!adding.makeModel} onClick={() => { onPick(adding); if (prof) setAsk(adding); setAdding(null); }}>Use this vehicle</button>
            <button className="ghost small" onClick={() => setAdding(null)}>Cancel</button>
          </div>
        </div>
      )}
      {ask && prof && (
        <div className="banner small">
          Save the {vehicleLabel(ask)} to your profile for next time?{' '}
          <button className="small primary" onClick={() => { ps.put('profile', profileId!, { ...prof, vehicles: [...saved, ask], updated: new Date().toISOString() }); setAsk(null); }}>Save to my profile</button>{' '}
          <button className="small ghost" onClick={() => setAsk(null)}>Not now</button>
        </div>
      )}
    </div>
  );
}
