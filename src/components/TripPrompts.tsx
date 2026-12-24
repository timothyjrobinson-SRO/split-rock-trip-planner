import { useState } from 'react';
import type { Setup, Travel, RiverDay } from '../lib/itinerary';
import { useTripCtx } from '../lib/trip';
import { go } from '../lib/useHash';

export type Step = { done: boolean; text: string; detail?: string; tab: string; button: string };

/**
 * "Finish your trip plan": the prompts that walk the crew through filling in a new trip.
 * Each step ticks itself off as the answers come in; everything it points to stays editable.
 */
/** The steps to finish a trip plan, each ticked off as answers come in (also listed on Trip decisions). */
export function useTripSteps(): Step[] {
  const { store, meta, people } = useTripCtx();
  const setup = store.get<Setup>('itin', 'setup') || {};
  const crew = people.filter((p: any) => !p.placeholder);
  const travelDone = crew.filter((p) => { const t = store.get<Travel>('travel', p.id) || {}; return t.drive === 'yes' || t.needRide || t.drive === 'no'; }).length;
  const boatsDone = crew.filter((p) => store.get<{ bringing?: string }>('boatAns', p.id)?.bringing).length;
  const days = Array.from({ length: meta.tripType === 'Day Trip' ? 1 : meta.days }, (_, i) => store.get<RiverDay>('riverDay', String(i)) || {});
  const daysDone = days.filter((d) => d.layover || d.open || d.to).length;
  const meals = store.list<{ cooks?: string[] }>('meal');
  const cooked = meals.filter((m) => m.cooks?.length).length;
  const communal = store.list<{ group: string }>('gear').filter((g) => g.group === 'communal');
  const statuses = store.list<{ gearId: string; status: string }>('gearStatus');
  const covered = communal.filter((g: any) => statuses.some((s) => s.gearId === g.id && (s.status === 'have' || s.status === 'lend'))).length;
  const pending = store.list<{ status: string }>('invite').filter((i) => i.status === 'pending').length;
  const open_ = (people as any[]).filter((p) => p.placeholder).length;

  const steps: Step[] = [
    { done: !!meta.startDate, text: 'Set the trip dates', detail: store.get<{ ranges: unknown[] }>('poll', 'dates')?.ranges?.length ? 'Vote on the suggested dates, then the planner confirms one.' : 'First day on the water, and any travel days.', tab: store.get('poll', 'dates') ? 'decisions' : 'overview', button: store.get('poll', 'dates') ? 'Vote' : 'Set dates' },
    { done: !pending && !open_, text: 'Fill the crew', detail: `${pending ? `${pending} invitation${pending === 1 ? '' : 's'} not accepted yet. ` : ''}${open_ ? `${open_} open place${open_ === 1 ? '' : 's'} to name.` : ''}` || undefined, tab: 'roster', button: 'Crew' },
    { done: !!setup.meet && !!setup.accom && (setup.shuttle !== 'yes' || !!setup.selfShuttle), text: 'Planner: answer the Pre-trip questions', detail: 'The shuttle, a place to stay the night before, and a meeting place.', tab: 'pretrip', button: 'Pre-trip' },
    { done: crew.length > 0 && travelDone === crew.length, text: 'Everyone: how are you getting there?', detail: `${travelDone} of ${crew.length} answered (driving, seats, or needs a ride).`, tab: 'pretrip', button: 'Pre-trip' },
    { done: crew.length > 0 && boatsDone === crew.length, text: 'Everyone: boats', detail: `${boatsDone} of ${crew.length} answered whether they're bringing a boat.`, tab: 'boats', button: 'Boats' },
    { done: daysDone === days.length, text: 'Plan each day on the water', detail: `${daysDone} of ${days.length} day${days.length === 1 ? '' : 's'} planned (where you start and camp).`, tab: 'itinerary', button: 'Trip itinerary' },
    { done: meals.length > 0 && cooked === meals.length, text: 'Pick cooks for each meal', detail: `${cooked} of ${meals.length} meals have a cook. Swap any meal you like.`, tab: 'menu', button: 'Menu' },
    { done: communal.length > 0 && covered === communal.length, text: 'Cover the shared gear', detail: `${covered} of ${communal.length} shared items have someone bringing them.`, tab: 'gear', button: 'Gear' },
    { done: !!setup.homeContact && !!setup.overdue, text: 'Planner: safety plan', detail: 'Home contact, and when to call for help if the group is overdue.', tab: 'overview', button: 'Trip info' },
  ];
  return steps;
}

export function TripPrompts() {
  const { tripId } = useTripCtx();
  const [open, setOpen] = useState(true);
  const steps = useTripSteps();
  const left = steps.filter((s) => !s.done).length;
  if (!left) return null;
  return (
    <section className="card prompts">
      <div className="row spread">
        <h3>Finish your trip plan <span className="muted small">({steps.length - left} of {steps.length} done)</span></h3>
        <button className="ghost small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (
        <ol className="promptlist">
          {steps.map((s) => (
            <li key={s.text} className={s.done ? 'done' : ''}>
              <span className="pmark">{s.done ? '✓' : '○'}</span>
              <span className="ptext"><strong>{s.text}</strong>{s.detail && !s.done && <span className="muted small"> {s.detail}</span>}</span>
              {!s.done && <button className="small" onClick={() => go(`trip/${tripId}/${s.tab}`)}>{s.button}</button>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
