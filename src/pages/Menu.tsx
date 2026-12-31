import { Linkify } from '../components/ui';
import { useIsLeader } from './Dashboard';
import { Avatar } from '../components/Avatar';
import { addDefault, bakedKey, effectiveTexts, isOwner, setDefault, useDefaults } from '../lib/defaults';
import { DefaultsTick, useBakedDelete } from '../components/DefaultScope';
import { ScrollTabs } from '../components/ScrollTabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { COOKING_MANUAL_URL, RECIPES, type Ingredient, type Recipe } from '../data/recipes';
import { EditIcon, Editable, PersonSelect, PersonPick, dayLabel } from '../components/ui';
import { Dialog, TextField } from '../components/m3';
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
const OPT_SLOTS = ['Breakfast', 'Lunch', 'Supper', 'Dessert', 'Snacks'];

/** Opt out of meals (v0.66): your own choice, saved for the whole trip. */
function OptOutDialog({ slots, onClose }: { slots: string[]; onClose: () => void }) {
  const { store, me, people, nameOf } = useTripCtx();
  const [who, setWho] = useState(me || '');
  const cur = (id: string) => store.get<{ slots?: string[] }>('mealOptOut', id)?.slots || [];
  const [sel, setSel] = useState<string[]>(cur(me || ''));
  const all = slots.every((x) => sel.includes(x));
  const toggle = (x: string) => setSel((v) => (v.includes(x) ? v.filter((y) => y !== x) : [...v, x]));
  const save = () => { if (!who) return; if (sel.length) store.put('mealOptOut', who, { slots: sel }); else store.remove('mealOptOut', who); onClose(); };
  return (
    <Dialog open onClose={onClose} title="Opt out of meals" actionLabel="Save" action={save}>
      {!me ? (
        <label className="field"><span className="field-label">Who</span>
          <select value={who} onChange={(e) => { setWho(e.target.value); setSel(cur(e.target.value)); }}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      ) : <p className="muted small">For {nameOf(me)}. Tick the meals you'll look after yourself. Recipes and the shopping list will cook for one fewer person at those meals.</p>}
      <fieldset className="checkset optout-set">
        <label className="check optout-all"><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : [...slots])} /> <strong>All meals</strong></label>
        {slots.map((x) => <label key={x} className="check"><input type="checkbox" checked={sel.includes(x)} onChange={() => toggle(x)} /> {slotLabel(x)}</label>)}
      </fieldset>
    </Dialog>
  );
}
export type MenuSurveyAnswers = { travel?: 'yes' | 'no' | ''; cats?: string[]; resp?: 'one' | 'shared' | ''; person?: string; done?: boolean };
export function useMenuSurvey(): MenuSurveyAnswers {
  const { store } = useTripCtx();
  const s = store.get<MenuSurveyAnswers>('itin', 'menuSurvey');
  // Trips that already had a menu before the survey keep it.
  return s || (store.list('meal').some((m: any) => m.recipeId) ? { done: true, cats: DEFAULT_CATS, resp: 'shared' } : {});
}

/**
 * The meal slots the menu table shows (v0.88): the river days, plus travel days if the menu covers
 * them, in the meal types chosen for this trip. The trip home "Meals planned" ring counts these
 * same slots, so a meal hidden from the menu (e.g. a dessert when desserts are off) isn't counted.
 */
export function useMenuSlots() {
  const { store, meta } = useTripCtx();
  const survey = useMenuSurvey();
  const cats = survey.cats || DEFAULT_CATS;
  const slots = MEAL_SLOTS.filter((c) => cats.includes(c));
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const travel = survey.travel === 'yes' ? cal.map((c, k) => ({ c, k })).filter((x) => x.c.kind !== 'river').map(({ k }) => (k < tb ? k - tb : meta.days + (k - tb - meta.days))) : [];
  const days = [...travel.filter((d) => d < 0), ...Array.from({ length: meta.days || 0 }, (_, d) => d), ...travel.filter((d) => d >= (meta.days || 0))];
  const filled = days.flatMap((day) => slots.map((slot) => store.get<Meal>('meal', `${day}-${slot}`)))
    .filter((m): m is Meal => !!m && !!(m.skip || m.recipeId || m.title?.trim()));
  return { total: days.length * slots.length, planned: filled.length, survey };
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
      <h2><span className="h-ic" aria-hidden="true">🧾</span>Build your menu</h2>
      <p>To help you build your menu template, please answer the following questions.</p>
      <div className="q"><div className="qlabel">1. Do you want to include the travel days in your menu planning?</div>
        <div className="yn"><button className={a.travel === 'yes' ? 'on yes' : ''} onClick={() => setA({ ...a, travel: 'yes' })}>Yes</button><button className={a.travel === 'no' ? 'on no' : ''} onClick={() => setA({ ...a, travel: 'no' })}>No</button></div>
        {a.travel === 'yes' && !((meta.travelBefore || 0) + (meta.travelAfter || 0)) && <p className="muted small">This trip has no travel days yet (set them in Plan a Trip or On the river).</p>}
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
type Meal = { day: number; slot: string; recipeId?: string | null; title?: string; cooks: string[]; notes?: string; skip?: 'road' | 'none'; /** who plans, preps and buys it (v0.17, note 113) */ planner?: string; /** groceries typed in by hand, one per line (v0.24) */ groceries?: string };
/** Snacks for one day, and the trip-wide General Pantry and Libations lists. */
type Snack = { day: number; name: string; by?: string };
type PantryItem = { list: string; name: string; qty?: string; by?: string; order?: number; purchased?: boolean; packed?: boolean };
type ShopState = { assignee?: string; purchased?: boolean; packed?: boolean };
type Extra = { name: string; qty: string; type: 'grocery' | 'staple'; assignee?: string; purchased?: boolean; packed?: boolean };

/** Recipes shared by everyone (built-in starter set + recipes people add). */
export function useRecipes(): Recipe[] {
  const lib = useTrip(getStore('library'));
  const custom = lib.list<Recipe>('recipe');
  // The app owner can take a starter recipe out of the database (v0.104); meals already using it keep the name.
  const hidden = new Set(lib.list<{ id: string }>('recipeHidden').map((h) => h.id));
  // An edited starter recipe (v0.117) is saved under its own id and replaces the built-in one.
  const edited = new Map(custom.filter((r) => RECIPES.some((b) => b.id === r.id)).map((r) => [r.id, r]));
  return [...RECIPES.filter((r) => !hidden.has(r.id)).map((r) => edited.get(r.id) || r), ...custom.filter((r) => !edited.has(r.id)).map((r) => ({ ...r, custom: true }))];
}

const fmtQty = (n: number) => (Number.isInteger(n) ? String(n) : n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)));
const keyOf = (i: Ingredient) => `${i.name.toLowerCase().trim()}|${i.unit.toLowerCase().trim()}`;

export type MealUse = { day: number; slot: string; label: string; qty: number };
export type ShopItem = { key: string; name: string; unit: string; qty: number; type: Ingredient['type']; uses: string[]; notes: Set<string>; meals: MealUse[]; manual?: boolean };

const UNITS = 'kg|g|lb|lbs|oz|l|ml|cup|cups|tbsp|tsp|can|cans|pkg|pkgs|pack|packs|bag|bags|box|boxes|dozen|bunch|bunches|loaf|loaves|jar|jars|bottle|bottles|block|blocks';
/** "2 kg potatoes", "1/2 cup oil", "Bread" → quantity, unit and item. */
export function parseGrocery(line: string): { qty: number; unit: string; name: string } | null {
  const t = line.replace(/^\s*[-*•]\s*/, '').trim();
  if (!t) return null;
  const m = t.match(new RegExp(`^(\\d+(?:[.,]\\d+)?|\\d+\\/\\d+)?\\s*(?:(${UNITS})\\b\\.?)?\\s*(?:of\\s+)?(.+)$`, 'i'));
  if (!m) return { qty: 0, unit: '', name: t };
  let qty = 0;
  if (m[1]) qty = m[1].includes('/') ? Number(m[1].split('/')[0]) / Number(m[1].split('/')[1]) : Number(m[1].replace(',', '.'));
  return { qty: qty || 0, unit: (m[2] || '').toLowerCase(), name: m[3].trim() };
}

/** The meal's name: what people typed, or the recipe's name. */
export const mealName = (m: Partial<Meal> | undefined, recipes: Recipe[]) => m?.title?.trim() || recipes.find((x) => x.id === m?.recipeId)?.name || '';

export function buildShopping(meals: Meal[], recipes: Recipe[], servings: number, perDay?: (day: number, slot?: string) => number, labelOf?: (m: Meal) => string) {
  const map = new Map<string, ShopItem>();
  const gear = new Map<string, string[]>();
  const add = (k: string, base: Omit<ShopItem, 'qty' | 'uses' | 'notes' | 'meals'>, qty: number, m: Meal, use: string, note?: string) => {
    const cur = map.get(k) || { ...base, qty: 0, uses: [], notes: new Set<string>(), meals: [] };
    cur.qty += qty;
    cur.uses.push(use);
    if (note) cur.notes.add(note);
    const label = labelOf ? labelOf(m) : use;
    const prev = cur.meals.find((x) => x.day === m.day && x.slot === m.slot);
    if (prev) prev.qty += qty; else cur.meals.push({ day: m.day, slot: m.slot, label, qty });
    map.set(k, cur);
  };
  for (const m of meals) {
    if (m.skip) continue;
    const r = recipes.find((x) => x.id === m.recipeId);
    const name = mealName(m, recipes);
    if (r) {
      const scale = (perDay ? perDay(m.day, m.slot) : servings) / r.serves;
      for (const i of r.ingredients) add(keyOf(i), { key: keyOf(i), name: i.name, unit: i.unit, type: i.type }, i.qty * scale, m, r.name, i.note);
      for (const g of r.gear) gear.set(g, [...(gear.get(g) || []), r.name]);
    }
    // Groceries typed in by hand for this meal (quantities are for the whole group).
    for (const line of (m.groceries || '').split('\n')) {
      const g = parseGrocery(line);
      if (!g) continue;
      const k = `${g.name.toLowerCase()}|${g.unit}`;
      add(k, { key: k, name: g.name, unit: g.unit, type: 'grocery', manual: true }, g.qty, m, name || slotLabel(m.slot));
    }
  }
  return { items: [...map.values()].sort((a, b) => a.name.localeCompare(b.name)), gear };
}

/** A small ? that shows details on hover, focus or tap (v0.43). */
function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={'infotip' + (open ? ' open' : '')} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="infotip-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} onBlur={() => setOpen(false)}>?</button>
      <span className="infotip-pop" role="tooltip">{children}</span>
    </span>
  );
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
  // Opting out of meals (v0.66): each paddler can skip breakfast, lunch, dinner, dessert or snacks. Recipes scale to who's eating.
  const outs = store.list<{ slots?: string[] }>('mealOptOut');
  const outOf = (pid: string) => outs.find((o) => o.id === pid)?.slots || [];
  const perMeal = (day: number, slot?: string) => {
    const base = perDay(day);
    if (!slot) return base;
    const awayIds = new Set(atCamp.away(day).map((p: { id: string }) => p.id));
    const skip = people.filter((p) => !awayIds.has(p.id) && outOf(p.id).includes(slot)).length;
    return Math.max(1, base - skip);
  };
  const [optOpen, setOptOpen] = useState(false);
  const optKey = outs.map((o) => o.id + ':' + (o.slots || []).join('/')).join(',');
  const [view, setView] = useState<'plan' | 'shop' | 'recipes'>('plan');
  const survey = useMenuSurvey();
  const cats = survey.cats || DEFAULT_CATS;
  const mealCats = MEAL_SLOTS.filter((c) => cats.includes(c));
  const cal = tripCalendar(meta);
  const tb = meta.travelBefore || 0;
  const travelRows = cal.map((c, k) => ({ c, k })).filter((x) => x.c.kind !== 'river').map(({ c, k }) => ({ day: k < tb ? k - tb : meta.days + (k - tb - meta.days), label: `${c.date || ''} ${c.label}`.trim(), name: c.label, date: c.date || '', travelDay: true }));
  const rows = [
    ...(survey.travel === 'yes' ? travelRows.filter((r) => r.day < 0) : []),
    ...Array.from({ length: meta.days }, (_, day) => ({ day, label: dayLabel(meta.startDate, day), travelDay: false })),
    ...(survey.travel === 'yes' ? travelRows.filter((r) => r.day >= meta.days) : []),
  ];
  const dogs = store.list<{ name: string; owner?: string }>('dog');
  const [open, setOpen] = useState<string | null>(null);
  const dayName = (day: number) => rows.find((r) => r.day === day)?.label || dayLabel(meta.startDate, day);
  const labelOf = (m: Meal) => `${dayName(m.day)} ${slotLabel(m.slot).toLowerCase()}${mealName(m, recipes) ? `: ${mealName(m, recipes)}` : ''}`;
  // Only meals that show in the menu grid count (v0.46): leftovers in hidden slots or on days no longer
  // in the trip (e.g. older starter meals) used to fill the shopping list with meals nobody could see.
  const shown = meals.filter((m) => mealCats.includes(m.slot as any) && rows.some((r) => r.day === m.day));
  const shopKey = shown.map((m) => `${m.day}-${m.slot}`).join(',');
  const shop = useMemo(() => buildShopping(shown, recipes, servings, perMeal, labelOf), [shopKey, meals, recipes, servings, atCamp.key, meta.startDate, optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMeal = (day: number, slot: string, p: Partial<Meal>) => {
    const id = `${day}-${slot}`;
    const cur = store.get<Meal>('meal', id) || { day, slot, cooks: [] };
    store.put('meal', id, { ...cur, ...p });
  };
  const setMeta = (p: any) => store.patch<Meta>('meta', 'trip', p);
  /**
   * Move a meal to another day in the same column (v0.125). If that day already has a meal, that meal
   * bounces to the nearest free day in the column (the day the moved meal left counts as free).
   * "On the road" and "no meal" days are left alone.
   */
  const moveMeal = (from: number, to: number, slot: string) => {
    if (from === to) return;
    const get = (d: number) => store.get<Meal>('meal', `${d}-${slot}`);
    const used = (d: number) => { const m = get(d); return !!m && (!!m.skip || !!m.recipeId || !!m.title?.trim() || !!m.groceries?.trim() || !!m.notes?.trim()); };
    const src = get(from); if (!src) return;
    const dst = get(to);
    if (dst?.skip) return;
    const order = rows.map((r) => r.day);
    store.put('meal', `${to}-${slot}`, { ...src, day: to, slot });
    let freed = true;
    if (dst && used(to)) {
      const at = order.indexOf(to);
      const free = (d: number) => d !== to && (d === from || !used(d));
      let land: number | undefined;
      for (let k = 1; k < order.length && land === undefined; k++) {
        for (const i of [at - k, at + k]) if (i >= 0 && i < order.length && free(order[i]) && land === undefined) land = order[i];
      }
      if (land === undefined) land = from;
      store.put('meal', `${land}-${slot}`, { ...dst, day: land, slot });
      if (land === from) freed = false;
    }
    if (freed) store.remove('meal', `${from}-${slot}`);
  };

  return (
    <div className="stack">
      <ScrollTabs className="sectabs" role="tablist" aria-label="Menu sections">
        {(['plan', 'shop', 'recipes'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
            {{ plan: 'Menu plan', shop: 'Shopping', recipes: 'Recipe database' }[v]}
          </button>
        ))}
      </ScrollTabs>

      {view === 'plan' && (
        <>
          <MenuSurvey crewCount={crewCount} />
          {survey.done && (
            <>
              <section className="card menutable">
                <h3><span className="h-ic" aria-hidden="true">🍽</span>Menu</h3>
                <div className="menu-for">
                  <span>Cooking for <strong>{servings}</strong> {servings === 1 ? 'person' : 'people'}{extra > 0 ? ` (${extra} extra)` : ''} · {meta.days} day{meta.days === 1 ? '' : 's'} on the water{survey.travel === 'yes' ? ` + ${travelRows.length} travel day${travelRows.length === 1 ? '' : 's'}` : ''}</span>
                  <button type="button" className="text-btn small" onClick={() => setOptOpen(true)}>Opt out of meals</button>
                </div>
                {outs.some((o) => (o.slots || []).length) && (
                  <p className="menu-outs">Not eating with the group: {outs.filter((o) => (o.slots || []).length && people.some((p) => p.id === o.id)).map((o) => {
                    const sl = o.slots || [];
                    const all = OPT_SLOTS.filter((x) => x !== 'Dessert' || mealCats.includes('Dessert' as any)).every((x) => sl.includes(x));
                    return `${nameOf(o.id).split(' ')[0]} (${all ? 'all meals' : sl.map((x) => slotLabel(x).toLowerCase()).join(', ')})`;
                  }).join(' · ')}</p>
                )}
                {varies && <p className="small muted">Not everyone is at camp every day, so each day cooks for the people there.</p>}
                {optOpen && <OptOutDialog slots={OPT_SLOTS.filter((x) => x !== 'Dessert' || mealCats.includes('Dessert' as any))} onClose={() => setOptOpen(false)} />}
                <div className="tblwrap">
                  <table className="tbl menutable">
                    <thead><tr><th>Day</th>{mealCats.map((c) => <th key={c}>{slotLabel(c)}</th>)}{cats.includes('Snacks') && <th>Snacks</th>}</tr></thead>
                    <tbody>
                      {rows.map(({ day, label, travelDay }) => (
                        <tr key={day} className={travelDay ? 'travelrow' : ''}>
                          <td className="daycell">{(() => {
                            // v0.106: only the day's name is bold; the date sits under it in regular type.
                            const r = rows.find((x) => x.day === day) as { name?: string; date?: string } | undefined;
                            const [nm, dt] = travelDay ? [r?.name || label, r?.date || ''] : label.split(' · ');
                            return <><strong>{nm}</strong>{dt && <div className="day-date">{dt}</div>}</>;
                          })()}{varies && !travelDay && <div className="tag">for {perDay(day)}</div>}{!travelDay && atCamp.notes(day).length > 0 && <div className="muted small">{atCamp.notes(day).join(' ')}</div>}</td>
                          {mealCats.map((slot) => {
                            const m = store.get<Meal>('meal', `${day}-${slot}`);
                            const r = recipes.find((x) => x.id === m?.recipeId);
                            const road = m?.skip === 'road';
                            if (m?.skip === 'none') return <td key={slot} data-label={slotLabel(slot)} className="muted small"><button className="linkish small" onClick={() => setMeal(day, slot, { skip: undefined })}>+ {slotLabel(slot)}</button></td>;
                            if (road) return <td key={slot} data-label={slotLabel(slot)} className="road small"><span className="road-line">🚗 On the road <button type="button" className="icon-btn sm" aria-label={`Change ${label} ${slotLabel(slot).toLowerCase()}`} title="Change" onClick={() => setMeal(day, slot, { skip: undefined, recipeId: null })}><EditIcon /></button></span></td>;
                            return (
                              <td key={slot} data-label={slotLabel(slot)} data-meal-day={day} data-meal-slot={slot}>
                                <MealCell meal={m} move={(to) => moveMeal(day, to, slot)} title={`${label} ${slotLabel(slot).toLowerCase()}`} slot={slot} recipes={recipes} oneCook={survey.resp === 'one' ? survey.person || '' : undefined}
                                  canRoad={travelDay || day === 0 || day === meta.days - 1}
                                  set={(p) => setMeal(day, slot, p)} clear={() => store.remove('meal', `${day}-${slot}`)} openRecipe={(id) => { setOpen(id); setView('recipes'); }} />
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
              {cats.includes('Libations') && <PantryList list="libations" title="🍻 Libations" hint="" />}
              <CookingAgreements />
              <MealsByPerson dayName={dayName} recipes={recipes} />
            </>
          )}
        </>
      )}

      {view === 'shop' && <Shopping shop={shop} servings={servings} dayName={dayName} />}

      {view === 'recipes' && <RecipeDb open={open} setOpen={setOpen} servings={servings} />}
      <span hidden>{people.length}</span>
    </div>
  );

}

function Shopping({ shop, servings, dayName }: { shop: ReturnType<typeof buildShopping>; servings: number; dayName: (day: number) => string }) {
    const { store, meta, people, nameOf } = useTripCtx();
    const extras = store.list<Extra>('shopExtra');
    const [x, setX] = useState({ name: '', qty: '', type: 'grocery' as Extra['type'] });
    const [adding, setAdding] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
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
    const [sort, setSort] = useState<SortMode>(() => (localStorage.getItem('srtp:shopSort') as SortMode) || 'az');
    const setSortMode = (m: SortMode) => { setSort(m); try { localStorage.setItem('srtp:shopSort', m); } catch { /* private mode */ } };
    type Row = { key: string; name: string; qty: string; meals: MealUse[]; note?: string; staple?: boolean; extra?: Extra & { id: string } };
    const qtyText = (q: number, unit: string) => (q ? `${fmtQty(q)}${unit ? ' ' + unit : ''}` : unit);
    const itemRow = (i: ShopItem, m?: MealUse): Row => ({ key: i.key, name: i.name, qty: qtyText(m ? m.qty : i.qty, i.unit), meals: i.meals, note: i.notes.size ? [...i.notes].join('; ') : undefined, staple: i.type === 'staple' });
    const extraRow = (e: Extra & { id: string }): Row => ({ key: 'x:' + e.id, name: e.name, qty: e.qty, meals: [], extra: e, staple: e.type === 'staple' });
    const order = (m: MealUse) => m.day * 10 + MEAL_ORDER.indexOf(m.slot);
    const groups: { title: string; rows: Row[] }[] = [];
    if (sort === 'az') {
      groups.push({ title: 'Groceries to buy', rows: [...shop.items.filter((i) => i.type === 'grocery').map((i) => itemRow(i)), ...extras.filter((e) => e.type === 'grocery').map(extraRow)].sort((a, b) => a.name.localeCompare(b.name)) });
      groups.push({ title: 'Staples (check the kitchen kit)', rows: [...shop.items.filter((i) => i.type === 'staple').map((i) => itemRow(i)), ...extras.filter((e) => e.type === 'staple').map(extraRow)].sort((a, b) => a.name.localeCompare(b.name)) });
    } else if (sort === 'meal') {
      const byMeal = new Map<string, { o: number; title: string; rows: Row[] }>();
      for (const i of shop.items) for (const m of i.meals) {
        const k = `${m.day}-${m.slot}`;
        const g = byMeal.get(k) || { o: order(m), title: m.label, rows: [] };
        g.rows.push(itemRow(i, m));
        byMeal.set(k, g);
      }
      groups.push(...[...byMeal.values()].sort((a, b) => a.o - b.o).map((g) => ({ title: g.title, rows: g.rows.sort((a, b) => a.name.localeCompare(b.name)) })));
      if (extras.length) groups.push({ title: 'Added by hand', rows: extras.map(extraRow) });
    } else if (sort === 'day') {
      const byDay = new Map<number, Row[]>();
      for (const i of shop.items) { const first = [...i.meals].sort((a, b) => order(a) - order(b))[0]; const d = first ? first.day : 999; byDay.set(d, [...(byDay.get(d) || []), itemRow(i)]); }
      groups.push(...[...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([d, rows]) => ({ title: d === 999 ? 'Other' : `First needed: ${dayName(d)}`, rows: rows.sort((a, b) => a.name.localeCompare(b.name)) })));
      if (extras.length) groups.push({ title: 'Added by hand', rows: extras.map(extraRow) });
    } else {
      const all = [...shop.items.map((i) => itemRow(i)), ...extras.map(extraRow)];
      const who = (r: Row) => (r.extra ? r.extra.assignee : st(r.key).assignee) || '';
      const ids = [...new Set(all.map(who))].sort((a, b) => (a ? nameOf(a) : '~').localeCompare(b ? nameOf(b) : '~'));
      groups.push(...ids.map((id) => ({ title: id ? nameOf(id) : 'No buyer yet', rows: all.filter((r) => who(r) === id).sort((a, b) => a.name.localeCompare(b.name)) })));
    }
    return (
      <>
        <section className="card">
          <div className="row spread">
            <h2><span className="h-ic" aria-hidden="true">🛒</span>Shopping list</h2>
            <button className="small" onClick={copyList}>Copy unbought</button>
          </div>
          <p className="muted">Built from the menu for {servings} people. {bought}/{total} bought {'·'} {packed}/{total} packed.</p>
          <div className="shop-sort" role="group" aria-label="Sort the shopping list">
            <span className="small muted">Sort by</span>
            <div className="chips">
              {SORTS.map(([m, l]) => <button key={m} className={'chip' + (sort === m ? ' on' : '')} aria-pressed={sort === m} onClick={() => setSortMode(m)}>{l}</button>)}
            </div>
          </div>
          {groups.filter((g) => g.rows.length).map((g) => (
            <div key={g.title} className="shop-group">
              <h3>{g.title}</h3>
              <table className="tbl shop">
                <thead><tr><th>Item</th><th>Qty</th><th>Buyer</th><th title="Purchased">Bought</th><th title="Packed">Packed</th></tr></thead>
                <tbody>
                  {g.rows.map((r) => {
                    const e = r.extra;
                    const state = e ? { assignee: e.assignee, purchased: e.purchased, packed: e.packed } : st(r.key);
                    const patch = (p: ShopState) => (e ? store.patch('shopExtra', e.id, p) : setSt(r.key, p));
                    const forMeals = sort === 'meal' ? r.meals.filter((m) => m.label !== g.title).map((m) => m.label).join('; ') : r.meals.map((m) => m.label).join('; ');
                    return (
                      <tr key={g.title + r.key} className={state.packed ? 'done' : ''}>
                        <td>
                          <span className="shop-name">{r.name}{r.meals.length > 0 && <span className="shop-count">{r.meals.length} meal{r.meals.length === 1 ? '' : 's'}</span>}{r.meals.length > 0 && <InfoTip label={`Meals for ${r.name}`}><strong>{sort === 'meal' && forMeals !== r.meals.map((m) => m.label).join('; ') ? 'Also for' : 'For'}</strong><ul>{(forMeals || r.meals.map((m) => m.label).join('; ')).split('; ').map((m) => <li key={m}>{m}</li>)}</ul></InfoTip>}{r.staple && sort !== 'az' && <span className="tag">staple</span>}{e && <button className="icon-btn sm" aria-label={`Edit ${r.name}`} title="Edit" onClick={() => { setX({ name: e.name, qty: e.qty || '', type: e.type || 'grocery' }); setEditId(e.id); setAdding(true); }}><EditIcon /></button>}{e && <button className="ghost small" aria-label={`Remove ${r.name}`} onClick={() => store.remove('shopExtra', e.id)}>{'✕'}</button>}</span>
                          {e && <div className="muted small">Added by hand</div>}
                          {r.note && <div className="muted small"><Linkify text={r.note} /></div>}
                        </td>
                        <td>{r.qty}</td>
                        <td><PersonPick value={state.assignee} people={people} empty="+ Buyer" label={`Who buys ${r.name}`} onChange={(v) => patch({ assignee: v })} /></td>
                        <td><input type="checkbox" aria-label={`Bought ${r.name}`} checked={!!state.purchased} onChange={(ev) => patch({ purchased: ev.target.checked })} /></td>
                        <td><input type="checkbox" aria-label={`Packed ${r.name}`} checked={!!state.packed} onChange={(ev) => patch({ packed: ev.target.checked })} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
          {/* v0.108.2: the General Pantry is edited right here, inside the shopping list. */}
          <PantryList list="pantry" title="🧂 General Pantry" hint="Kitchen basics shared across every meal: one list for the whole trip." embedded />
          <PantryShopping />
          <div className="shop-add"><button className="tonal" onClick={() => { setEditId(null); setX({ name: '', qty: '', type: 'grocery' }); setAdding(true); }}>+ Add something else</button></div>
          <div className="shop-note">
            <p><strong>This list is built from the menu plan.</strong> To change or remove an ingredient, edit its meal on the Menu plan tab and the list updates itself.</p>
            <p>Only items added here by hand (marked "Added by hand") can be edited or removed on this page.</p>
          </div>
          <Dialog open={adding} onClose={() => { setAdding(false); setEditId(null); }} title={editId ? 'Edit this item' : 'Add to the shopping list'} actionLabel={editId ? 'Save' : 'Add'} action={() => {
            if (!x.name.trim()) return;
            if (editId) store.patch('shopExtra', editId, { name: x.name.trim(), qty: x.qty, type: x.type });
            else store.add('shopExtra', { ...x, name: x.name.trim() });
            setX({ name: '', qty: '', type: 'grocery' });
            setAdding(false);
            setEditId(null);
          }}>
            <div className="stack-s">
              <label className="field"><span className="field-label">Item</span>
                <input autoFocus placeholder="Coffee, snacks, booze…" value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
              </label>
              <div className="grid2">
                <label className="field"><span className="field-label">Quantity</span>
                  <input placeholder="e.g. 2 bags" value={x.qty} onChange={(e) => setX({ ...x, qty: e.target.value })} />
                </label>
                <label className="field"><span className="field-label">Type</span>
                  <select value={x.type} onChange={(e) => setX({ ...x, type: e.target.value as any })}><option value="grocery">Grocery</option><option value="staple">Staple</option></select>
                </label>
              </div>
            </div>
          </Dialog>
          <Comments thread="shopping" label="Shopping list" />
        </section>
        <section className="card">
          <h2><span className="h-ic" aria-hidden="true">🍽</span>Kitchen gear the menu needs</h2>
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
          <Comments thread="menu:kitchenGear" label="Kitchen gear the menu needs" />
        </section>
      </>
    );
  }

export function RecipeView({ r, servings: group }: { r: Recipe; servings: number }) {
  // v0.118: amounts are scaled to the group, and the recipe says so, with a switch to see it as written.
  const [asWritten, setAsWritten] = useState(false);
  const scaled = !!r.serves && group > 0 && group !== r.serves;
  const servings = scaled && !asWritten ? group : r.serves;
  const scale = servings / r.serves;
  return (
    <div className="recipe">
      {scaled && (
        <div className="recipe-scale">
          <p className="small">{asWritten ? `Showing the recipe as written, for ${r.serves}.` : `Amounts changed from serves ${r.serves} to your group of ${group}.`}</p>
          <label className="switch-row small"><input type="checkbox" role="switch" checked={asWritten} onChange={(e) => setAsWritten(e.target.checked)} /><span>Keep it as written (serves {r.serves})</span></label>
        </div>
      )}
      {r.description && <p className="recipe-desc"><Linkify text={r.description} /></p>}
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
      <p className="muted small recipe-manual">
        <a href={r.manualUrl || COOKING_MANUAL_URL} target="_blank" rel="noreferrer">Split Rock cooking manual</a> {r.manualUrl ? '' : '(coming soon)'}
      </p>
    </div>
  );
}

function RecipeDb({ open, setOpen, servings }: { open: string | null; setOpen: (id: string | null) => void; servings: number }) {
  const recipes = useRecipes();
  const lib = getStore('library');
  const { me, people } = useTripCtx();
  const leader = useIsLeader();
  const meP = (people as { id: string; name: string; profileId?: string }[]).find((p) => p.id === me);
  const myKey = meP?.profileId || me;
  // v0.117: whoever added a recipe, trip leaders and the app owner can change it after it's saved.
  const canEdit = (r: Recipe) => leader || isOwner() || (!!myKey && r.by === myKey);
  const [editing, setEditing] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const shown = recipes.filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="card">
      <div className="row spread">
        <h2><span className="h-ic" aria-hidden="true">📖</span>Recipe database</h2>
        <button className="small" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add recipe'}</button>
      </div>
      <p className="muted">Starter recipes, plus any your group adds. These will link to the Split Rock cooking manual.</p>
      {adding && <RecipeForm onSave={(r) => { lib.put('recipe', r.id, { ...r, by: myKey, byName: meP?.name }); setAdding(false); setOpen(r.id); }} onCancel={() => setAdding(false)} />}
      <div className="recipe-search-row">
        <span className="muted small">{shown.length} recipe{shown.length === 1 ? '' : 's'}</span>
        <label className="sro-search">
          <span aria-hidden="true">🔍</span>
          <input type="search" placeholder="Search recipes" aria-label="Search recipes" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      {shown.map((r) => (
        <details key={r.id} open={open === r.id} className="cook" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && setOpen(r.id)}>
          <summary><strong>{r.name}</strong> <span className="muted">{r.meal.join(', ')} {'·'} serves {r.serves}{r.custom ? ` · added by ${r.byName ? r.byName.split(' ')[0] : 'your group'}` : ''}</span></summary>
 {editing === r.id
            ? <RecipeForm initial={r} onSave={(x) => { const { custom: _c, ...keep } = x; void _c; lib.put('recipe', x.id, keep); setEditing(null); }} onCancel={() => setEditing(null)} />
            : <RecipeView r={r} servings={servings} />}
          {editing !== r.id && canEdit(r) && <button className="small" onClick={() => setEditing(r.id)}>✏ Edit recipe</button>}
          {r.custom && <button className="danger small" onClick={() => confirm('Delete this recipe?') && lib.remove('recipe', r.id)}>Delete recipe</button>}
          {!r.custom && isOwner() && <button className="danger small" onClick={() => confirm(`"${r.name}" came with the app. Take it out of the recipe database for every trip? Meals that already use it keep their name.`) && lib.put('recipeHidden', r.id, { at: new Date().toISOString() })}>Remove from the recipe database</button>}
        </details>
      ))}
    </section>
  );
}

/** "2 cups rice" lines into recipe ingredients; "(staple)" or a trailing * marks a kitchen staple. */
export function parseIngredients(text: string): Ingredient[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const staple = /\(staple\)|\*$/i.test(l);
    const clean = l.replace(/\(staple\)|\*$/gi, '').trim();
    const m = clean.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*([a-zA-Z]+\.?)?\s+(.*)$/);
    const units = ['g', 'kg', 'ml', 'l', 'cup', 'cups', 'tbsp', 'tsp', 'can', 'cans', 'pack', 'packs', 'bag', 'bags', 'box', 'bottle', 'bunch', 'head', 'lb', 'oz'];
    if (m) {
      const qty = m[1].includes('/') ? +m[1].split('/')[0] / +m[1].split('/')[1] : parseFloat(m[1].replace(',', '.'));
      const unitOk = m[2] && units.includes(m[2].toLowerCase());
      return { qty, unit: unitOk ? m[2] : '', name: unitOk ? m[3] : `${m[2] ? m[2] + ' ' : ''}${m[3]}`, type: staple ? 'staple' : 'grocery' } as Ingredient;
    }
    return { qty: 1, unit: '', name: clean, type: staple ? 'staple' : 'grocery' } as Ingredient;
  });
}

function RecipeForm({ onSave, initial, onCancel }: { onSave: (r: Recipe) => void; initial?: Recipe; onCancel?: () => void }) {
  // v0.117: the same form edits a saved recipe; ingredients go back to one line each.
  const line = (i: Ingredient) => `${fmtQty(i.qty)}${i.unit ? ' ' + i.unit : ''} ${i.name}${i.type === 'staple' ? ' (staple)' : ''}`.trim();
  const [name, setName] = useState(initial?.name || '');
  const [meal, setMeal] = useState<Recipe['meal'][number]>(initial?.meal[0] || 'Supper');
  const [serves, setServes] = useState(initial?.serves || 6);
  const [desc, setDesc] = useState(initial?.description || '');
  const [ing, setIng] = useState(initial ? initial.ingredients.map(line).join('\n') : '');
  const [gear, setGear] = useState(initial ? initial.gear.join('\n') : '');
  const [steps, setSteps] = useState(initial ? initial.steps.join('\n') : '');
  const [prep, setPrep] = useState(initial?.prepAtHome || '');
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
      <label className="field"><span className="field-label">Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div className="row">
        <label className="field"><span className="field-label">Meal</span><select value={meal} onChange={(e) => setMeal(e.target.value as any)}>{['Breakfast', 'Lunch', 'Supper', 'Dessert', 'Snack'].map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="field"><span className="field-label">Serves</span><input type="number" value={serves} onChange={(e) => setServes(+e.target.value)} /></label>
      </div>
      <label className="field"><span className="field-label">Description</span><textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
      <label className="field"><span className="field-label">Ingredients, one per line ("2 cups rice", add "(staple)" for kitchen staples)</span><textarea rows={5} value={ing} onChange={(e) => setIng(e.target.value)} /></label>
      <label className="field"><span className="field-label">Prep at home</span><textarea rows={2} value={prep} onChange={(e) => setPrep(e.target.value)} /></label>
      <label className="field"><span className="field-label">Gear, one per line</span><textarea rows={3} value={gear} onChange={(e) => setGear(e.target.value)} /></label>
      <label className="field"><span className="field-label">Instructions, one step per line</span><textarea rows={5} value={steps} onChange={(e) => setSteps(e.target.value)} /></label>
      <div className="row">
        <button className="primary" disabled={!name.trim()} onClick={() => onSave({ ...(initial || {}), id: initial?.id || 'r-' + Date.now().toString(36), name: name.trim(), meal: [meal], serves, description: desc.trim() || undefined, prepAtHome: prep || undefined, ingredients: parse(), gear: gear.split('\n').map((s) => s.trim()).filter(Boolean), steps: steps.split('\n').map((s) => s.trim()).filter(Boolean), ...(initial ? { edited: new Date().toISOString() } : {}) })}>Save recipe</button>
        {onCancel && <button className="text-btn" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

/** Snacks for one day: a quick list with who's bringing each. */
function Snacks({ day }: { day: number }) {
  const { store, people, nameOf } = useTripCtx();
  const items = store.list<Snack>('snack').filter((x) => x.day === day);
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const add = () => { if (!name.trim()) return; store.add('snack', { day, name: name.trim() }); setName(''); };
  const bringers = [...new Set(items.map((x) => x.by).filter(Boolean))] as string[];
  // Looks and works like a meal (v0.45): "+ Add snacks", then the list; tap to edit in a pop-up.
  return (
    <div className="mealcell-wrap">
      <button type="button" className={'mealcell' + (items.length ? '' : ' empty')} onClick={() => setOpen(true)} aria-label={items.length ? `Snacks: ${items.map((x) => x.name).join(', ')}` : 'Add snacks'}>
        {items.length ? <strong className="mc-name">{items.map((x) => x.name).join(', ')}</strong> : <span className="mc-add">+ Add snacks</span>}
        {items.length > 0 && <span className="mc-roles small muted">{bringers.length ? `Bringing: ${bringers.map((x) => nameOf(x).split(' ')[0]).join(', ')}` : 'No one bringing them yet'}</span>}
      </button>
      <Dialog open={confirmDel} onClose={() => setConfirmDel(false)} title="Delete these snacks?" actionLabel="Delete" action={() => { items.forEach((x) => store.remove('snack', x.id)); setConfirmDel(false); }}>
        <p>All the snacks for this day are cleared.</p>
      </Dialog>
      <Dialog open={open} onClose={() => setOpen(false)} title="Snacks" supporting="Trail mix, jerky, bars… and who's bringing each.">
        <div className="mealform">
          {items.length > 0 && (
            <ul className="snacklist">
              {items.map((x) => (
                <li key={x.id}>
                  <span>{x.name}</span>
                  <PersonSelect value={x.by} people={people} placeholder="Who's bringing?" onChange={(by) => store.patch('snack', x.id, { by })} />
                  <button className="ghost small" title="Remove" aria-label={`Remove ${x.name}`} onClick={() => store.remove('snack', x.id)}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <div className="row">
            <input placeholder="Add a snack (trail mix, jerky, bars…)" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
            <button className="small" disabled={!name.trim()} onClick={add}>Add</button>
          </div>
          {/* v0.91: deleting is done here, in the pop-up, not with a ✕ on the menu cell. */}
          {items.length > 0 && <div className="row"><button type="button" className="text-btn danger" onClick={() => { setOpen(false); setConfirmDel(true); }}>Delete all snacks for this day</button></div>}
        </div>
      </Dialog>
    </div>
  );
}

/** General Pantry or Libations: stable, trip-wide lists at the top of the menu plan. */
function PantryList({ list, title, hint, owner, embedded }: { list: PantryItem['list']; title: string; hint: string; owner?: string; embedded?: boolean }) {
  const { store, people } = useTripCtx();
  // One pencil beside "Item" turns every name into a field (v0.44). Enter, a click outside or the pencil again closes it.
  const [editNames, setEditNames] = useState(false);
  const tbl = useRef<HTMLTableElement>(null);
  useEffect(() => {
    if (!editNames) return;
    const out = (e: MouseEvent | TouchEvent) => { if (tbl.current && !tbl.current.contains(e.target as Node)) { (document.activeElement as HTMLElement | null)?.blur(); setEditNames(false); } };
    document.addEventListener('mousedown', out);
    document.addEventListener('touchstart', out);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('touchstart', out); };
  }, [editNames]);
  const items = store.list<PantryItem>('pantry').filter((x) => x.list === list).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const [x, setX] = useState({ name: '', qty: '' });
  // v0.103: the add fields stay hidden until "+ Add" is pressed.
  const [adding, setAdding] = useState(false);
  const [both, setBoth] = useState(false);
  const baked = useBakedDelete();
  useDefaults();
  const add = () => { if (!x.name.trim()) return; if (both && list === 'pantry') addDefault('pantry', { text: x.name.trim() }); store.add('pantry', { list, name: x.name.trim(), qty: x.qty.trim(), order: items.length }); setX({ name: '', qty: '' }); };
  return (
    <section className={(embedded ? 'shop-group pantry-in ' : 'card ') + 'pantry ' + list}>
      <h3>{(() => { const m = title.match(/^(\p{Extended_Pictographic}\uFE0F?)\s*(.*)$/u); return m ? <><span className="h-ic" aria-hidden="true">{m[1]}</span>{m[2]}</> : title; })()}</h3>
      {hint && <p className="muted small">{hint}</p>}
      {items.length > 0 && embedded && (
        // v0.109: inside the shopping list the pantry uses the shopping list's own columns.
        <table className="tbl shop pantry-shop" ref={tbl}>
          <thead><tr><th><span className="th-edit">Item <button type="button" className={'icon-btn sm' + (editNames ? ' on' : '')} aria-pressed={editNames} aria-label={editNames ? 'Done editing item names' : 'Edit item names'} title={editNames ? 'Done' : 'Edit item names'} onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setEditNames(!editNames); }}><EditIcon /></button></span></th><th>Qty</th><th>Buyer</th><th title="Purchased">Bought</th><th title="Packed">Packed</th></tr></thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={i.id} className={i.packed ? 'done' : ''}>
                <td><span className="shop-name">{editNames
                  ? <input className="pantry-name" defaultValue={i.name} autoFocus={k === 0} aria-label={`Item ${k + 1}`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== i.name) store.patch('pantry', i.id, { name: v }); }} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); setEditNames(false); } if (e.key === 'Escape') setEditNames(false); }} />
                  : <span>{i.name}</span>}
                  <button className="ghost small" aria-label={`Remove ${i.name}`} title="Remove" onClick={() => {
                    const key = list === 'pantry' ? bakedKey('pantry', DEFAULT_PANTRY, i.name) : null;
                    baked.request({ name: i.name, baked: !!key, trip: () => store.remove('pantry', i.id), all: () => key && setDefault('pantry', key, { removed: true }) });
                  }}>✕</button></span></td>
                <td className="qty-cell"><Editable className="qty-field" value={i.qty || ''} placeholder="Qty" onSave={(qty) => store.patch('pantry', i.id, { qty })} /></td>
                <td><PersonPick value={i.by || owner} people={people} empty="+ Buyer" label={`Who buys ${i.name}`} onChange={(by) => store.patch('pantry', i.id, { by })} /></td>
                <td><input type="checkbox" aria-label={`Bought ${i.name}`} checked={!!i.purchased} onChange={(ev) => store.patch('pantry', i.id, { purchased: ev.target.checked })} /></td>
                <td><input type="checkbox" aria-label={`Packed ${i.name}`} checked={!!i.packed} onChange={(ev) => store.patch('pantry', i.id, { packed: ev.target.checked })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {items.length > 0 && !embedded && (
        <table className="tbl pantry-tbl" ref={tbl}>
          <thead><tr><th><span className="th-edit">Item <button type="button" className={'icon-btn sm' + (editNames ? ' on' : '')} aria-pressed={editNames} aria-label={editNames ? 'Done editing item names' : 'Edit item names'} title={editNames ? 'Done' : 'Edit item names'} onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setEditNames(!editNames); }}><EditIcon /></button></span></th><th>Amount</th><th>Who's bringing</th><th></th></tr></thead>
          <tbody>
            {items.map((i, k) => (
              <tr key={i.id}>
                <td>{editNames
                  ? <input className="pantry-name" defaultValue={i.name} autoFocus={k === 0} aria-label={`Item ${k + 1}`} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== i.name) store.patch('pantry', i.id, { name: v }); }} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); setEditNames(false); } if (e.key === 'Escape') setEditNames(false); }} />
                  : <span>{i.name}</span>}</td>
                <td className="qty-cell"><Editable className="qty-field" value={i.qty || ''} placeholder="Amount" onSave={(qty) => store.patch('pantry', i.id, { qty })} /></td>
                <td><PersonPick value={i.by || owner} people={people} empty="+ Who" label={`Who's bringing ${i.name}`} onChange={(by) => store.patch('pantry', i.id, { by })} /></td>
                <td><button className="ghost small" title="Remove" onClick={() => {
                  const key = list === 'pantry' ? bakedKey('pantry', DEFAULT_PANTRY, i.name) : null;
                  baked.request({ name: i.name, baked: !!key, trip: () => store.remove('pantry', i.id), all: () => key && setDefault('pantry', key, { removed: true }) });
                }}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {baked.el}
      {list === 'pantry' && items.length === 0 && <button className="small" onClick={() => effectiveTexts('pantry', DEFAULT_PANTRY).forEach((name, i) => store.add('pantry', { list, name, qty: '', order: i }))}>Add the usual pantry items</button>}
      {adding ? (
        <div className="row wrap pantry-add">
          <input autoFocus placeholder={list === 'pantry' ? 'Add to the pantry (maple syrup, garlic…)' : 'Add a drink (beer, wine in a bag, rye…)'} value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(false); }} />
          <input className="qty-new" placeholder="Amount" value={x.qty} onChange={(e) => setX({ ...x, qty: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="filled small" disabled={!x.name.trim()} onClick={add}>Add</button>
          <button className="text-btn small" onClick={() => { setAdding(false); setX({ name: '', qty: '' }); }}>Done</button>
          {list === 'pantry' && x.name.trim() && <DefaultsTick show checked={both} onChange={setBoth} adding />}
        </div>
      ) : <button className="tonal small pantry-addbtn" onClick={() => setAdding(true)}>+ Add {list === 'libations' ? 'a drink' : 'an item'}</button>}
      {list === 'libations' && !embedded && <Comments thread="menu:libations" label="Libations" />}
    </section>
  );
}

/**
 * Camp cooking agreements (v0.105): the crew's kitchen rules, like "If you cook, you don't do dishes".
 * One shows as a sentence; two or more are numbered. Only an Add button until someone adds one.
 */
function CookingAgreements() {
  const { store } = useTripCtx();
  const items = (store.get<{ list?: string[] }>('itin', 'cookAgree')?.list || []).filter((x) => x.trim());
  const save = (list: string[]) => store.put('itin', 'cookAgree', { list });
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [edit, setEdit] = useState(false);
  const add = () => { const t = draft.trim(); if (!t) return; save([...items, t]); setDraft(''); };
  return (
    <section className="card agree">
      <div className="info-head">
        <h3><span className="h-ic" aria-hidden="true">🤝</span>Camp cooking agreements</h3>
        {items.length > 0 && <button className="icon-btn edit-ic" aria-label="Edit the cooking agreements" title="Edit" onClick={() => setEdit(true)}><EditIcon /></button>}
      </div>
      {items.length === 1 && <p className="agree-one">{items[0]}</p>}
      {items.length > 1 && <ol className="agree-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ol>}
      {adding ? (
        <div className="row wrap pantry-add">
          <input autoFocus placeholder="For example: If you cook, you don't do dishes" value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(false); }} />
          <button className="filled small" disabled={!draft.trim()} onClick={add}>Add</button>
          <button className="text-btn small" onClick={() => { setAdding(false); setDraft(''); }}>Done</button>
        </div>
      ) : <button className="tonal small pantry-addbtn" onClick={() => setAdding(true)}>+ Add an agreement</button>}
      <Dialog open={edit} onClose={() => setEdit(false)} title="Camp cooking agreements" supporting="One agreement per line. Clear a line to remove it.">
        <TextField label="Agreements" multiline value={items.join('\n')} onSave={(v) => save(v.split('\n').map((x) => x.trim()).filter(Boolean))} />
      </Dialog>
      <Comments thread="menu:cookAgree" label="Camp cooking agreements" />
    </section>
  );
}

/** Snacks, pantry and libations on the shopping list. */
function PantryShopping() {
  const { store, meta, nameOf } = useTripCtx();
  const pantry = store.list<PantryItem>('pantry');
  const snacks = store.list<Snack>('snack');
  const groups: [string, { id: string; name: string; qty?: string; by?: string; note?: string }[]][] = [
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
/** One meal on the menu: what people typed (or a recipe), and who plans and cooks it. Tap to edit. */
/**
 * Dragging a meal up or down its column (v0.125). With a mouse: press and move. On a touch screen:
 * press and hold for a moment, then move (a quick swipe still scrolls the page). A copy of the meal
 * follows the finger, the day it would land on is outlined, and letting go moves it there.
 */
function useMealDrag(slot: string, move?: (toDay: number) => void) {
  const st = useRef<{ x: number; y: number; on: boolean; ghost?: HTMLElement; hold?: ReturnType<typeof setTimeout>; el?: HTMLElement; over?: HTMLElement | null; py?: number; raf?: number } | null>(null);
  // While a meal is held near the top or bottom of the screen, the page scrolls so far-off days can be reached.
  const edge = () => {
    const d = st.current; if (!d || !d.on) return;
    const y = d.py ?? 0, h = window.innerHeight;
    const v = y < 110 ? -Math.ceil((110 - y) / 8) : y > h - 80 ? Math.ceil((y - (h - 80)) / 8) : 0;
    if (v) window.scrollBy(0, v);
    d.raf = requestAnimationFrame(edge);
  };
  const just = useRef(false);
  const cellAt = (x: number, y: number) => (document.elementsFromPoint(x, y).find((e) => (e as HTMLElement).dataset?.mealSlot === slot) as HTMLElement | undefined) || null;
  const noScroll = (e: TouchEvent) => { if (st.current?.on) e.preventDefault(); };
  const begin = (x: number, y: number) => {
    const d = st.current; if (!d || !d.el) return;
    d.on = true;
    const r = d.el.getBoundingClientRect();
    const g = d.el.cloneNode(true) as HTMLElement;
    // v0.125.1: the copy keeps the card's exact size (it used to lose its width and turn into a tall strip).
    g.className += ' meal-ghost';
    Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px', minWidth: r.width + 'px', maxWidth: r.width + 'px', left: x - 20 + 'px', top: y - 20 + 'px' });
    document.body.appendChild(g); d.ghost = g;
    d.el.classList.add('meal-dragging');
    d.py = y; d.raf = requestAnimationFrame(edge);
    navigator.vibrate?.(15);
  };
  const end = (drop: boolean, x = 0, y = 0) => {
    const d = st.current; st.current = null;
    document.removeEventListener('touchmove', noScroll);
    if (!d) return;
    clearTimeout(d.hold);
    if (d.raf) cancelAnimationFrame(d.raf);
    d.ghost?.remove(); d.el?.classList.remove('meal-dragging'); d.over?.classList.remove('meal-drop');
    if (d.on) { just.current = true; setTimeout(() => (just.current = false), 0); }
    if (drop && d.on) { const c = cellAt(x, y); if (c) move?.(Number(c.dataset.mealDay)); }
  };
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!move || e.button > 0) return;
      st.current = { x: e.clientX, y: e.clientY, on: false, el: e.currentTarget };
      document.addEventListener('touchmove', noScroll, { passive: false });
      if (e.pointerType === 'touch') { const x = e.clientX, y = e.clientY; st.current.hold = setTimeout(() => begin(x, y), 350); }
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = st.current; if (!d) return;
      const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8;
      if (!d.on) {
        if (e.pointerType === 'touch') { if (far) end(false); return; } // a swipe: let the page scroll
        if (!far) return;
        begin(e.clientX, e.clientY);
      }
      if (d.ghost) { d.ghost.style.left = e.clientX - 20 + 'px'; d.ghost.style.top = e.clientY - 20 + 'px'; }
      d.py = e.clientY;
      const c = cellAt(e.clientX, e.clientY);
      if (c !== d.over) { d.over?.classList.remove('meal-drop'); c?.classList.add('meal-drop'); d.over = c; }
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => end(true, e.clientX, e.clientY),
    onPointerCancel: () => end(false),
    onContextMenu: (e: React.MouseEvent) => { if (st.current) e.preventDefault(); },
  };
  return { handlers, justDragged: () => just.current };
}

function MealCell({ meal, title, slot, recipes, oneCook, canRoad, set, clear, openRecipe, move }: {
  meal?: Meal; title: string; slot: string; recipes: Recipe[]; oneCook?: string; canRoad: boolean;
  set: (p: Partial<Meal>) => void; clear: () => void; openRecipe: (id: string) => void;
  /** Drop this meal on another day of the same column (v0.125). */
  move?: (toDay: number) => void;
}) {
  const drag = useMealDrag(slot, move);
  const { people, nameOf } = useTripCtx();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(false);
  const r = recipes.find((x) => x.id === meal?.recipeId);
  const name = mealName(meal, recipes);
  const cook = oneCook ?? meal?.cooks?.[0];
  const planner = oneCook ?? meal?.planner;
  const groceries = (meal?.groceries || '').split('\n').filter((l) => l.trim()).length;
  const [confirmDel, setConfirmDel] = useState(false);
  const [saved, setSaved] = useState(false);
  const saveRecipe = () => {
    const nm = (meal?.title || '').trim();
    if (!nm) return;
    const id = 'r-' + Date.now().toString(36);
    getStore('library').put('recipe', id, { id, name: nm, meal: [slot === 'Supper' || slot === 'Dinner' ? 'Supper' : slot], serves: 6, ingredients: parseIngredients(meal?.groceries || ''), gear: [], steps: (meal?.notes || '').split('\n').map((x) => x.trim()).filter(Boolean), custom: true });
    set({ recipeId: id });
    setSaved(true);
  };
  return (
    <div className="mealcell-wrap">
      <Dialog open={confirmDel} onClose={() => setConfirmDel(false)} title={`Delete ${title}?`} actionLabel="Delete" action={() => { clear(); setConfirmDel(false); }}>
        <p>The meal, its groceries, notes and cooks are cleared. The slot stays, ready for a new meal.</p>
      </Dialog>
      <button type="button" className={'mealcell' + (name ? '' : ' empty') + (name && move ? ' can-drag' : '')} onClick={() => { if (drag.justDragged()) return; setOpen(true); }} aria-label={`${title}: ${name || 'add a meal'}`}
        {...(name && move ? drag.handlers : {})}>
        {name ? <strong className="mc-name">{name}</strong> : <span className="mc-add">+ Add {slotLabel(slot).toLowerCase()}</span>}
        {(name || cook || planner) && (
          <span className="mc-roles small muted">
            {cook ? `Cook: ${nameOf(cook).split(' ')[0]}` : 'No cook yet'}{planner && planner !== cook ? ` · Plans: ${nameOf(planner).split(' ')[0]}` : ''}
          </span>
        )}
        {(groceries > 0 || r) && <span className="mc-roles small muted">{r ? 'From the recipe database' : `${groceries} grocer${groceries === 1 ? 'y' : 'ies'}`}</span>}
      </button>
      <Dialog open={open} onClose={() => { setOpen(false); setPick(false); }} title={title} wide
        supporting="Type the meal in, or pick one from the recipe database. The planner plans, preps and buys the food; the cook makes it on the trip.">
        <div className="mealform">
          <TextField label="Meal" value={meal?.title || (r ? '' : '')} placeholder={r ? r.name : undefined} onSave={(v) => set({ title: v.trim() || undefined })} supporting={r ? `Leave blank to use the recipe name: ${r.name}` : 'For example: Chili with cornbread'} />
          <TextField label="Groceries to buy" multiline value={meal?.groceries} onSave={(v) => set({ groceries: v.trim() || undefined })}
            supporting={<span className="prewrap">{'One item per line, with the amount for the whole group. For example:\n2 kg ground beef\n3 cans beans\nCornbread mix'}</span>} />
          <TextField label="Notes and how to make it" multiline value={meal?.notes} onSave={(v) => set({ notes: v.trim() || undefined })} />
          {oneCook === undefined ? (
            <div className="grid2">
              <label className="field"><span className="field-label">Cook</span><PersonSelect value={meal?.cooks?.[0]} people={people} placeholder="Choose" onChange={(v) => set({ cooks: v ? [v] : [] })} /></label>
              <label className="field"><span className="field-label">Planner</span><PersonSelect value={meal?.planner} people={people} placeholder="Choose" onChange={(v) => set({ planner: v || undefined })} /></label>
            </div>
          ) : <p className="small muted">{oneCook ? `${nameOf(oneCook)} plans and cooks every meal.` : 'One person is doing the food (not picked yet).'}</p>}

          <div className="recipe-pick">
            {r ? (
              <div className="row wrap">
                <span>Recipe: <strong>{r.name}</strong></span>
                <button type="button" className="text-btn" onClick={() => { setOpen(false); openRecipe(r.id); }}>Open the recipe</button>
                <button type="button" className="text-btn" onClick={() => set({ recipeId: null })}>Remove the recipe</button>
              </div>
            ) : pick ? (
              <label className="field"><span className="field-label">Recipe from the database</span>
                <select value="" onChange={(e) => { if (e.target.value) { set({ recipeId: e.target.value }); setPick(false); } }} autoFocus>
                  <option value="">Choose a recipe</option>
                  <optgroup label={`${slotLabel(slot)} recipes`}>{recipes.filter((x) => x.meal.includes(slot as any)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
                  <optgroup label="Other recipes">{recipes.filter((x) => !x.meal.includes(slot as any)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
                </select>
              </label>
            ) : (
              <button type="button" className="outlined" onClick={() => setPick(true)}>Choose from the recipe database</button>
            )}
          </div>
          {!r && (meal?.title || '').trim() && (
            <div className="row wrap">
              <button type="button" className="outlined" onClick={saveRecipe}>Save to the recipe database</button>
              <span className="muted small">Keeps this meal, its groceries and notes as a recipe for future trips.</span>
            </div>
          )}
          {saved && r && <p className="small ok">Saved to the recipe database.</p>}
          <div className="row wrap">
            {name && <button type="button" className="text-btn danger" onClick={() => { setOpen(false); setConfirmDel(true); }}>Delete this meal</button>}
            {canRoad && <button type="button" className="text-btn" onClick={() => { set({ skip: 'road', recipeId: null }); setOpen(false); }}>We'll eat on the road</button>}
            <button type="button" className="text-btn danger" onClick={() => { set({ skip: 'none' }); setOpen(false); }}>This meal isn't needed</button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

/** Meal plan by person: every meal each paddler plans or cooks, plus snacks and pantry items they bring. */
function MealsByPerson({ dayName, recipes }: { dayName: (day: number) => string; recipes: Recipe[] }) {
  const { store, people, nameOf } = useTripCtx();
  const meals = store.list<Meal>('meal').filter((m) => !m.skip).sort((a, b) => a.day - b.day || MEAL_ORDER.indexOf(a.slot) - MEAL_ORDER.indexOf(b.slot));
  const snacks = store.list<Snack>('snack');
  const pantry = store.list<PantryItem>('pantry');
  const one = useMenuSurvey();
  // v0.202.5: just "Day 2" here, without the date.
  const shortDay = (day: number) => dayName(day).split(' · ')[0];
  return (
    <section className="card bypers">
      <h2><span className="h-ic" aria-hidden="true">👥</span>Meal plan by person</h2>
      <p className="muted small">Who plans, buys and cooks each meal, and what else they bring.</p>
      <div className="bypers-grid">
        {people.map((p) => {
          const mine = meals.filter((m) => (one.resp === 'one' ? one.person === p.id : m.planner === p.id || m.cooks?.includes(p.id)));
          const sn = snacks.filter((x) => x.by === p.id);
          const pa = pantry.filter((x) => x.by === p.id);
          return (
            <div key={p.id} className="bp-person">
              <h3 className="bp-name"><Avatar name={nameOf(p.id)} size={32} />{nameOf(p.id)}</h3>
              {!mine.length && !sn.length && !pa.length ? <p className="muted small">Nothing assigned yet.</p> : (
                <ul>
                  {mine.map((m) => {
                    const roles = one.resp === 'one' ? 'plans and cooks' : [m.planner === p.id && 'plans', m.cooks?.includes(p.id) && 'cooks'].filter(Boolean).join(' and ');
                    return <li key={m.id}><span className="bp-when">{shortDay(m.day)} · {slotLabel(m.slot)}{roles ? ` · ${roles[0].toUpperCase()}${roles.slice(1)}` : ''}</span><span>{mealName(m, recipes) || <em className="muted">meal not chosen yet</em>}</span></li>;
                  })}
                  {sn.map((x) => <li key={x.id}><span className="bp-when">{shortDay(x.day)} · Snacks</span><span>{x.name}</span></li>)}
                  {pa.map((x) => <li key={x.id}><span className="bp-when">{x.list === 'libations' ? 'Libations' : x.list.startsWith('dog-') ? 'Dog food' : 'Pantry'}</span><span>{x.qty ? `${x.qty} ` : ''}{x.name}</span></li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
const MEAL_ORDER = ['Breakfast', 'Lunch', 'Supper', 'Dessert', 'Snacks', 'Libations'];
type SortMode = 'az' | 'meal' | 'day' | 'buyer';
const SORTS: [SortMode, string][] = [['az', 'Item A–Z'], ['meal', 'Meal'], ['day', 'Day needed'], ['buyer', 'Buyer']];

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
