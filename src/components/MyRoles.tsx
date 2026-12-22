import type { ReactNode } from 'react';
import { useTripCtx } from '../lib/trip';
import { useItin } from '../lib/useItin';
import { go } from '../lib/useHash';
import { tripTasks, assignees, complete } from '../lib/tasks';
import { slotLabel, useMenuSurvey, useRecipes } from '../pages/Menu';
import type { Tent } from '../pages/Tents';
import type { Receipt } from '../pages/Costs';
import { dayLabel } from './ui';
import { useIsLeader } from '../pages/Dashboard';

/**
 * My roles (v0.24): everything on this trip that's down to the person using the app,
 * in one place. Each tile opens the page where it's set.
 */

type Meal = { id: string; day: number; slot: string; title?: string; recipeId?: string | null; cooks?: string[]; planner?: string; skip?: string };
const SEAT_NAMES: Record<string, string> = { bow: 'bow', stern: 'stern', solo: 'solo', middle: 'middle' };

function Tile({ icon, title, to, children, empty }: { icon: string; title: string; to: string; children: ReactNode; empty?: boolean }) {
  const { tripId } = useTripCtx();
  return (
    <button className={'role-tile' + (empty ? ' empty' : '')} onClick={() => go(`trip/${tripId}/${to}`)}>
      <span className="rt-ic" aria-hidden="true">{icon}</span>
      <span className="rt-body">
        <span className="rt-title">{title}</span>
        <span className="rt-val">{children}</span>
      </span>
      <span className="li-chev" aria-hidden="true" />
    </button>
  );
}

export function MyRoles() {
  const { store, me, meta, people, nameOf } = useTripCtx();
  const { setup, plan, boatPlan } = useItin();
  const survey = useMenuSurvey();
  const recipes = useRecipes();
  const leader = useIsLeader();
  if (!me) return null;
  const first = (id?: string) => nameOf(id).split(' ')[0];
  const list = (ids: string[]) => ids.map(first).join(', ');
  const person = people.find((p) => p.id === me);

  // Roles on the trip
  const roles = [
    leader && 'Trip leader',
    person?.role,
    setup.satDevice === me && 'Carries the satellite messenger',
    setup.shuttleDriverIds?.includes(me) && 'Shuttle driver',
    setup.dropOffDriver === me && 'Drives the drivers back from the take-out',
    setup.shuttleOwnDriver === me && 'Drives for the paid shuttle',
  ].filter(Boolean) as string[];

  // Boat
  const boat = boatPlan.boats.find((b) => Object.values(b.seats).includes(me));
  const seat = boat ? (Object.entries(boat.seats).find(([, id]) => id === me)?.[0] || '') : '';
  const partners = boat ? Object.values(boat.seats).filter((id): id is string => !!id && id !== me) : [];

  // Tent
  const tent = store.list<Tent>('tent').find((t) => t.ownerId === me || t.occupants.includes(me));
  const tentMates = tent ? [tent.ownerId, ...tent.occupants].filter((id) => id && id !== me) : [];

  // Ride
  const driving = plan.cars.find((c) => c.driverId === me);
  const riding = plan.cars.find((c) => c.passengers.some((p) => p.id === me));

  // Meals
  const meals = store.list<Meal>('meal').filter((m) => !m.skip && (survey.resp === 'one' ? survey.person === me : m.planner === me || m.cooks?.includes(me)))
    .sort((a, b) => a.day - b.day);
  const mealText = (m: Meal) => `${dayLabel(meta.startDate, m.day)} ${slotLabel(m.slot).toLowerCase()}${m.title || recipes.find((r) => r.id === m.recipeId)?.name ? `: ${m.title || recipes.find((r) => r.id === m.recipeId)?.name}` : ''}`;
  const snacks = store.list<{ by?: string; name: string }>('snack').filter((x) => x.by === me);

  // Shopping and gear
  const buying = store.list<{ assignee?: string; purchased?: boolean }>('shop').filter((x) => x.assignee === me && !x.purchased).length
    + store.list<{ assignee?: string; purchased?: boolean }>('shopExtra').filter((x) => x.assignee === me && !x.purchased).length;
  const gearNames = new Map(store.list<{ name: string; group?: string }>('gear').map((g) => [g.id, g]));
  const myGear = store.list<{ gearId: string; personId: string; status: string }>('gearStatus')
    .filter((s) => s.personId === me && (s.status === 'have' || s.status === 'lend') && gearNames.get(s.gearId)?.group === 'communal')
    .map((s) => gearNames.get(s.gearId)!.name);

  // Tasks
  const tasks = tripTasks(store, people, nameOf).filter((t) => assignees(t, people).includes(me) && !complete(store, t, people));

  // Money
  const receipts = store.list<Receipt>('receipt');
  const share = receipts.reduce((a, r) => a + (r.split?.includes(me) ? (Number(r.amount) || 0) / Math.max(1, r.split.length) : 0), 0);
  const paid = receipts.filter((r) => r.paidBy === me).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
  const balance = paid - share;

  return (
    <section className="card myroles">
      <div className="dc-head">
        <h2>My details</h2>
        <span className="spacer" />
        <span className="small muted">{nameOf(me)}</span>
      </div>
      {roles.length > 0 && <div className="role-chips">{roles.map((r) => <span key={r} className="chip on static">{r}</span>)}</div>}
      <div className="role-grid">
        <Tile icon="🛶" title="My boat" to="boats" empty={!boat}>
          {boat ? <>{partners.length ? `Paddling with ${list(partners)}` : 'Paddling solo'}{seat ? ` · ${SEAT_NAMES[seat] || seat}` : ''}{boat.ownerId !== me ? ` · ${first(boat.ownerId)}'s ${boat.type || 'boat'}` : ` · your ${boat.type || 'boat'}`}</> : 'No seat yet'}
        </Tile>
        <Tile icon="⛺" title="My tent" to="tents" empty={!tent}>
          {tent ? (tentMates.length ? `Sharing with ${list(tentMates)}` : 'On your own') + (tent.ownerId === me ? ' · your tent' : ` · ${first(tent.ownerId)}'s tent`) : 'No tent yet'}
        </Tile>
        <Tile icon="🚗" title="Getting there" to="pretrip" empty={!driving && !riding}>
          {driving ? (driving.passengers.length ? `You're driving ${list(driving.passengers.map((p) => p.id))}` : "You're driving") : riding ? `Riding with ${first(riding.driverId)}${riding.passengers.length > 1 ? ` and ${list(riding.passengers.map((p) => p.id).filter((id) => id !== me))}` : ''}` : 'No ride set yet'}
        </Tile>
        <Tile icon="🍳" title={`My meals (${meals.length})`} to="menu" empty={!meals.length && !snacks.length}>
          {meals.length ? <ul className="rt-list">{meals.slice(0, 4).map((m) => <li key={m.id}>{mealText(m)}</li>)}{meals.length > 4 && <li>and {meals.length - 4} more</li>}</ul> : 'No meals assigned'}
          {snacks.length > 0 && <span className="small muted"> Snacks: {snacks.map((s) => s.name).join(', ')}</span>}
        </Tile>
        <Tile icon="🎒" title={`Group gear I'm bringing (${myGear.length})`} to="gear" empty={!myGear.length}>
          {myGear.length ? myGear.slice(0, 6).join(', ') + (myGear.length > 6 ? ` and ${myGear.length - 6} more` : '') : 'Nothing ticked yet'}
        </Tile>
        <Tile icon="🛒" title="Shopping" to="menu" empty={!buying}>
          {buying ? `${buying} item${buying === 1 ? '' : 's'} to buy` : 'Nothing to buy'}
        </Tile>
        <Tile icon="✅" title={`My tasks (${tasks.length})`} to="pretrip" empty={!tasks.length}>
          {tasks.length ? <ul className="rt-list">{tasks.slice(0, 4).map((t) => <li key={t.id}>{t.text}</li>)}{tasks.length > 4 && <li>and {tasks.length - 4} more</li>}</ul> : 'All done'}
        </Tile>
        <Tile icon="💵" title="Costs" to="costs" empty={!share && !paid}>
          {share || paid ? <>Your share {money(share)} · paid {money(paid)}{Math.abs(balance) >= 1 ? ` · ${balance > 0 ? `you're owed ${money(balance)}` : `you owe ${money(-balance)}`}` : ''}</> : 'No costs yet'}
        </Tile>
      </div>
    </section>
  );
}
