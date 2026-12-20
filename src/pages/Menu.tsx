import { useMemo, useState } from 'react';
import { COOKING_MANUAL_URL, RECIPES, type Ingredient, type Recipe } from '../data/recipes';
import { Editable, PersonSelect, dayLabel } from '../components/ui';
import { Dialog } from '../components/m3';
import { getStore, useTrip } from '../lib/store';
import { useTripCtx, type Meta } from '../lib/trip';
import { DEFAULT_PANTRY } from '../data/template';
import { tripCalendar } from '../lib/calendar';
import { Comments } from '../components/Comments';

/** Menu categories (v0.16 survey). Meals are stored under these slot names; Supper shows as Dinner. */
export const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Supper', 'Dessert'];
const ALL_CATS = ['Breakfast', 'Lunch', 'Supper', 'Dessert', 'Snacks', 'Libations'];
const DEFAULT_CATS = ['Breakfast', 'Lunch', 'Supper', 'Snacks', 'Libations'];
export const slotLabel = (s: string) => (s === 'Supper' ? 'Dinner' : s);
export type MenuSurveyAnswers = { travel?: 'yes' | 'no' | ''; cats?: string[]; resp?: 'one' | 'shared' | ''; person?: string; done?: boolean };
export function useMenuSurvey(): MenuSurveyAnswers {
  const { store } = useTripCtx();
  const s = store.get<MenuSurveyAnswers>('itin', 'menuSurvey');
  // Trips that already had a menu before the survey keep it.
  return s || (store.list('meal').some((m: any) => m.recipeId) ? { done: true, cats: DEFAULT_CATS, resp: 'shared' } : {});
}

/** "To help you build your menu template, please answer the following questions." */
function MenuSurvey({ crewCount }: { crewCount: number }) {
  const { store, people, meta, nameOf } = useTripCtx();
  const cur = useMenuSurvey();
  const [edit, setEdit] = useState(!cur.done);
  const [a, setA] = useState<MenuSurveyAnswers>({ travel: '', cats: DEFAULT_CATS, resp: '', ...cur });
  const build = () => {
    const slots = MEAL_SLOTS.filter((c) => a.cats?.includes(c));
    store.patch<Meta>('meta', 'trip', { slots: [...slots, ...(a.cats?.includes('Snacks') ? ['Snack'] : [])].filter((x) => x !== 'Snack') });
    if (a.resp === 'one' && a.person) for (const m of store.list<Meal>('meal')) store.patch('meal', m.id, { cooks: [a.person], planner: a.person });
    store.put('itin', 'menuSurvey', { ...a, done: true });
    setEdit(false);
  };
  if (!edit) return (
    <p className="small muted">Menu template: {a.cats?.map(slotLabel).join(', ')}{a.travel === 'yes' ? ', with travel days' : ''}; {a.resp === 'one' ? `${nameOf(a.person)} is doing the food` : 'shared, a cook for each meal'}. <button className="linkish small" onClick={() => setEdit(true)}>Change</button></p>
  );
  const toggle = (c: string) => setA({ ...a, cats: a.cats?.includes(c) ? a.cats.filter((x) => x !== c) : [...(a.cats || []), c] });
  return (
    <section className="card menusurvey">
      <h2>Build your menu</h2>
      <p>To help you build your menu template, please answer the following questions.</p>
      <div className="q"><div className="qlabel">1. Do you want to include the travel days in your menu planning?</div>
        <div className="yn"><button className={a.travel === 'yes' ? 'on yes' : ''} onClick={() => setA({ ...a, travel: 'yes' })}>Yes</button><button className={a.travel === 'no' ? 'on no' : ''} onClick={() => setA({ ...a, travel: 'no' })}>No</button></div>
        {a.travel === 'yes' && !((meta.travelBefore || 0) + (meta.travelAfter || 0)) && <p className="muted small">This trip has no travel days yet (set them in Plan a Trip or the Route Planner).</p>}
      </div>
      <div className="q"><div className="qlabel">2. Please check all of the categories you wish to plan for:</div>
        <div className="row wrap">{ALL_CATS.map((c) => <label key={c} className="check"><input type="checkbox" checked={!!a.cats?.includes(c)} onChange={() => toggle(c)} /> {slotLabel(c)}</label>)}</div>
      </div>
      <div className="q"><div className="qlabel">3. Will food be a shared responsibility or assigned to one person?</div>
        <div className="chips">
          <button className={'chip' + (a.resp === 'shared' ? ' on' : '')} onClick={() => setA({ ...a, resp: 'shared' })}>Shared</button>
          <button className={'chip' + (a.resp === 'one' ? ' on' : '')} onClick={() => setA({ ...a, resp: 'one' })}>One person</button>
        </div>
        {a.resp === 'one' && <PersonSelect value={a.person} people={people} placeholder="Who?" onChange={(person) => setA({ ...a, person })} />}
        {a.resp === 'one' && <p className="muted small">All the menu tasks go on their list.</p>}
        {a.resp === 'shared' && <p className="muted small">Each meal gets two pull-downs: who's responsible for planning it (plan, prep and buy) and who's cooking it.</p>}
      </div>
      <button className="primary" disabled={!a.travel || !a.cats?.length || !a.resp || (a.resp === 'one' && !a.person)} onClick={build}>Build my menu template</button>
      <span className="muted small"> Cooking for {crewCount}.</span>
    </section>
  );
}

/** skip: 'road' = eating on the road that day (start and end days); 'none' = meal not needed. */
type Meal = { day: number; slot: string; recipeId?: string | null; title?: string; cooks: string[]; notes?: string; skip?: 'road' | 'none'; /** who plans, preps and buys it (v0.17, note 113) */ planner?: string };
/** Snacks for one day, and the trip-wide General Pantry and Libations lists. */
type Snack = { day: number; name: string; by?: string };
type PantryItem = { list: string; name: string; qty?: string; by?: string; order?: number };
type ShopState = { assignee?: string; purchased?: boolean; packed?: boolean };
type Extra = { name: string; qty: string; type: 'grocery' | 'staple'; assignee?: string; purchased?: boolean; packed?: boolean };

/** Recipes shared by everyone (built-in starter set + recipes people add). */
export function useRecipes(): Recipe[] {
  const lib = useTrip(getStore('library'));
  const custom = lib.list<Recipe>('recipe');
  return [...RECIPES, ...custom.map((r) => ({ ...r, custom: true }))];
}

const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)));
const keyOf = (i: Ingredient) => `${i.name.toLowerCase().trim()}|${i.unit.toLowerCase().trim()}`;

export function buildShopping(meals: Meal[], recipes: Recipe[], servings: number, perDay?: (day: number) => number) {
  const map = new Map<string, { key: string; name: string; unit: string; qty: number; type: Ingredient['type']; uses: string[]; notes: Set<string> }>();
  const gear = new Map<string, string[]>();
  for (const m of meals) {
    if (m.skip) continue;
    const r = recipes.find((x) => x.id === m.recipeId);
    if (!r) continue;
    const scale = (perDay ? perDay(m.day) : servings) / r.serves;
    for (const i of r.ingredients) {
      const k = keyOf(i);
      const cur = map.get(k) || { key: k, name: i.name, unit: i.unit, qty: 0, type: i.type, uses: [], notes: new Set<string>() };
      cur.qty += i.qty * scale;
      cur.uses.push(r.name);
      if (i.note) cur.notes.add(i.note);
      map.set(k, cur);
    }
    for (const g of r.gear) gear.set(g, [...(gear.get(g) || []), r.name]);
  }
  return { items: [...map.values()].sort((a, b) => a.name.localeCompare(b.name)), gear };
}

export default function Menu() {
  const { store, meta, people, nameOf } = useTripCtx();
  const recipes = useRecipes();
  const meals = store.list<Meal>('meal');
  // Cooking for the crew plus any children, plus extra guests; follows the crew as people are added or removed.
  const kidsCount = store.list('child').length;
  const crewCount = people.length + kidsCount;
  const extra = (meta as any).servingsExtra ?? ((meta as any).servings ? (meta as any).servings - crewCount : 0);
  const servings = Math.max(1, crewCount + extra);
  const atCamp = useAtCamp();
  const perDay = (day: number) => Math.max(1, servings - atCamp.away(day).length);
  const varies = Array.from({ length: meta.days }, (_, d) => perDay(d)).some((n) => n !== servings);
  const [view, setView] = useState<'plan' | 'shop' | 'recipes'>('plan');
  const survey = useMenuSurvey();
  const cats = survey.cats || DEFAULT_CATS;
  const mealCats = MEAL_SLOTS.filter((c) => cats.includes(c));
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const travelRows = cal.map((c, k) => ({ c, k })).filter((x) => x.c.kind !== 'river').map(({ c, k }) => ({ day: k < tb ? k - tb : meta.days + (k - tb - meta.days), label: `${c.date || ''} ${c.label}`.trim(), travelDay: true }));
  const rows = [
    ...(survey.travel === 'yes' ? travelRows.filter((r) => r.day < 0) : []),
    ...Array.from({ length: meta.days }, (_, day) => ({ day, label: dayLabel(meta.startDate, day), travelDay: false })),
    ...(survey.travel === 'yes' ? travelRows.filter((r) => r.day >= meta.days) : []),
  ];
  const dogs = store.list<{ name: string; owner?: string }>('dog');
  const [open, setOpen] = useState<string | null>(null);
  const shop = useMemo(() => buildShopping(meals, recipes, servings, perDay), [meals, recipes, servings, atCamp.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMeal = (day: number, slot: string, p: Partial<Meal>) => {
    const id = `${day}-${slot}`;
    const cur = store.get<Meal>('meal', id) || { day, slot, cooks: [] };
    store.put('meal', id, { ...cur, ...p });
  };
  const setMeta = (p: any) => store.patch<Meta>('meta', 'trip', p);

  return (
    <div className="stack">
      <div className="segmented">
        {(['plan', 'shop', 'recipes'] as const).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {{ plan: 'Menu plan', shop: 'Shopping & packing', recipes: 'Recipe database' }[v]}
          </button>
        ))}
      </div>

      {view === 'plan' && (
        <>
          <MenuSurvey crewCount={crewCount} />
          {survey.done && (
            <>
              <details className="card cookingfor">
                <summary className="small">Cooking for <strong>{servings}</strong> people · {meta.days} day{meta.days === 1 ? '' : 's'} on the water{survey.travel === 'yes' ? ` + ${travelRows.length} travel day${travelRows.length === 1 ? '' : 's'}` : ''} <span className="muted">(change)</span></summary>
                <div className="row wrap small">
                  <label>Cooking for <input className="tiny" type="number" min={1} value={servings} onChange={(e) => setMeta({ servingsExtra: Math.max(1, +e.target.value || 1) - crewCount, servings: undefined })} /> people</label>
                  <span className="muted">{people.length} on the crew{kidsCount ? ` + ${kidsCount} child${kidsCount === 1 ? '' : 'ren'}` : ''}{extra ? ` ${extra > 0 ? '+' : '−'} ${Math.abs(extra)} extra` : ''}. Quantities scale to the group size.</span>
                </div>
                {varies && <p className="small">Not everyone is at camp every day, so each day cooks for the people there.</p>}
              </details>

              <section className="card menutable">
                <h3>Menu</h3>
                <div className="tblwrap">
                  <table className="tbl menutable">
                    <thead><tr><th>Day</th>{mealCats.map((c) => <th key={c}>{slotLabel(c)}</th>)}{cats.includes('Snacks') && <th>Snacks</th>}</tr></thead>
                    <tbody>
                      {rows.map(({ day, label, travelDay }) => (
                        <tr key={day} className={travelDay ? 'travelrow' : ''}>
                          <td><strong>{label}</strong>{varies && !travelDay && <div className="tag">for {perDay(day)}</div>}{!travelDay && atCamp.notes(day).length > 0 && <div className="muted small">{atCamp.notes(day).join(' ')}</div>}</td>
                          {mealCats.map((slot) => {
                            const m = store.get<Meal>('meal', `${day}-${slot}`);
                            const r = recipes.find((x) => x.id === m?.recipeId);
                            const road = m?.skip === 'road';
                            if (m?.skip === 'none') return <td key={slot} data-label={slotLabel(slot)} className="muted small"><button className="linkish small" onClick={() => setMeal(day, slot, { skip: undefined })}>+ {slotLabel(slot)}</button></td>;
                            if (road) return <td key={slot} data-label={slotLabel(slot)} className="road small">🚗 On the road <button className="linkish small" onClick={() => setMeal(day, slot, { skip: undefined, recipeId: null })}>change</button></td>;
                            return (
                              <td key={slot} data-label={slotLabel(slot)}>
                                <select value={m?.recipeId || ''} aria-label={`${label} ${slotLabel(slot)}`} onChange={(e) => (e.target.value === '__road' ? setMeal(day, slot, { skip: 'road', recipeId: null }) : setMeal(day, slot, { recipeId: e.target.value || null }))}>
                                  <option value="">{m?.title ? m.title : '— recipe —'}</option>
                                  {(travelDay || day === 0 || day === meta.days - 1) && <option value="__road">🚗 On the road (no meal to plan)</option>}
                                  <optgroup label={`${slotLabel(slot)} recipes`}>{recipes.filter((x) => x.meal.includes(slot as any)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
                                  <optgroup label="Other recipes">{recipes.filter((x) => !x.meal.includes(slot as any)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
                                </select>
                                {survey.resp === 'one' ? <div className="muted small">{survey.person ? `${nameOf(survey.person)} plans and cooks` : 'person not picked'}</div> : (
                                  <MealRoles title={`${label} ${slotLabel(slot).toLowerCase()}`} planner={m?.planner} cook={m?.cooks?.[0]} people={people} nameOf={nameOf}
                                    onPlanner={(v) => setMeal(day, slot, { planner: v || undefined })} onCook={(v) => setMeal(day, slot, { cooks: v ? [v] : [] })}
                                    onRecipe={r ? () => { setOpen(r.id); setView('recipes'); } : undefined} onSkip={() => setMeal(day, slot, { skip: 'none' })} />
                                )}
                              </td>
                            );
                          })}
                          {cats.includes('Snacks') && <td data-label="Snacks"><Snacks day={day} /></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Comments thread="menu" label="Menu plan" />
              </section>
              {dogs.map((d) => <PantryList key={d.id} list={`dog-${d.id}`} title={`🐕 ${d.name || 'Dog'} Food`} hint={`Assigned to ${nameOf(d.owner) || 'the owner'}. Food, treats and bowls for each day of the trip.`} owner={d.owner} />)}
              <PantryList list="pantry" title="🧂 General Pantry" hint="Kitchen basics shared across every meal: one list for the whole trip." />
              {cats.includes('Libations') && <PantryList list="libations" title="🍻 Libations" hint="" />}
            </>
          )}
        </>
      )}

      {view === 'shop' && <Shopping shop={shop} servings={servings} />}

      {view === 'recipes' && <RecipeDb open={open} setOpen={setOpen} servings={servings} />}
      <span hidden>{people.length}</span>
    </div>
  );

}

function Shopping({ shop, servings }: { shop: ReturnType<typeof buildShopping>; servings: number }) {
    const { store, meta, people, nameOf } = useTripCtx();
    const extras = store.list<Extra>('shopExtra');
    const [x, setX] = useState({ name: '', qty: '', type: 'grocery' as Extra['type'] });
    const st = (k: string) => store.get<ShopState>('shop', k) || {};
    const setSt = (k: string, p: ShopState) => store.put('shop', k, { ...st(k), ...p });
    const total = shop.items.length + extras.length;
    const bought = shop.items.filter((i) => st(i.key).purchased).length + extras.filter((e) => e.purchased).length;
    const packed = shop.items.filter((i) => st(i.key).packed).length + extras.filter((e) => e.packed).length;
    const gearList = store.list<{ name: string; category: string }>('gear');
    const copyList = () => {
      const lines = shop.items.filter((i) => !st(i.key).purchased).map((i) => `☐ ${fmtQty(i.qty)} ${i.unit} ${i.name}${st(i.key).assignee ? ` (${nameOf(st(i.key).assignee)})` : ''}`);
      extras.filter((e) => !e.purchased).forEach((e) => lines.push(`☐ ${e.qty} ${e.name}`));
      navigator.clipboard?.writeText(`${meta.name}: shopping list\n` + lines.join('\n'));
      alert('Unbought items copied to the clipboard.');
    };
    const groups: [string, Ingredient['type']][] = [['Groceries to buy', 'grocery'], ['Staples (check the kitchen kit)', 'staple']];
    return (
      <>
        <section className="card">
          <div className="row spread">
            <h2>Shopping list</h2>
            <button className="small" onClick={copyList}>Copy unbought</button>
          </div>
          <p className="muted">Built from the menu for {servings} people. {bought}/{total} bought {'·'} {packed}/{total} packed.</p>
          {groups.map(([label, type]) => (
            <div key={type}>
              <h3>{label}</h3>
              <table className="tbl shop">
                <thead><tr><th>Item</th><th>Qty</th><th>Buyer</th><th title="Purchased">Bought</th><th title="Packed">Packed</th></tr></thead>
                <tbody>
                  {shop.items.filter((i) => i.type === type).map((i) => {
                    const s = st(i.key);
                    return (
                      <tr key={i.key} className={s.packed ? 'done' : ''}>
                        <td>{i.name}<div className="muted small">{[...new Set(i.uses)].join(', ')}{i.notes.size ? ` · ${[...i.notes].join('; ')}` : ''}</div></td>
                        <td>{fmtQty(i.qty)} {i.unit}</td>
                        <td><PersonSelect value={s.assignee} people={people} placeholder="—" onChange={(v) => setSt(i.key, { assignee: v })} /></td>
                        <td><input type="checkbox" checked={!!s.purchased} onChange={(e) => setSt(i.key, { purchased: e.target.checked })} /></td>
                        <td><input type="checkbox" checked={!!s.packed} onChange={(e) => setSt(i.key, { packed: e.target.checked })} /></td>
                      </tr>
                    );
                  })}
                  {extras.filter((e) => e.type === type).map((e) => (
                    <tr key={e.id} className={e.packed ? 'done' : ''}>
                      <td>{e.name} <button className="ghost small" onClick={() => store.remove('shopExtra', e.id)}>{'✕'}</button><div className="muted small">added by hand</div></td>
                      <td>{e.qty}</td>
                      <td><PersonSelect value={e.assignee} people={people} placeholder="—" onChange={(v) => store.patch('shopExtra', e.id, { assignee: v })} /></td>
                      <td><input type="checkbox" checked={!!e.purchased} onChange={(ev) => store.patch('shopExtra', e.id, { purchased: ev.target.checked })} /></td>
                      <td><input type="checkbox" checked={!!e.packed} onChange={(ev) => store.patch('shopExtra', e.id, { packed: ev.target.checked })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <PantryShopping />
          <h3>Add something else</h3>
          <div className="row wrap">
            <input placeholder="Item (coffee, snacks, booze…)" value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
            <input className="short" placeholder="Qty" value={x.qty} onChange={(e) => setX({ ...x, qty: e.target.value })} />
            <select value={x.type} onChange={(e) => setX({ ...x, type: e.target.value as any })}><option value="grocery">Grocery</option><option value="staple">Staple</option></select>
            <button disabled={!x.name.trim()} onClick={() => { store.add('shopExtra', { ...x, name: x.name.trim() }); setX({ name: '', qty: '', type: 'grocery' }); }}>Add</button>
          </div>
          <Comments thread="shopping" label="Shopping list" />
        </section>
        <section className="card">
          <h2>Kitchen gear the menu needs</h2>
          <p className="muted small">These go onto the Gear page's Kitchen Gear list automatically, with pots and pans scaled to {servings} people.</p>
          <ul className="info">
            {[...shop.gear.entries()].map(([g, uses]) => {
              const have = gearList.some((x) => x.name.toLowerCase().includes(g.toLowerCase().split(' ')[0]));
              return (
                <li key={g}>
                  <strong>{g}</strong> <span className="muted">for {[...new Set(uses)].join(', ')}</span>{' '}
                  {have ? <span className="tag">on the gear list</span> : <span className="tag">adding to Kitchen Gear</span>}
                </li>
              );
            })}
          </ul>
        </section>
      </>
    );
  }

export function RecipeView({ r, servings }: { r: Recipe; servings: number }) {
  const scale = servings / r.serves;
  return (
    <div className="recipe">
      {r.prepAtHome && <p><strong>Prep at home:</strong> {r.prepAtHome}</p>}
      <div className="grid2">
        <div>
          <h4>Ingredients (for {servings})</h4>
          <ul>
            {r.ingredients.map((i) => (
              <li key={i.name}>{fmtQty(i.qty * scale)} {i.unit} {i.name}{i.type === 'staple' && <span className="tag">staple</span>}{i.note && <span className="muted"> {'·'} {i.note}</span>}</li>
            ))}
          </ul>
          <h4>Gear</h4>
          <ul>{r.gear.map((g) => <li key={g}>{g}</li>)}</ul>
        </div>
        <div>
          <h4>Instructions</h4>
          <ol>{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {r.tips && <p><strong>Tips:</strong> {r.tips}</p>}
        </div>
      </div>
      <p className="muted small">
        <a href={r.manualUrl || COOKING_MANUAL_URL} target="_blank" rel="noreferrer">Split Rock cooking manual</a> {r.manualUrl ? '' : '(coming soon)'}
      </p>
    </div>
  );
}

function RecipeDb({ open, setOpen, servings }: { open: string | null; setOpen: (id: string | null) => void; servings: number }) {
  const recipes = useRecipes();
  const lib = getStore('library');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const shown = recipes.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="card">
      <div className="row spread">
        <h2>Recipe database</h2>
        <button className="small" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add recipe'}</button>
      </div>
      <p className="muted">Starter recipes, plus any your group adds. These will link to the Split Rock cooking manual.</p>
      {adding && <RecipeForm onSave={(r) => { lib.put('recipe', r.id, r); setAdding(false); setOpen(r.id); }} />}
      <input placeholder="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} />
      {shown.map((r) => (
        <details key={r.id} open={open === r.id} className="cook" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && setOpen(r.id)}>
          <summary><strong>{r.name}</strong> <span className="muted">{r.meal.join(', ')} {'·'} serves {r.serves}{r.custom ? ' · added by your group' : ''}</span></summary>
          <RecipeView r={r} servings={servings} />
          {r.custom && <button className="danger small" onClick={() => confirm('Delete this recipe?') && lib.remove('recipe', r.id)}>Delete recipe</button>}
        </details>
      ))}
    </section>
  );
}

function RecipeForm({ onSave }: { onSave: (r: Recipe) => void }) {
  const [name, setName] = useState('');
  const [meal, setMeal] = useState<Recipe['meal'][number]>('Supper');
  const [serves, setServes] = useState(6);
  const [ing, setIng] = useState('');
  const [gear, setGear] = useState('');
  const [steps, setSteps] = useState('');
  const [prep, setPrep] = useState('');
  const parse = (): Ingredient[] =>
    ing.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const staple = /\(staple\)|\*$/i.test(l);
      const clean = l.replace(/\(staple\)|\*$/gi, '').trim();
      const m = clean.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*([a-zA-Z]+\.?)?\s+(.*)$/);
      const units = ['g', 'kg', 'ml', 'l', 'cup', 'cups', 'tbsp', 'tsp', 'can', 'cans', 'pack', 'packs', 'bag', 'bags', 'box', 'bottle', 'bunch', 'head', 'lb', 'oz'];
      if (m) {
        const qty = m[1].includes('/') ? +m[1].split('/')[0] / +m[1].split('/')[1] : parseFloat(m[1].replace(',', '.'));
        const unitOk = m[2] && units.includes(m[2].toLowerCase());
        return { qty, unit: unitOk ? m[2] : '', name: unitOk ? m[3] : `${m[2] ? m[2] + ' ' : ''}${m[3]}`, type: staple ? 'staple' : 'grocery' };
      }
      return { qty: 1, unit: '', name: clean, type: staple ? 'staple' : 'grocery' };
    });
  return (
    <div className="form boxed">
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="row">
        <label>Meal<select value={meal} onChange={(e) => setMeal(e.target.value as any)}>{['Breakfast', 'Lunch', 'Supper', 'Dessert', 'Snack'].map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Serves<input type="number" value={serves} onChange={(e) => setServes(+e.target.value)} /></label>
      </div>
      <label>Ingredients, one per line ("2 cups rice", add "(staple)" for kitchen staples)<textarea rows={5} value={ing} onChange={(e) => setIng(e.target.value)} /></label>
      <label>Prep at home<textarea rows={2} value={prep} onChange={(e) => setPrep(e.target.value)} /></label>
      <label>Gear, one per line<textarea rows={3} value={gear} onChange={(e) => setGear(e.target.value)} /></label>
      <label>Instructions, one step per line<textarea rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} /></label>
      <button className="primary" disabled={!name.trim()} onClick={() => onSave({ id: 'r-' + Date.now().toString(36), name: name.trim(), meal: [meal], serves, prepAtHome: prep || undefined, ingredients: parse(), gear: gear.split('\n').map((s) => s.trim()).filter(Boolean), steps: steps.split('\n').map((s) => s.trim()).filter(Boolean) })}>Save recipe</button>
    </div>
  );
}

/** Snacks for one day: a quick list with who's bringing each. */
function Snacks({ day }: { day: number }) {
  const { store, people } = useTripCtx();
  const items = store.list<Snack>('snack').filter((x) => x.day === day);
  const [name, setName] = useState('');
  const add = () => { if (!name.trim()) return; store.add('snack', { day, name: name.trim() }); setName(''); };
  return (
    <div className="snacks">
      <div className="slot">🥨 Snacks</div>
      <ul className="snacklist">
        {items.map((x) => (
          <li key={x.id}>
            <span>{x.name}</span>
            <PersonSelect value={x.by} people={people} placeholder="Who's bringing?" onChange={(by) => store.patch('snack', x.id, { by })} />
            <button className="ghost small" title="Remove" onClick={() => store.remove('snack', x.id)}>✕</button>
          </li>
        ))}
      </ul>
      <div className="row">
        <input placeholder="Add a snack (trail mix, jerky, bars…)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="small" disabled={!name.trim()} onClick={add}>Add</button>
      </div>
      {items.length === 0 && <p className="muted small">No snacks yet for this day.</p>}
    </div>
  );
}

/** General Pantry or Libations: stable, trip-wide lists at the top of the menu plan. */
function PantryList({ list, title, hint, owner }: { list: PantryItem['list']; title: string; hint: string; owner?: string }) {
  const { store, people } = useTripCtx();
  const items = store.list<PantryItem>('pantry').filter((x) => x.list === list).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const [x, setX] = useState({ name: '', qty: '' });
  const add = () => { if (!x.name.trim()) return; store.add('pantry', { list, name: x.name.trim(), qty: x.qty.trim(), order: items.length }); setX({ name: '', qty: '' }); };
  return (
    <section className={'card pantry ' + list}>
      <h3>{title}</h3>
      {hint && <p className="muted small">{hint}</p>}
      {items.length > 0 && (
        <table className="tbl">
          <thead><tr><th>Item</th><th>Amount</th><th>Who's bringing</th><th></th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td><Editable value={i.name} onSave={(name) => store.patch('pantry', i.id, { name })} /></td>
                <td><Editable value={i.qty || ''} placeholder="—" onSave={(qty) => store.patch('pantry', i.id, { qty })} /></td>
                <td><PersonSelect value={i.by || owner} people={people} placeholder="—" onChange={(by) => store.patch('pantry', i.id, { by })} /></td>
                <td><button className="ghost small" title="Remove" onClick={() => store.remove('pantry', i.id)}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {list === 'pantry' && items.length === 0 && <button className="small" onClick={() => DEFAULT_PANTRY.forEach((name, i) => store.add('pantry', { list, name, qty: '', order: i }))}>Add the usual pantry items</button>}
      <div className="row wrap">
        <input placeholder={list === 'pantry' ? 'Add to the pantry (maple syrup, garlic…)' : 'Add a drink (beer, wine in a bag, rye…)'} value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <input className="short" placeholder="Amount" value={x.qty} onChange={(e) => setX({ ...x, qty: e.target.value })} />
        <button className="small" disabled={!x.name.trim()} onClick={add}>Add</button>
      </div>
    </section>
  );
}

/** Snacks, pantry and libations on the shopping list. */
function PantryShopping() {
  const { store, meta, nameOf } = useTripCtx();
  const pantry = store.list<PantryItem>('pantry');
  const snacks = store.list<Snack>('snack');
  const groups: [string, { id: string; name: string; qty?: string; by?: string; note?: string }[]][] = [
    ['General Pantry', pantry.filter((p) => p.list === 'pantry')],
    ['Libations', pantry.filter((p) => p.list === 'libations')],
    ['Snacks', snacks.sort((a, b) => a.day - b.day).map((s) => ({ ...s, note: dayLabel(meta.startDate, s.day) }))],
  ];
  return (
    <>
      {groups.filter(([, items]) => items.length).map(([label, items]) => (
        <div key={label}>
          <h3>{label}</h3>
          <ul className="info">
            {items.map((i) => (
              <li key={i.id}>{i.qty ? `${i.qty} ` : ''}{i.name} <span className="muted small">{[i.note, i.by ? nameOf(i.by) : 'nobody yet'].filter(Boolean).join(' · ')}</span></li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * Who is away from camp each day (arriving late or leaving early, from Plan Your Trip or the Crew tab),
 * so the menu cooks for the people actually there.
 */
/** Cookware that comes in batches: one more of it for each extra batch the group size needs. */
const BATCH_GEAR = /pan|pot|kettle|oven|griddle|grill|skillet|wok|dutch/i;

/**
 * Kitchen gear the menu's recipes need, scaled to the people eating (v0.16, note 85).
 * A recipe card cooks for `serves`; when more people eat, pots and pans go up by one for each extra batch.
 */
export function useMenuGear() {
  const { store, people, meta } = useTripCtx();
  const recipes = useRecipes();
  const meals = store.list<Meal>('meal');
  const crewCount = people.length + store.list('child').length;
  const servings = Math.max(1, crewCount + ((meta as any).servingsExtra ?? ((meta as any).servings ? (meta as any).servings - crewCount : 0)));
  return useMemo(() => {
    const out = new Map<string, { qty: number; uses: string[] }>();
    for (const m of meals) {
      if (m.skip) continue;
      const r = recipes.find((x) => x.id === m.recipeId);
      if (!r) continue;
      const batches = Math.max(1, Math.ceil(servings / r.serves));
      for (const g of r.gear) {
        const cur = out.get(g) || { qty: 0, uses: [] };
        cur.qty = Math.max(cur.qty, BATCH_GEAR.test(g) ? batches : 1);
        if (!cur.uses.includes(r.name)) cur.uses.push(r.name);
        out.set(g, cur);
      }
    }
    return { gear: out, servings };
  }, [meals, recipes, servings]);
}

export function useAtCamp() {
  const { people, meta } = useTripCtx();
  const crew = people as { id: string; name: string; arriveDay?: number; leaveDay?: number }[];
  const away = (day: number) => crew.filter((p) => (p.arriveDay != null && day < p.arriveDay) || (p.leaveDay != null && day > p.leaveDay));
  const notes = (day: number) => [
    ...crew.filter((p) => p.arriveDay === day && day > 0).map((p) => `${p.name} arrives today.`),
    ...crew.filter((p) => p.leaveDay === day && day < meta.days - 1).map((p) => `${p.name} leaves after today.`),
  ];
  const key = crew.map((p) => `${p.arriveDay ?? ''}-${p.leaveDay ?? ''}`).join(',');
  return { away, notes, key };
}

/**
 * Who plans and who cooks a meal: one quiet line under the recipe ("Cook: Cale · Planner: not set")
 * that opens a dialog with the choices, the recipe, and "not needed".
 */
function MealRoles({ title, planner, cook, people, nameOf, onPlanner, onCook, onRecipe, onSkip }: {
  title: string; planner?: string; cook?: string; people: { id: string; name: string }[]; nameOf: (id: string) => string;
  onPlanner: (v: string) => void; onCook: (v: string) => void; onRecipe?: () => void; onSkip: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="mealroles" onClick={() => setOpen(true)}>
        <span>Cook: <strong>{cook ? nameOf(cook) : 'not set'}</strong></span>
        <span>Planner: <strong>{planner ? nameOf(planner) : 'not set'}</strong></span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} supporting="The planner plans, preps and buys the food. The cook makes it on the trip.">
        <label className="field"><span className="field-label">Cook</span><PersonSelect value={cook} people={people} placeholder="Choose" onChange={onCook} /></label>
        <label className="field"><span className="field-label">Planner</span><PersonSelect value={planner} people={people} placeholder="Choose" onChange={onPlanner} /></label>
        <div className="row">
          {onRecipe && <button type="button" className="outlined" onClick={() => { setOpen(false); onRecipe(); }}>Open the recipe</button>}
          <button type="button" className="text-btn danger" onClick={() => { setOpen(false); onSkip(); }}>This meal isn't needed</button>
        </div>
      </Dialog>
    </>
  );
}
