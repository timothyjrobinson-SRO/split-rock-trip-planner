import { ScrollTabs } from './ScrollTabs';
import { useState } from 'react';
import { Choice, Field, PlaceField, Q, YesNo } from './itin';
import { FamilyEditor } from './Family';
import { VehiclePicker, trailerLabel, vehicleLabel } from './Vehicles';
import { boatTitle, fleetFor, kindOf, tripKind } from './Fleet';
import { useItin } from '../lib/useItin';
import { myProfileId, profileIdFor, profileStore, type Child, type Dog, type Profile } from '../lib/profile';
import { useTrip } from '../lib/store';
import type { PostTravel, TrailerPlan, Travel } from '../lib/itinerary';
import type { BoatAnswers } from '../pages/Boats';
import { boatName } from '../pages/Boats';
import { go } from '../lib/useHash';

/** A trailer everyone in Split Rock can use (shared by its owners). To become a backend record (To do). */
export const SHARED_TRAILERS = [{ id: 'sro-trailer', name: 'Split Rock Outdoor trailer', boats: 6, owners: ['Tim', 'Stefan', 'Jacob'], note: 'Shared by Tim, Stefan and Jacob' }];

const PICKUP_TYPES: { id: NonNullable<Travel['pickupType']>; label: string }[] = [
  { id: 'driver', label: "At the driver's house" },
  { id: 'location', label: 'At a specific location' },
  { id: 'carpool', label: 'At a carpool spot' },
];
const FACILITATE: { id: NonNullable<PostTravel['facilitate']>; label: string }[] = [
  { id: 'no', label: 'No' },
  { id: 'drops', label: 'Drop-offs if on my route' },
  { id: 'gear', label: 'Return gear I brought' },
  { id: 'both', label: 'Both' },
];

/**
 * "Welcome to <<Trip Name>>" (v0.16): asked when a paddler accepts an invitation (and any time
 * from the Pre-trip page). Collects travel up front, filled in from the profile: where they start,
 * driving and which vehicle (and trailer), children and dogs, their boat, and return trip plans.
 */
export function Welcome({ onClose }: { onClose: () => void }) {
  const it = useItin();
  const { me, meta, store, travel, setTravel, people, nameOf, plan, boatPlan } = it;
  const ps = useTrip(profileStore());
  const person = store.get<{ profileId?: string; name: string; fleet?: Profile['fleet'] }>('person', me);
  const profId = profileIdFor(person);
  const prof = profId ? ps.get<Profile>('profile', profId) : undefined;
  const t: Travel = travel[me] || {};
  const set = (p: Partial<Travel>) => setTravel(me, p);
  const post: PostTravel = store.get<PostTravel>('postTravel', me) || {};
  const setPost = (p: Partial<PostTravel>) => store.put('postTravel', me, { ...post, ...p });
  const boat: BoatAnswers = store.get<BoatAnswers>('boatAns', me) || {};
  const setBoat = (p: Partial<BoatAnswers>) => store.put('boatAns', me, { ...boat, ...p });
  const [step, setStep] = useState(0);
  if (!me) return null;
  const first = (person?.name || '').split(' ')[0];

  // Start point: the home address on the profile, unless they changed it.
  const start = t.start?.text ? t.start : prof?.address ? { text: prof.address } : undefined;
  const { trailers, crewProfiles } = useTrailerOptions(me);
  const borrowed = !!t.trailerPlan?.trailerId && t.trailerPlan.ownerId !== me;
  const canTow = t.vehicle?.canTow === 'yes';

  // Boats
  const fleet = fleetFor(person);
  const lenders = crewProfiles.filter((c) => c.pid !== me && c.prof?.lendBoats?.length).map((c) => ({ id: c.pid, boats: (c.prof!.fleet || []).filter((b) => c.prof!.lendBoats!.includes(b.id)).map((b) => boatTitle(c.prof!.name, b)) }));
  const myPartners = (() => { const mp = myProfileId() ? ps.get<Profile>('profile', myProfileId()) : undefined; return [...(mp?.partners || []), ...(mp?.connections || [])].map((id) => ps.get<Profile>('profile', id)).filter((x): x is Profile => !!x && !!x.lendBoats?.length && !people.some((p) => p.name === x.name)); })();
  const otherBoats = boatPlan.boats.filter((b) => b.ownerId !== me);

  // Children and dogs: the profile's, ticked for this trip.
  const kids = store.list<Child & { guardian?: string }>('child').filter((c) => c.guardian === me);
  const dogs = store.list<Dog & { owner?: string }>('dog').filter((d) => d.owner === me);
  const pickKids = (ids: string[]) => {
    const fresh = profId ? ps.get<Profile>('profile', profId) : prof;
    for (const k of fresh?.kids || []) { if (ids.includes(k.id)) store.put('child', k.id, { ...k, guardian: me }); else if (store.get('child', k.id)) store.remove('child', k.id); }
    if (ids.length) store.patch('meta', 'trip', { children: 'yes' });
  };
  const pickDogs = (ids: string[]) => {
    const fresh = profId ? ps.get<Profile>('profile', profId) : prof;
    for (const d of fresh?.dogs || []) { if (ids.includes(d.id)) store.put('dog', d.id, { ...d, owner: me }); else if (store.get('dog', d.id)) store.remove('dog', d.id); }
    if (ids.length) store.patch('meta', 'trip', { dogs: 'yes' });
  };
  const saveProf = (p: Partial<Profile>) => prof && profId && ps.put('profile', profId, { ...prof, ...p, updated: new Date().toISOString() });
  // Without a profile, children and dogs are kept on the trip only.
  const tripOnly = (kind: 'child' | 'dog', field: 'guardian' | 'owner', cur: { id: string }[]) => (next: any[]) => {
    for (const x of next) { const { _rec, ...rest } = x; void _rec; store.put(kind, x.id, { ...rest, [field]: me }); }
    for (const x of cur) if (!next.some((y) => y.id === x.id)) store.remove(kind, x.id);
    if (next.length) store.patch('meta', 'trip', (kind === 'child' ? { children: 'yes' } : { dogs: 'yes' }) as any);
  };

  const steps = ['Travel', 'Family', 'Boat', 'Return trip'];
  const finish = () => { set({ welcomed: true, ...(start && !t.start?.text ? { start } : {}) }); onClose(); };

  return (
    <div className="modal-back" role="dialog" aria-modal="true">
      <div className="modal card welcome">
        <div className="row spread"><h2>Welcome to {meta.name}</h2><button className="ghost small" onClick={onClose} aria-label="Close">✕</button></div>
        <p className="muted small">A few questions so the group can plan rides, boats and the way home. Answers are filled in from your profile where we can, and you can change them later on Trip plan › Travel.</p>
        <ScrollTabs className="sectabs" role="tablist" aria-label="Steps">{steps.map((s, i) => <button key={s} className={step === i ? 'active' : ''} onClick={() => setStep(i)}>{i + 1}. {s}</button>)}</ScrollTabs>

        {step === 0 && (
          <>
            <Q label="Where are you starting from?" hint={prof?.address ? 'From the home address on your profile.' : undefined}>
              <PlaceField value={start} onChange={(s) => set({ start: s })} placeholder="Home address or town" />
            </Q>
            <Q label="Are you able to drive?">
              <YesNo value={t.drive} onChange={(drive) => set({ drive, ...(drive === 'yes' ? { needRide: 'no' as const } : {}) })} />
            </Q>
            {t.drive === 'yes' && (
              <div className="indent">
                <Q label="Which vehicle are you bringing?"><VehiclePicker profileId={profId} value={t.vehicle} onPick={(vehicle) => set({ vehicle })} /></Q>
                {t.vehicle && <p className="muted small">{vehicleLabel(t.vehicle)}: {t.vehicle.passengers ?? '?'} passenger(s), {t.vehicle.roofBoats ?? '?'} boat(s) on the roof{canTow ? ', can tow' : ''}.</p>}
                <Q label="Room for gear?"><Choice value={t.gearSpace} options={['None', 'Some', 'Lots']} onChange={(gearSpace) => set({ gearSpace })} /></Q>
                {canTow && (
                  <Q label="Bringing a trailer?">
                    <select value={t.trailerPlan?.trailerId || ''} onChange={(e) => { const x = trailers.find((y) => y.trailerId === e.target.value); set({ trailerPlan: x ? { ownerId: x.ownerId, trailerId: x.trailerId, name: x.name, boats: x.boats } : undefined }); }}>
                      <option value="">No trailer</option>
                      {trailers.map((x) => <option key={x.trailerId} value={x.trailerId}>{x.label}</option>)}
                    </select>
                    {!trailers.length && <p className="muted small">No trailers yet. Add yours in your profile, or ask a paddling partner who lends one.</p>}
                  </Q>
                )}
                {borrowed && (
                  <div className="indent">
                    <Q label="Will the trailer be picked up in advance or en route?">
                      <Choice value={t.trailerPlan?.pickup === 'advance' ? 'In advance' : t.trailerPlan?.pickup === 'enroute' ? 'En route' : ''} options={['In advance', 'En route']} onChange={(v) => set({ trailerPlan: { ...t.trailerPlan, pickup: v === 'In advance' ? 'advance' : v === 'En route' ? 'enroute' : '' } })} />
                      <p className="muted small">{t.trailerPlan?.pickup === 'advance' ? 'This goes on your Pre-trip To Do List.' : t.trailerPlan?.pickup === 'enroute' ? 'This goes into your drive on the itinerary and map.' : ''}</p>
                    </Q>
                    <div className="grid2 tight">
                      <Q label="Where"><Field value={t.trailerPlan?.where} placeholder="Address" onSave={(where) => set({ trailerPlan: { ...t.trailerPlan, where } })} /></Q>
                      <Q label="When"><Field type="datetime-local" value={t.trailerPlan?.time} onSave={(time) => set({ trailerPlan: { ...t.trailerPlan, time } })} /></Q>
                    </div>
                  </div>
                )}
                <Q label="Willing to carpool or meet up with others on the way?"><YesNo value={t.carpool} onChange={(carpool) => set({ carpool })} /></Q>
                {t.carpool === 'yes' && <p className="muted small">The planner works out who meets where once everyone has answered.</p>}
                {t.carpool === 'no' && <p className="muted small">You'll still get your own itinerary to the group's meeting point.</p>}
              </div>
            )}
            {t.drive === 'no' && (
              <div className="indent">
                <Q label="Do you need a ride?"><YesNo value={t.needRide} onChange={(needRide) => set({ needRide })} /></Q>
                {t.needRide === 'yes' && (
                  <>
                    <Q label="Where would you like to be picked up?">
                      <div className="chips">{PICKUP_TYPES.map((p) => <button key={p.id} className={'chip' + (t.pickupType === p.id ? ' on' : '')} onClick={() => set({ pickupType: p.id })}>{p.label}</button>)}</div>
                    </Q>
                    {(t.pickupType === 'location' || t.pickupType === 'carpool') && <Q label={t.pickupType === 'carpool' ? 'Carpool spot' : 'Pick-up location'}><PlaceField value={t.pickup} onChange={(pickup) => set({ pickup })} placeholder="e.g. Kanata Park & Ride" /></Q>}
                    <Q label="What time works?"><Field type="time" value={t.pickupTime} onSave={(pickupTime) => set({ pickupTime })} /></Q>
                  </>
                )}
              </div>
            )}
            {meta.tripType === 'Base Camping' && (
              <Q label="Arriving late or leaving early?" hint="Base camping: set your own arrival and departure. It shows on your itinerary and the group's.">
                <div className="row wrap">
                  <label className="small">Arrive <input type="date" value={t.arriveDate || ''} onChange={(e) => set({ arriveDate: e.target.value })} /></label>
                  <label className="small">Leave <input type="date" value={t.departDate || ''} onChange={(e) => set({ departDate: e.target.value })} /></label>
                </div>
              </Q>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <Q label="Are you bringing children (under 18)?">
              <YesNo value={t.bringKids ?? (kids.length ? 'yes' : undefined)} onChange={(v) => { const bringKids = v || undefined; set({ bringKids }); if (v === 'no') { pickKids([]); for (const k of kids) store.remove('child', k.id); } }} />
              {(t.bringKids ?? (kids.length ? 'yes' : undefined)) === 'yes' && (
                <div className="indent">
                  {prof
                    ? <FamilyEditor<Child> kind="child" list={prof.kids || []} onChange={(k) => saveProf({ kids: k })} picked={kids.map((k) => k.id)} onPick={pickKids} />
                    : <FamilyEditor<Child> kind="child" list={kids} onChange={tripOnly('child', 'guardian', kids)} />}
                  <p className="muted small">{prof?.kids?.length ? 'Tick the ones coming, or add a new one.' : 'Add each child coming on this trip.'}</p>
                </div>
              )}
            </Q>
            <Q label="Are you bringing a dog?">
              <YesNo value={t.bringDogs ?? (dogs.length ? 'yes' : undefined)} onChange={(v) => { const bringDogs = v || undefined; set({ bringDogs }); if (v === 'no') { pickDogs([]); for (const d of dogs) store.remove('dog', d.id); } }} />
              {(t.bringDogs ?? (dogs.length ? 'yes' : undefined)) === 'yes' && (
                <div className="indent">
                  {prof
                    ? <FamilyEditor<Dog> kind="dog" list={prof.dogs || []} onChange={(d) => saveProf({ dogs: d })} picked={dogs.map((d) => d.id)} onPick={pickDogs} />
                    : <FamilyEditor<Dog> kind="dog" list={dogs} onChange={tripOnly('dog', 'owner', dogs)} />}
                  <p className="muted small">{prof?.dogs?.length ? 'Tick the ones coming, or add a new one.' : 'Add each dog coming on this trip.'}</p>
                </div>
              )}
            </Q>
            <Q label="Sleeping">
              <label className="check"><input type="checkbox" checked={!!t.hammock} onChange={(e) => set({ hammock: e.target.checked })} /> I want to hammock</label>
            </Q>
            <p className="muted small">{prof ? 'New children and dogs are saved to your profile.' : 'Make a profile to keep them for next time.'} Add vehicles, trailers and boats on <button className="linkish" onClick={() => go('profile')}>your profile</button>.</p>
          </>
        )}

        {step === 2 && (
          <>
            <Q label="Are you bringing your own boat?">
              <div className="chips">
                {([['yes', 'Yes'], ['no', 'No'], ['rent', 'Need to rent or borrow']] as const).map(([v, l]) => <button key={v} className={'chip' + (t.boat === v ? ' on' : '')} onClick={() => { set({ boat: v }); setBoat({ bringing: v === 'yes' ? 'yes' : 'no' }); }}>{l}</button>)}
              </div>
            </Q>
            {t.boat === 'yes' && (
              <div className="indent">
                <Q label="Which boat?">
                  {fleet.length ? (
                    <div className="chips">{fleet.map((b) => <button key={b.id} className={'chip' + (boat.fleetBoatId === b.id ? ' on' : '')} onClick={() => setBoat({ bringing: 'yes', fleetBoatId: b.id, boatType: tripKind(b) as BoatAnswers['boatType'], model: boatTitle(person?.name || '', b) })}>{boatTitle(person?.name || '', b)} <span className="muted">({kindOf(b).toLowerCase()})</span></button>)}</div>
                  ) : <p className="muted small">No boats in your fleet yet.</p>}
                  <button className="linkish small" onClick={() => go('profile')}>+ Add a boat to My fleet</button>
                </Q>
              </div>
            )}
            {t.boat === 'no' && (
              <div className="indent">
                <Q label="Are you in a boat already going?">
                  <select value={boat.withPerson || ''} onChange={(e) => setBoat({ bringing: 'no', hasSpace: e.target.value ? 'yes' : 'no', withPerson: e.target.value })}>
                    <option value="">Not yet</option>
                    {otherBoats.map((b) => <option key={b.ownerId} value={b.ownerId}>{boatName(nameOf, b)}</option>)}
                  </select>
                  {!otherBoats.length && <p className="muted small">No boats planned yet. Check back once others have answered.</p>}
                </Q>
              </div>
            )}
            {t.boat === 'rent' && (
              <div className="indent">
                <Q label="Paddlers willing to lend a boat">
                  {lenders.length || myPartners.length ? (
                    <ul className="info small">
                      {lenders.map((l) => <li key={l.id}><strong>{nameOf(l.id)}</strong>: {l.boats.join(', ')} <button className="small" onClick={() => set({ borrowFrom: l.id })}>{t.borrowFrom === l.id ? '✓ Asked' : 'Ask to borrow'}</button></li>)}
                      {myPartners.map((p) => <li key={p.name}><strong>{p.name}</strong> (paddling partner): {(p.fleet || []).filter((b) => p.lendBoats!.includes(b.id)).map((b) => boatTitle(p.name, b)).join(', ')}</li>)}
                    </ul>
                  ) : <p className="muted small">Nobody has offered a boat yet. The canoe rental question is on Trip decisions, and outfitters are on River Details.</p>}
                </Q>
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <Q label="Will you be going back to where you started?">
              <YesNo value={post.backToStart} onChange={(backToStart) => setPost({ backToStart, ...(backToStart === 'yes' ? { notGoingHome: false } : { notGoingHome: true }) })} />
              {post.backToStart === 'yes' && start?.text && <p className="muted small">Heading back to {start.text}.</p>}
            </Q>
            {post.backToStart === 'no' && (
              <Q label="Where are you headed?"><PlaceField value={post.destination} onChange={(destination) => setPost({ destination })} placeholder="Cottage, friend's place, airport…" /></Q>
            )}
            {t.drive === 'yes' && post.backToStart === 'no' && (
              <Q label="Can you facilitate rides and return gear you brought?">
                <div className="chips">{FACILITATE.map((f) => <button key={f.id} className={'chip' + (post.facilitate === f.id ? ' on' : '')} onClick={() => setPost({ facilitate: f.id })}>{f.label}</button>)}</div>
                <p className="muted small">{post.facilitate === 'no' ? 'No gear or passengers go home in your vehicle.' : post.facilitate === 'drops' ? 'You can drop off riders who live on your way.' : ''}</p>
                {(post.facilitate === 'gear' || post.facilitate === 'both') && <Field value={post.returnGear} placeholder="Which gear: boats, trailer, barrels…" onSave={(returnGear) => setPost({ returnGear })} />}
              </Q>
            )}
            {t.drive !== 'yes' && (
              <Q label="Getting home: what do you need?">
                <div className="chips">
                  {([['ride', 'A ride home'], ['dropoff', 'A drop-off'], ['own', 'I will facilitate my own way home']] as const).map(([v, l]) => <button key={v} className={'chip' + (post.homeNeed === v ? ' on' : '')} onClick={() => setPost({ homeNeed: v, ...(v === 'own' ? { correct: 'no' as const, rideHomeWith: 'own' } : {}) })}>{l}</button>)}
                </div>
              </Q>
            )}
          </>
        )}

        <div className="row spread wrap">
          <span className="muted small">{plan.cars.length} driver(s) so far</span>
          <span className="row">
            {step > 0 && <button onClick={() => setStep(step - 1)}>Back</button>}
            {step < steps.length - 1 ? <button className="primary" onClick={() => setStep(step + 1)}>Next</button> : <button className="primary" onClick={finish}>Done</button>}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Trailers a driver can bring: their own, shared ones they own a share of, and ones the crew lends. */
export function useTrailerOptions(pid: string) {
  const { store, people, nameOf } = useItin();
  const ps = useTrip(profileStore());
  const profOf = (id: string) => { const x = profileIdFor(store.get<{ profileId?: string; name?: string }>('person', id)); return x ? ps.get<Profile>('profile', x) : undefined; };
  const crewProfiles = people.map((p) => ({ pid: p.id, prof: profOf(p.id) }));
  const prof = profOf(pid);
  const first = (store.get<{ name?: string }>('person', pid)?.name || '').split(' ')[0];
  const trailers: (TrailerPlan & { label: string })[] = [
    ...(prof?.trailers || []).map((x) => ({ ownerId: pid, trailerId: x.id, name: trailerLabel(x, prof?.name), boats: x.boats, label: `${trailerLabel(x, prof?.name)} (mine)` })),
    ...SHARED_TRAILERS.filter((s) => s.owners.includes(first)).map((s) => ({ ownerId: pid, trailerId: s.id, name: s.name, boats: s.boats, label: `${s.name} (${s.note})` })),
    ...crewProfiles.filter((c) => c.pid !== pid).flatMap((c) => (c.prof?.trailers || []).filter((x) => x.lend).map((x) => ({ ownerId: c.pid, trailerId: x.id, name: trailerLabel(x, c.prof?.name), boats: x.boats, label: `${trailerLabel(x, c.prof?.name)}: borrow from ${nameOf(c.pid)}` }))),
  ];
  return { trailers, crewProfiles };
}

/** Opens the Welcome questions once for a paddler who hasn't answered them. */
export function WelcomePrompt({ big }: { big?: boolean }) {
  const { me, store, people, meta, nameOf } = useItin();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('srtp:welcomeLater') === '1');
  if (!me || !people.some((p) => p.id === me)) return null;
  const done = !!store.get<Travel>('travel', me)?.welcomed;
  if (done && !open) return null;
  return (
    <>
      {!done && big && (
        <section className="card welcomehero">
          <h2>👋 Welcome to {meta.name}, {nameOf(me).split(' ')[0]}!</h2>
          <p>Before anything else, answer four quick questions so the planner can fit you in: how you're getting there, children and dogs, your boat, and getting home. It takes about three minutes, and your profile fills in what it can.</p>
          <ol className="welcomesteps"><li>Travel</li><li>Children and dogs</li><li>Boat</li><li>Return trip</li></ol>
          <button className="primary big" onClick={() => setOpen(true)}>Start the Welcome questions</button>
        </section>
      )}
      {!done && !big && !dismissed && (
        <div className="banner">
          👋 <strong>Welcome to the trip!</strong> Answer a few questions about getting there, your boat and getting home.{' '}
          <button className="primary small" onClick={() => setOpen(true)}>Start</button>{' '}
          <button className="ghost small" onClick={() => { sessionStorage.setItem('srtp:welcomeLater', '1'); setDismissed(true); }}>Later</button>
        </div>
      )}
      {open && <Welcome onClose={() => setOpen(false)} />}
    </>
  );
}
