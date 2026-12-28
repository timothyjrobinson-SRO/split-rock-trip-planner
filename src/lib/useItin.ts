import { useMemo } from 'react';
import { buildPlan, type RideOffer, type Setup, type StopPick, type Travel } from './itinerary';
import { useTripCtx, type Meta } from './trip';
import { useBoats } from '../pages/Boats';

/** Shared access to the Planner's answers and everyone's travel answers (Itinerary, Route planner, Welcome). */
export function useItin() {
  const ctx = useTripCtx();
  const { store, me, people, river } = ctx;
  const { plan: boatPlan } = useBoats();
  const setup = store.get<Setup>('itin', 'setup') || {};
  const setSetup = (p: Partial<Setup>) => {
    const cur = store.get<Setup>('itin', 'setup') || {};
    const by = { ...(cur.answeredBy || {}) };
    if (me) Object.keys(p).forEach((k) => (by[k] = me));
    store.put('itin', 'setup', { ...cur, ...p, answeredBy: by });
  };
  const travel: Record<string, Travel> = Object.fromEntries(people.map((p) => [p.id, store.get<Travel>('travel', p.id) || {}]));
  const setTravel = (id: string, p: Partial<Travel>) => store.put('travel', id, { ...(store.get<Travel>('travel', id) || {}), ...p });
  const stops = store.list<StopPick>('stop');
  const boatsGoing = boatPlan.boats.length;
  const declined = new Set(store.list<RideOffer>('rideOffer').filter((o) => o.declined).map((o) => `${o.rider}:${o.driver}`));
  const plan = useMemo(() => buildPlan({ setup, travel, people, stops, river, boatsGoing, declined }), [store.version, people.length, boatsGoing]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = (k: string) => (setup.answeredBy?.[k] ? ctx.nameOf(setup.answeredBy[k]) : undefined);
  const plannerId = (ctx.meta as Meta & { plannerId?: string }).plannerId;
  return { ...ctx, setup, setSetup, travel, setTravel, stops, plan, by, plannerId, boatPlan };
}
