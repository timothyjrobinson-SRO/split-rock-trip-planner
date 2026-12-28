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

/**
 * A vehicle seen from the side (v0.135), with a pink canoe on the roof for each loaded roof spot,
 * and its trailer behind it, with a canoe for each loaded trailer spot.
 */
function SideView({ body, roof, roofSlots, trailer, trailerSlots }: { body: Body; roof: number; roofSlots: number; trailer: number; trailerSlots: number }) {
  const W = trailerSlots > 0 ? 330 : 200;
  const canoe = (x: number, y: number, w: number, key: string | number, on: boolean) => (
    <path key={key} className={'sv-canoe' + (on ? ' on' : '')} d={`M${x} ${y} Q${x + w / 2} ${y + 9} ${x + w} ${y} Q${x + w / 2} ${y + 3} ${x} ${y} Z`} />
  );
  const roofY = body === 'van' ? 24 : body === 'truck' ? 30 : 30;
  return (
    <svg viewBox={`0 0 ${W} 100`} className="vl-side" aria-hidden="true">
      {/* the vehicle, facing left */}
      {body === 'truck' ? (
        <path className="sv-body" d="M14 74 L14 58 Q16 50 26 48 L48 46 L62 32 Q66 30 72 30 L104 30 Q110 30 110 36 L110 50 L184 50 Q190 50 190 56 L190 74 Z" />
      ) : body === 'van' ? (
        <path className="sv-body" d="M14 74 L14 56 Q16 46 28 44 L40 26 Q44 22 52 22 L178 22 Q188 22 188 32 L188 74 Z" />
      ) : (
        <path className="sv-body" d="M14 74 L14 58 Q16 50 28 48 L52 46 L70 32 Q76 28 86 28 L142 28 Q152 28 160 36 L174 48 Q186 50 188 58 L188 74 Z" />
      )}
      {body === 'truck'
        ? <path className="sv-glass" d="M52 46 L64 34 Q67 33 72 33 L104 33 L104 46 Z" />
        : body === 'van'
          ? <><path className="sv-glass" d="M30 44 L42 28 Q45 26 50 26 L70 26 L70 44 Z" /><rect className="sv-glass" x="78" y="28" width="40" height="16" rx="2" /><rect className="sv-glass" x="126" y="28" width="52" height="16" rx="2" /></>
          : <><path className="sv-glass" d="M56 46 L72 34 Q76 32 84 32 L110 32 L110 46 Z" /><path className="sv-glass" d="M116 32 L140 32 Q148 32 154 38 L162 46 L116 46 Z" /></>}
      <circle className="sv-wheel" cx="46" cy="76" r="12" /><circle className="sv-hub" cx="46" cy="76" r="4" />
      <circle className="sv-wheel" cx="158" cy="76" r="12" /><circle className="sv-hub" cx="158" cy="76" r="4" />
      {roofSlots > 0 && <line className="sv-rack" x1={body === 'truck' ? 66 : 70} y1={roofY - 3} x2={body === 'truck' ? 108 : 150} y2={roofY - 3} />}
      {Array.from({ length: Math.max(roof, 0) }, (_, i) => canoe(body === 'truck' ? 40 : 50, roofY - 6 - i * 7, 130, 'r' + i, true))}
      {trailerSlots > 0 && (
        <>
          <line className="sv-hitch" x1="190" y1="68" x2="214" y2="68" />
          <rect className="sv-trailer" x="214" y="60" width="104" height="8" rx="2" />
          <line className="sv-trailer-post" x1="232" y1="60" x2="232" y2="40" /><line className="sv-trailer-post" x1="300" y1="60" x2="300" y2="40" />
          <circle className="sv-wheel" cx="266" cy="76" r="9" /><circle className="sv-hub" cx="266" cy="76" r="3" />
          {Array.from({ length: Math.max(trailer, 0) }, (_, i) => canoe(204, 50 - i * 7, 124, 't' + i, true))}
        </>
      )}
      <line className="sv-ground" x1="4" y1="88" x2={W - 4} y2="88" />
    </svg>
  );
}

/** At the bottom of Transportation: each vehicle, its people, and the canoes it carries. */
export function VehiclesView() {
  const { plan, travel, people, nameOf } = useItin();
  const { unloaded, boatTitle, boats, at } = useCarry();
  const photo = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  if (!plan.cars.length) return null;
  return (
    <div className="vl">
      <h3>Vehicles and trailers</h3>
      <p className="muted small">Who rides in each vehicle, and which canoe goes on which roof rack or trailer. Boats can also be loaded from each boat's card on the Boats page.</p>
      <div className="vl-grid">
        {plan.cars.map((c) => {
          const t = travel[c.driverId] || {};
          const body = bodyOf(t.vehicle?.makeModel);
          const seats = Math.max(1 + c.passengers.length, 1 + (t.vehicle?.passengers ?? t.seats ?? 0));
          const riders = [c.driverId, ...c.passengers.map((p) => p.id)];
          const tp = t.trailerPlan;
          const count = (on: 'roof' | 'trailer', n: number) => Array.from({ length: n }, (_, i) => at(c.driverId, on, i)).filter(Boolean).length;
          const roofOn = count('roof', c.roofBoats), trailerOn = count('trailer', c.trailerBoats);
          const slots = c.roofBoats + c.trailerBoats;
          return (
            <div key={c.driverId} className="card vl-card">
              <h4 className="vl-title">{nameOf(c.driverId).split(' ')[0]}'s {t.vehicle?.makeModel || 'vehicle'}</h4>
              <SideView body={body} roof={roofOn} roofSlots={c.roofBoats} trailer={trailerOn} trailerSlots={c.trailerBoats} />
              <p className="vl-counts small">
                <span>{riders.length} of {seats} seats filled</span>
                <span>{roofOn + trailerOn} of {slots} canoe slots filled</span>
              </p>
              <ul className="vl-people">
                {riders.map((id, i) => (
                  <li key={id}>
                    <Avatar name={nameOf(id)} photo={photo(id)} size={30} />
                    <span className="vl-pname">{nameOf(id)}</span>
                    {i === 0 && <span className="tag vl-driver">Driver</span>}
                  </li>
                ))}
              </ul>
              {slots > 0 && (
                <div className="vl-boats">
                  <h5>Boats</h5>
                  {c.roofBoats > 0 && (
                    <div className="vl-rack">
                      <span className="vl-rack-title small">Roof rack</span>
                      {Array.from({ length: c.roofBoats }, (_, i) => <div key={i} className="vl-slotrow"><SlotPick driverId={c.driverId} on="roof" slot={i} /></div>)}
                    </div>
                  )}
                  {c.trailerBoats > 0 && (
                    <div className="vl-rack">
                      <span className="vl-rack-title small">{tp?.name || 'Trailer'}</span>
                      {Array.from({ length: c.trailerBoats }, (_, i) => <div key={i} className="vl-slotrow"><SlotPick driverId={c.driverId} on="trailer" slot={i} /></div>)}
                    </div>
                  )}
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
