import type { ReactNode } from 'react';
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
 * The stand-in picture for a boat with no photo (v0.154), drawn from above with nobody in it: the
 * Canyon shape for a tandem canoe; for a solo canoe the same shape a bit shorter and only slightly
 * narrower, with one centre seat; for a kayak a long slim pointed hull with an oval cockpit.
 * `width` is the drawing's width in pixels for a tandem; the others keep the same scale.
 */
export function BoatGlyph({ kind, width = 150 }: { kind?: string; width?: number }) {
  if (kind === 'Kayak') {
    return (
      <svg viewBox="0 0 112 22" width={width * 0.92} height={width * 0.92 * 0.2} className="canyon-ic on boat-glyph" aria-hidden="true">
        <path className="ci-hull" d="M2 11 C20 6.6 38 5 56 5 C74 5 92 6.6 110 11 C92 15.4 74 17 56 17 C38 17 20 15.4 2 11 Z" />
        <ellipse className="ci-gun" cx="56" cy="11" rx="11" ry="3.6" />
        <line className="ci-th" x1="14" y1="11" x2="42" y2="11" /><line className="ci-th" x1="70" y1="11" x2="98" y2="11" />
      </svg>
    );
  }
  if (kind === 'Solo canoe') {
    return (
      <svg viewBox="0 0 112 22" width={width * 0.78} height={width * 0.78 * 0.2} className="canyon-ic on boat-glyph" aria-hidden="true">
        <g transform="translate(56 11) scale(1 0.9) translate(-56 -11)">
          <path className="ci-hull" d="M2 11 C14 3.2 34 1.6 56 1.6 C78 1.6 98 3.2 110 11 C98 18.8 78 20.4 56 20.4 C34 20.4 14 18.8 2 11 Z" />
          <path className="ci-gun" d="M9 11 C20 5.4 37 4.2 56 4.2 C75 4.2 92 5.4 103 11 C92 16.6 75 17.8 56 17.8 C37 17.8 20 16.6 9 11 Z" />
          <rect className="ci-seat" x="52" y="7" width="8" height="8" rx="1.5" />
        </g>
      </svg>
    );
  }
  return <CanyonIcon size={width} />;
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
      <CanyonIcon filled={!!cur} size={42} />
      <span className="vl-pick-name">{cur ? boatTitle(cur) : '+ Add a canoe'}</span><span className="pp-caret" aria-hidden="true">▾</span>
      <select aria-label={`${on === 'roof' ? 'Roof rack' : 'Trailer'} spot ${slot + 1}`} value={cur?.key || ''}
        onChange={(e) => { if (cur) setCarry(cur.key, null); if (e.target.value) setCarry(e.target.value, { driverId, on, slot }); }}>
        <option value="">Empty</option>
        {boats.map((b) => <option key={b.key} value={b.key}>{boatTitle(b)}{label(b.key) && cur?.key !== b.key ? ` (now: ${label(b.key)})` : ''}</option>)}
      </select>
    </label>
  );
}

/** The vehicle's icon (v0.136), from the same monochrome icon set as the tents. */
function VehicleIcon({ body, size = 40 }: { body: Body; size?: number }) {
  return <span className="tenticon vl-icon" style={{ fontSize: Math.round(size * 0.8) }} aria-hidden="true">{body === 'truck' ? '🛻' : body === 'van' ? '🚐' : '🚗'}</span>;
}

/**
 * In Transportation: each vehicle, its people, and the canoes it carries. Since v0.160 this is the
 * one list of drivers too (the old separate driver cards are gone); `cardExtra` adds each driver's
 * Travel plan button, and `bare` leaves out the heading when Transportation supplies its own.
 */
export function VehiclesView({ bare, cardExtra }: { bare?: boolean; cardExtra?: (driverId: string) => ReactNode } = {}) {
  const { plan, travel, people, nameOf } = useItin();
  const { unloaded, boatTitle, boats, at } = useCarry();
  const photo = (id: string) => (people.find((p) => p.id === id) as { photo?: string } | undefined)?.photo;
  if (!plan.cars.length) return null;
  return (
    <div className="vl">
      {!bare && <h3>Vehicles and trailers</h3>}
      {!bare && <p className="muted small">Who rides in each vehicle, and which canoe goes on which roof rack or trailer. Boats can also be loaded from each boat's card on the Boats page.</p>}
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
              <div className="tentcard-head vl-headrow">
                <VehicleIcon body={body} />
                <div className="grow">
                  <h4 className="vl-title">{nameOf(c.driverId).split(' ')[0]}'s {t.vehicle?.makeModel || 'vehicle'}</h4>
                  <p className="vl-counts small">
                    <span>{riders.length} of {seats} seats filled</span>
                    {slots > 0 && <span>{roofOn + trailerOn} of {slots} canoe slots filled</span>}
                  </p>
                </div>
              </div>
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
              {cardExtra?.(c.driverId)}
            </div>
          );
        })}
      </div>
      {/* v0.163: what's still open in one small box: boats with no spot, and paddlers with no ride. */}
      {(() => {
        const notLoaded = boats.length ? unloaded : [];
        const noRide = plan.unassigned;
        if (!notLoaded.length && !noRide.length) return boats.length ? <p className="ok-text small">✓ Every boat has a spot on a roof rack or trailer.</p> : null;
        return (
          <div className="vl-pending" role="status">
            <h4>Pending issues</h4>
            <ul>
              {notLoaded.length > 0 && <li><strong>Not loaded yet:</strong> {notLoaded.map((b) => boatTitle(b)).join(', ')}.</li>}
              {noRide.length > 0 && <li><strong>Still need a ride:</strong> {noRide.map((u) => `${nameOf(u.id)} (${u.reason})`).join('; ')}</li>}
            </ul>
          </div>
        );
      })()}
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
