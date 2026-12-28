import { useItin } from '../lib/useItin';
import { useTripCtx } from '../lib/trip';
import { Avatar } from './Avatar';
import { boatName } from '../pages/Boats';

/**
 * Vehicles and trailers (v0.133), drawn from above like the tents: who rides in each vehicle, and
 * which canoe goes on which roof rack or trailer. The canoe loading is one record per boat
 * ("boatCarry"), set here or from the Boats page, so both always agree.
 */

export type Carry = { driverId: string; on: 'roof' | 'trailer'; slot: number };
type Body = 'car' | 'truck' | 'van';
/** Trailer drawings are 260 units tall, shown 220 px tall. */
const K = 220 / 260;
const TRUCK = /\b(f-?150|f-?250|f-?350|silverado|sierra|tacoma|tundra|ram\b|ranger|frontier|ridgeline|colorado|canyon|gladiator|maverick|titan|santa cruz|truck|pickup)\b/i;
const VAN = /\b(van|sienna|odyssey|caravan|pacifica|transit|sprinter|promaster|carnival|savana|express)\b/i;
export const bodyOf = (makeModel?: string): Body => (TRUCK.test(makeModel || '') ? 'truck' : VAN.test(makeModel || '') ? 'van' : 'car');

/** Every roof rack and trailer on the trip, which boats they carry, and a way to change it. */
export function useCarry() {
  const { store, nameOf } = useTripCtx();
  const { plan, travel, boatPlan } = useItin();
  const carriers = plan.cars.flatMap((c) => {
    const t = travel[c.driverId] || {};
    const first = nameOf(c.driverId).split(' ')[0];
    const out: { driverId: string; on: 'roof' | 'trailer'; slots: number; label: string }[] = [];
    if (c.roofBoats > 0) out.push({ driverId: c.driverId, on: 'roof', slots: c.roofBoats, label: `${first}'s ${t.vehicle?.makeModel || 'vehicle'}, roof` });
    if (c.trailerBoats > 0) out.push({ driverId: c.driverId, on: 'trailer', slots: c.trailerBoats, label: `${t.trailerPlan?.name || first + "'s trailer"}` });
    return out;
  });
  const boats = boatPlan.boats;
  const carryOf = (key: string) => store.get<Carry>('boatCarry', key);
  const at = (driverId: string, on: 'roof' | 'trailer', slot: number) => boats.find((b) => { const c = carryOf(b.key); return c && c.driverId === driverId && c.on === on && c.slot === slot; });
  /** Puts a boat in a slot (or the first free slot), moving out any boat already there. */
  const setCarry = (key: string, target: { driverId: string; on: 'roof' | 'trailer'; slot?: number } | null) => {
    if (!target) { store.remove('boatCarry', key); return; }
    const car = carriers.find((x) => x.driverId === target.driverId && x.on === target.on);
    if (!car) return;
    let slot = target.slot;
    if (slot == null) { slot = Array.from({ length: car.slots }, (_, i) => i).find((i) => !at(target.driverId, target.on, i) || at(target.driverId, target.on, i)?.key === key) ?? 0; }
    const there = at(target.driverId, target.on, slot);
    if (there && there.key !== key) store.remove('boatCarry', there.key);
    store.put('boatCarry', key, { driverId: target.driverId, on: target.on, slot });
  };
  const label = (key: string) => {
    const c = carryOf(key);
    if (!c) return '';
    return carriers.find((x) => x.driverId === c.driverId && x.on === c.on)?.label || '';
  };
  const unloaded = boats.filter((b) => { const c = carryOf(b.key); return !c || !carriers.some((x) => x.driverId === c.driverId && x.on === c.on && c.slot < x.slots); });
  return { carriers, boats, carryOf, at, setCarry, label, unloaded, boatTitle: (b: (typeof boats)[number]) => boatName(nameOf, b) };
}

/** Where each seat sits on the drawing (120 × 260): the front row has 2, rows behind have 3. */
function seatSpots(body: Body, n: number): [number, number][] {
  const rows = body === 'truck' ? [84, 116] : body === 'van' ? [80, 122, 164, 206] : [106, 150, 192];
  const out: [number, number][] = [];
  rows.forEach((y, r) => { const xs = r === 0 ? [42, 78] : [33, 60, 87]; xs.forEach((x) => out.push([x, y])); });
  return out.slice(0, Math.min(n, out.length));
}

/**
 * A small canoe seen from above, shaped after an Esquif Canyon (16′5″ × 35″: full in the middle,
 * fine at the ends), filled pink when a boat is in that spot. Lies flat unless `upright`.
 */
export function CanyonIcon({ filled = true, upright, size = 44 }: { filled?: boolean; upright?: boolean; size?: number }) {
  const art = (
    <>
      <path className="ci-hull" d="M2 11 C14 3.2 34 1.6 56 1.6 C78 1.6 98 3.2 110 11 C98 18.8 78 20.4 56 20.4 C34 20.4 14 18.8 2 11 Z" />
      <path className="ci-gun" d="M9 11 C20 5.4 37 4.2 56 4.2 C75 4.2 92 5.4 103 11 C92 16.6 75 17.8 56 17.8 C37 17.8 20 16.6 9 11 Z" />
      <line className="ci-th" x1="56" y1="4.4" x2="56" y2="17.6" />
      <rect className="ci-seat" x="28" y="7" width="7" height="8" rx="1.5" /><rect className="ci-seat" x="77" y="7" width="7" height="8" rx="1.5" />
    </>
  );
  return upright
    ? <svg viewBox="0 0 22 112" width={size * 0.2} height={size} className={'canyon-ic' + (filled ? ' on' : '')} aria-hidden="true"><g transform="rotate(90 11 11) translate(0 0)">{art}</g></svg>
    : <svg viewBox="0 0 112 22" width={size} height={size * 0.2} className={'canyon-ic' + (filled ? ' on' : '')} aria-hidden="true">{art}</svg>;
}

/** The outline of a car, van or pickup seen from above, front at the top. */
function VehicleTop({ body }: { body: Body }) {
  if (body === 'truck') return (
    <svg viewBox="0 0 120 260" className="vl-body" aria-hidden="true">
      <rect x="10" y="6" width="100" height="248" rx="14" />
      <path d="M22 44 Q60 30 98 44 L94 64 Q60 56 26 64 Z" className="glass" />
      <line x1="14" y1="138" x2="106" y2="138" />
      <rect x="22" y="146" width="76" height="98" rx="6" className="bed" />
      <rect x="2" y="66" width="8" height="16" rx="3" /><rect x="110" y="66" width="8" height="16" rx="3" />
    </svg>
  );
  return (
    <svg viewBox="0 0 120 260" className="vl-body" aria-hidden="true">
      <rect x="10" y="6" width="100" height="248" rx={body === 'van' ? 12 : 22} />
      <path d={body === 'van' ? 'M20 30 Q60 18 100 30 L96 52 Q60 44 24 52 Z' : 'M22 58 Q60 42 98 58 L94 82 Q60 74 26 82 Z'} className="glass" />
      <path d={body === 'van' ? 'M26 236 Q60 244 94 236 L96 246 Q60 252 24 246 Z' : 'M26 214 Q60 222 94 214 L96 228 Q60 236 24 228 Z'} className="glass" />
      <rect x="2" y="84" width="8" height="16" rx="3" /><rect x="110" y="84" width="8" height="16" rx="3" />
    </svg>
  );
}

function TrailerTop({ slots }: { slots: number }) {
  return (
    <svg viewBox={`0 0 ${Math.max(120, 30 + slots * 34)} 260`} className="vl-body vl-trailer" aria-hidden="true">
      <path d={`M${(30 + slots * 34) / 2} 6 L${(30 + slots * 34) / 2} 40`} />
      <path d={`M${(30 + slots * 34) / 2 - 18} 40 L${(30 + slots * 34) / 2} 22 L${(30 + slots * 34) / 2 + 18} 40`} />
      <rect x="10" y="40" width={10 + slots * 34} height="210" rx="6" className="frame" />
      <rect x="2" y="130" width="8" height="34" rx="3" /><rect x={20 + slots * 34} y="130" width="8" height="34" rx="3" />
    </svg>
  );
}

/**
 * One roof-rack or trailer spot (v0.134): reads as text, like the people pickers. The canoe icon
 * and the boat's name (or "+ Add a canoe"), with the native list opening on tap.
 */
function SlotPick({ driverId, on, slot }: { driverId: string; on: 'roof' | 'trailer'; slot: number }) {
  const { boats, at, setCarry, boatTitle, label } = useCarry();
  const cur = at(driverId, on, slot);
  return (
    <label className={'personpick vl-pick' + (cur ? ' set' : '')}>
      <CanyonIcon filled={!!cur} size={34} />
      <span className="vl-pick-name">{cur ? boatTitle(cur) : '+ Add a canoe'}</span><span className="pp-caret" aria-hidden="true">▾</span>
      <select aria-label={`${on === 'roof' ? 'Roof rack' : 'Trailer'} spot ${slot + 1}`} value={cur?.key || ''}
        onChange={(e) => { if (cur) setCarry(cur.key, null); if (e.target.value) setCarry(e.target.value, { driverId, on, slot }); }}>
        <option value="">Empty</option>
        {boats.map((b) => <option key={b.key} value={b.key}>{boatTitle(b)}{label(b.key) && cur?.key !== b.key ? ` (now: ${label(b.key)})` : ''}</option>)}
      </select>
    </label>
  );
}

/** At the bottom of Transportation: each vehicle and trailer, with its people and its canoes. */
export function VehiclesView() {
  const { plan, travel, people, nameOf } = useItin();
  const { unloaded, boatTitle, boats } = useCarry();
  const photo = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  if (!plan.cars.length) return null;
  return (
    <div className="vl">
      <h3>Vehicles and trailers</h3>
      <p className="muted small">Who rides where, and which canoe goes on which roof rack or trailer. Boats can also be loaded from each boat's card on the Boats page.</p>
      <div className="vl-grid">
        {plan.cars.map((c) => {
          const t = travel[c.driverId] || {};
          const body = bodyOf(t.vehicle?.makeModel);
          const seats = Math.max(1 + c.passengers.length, 1 + (t.vehicle?.passengers ?? t.seats ?? 0));
          const riders = [c.driverId, ...c.passengers.map((p) => p.id)];
          const tp = t.trailerPlan;
          return (
            <div key={c.driverId} className="vl-set">
              <div className="card vl-card">
                <div className="vl-head"><strong>{nameOf(c.driverId).split(' ')[0]}'s {t.vehicle?.makeModel || 'vehicle'}</strong><span className="muted small">{riders.length} of {seats} seats · {c.roofBoats} on the roof</span></div>
                <div className={'vl-draw vl-' + body}>
                  <VehicleTop body={body} />
                  {seatSpots(body, seats).map(([x, y], i) => {
                    const who = riders[i];
                    return (
                      <span key={i} className={'vl-seat' + (i === 0 ? ' driver' : '') + (who ? '' : ' vl-free')} style={{ left: x - 13, top: y - 13 }} title={who ? `${nameOf(who)}${i === 0 ? ' (driving)' : ''}` : 'Free seat'}>
                        {who ? <Avatar name={nameOf(who)} photo={photo(who)} size={24} /> : null}
                      </span>
                    );
                  })}
                </div>
                <ul className="vl-names small">{riders.map((id, i) => <li key={id}>{nameOf(id)}{i === 0 ? <span className="muted"> · driving</span> : ''}</li>)}</ul>
                {c.roofBoats > 0 && (
                  <div className="vl-rack">
                    <span className="vl-rack-title small">Roof rack</span>
                    {Array.from({ length: c.roofBoats }, (_, i) => (
                      <div key={i} className="vl-slotrow"><SlotPick driverId={c.driverId} on="roof" slot={i} /></div>
                    ))}
                  </div>
                )}
              </div>
              {c.trailerBoats > 0 && (
                <div className="card vl-card vl-tcard">
                  <div className="vl-head"><strong>{tp?.name || 'Trailer'}</strong><span className="muted small">Towed by {nameOf(c.driverId).split(' ')[0]} · {c.trailerBoats} boats</span></div>
                  <div className="vl-draw trailer">
                    <TrailerTop slots={c.trailerBoats} />
                    {/* Canoes sit inside the trailer frame: frame x 15…15+34n, y 40…250 at a 220/260 scale. */}
                    <div className="vl-tslots" style={{ gridTemplateColumns: `repeat(${c.trailerBoats}, 1fr)`, left: 15 * K, width: 34 * c.trailerBoats * K, top: 40 * K + 14, height: 210 * K - 28 }}>
                      {Array.from({ length: c.trailerBoats }, (_, i) => <RoofCanoe key={i} driverId={c.driverId} on="trailer" slot={i} big />)}
                    </div>
                  </div>
                  <div className="vl-rack">
                    {Array.from({ length: c.trailerBoats }, (_, i) => <div key={i} className="vl-slotrow"><span className="vl-num">{i + 1}</span><SlotPick driverId={c.driverId} on="trailer" slot={i} /></div>)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {boats.length > 0 && (unloaded.length
        ? <p className="warn small">Not loaded yet: {unloaded.map((b) => boatTitle(b)).join(', ')}.</p>
        : <p className="ok-text small">✓ Every boat has a spot on a roof rack or trailer.</p>)}
    </div>
  );
}

function RoofCanoe({ driverId, on, slot }: { driverId: string; on: 'roof' | 'trailer'; slot: number; big?: boolean }) {
  const { at, boatTitle } = useCarry();
  const b = at(driverId, on, slot);
  return <span className="vl-rc" title={b ? boatTitle(b) : 'Empty spot'}><CanyonIcon filled={!!b} upright size={Math.round(210 * K - 28)} /></span>;
}

/** On a boat's card (Boats page): which roof rack or trailer carries it. Same data as above. */
export function CarriedOn({ boatKey }: { boatKey: string }) {
  const { carriers, carryOf, setCarry } = useCarry();
  if (!carriers.length) return null;
  const c = carryOf(boatKey);
  const value = c ? `${c.driverId}|${c.on}` : '';
  return (
    <label className="carried-on small">
      <span>Carried on</span>
      <select value={value} onChange={(e) => { const [driverId, on] = e.target.value.split('|'); setCarry(boatKey, e.target.value ? { driverId, on: on as 'roof' | 'trailer' } : null); }}>
        <option value="">Not loaded yet</option>
        {carriers.map((x) => <option key={x.driverId + x.on} value={`${x.driverId}|${x.on}`}>{x.label}</option>)}
      </select>
    </label>
  );
}
