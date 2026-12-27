/**
 * The Split Rock Outdoors trip planning template, as structured data.
 * Based on the "Petawawa (& Mad) 2026" planning doc.
 */
import { uid } from '../lib/store';

export const PLAN_SECTIONS = [
  { key: 'route', title: 'Route', hint: 'Put-in, take-out and the plan for each day.' },
  { key: 'resources', title: 'Route resources', hint: 'Route page, water levels, handbook, guidebooks.' },
  { key: 'prep', title: 'Additional prep', hint: 'Anything that has to happen before the trip (permits, shuttle booking, food prep).' },
  { key: 'mealIdeas', title: 'Meal ideas', hint: 'Ideas before they go on the menu.' },
  { key: 'otherFood', title: 'Other food items', hint: 'Kitchen basics, coffee, snacks, drinks.' },
  { key: 'gearTalk', title: 'Gear talk', hint: 'Open gear questions (axe/saw? who brings the filter?).' },
];

/**
 * Sections added to the trip plan when Plan a Trip says children or dogs are coming.
 * Each comes with gear for the gear list and prep tasks.
 */
export const CONDITIONAL_SECTIONS = [
  {
    key: 'children', when: 'children' as const, title: 'Children on the trip (under 18)',
    hint: 'How the trip works for the kids: who is with each child, rapids, boats, food, warmth, rest.',
    body: [
      'Who is responsible for each child, on the water and in camp?',
      'Rapids: which ones will the children walk around, and who walks with them?',
      'Boats: where does each child ride (usually the middle of a tandem)?',
      'PFDs: child-size, fitted by weight, with a crotch strap for small children. Helmets for rapids.',
      'Shorter days and more breaks; plan the route around the youngest paddler.',
      'Warm, dry spare clothes in a dry bag that stays handy; sun and bug protection.',
      'Food they will eat, and extra snacks.',
      'First aid: children\'s medication and doses by weight.',
      'Something to do in camp.',
    ].map((t) => '- ' + t).join('\n'),
    gear: ['Child-size PFD (fitted by weight)', 'Child helmet', 'Kids\' spare warm clothes (dry bag)', 'Kids\' snacks', 'Children\'s medication (doses by weight)', 'Camp games and activities'],
    category: 'Children',
    tasks: ['Decide which rapids the children walk around, and who walks with them', 'Fit-check the children\'s PFDs and helmets'],
  },
  {
    key: 'dogs', when: 'dogs' as const, title: 'Dogs on the trip',
    hint: 'How the trip works for the dog: rules, rapids, boat space, food, camp.',
    body: [
      'Park rules: Ontario Parks requires dogs to be on a leash (2 m or shorter) and under control at all times. Check the current rules for where you are going.',
      'Rapids: does the dog ride or walk the portage, and with whom?',
      'Boat: which boat, where it sits, and room for its gear.',
      'Dog PFD with a grab handle.',
      'Food, bowls, a bed or pad, and a plan for waste.',
      'Dog first aid: tick remover, booties, any medication.',
      'Wildlife and other campers: keep the dog close in camp and at night.',
    ].map((t) => '- ' + t).join('\n'),
    gear: ['Dog PFD with a grab handle', 'Dog food and bowls', 'Leash (2 m or shorter)', 'Dog bed or pad', 'Dog waste bags and trowel', 'Dog first aid (tick remover, booties)'],
    category: 'Dogs',
    tasks: ['Check the park\'s rules for dogs', 'Plan where the dog rides, and who takes it on portages around rapids'],
  },
];

export const SKILLS_REVIEW: { group: string; items: string[] }[] = [
  { group: 'Hydrology', items: ['Reading moving water', 'Types of rapids', 'Waves, keepers, rock gardens, souse holes, ledges, rooster tails, pillows, downstream and upstream Vs', 'How the hull responds to currents', 'Sweepers and strainers', 'Rapid classification'] },
  { group: 'Skills', items: ['Mental awareness and preparation', 'Risk assessment', 'Social environment and communication', 'All whitewater paddle strokes', 'Eddies: entrances, exits, landing', 'Scouting', 'River communication', 'Terms', 'Hand and paddle signals'] },
  { group: 'Capsize / pin / wrap', items: ['Handling a rock broadside', 'Handling a boat pinned on a rock', 'Defensive and aggressive swimming', 'What to do when capsized'] },
  { group: 'Rescue', items: ['Talk, Reach, Throw, Tow, Go', 'How to throw; second throw', 'Receiving a rope', 'Rope hazards and handling', '"Go" rescues', 'Equipment rescue', 'Foot entrapment', 'Whistle signals', 'Cold water immersion'] },
  { group: 'PPE', items: ['Helmet (on for rapids and near rapids)', 'PFD (on for rapids and near rapids)', 'Footwear', 'Knife and whistle'] },
];

export type GearSeed = { name: string; group: 'communal' | 'personal'; category: string; notes?: string; qty?: number };

export const COMMUNAL_CATEGORIES = ['Boats', 'Camp gear', 'Kitchen'];
/** v0.16: one gear list in sections. Boats come from the boat plan (see Gear). */
export const GEAR_SECTIONS = ['Camp Gear', 'Kitchen Gear', 'Emergency Gear', 'Packing Gear', 'Dog Gear'];
import { effectiveGear, effectiveTexts } from '../lib/defaults';

export const SECTION_SEEDS: Record<string, { name: string; notes?: string }[]> = {
  'Camp Gear': ['Tarp', 'Ropes', 'Saw', 'Hatchet', 'Bug tent', 'Guitar', 'Songbooks', 'Cards'].map((name) => ({ name })),
  'Kitchen Gear': [
    ...['Pots', 'Frying pan', 'Kettle', 'Wash basin, soap and dishtowels', 'Stove & fuel', 'Backup stove & fuel', 'Plates, bowls and utensils', 'Water filter', 'Backup filter', 'Hot gloves'].map((name) => ({ name })),
    { name: 'Kitchen utensils', notes: 'Spatula, tongs, serving spoon' },
  ],
  'Emergency Gear': [{ name: 'First aid kit', notes: 'Recommend more than one' }, { name: 'Satellite communication device' }, { name: 'Emergency fire kit' }],
  'Dog Gear': ['Dog PFD', 'Leash', 'Food bowl', 'Medication'].map((name) => ({ name })),
  'Packing Gear': [{ name: 'Kitchen barrel' }, { name: 'Food barrel' }, { name: '115 L dry bag' }],
};
const MOVE: Record<string, string> = { 'Camp gear': 'Camp Gear', Kitchen: 'Kitchen Gear' };
const TO_EMERGENCY = /^(First aid kit|Satellite messenger|Repair kit)/i;
/** Move a trip's gear into the v0.16 sections once, adding the new section items it doesn't have yet. */
export function migrateGear(store: { get: <T>(k: string, id: string) => T | undefined; put: (k: string, id: string, d: unknown) => void; patch: (k: string, id: string, d: Record<string, unknown>) => void; list: <T>(k: string) => (T & { id: string })[]; add: (k: string, d: unknown) => string }) {
  if (store.get('itin', 'gear16')) return;
  const gear = store.list<{ name: string; group: string; category: string }>('gear');
  for (const g of gear) {
    if (g.group !== 'communal') continue;
    if (TO_EMERGENCY.test(g.name)) store.patch('gear', g.id, { category: 'Emergency Gear' });
    else if (MOVE[g.category]) store.patch('gear', g.id, { category: MOVE[g.category] });
  }
  const has = (n: string) => gear.some((g) => g.name.toLowerCase() === n.toLowerCase() || (n === 'First aid kit' && /first aid kit/i.test(g.name)));
  let order = gear.length;
  for (const it of sectionSeeds()) if (!has(it.name)) store.add('gear', { ...it, order: order++ });
  store.put('itin', 'gear16', { at: Date.now() });
}
/** v0.17: Packing Gear replaces the blue barrels line in Camp Gear (note 116). */
export function migrateGear17(store: Parameters<typeof migrateGear>[0] & { remove: (k: string, id: string) => void }) {
  if (store.get('itin', 'gear17')) return;
  const gear = store.list<{ name: string; group: string; category: string }>('gear');
  for (const g of gear) if (g.group === 'communal' && /blue barrels/i.test(g.name)) store.remove('gear', g.id);
  let order = gear.length;
  for (const it of sectionSeeds().filter((x) => x.category === 'Packing Gear')) if (!gear.some((g) => g.name.toLowerCase() === it.name.toLowerCase())) store.add('gear', { ...it, order: order++ });
  store.put('itin', 'gear17', { at: Date.now() });
}
/** The shared-gear section items as gear seeds, with the app owner's changes to the defaults applied (v0.104). */
export const sectionSeeds = () => effectiveGear(Object.entries(SECTION_SEEDS).flatMap(([category, items]) => items.map((it) => ({ ...it, group: 'communal' as const, category }))));
export const PERSONAL_CATEGORIES = ['At the site', 'In the boat', 'Packing', 'Clothing', 'Rain and bugs', 'Personal items'];

export const GEAR: GearSeed[] = [
  // Communal: boats
  ...['Whitewater canoes', 'Spare paddle (one per boat)', 'Bailers with sponges', 'Painter ropes', 'Throw bags', 'Pin kit', 'Float bags / saddles', 'Two-way radios'].map((name) => ({ name, group: 'communal' as const, category: 'Boats' })),
  // Communal: camp gear
  ...['Tarps', 'Ropes', 'Axe', 'Saw', 'Gravity water filter', 'First aid kit', 'Satellite messenger (inReach)', 'Solar charger and batteries', 'Blue barrels with harnesses', 'Group tent', 'Trowel and toilet paper', 'Musical instruments'].map((name) => ({ name, group: 'communal' as const, category: 'Camp gear' })),
  // Communal: kitchen
  ...['Plates, bowls, spoons, forks for all', 'Coffee mugs', 'Cooking utensils', 'Pots and frying pan', 'Wash basin, soap, scrubber', 'Canister stove + fuel', 'Liquid fuel stove + fuel', 'Biolite stove', 'Coffee kit', 'Barrel cooler bag', 'Oil, salt, spices kit'].map((name) => ({ name, group: 'communal' as const, category: 'Kitchen' })),
  // Personal
  { name: 'Drive-home bag', group: 'personal', category: 'At the site', notes: 'Everything you need so canoe bags don’t get unpacked; clothes to drive home in.' },
  { name: 'Headlamp + extra batteries', group: 'personal', category: 'At the site' },
  { name: 'Water bottle (with a loop)', group: 'personal', category: 'At the site' },
  { name: 'Sleeping bag', group: 'personal', category: 'At the site' },
  { name: 'Sleeping mat', group: 'personal', category: 'At the site' },
  { name: 'Pillow', group: 'personal', category: 'At the site' },
  { name: 'Tent or a place in a tent', group: 'personal', category: 'At the site' },
  { name: 'Belt knife', group: 'personal', category: 'At the site' },
  { name: 'PFD', group: 'personal', category: 'In the boat' },
  { name: 'Helmet', group: 'personal', category: 'In the boat' },
  { name: 'Whistle on PFD', group: 'personal', category: 'In the boat' },
  { name: 'River knife', group: 'personal', category: 'In the boat' },
  { name: 'Paddle', group: 'personal', category: 'In the boat' },
  { name: 'Small accessible dry bag', group: 'personal', category: 'In the boat' },
  // v0.110: each paddler packs in their own barrels; the group Packing Gear list is gone.
  { name: '60 L barrel', group: 'personal', category: 'Packing' },
  { name: '30 L barrel', group: 'personal', category: 'Packing' },
  { name: 'Large dry bag for soft gear', group: 'personal', category: 'Clothing' },
  { name: 'Cold-weather paddling clothes', group: 'personal', category: 'Clothing' },
  { name: 'Toe-protected water shoes', group: 'personal', category: 'Clothing' },
  { name: 'Warm evening clothes (down jacket)', group: 'personal', category: 'Clothing' },
  { name: 'Warm camp shoes', group: 'personal', category: 'Clothing' },
  { name: 'Wool socks', group: 'personal', category: 'Clothing' },
  { name: 'Sun hat (+ backup)', group: 'personal', category: 'Clothing' },
  { name: 'Sunglasses', group: 'personal', category: 'Clothing' },
  { name: 'Rain jacket', group: 'personal', category: 'Rain and bugs' },
  { name: 'Rain pants', group: 'personal', category: 'Rain and bugs' },
  { name: 'Neoprene gloves', group: 'personal', category: 'Rain and bugs' },
  { name: 'Neoprene socks', group: 'personal', category: 'Rain and bugs' },
  { name: 'Bug spray', group: 'personal', category: 'Rain and bugs' },
  { name: 'Head net or bug jacket', group: 'personal', category: 'Rain and bugs' },
  { name: 'Toiletries and medications', group: 'personal', category: 'Personal items' },
  { name: 'Sunscreen', group: 'personal', category: 'Personal items' },
];

export const SLOTS = ['Breakfast', 'Lunch', 'Supper', 'Dessert'] as const;

/** General Pantry: the kitchen basics every meal draws on, listed once at the top of the menu. */
export const DEFAULT_PANTRY = ['Salt and pepper', 'Cooking oil', 'Butter or ghee', 'Spice kit', 'Hot sauce', 'Coffee', 'Tea and hot chocolate', 'Sugar and honey', 'Powdered milk or creamer', 'Drink mix'];

/** Records for a brand-new trip. `sample` fills it with the Petawawa 2026 example. */
/** Every wording the app has ever started a trip with, for telling default items from the crew's own (v0.104). */
export const BAKED_GEAR = () => [...GEAR.map((g) => g.name), ...Object.values(SECTION_SEEDS).flat().map((g) => g.name)];
export const BAKED_TASKS = ['Check parking and day-use permits', 'Book backcountry permits', 'Book shuttle', 'Check water level the week before', 'Pick cooks for each meal on the Menu tab', 'Dehydrate meals', 'Confirm vehicles and boat racks', 'Everyone: review the Whitewater Handbook and the safety skills list'];

export function newTripRecords(opts: { name: string; riverId: string; routeId: string; start?: string; days: number; sample: boolean }) {
  const recs: { kind: string; id?: string; data: any }[] = [];
  recs.push({ kind: 'meta', id: 'trip', data: { plannerId: '', name: opts.name, riverId: opts.riverId, routeId: opts.routeId, startDate: opts.start || '', days: opts.days, slots: [...SLOTS] } });
  PLAN_SECTIONS.forEach((s) => recs.push({ kind: 'section', id: s.key, data: { body: '' } }));
  effectiveGear(GEAR).forEach((g, i) => recs.push({ kind: 'gear', data: { ...g, order: i } }));

  if (!opts.sample) return recs;

  const people = ['Bill', 'Cale', 'Fergus', 'Brent', 'Jacob', 'Stefan'].map((name) => ({ id: uid(), name }));
  people.forEach((p) => recs.push({ kind: 'person', id: p.id, data: { name: p.name } }));
  const P = Object.fromEntries(people.map((p) => [p.name, p.id]));
  recs[0].data.plannerId = P.Jacob;

  const body: Record<string, string> = {
    route: 'Lake Travers to McManus Lake.',
    resources: 'More info and water levels: https://www.splitrockoutdoors.ca/routes/petawawa\nReview the Split Rock Handbook: https://www.splitrockoutdoors.ca/handbook\nWe will review safety each day at Bob’s.',
    itinerary: 'Meet at Bob’s Kitchen on Saturday or Sunday. Depart Madawaska River Monday morning; possible stop in Petawawa for boat storage at Jacob’s brother’s house.\nLake Travers shuttle set-up and departure.',
    prep: '',
    mealIdeas: 'Breakfast, last day: loaded quick oats (Bill).',
    otherFood: 'Basic kitchen items (spices, butter, oil, salt): Jacob\nCoffee: everyone\nSnacks: everyone\nBooze: everyone',
    gearTalk: 'Axe/saw?',
  };
  Object.entries(body).forEach(([k, v]) => recs.push({ kind: 'section', id: k, data: { body: v } }));

  recs.push({ kind: 'itin', id: 'setup', data: {
    putIn: { text: 'Lake Travers Access Point 23, Algonquin Park', lat: 45.9555, lng: -78.0742 },
    shuttle: 'yes', selfShuttle: 'no',
    accom: 'yes', accomType: "Staying at a friend's", accomPlace: { text: "Bob's Kitchen, Madawaska River" },
    meet: 'yes', meetPlace: { text: "Bob's Kitchen, Madawaska River" },
    answeredBy: {},
  } });
  // Boats: two tandems, one paddler still looking for a seat, one who hasn't answered.
  const boat = (who: string, data: object) => recs.push({ kind: 'boatAns', id: P[who], data });
  boat('Jacob', { bringing: 'yes', boatType: 'Tandem canoe', outfitted: 'yes', inspected: 'yes', needRepairs: 'no' });
  boat('Bill', { bringing: 'yes', boatType: 'Tandem canoe', outfitted: 'no', cages: 'yes', floatBags: 'yes', kneelingPads: 'yes', thighStraps: 'no', inspected: 'yes', needRepairs: 'yes', repairs: [{ id: uid(), text: 'Patch the stern skid plate' }] });
  boat('Stefan', { bringing: 'no', hasSpace: 'yes', withPerson: P.Jacob });
  boat('Brent', { bringing: 'no', hasSpace: 'yes', withPerson: P.Bill });
  boat('Cale', { bringing: 'no', hasSpace: 'no' });
  ['Book backcountry permits', 'Book shuttle', 'Check water level the week before', 'Dehydrate meals', 'Confirm vehicles and boat racks'].forEach((t, i) =>
    recs.push({ kind: 'task', data: { text: t, assignee: i === 0 ? P.Jacob : '', done: i === 0, order: i } }),
  );

  // Menu from the template (day index 0 = first river day).
  const meals: [number, string, string | null, string, string[]][] = [
    [0, 'Breakfast', 'bacon-eggs-hash', '', ['Cale']],
    [0, 'Lunch', 'wraps-lunch', 'DIY', []],
    [0, 'Supper', 'birria-tacos', '', ['Bill']],
    [0, 'Dessert', 'smores-bannock', '', ['Jacob']],
    [1, 'Breakfast', 'pancakes-sausage', '', ['Cale']],
    [1, 'Lunch', 'wraps-lunch', 'DIY', []],
    [1, 'Supper', 'pasta', '', ['Jacob', 'Stefan']],
    [2, 'Lunch', 'wraps-lunch', 'DIY', []],
    [2, 'Supper', 'indian-curry', '', ['Jacob', 'Stefan']],
    [3, 'Breakfast', 'loaded-oats', '', ['Bill']],
    [3, 'Lunch', 'wraps-lunch', 'DIY', []],
  ];
  meals.forEach(([day, slot, recipeId, title, cooks]) => recs.push({ kind: 'meal', id: `${day}-${slot}`, data: { day, slot, recipeId, title, cooks: cooks.map((c) => P[c]) } }));

  // Who's bringing what (from "Gear talk").
  const bring: Record<string, string[]> = {
    Bill: ['Gravity water filter', 'Canister stove + fuel', 'Tarps', 'Throw bags', 'Painter ropes', 'Pin kit'],
    Jacob: ['Plates, bowls, spoons, forks for all', 'Cooking utensils', 'Wash basin, soap, scrubber', 'Biolite stove', 'Coffee kit', 'Oil, salt, spices kit', 'Tarps', 'Ropes', 'Musical instruments', 'Bailers with sponges', 'Painter ropes', 'Solar charger and batteries', 'Barrel cooler bag', 'Blue barrels with harnesses', 'Throw bags', 'Two-way radios'],
    Stefan: ['Gravity water filter', 'Saw'],
    Cale: ['Saw', 'Axe', 'Satellite messenger (inReach)', 'Liquid fuel stove + fuel', 'First aid kit'],
  };
  const gearRecs = recs.filter((r) => r.kind === 'gear');
  gearRecs.forEach((r) => (r.id = r.id || uid()));
  for (const [who, items] of Object.entries(bring))
    for (const item of items) {
      const g = gearRecs.find((r) => r.data.name === item);
      if (g) recs.push({ kind: 'gearStatus', id: `${g.id}:${P[who]}`, data: { gearId: g.id, personId: P[who], status: 'have' } });
    }
  const headlamp = gearRecs.find((r) => r.data.name.startsWith('Headlamp'))!;
  const helmet = gearRecs.find((r) => r.data.name === 'Helmet')!;
  const pillow = gearRecs.find((r) => r.data.name === 'Pillow')!;
  recs.push({ kind: 'gearStatus', id: `${headlamp.id}:${P.Bill}`, data: { gearId: headlamp.id, personId: P.Bill, status: 'lend', spare: 2 } });
  recs.push({ kind: 'gearStatus', id: `${helmet.id}:${P.Bill}`, data: { gearId: helmet.id, personId: P.Bill, status: 'lend', spare: 2 } });
  recs.push({ kind: 'gearStatus', id: `${pillow.id}:${P.Bill}`, data: { gearId: pillow.id, personId: P.Bill, status: 'lend', spare: 2 } });
  recs.push({ kind: 'gearStatus', id: `${helmet.id}:${P.Fergus}`, data: { gearId: helmet.id, personId: P.Fergus, status: 'borrow' } });

  recs.push({ kind: 'receipt', data: { desc: 'Campsites (backcountry permits)', amount: 234.73, paidBy: P.Jacob, enteredBy: P.Jacob, date: opts.start || '', category: 'Campsites', split: people.map((p) => p.id) } });
  recs.push({ kind: 'note', data: { title: 'Safety review', body: 'We will review safety each day at Bob’s. See the skills review list on the Plan tab.', author: P.Jacob, created: new Date().toISOString() } });
  return recs;
}

/**
 * The starter plan Create Trip fills in (the same template the example trip uses, sized to this trip):
 * a menu for every day on the water, prep tasks, and the info sections. Cooks are left for the crew to pick.
 */
export function starterRecords(opts: { days: number; dayTrip: boolean; shuttle: boolean; routeUrl: string; handbookUrl: string }) {
  const recs: { kind: string; id?: string; data: any }[] = [];
  const B = ['bacon-eggs-hash', 'pancakes-sausage'];
  const S = ['birria-tacos', 'pasta', 'indian-curry', 'chili'];
  const D = ['smores-bannock', 'cheesecake'];
  // A new trip's menu starts empty (v0.43): the crew plans its own meals. Only the meals that fall
  // on the road (breakfast before the put-in, supper after the take-out) are marked as such.
  const meal = (_day: number, _slot: string, _recipeId: string, _title = '') => undefined;
  void B; void S; void D;
  if (opts.dayTrip) meal(0, 'Lunch', 'wraps-lunch', 'DIY');
  else {
    const last = opts.days - 1;
    for (let d = 0; d <= last; d++) {
      // First day: breakfast is before the put-in. Last day: breakfast and lunch, then off the water.
      if (d > 0) meal(d, 'Breakfast', d === last ? 'loaded-oats' : B[(d - 1) % B.length]);
      else recs.push({ kind: 'meal', id: `0-Breakfast`, data: { day: 0, slot: 'Breakfast', cooks: [], skip: 'road' } });
      meal(d, 'Lunch', 'wraps-lunch', 'DIY');
      if (d < last) { meal(d, 'Supper', S[d % S.length]); meal(d, 'Dessert', D[d % D.length]); }
      else {
        recs.push({ kind: 'meal', id: `${d}-Supper`, data: { day: d, slot: 'Supper', cooks: [], skip: 'road' } });
        recs.push({ kind: 'meal', id: `${d}-Dessert`, data: { day: d, slot: 'Dessert', cooks: [], skip: 'none' } });
      }
    }
  }
  const tasks = effectiveTexts('task', [
    opts.dayTrip ? 'Check parking and day-use permits' : 'Book backcountry permits',
    ...(opts.shuttle ? ['Book shuttle'] : []),
    'Check water level the week before',
    'Pick cooks for each meal on the Menu tab',
    ...(opts.dayTrip ? [] : ['Dehydrate meals']),
    'Confirm vehicles and boat racks',
    'Everyone: review the Whitewater Handbook and the safety skills list',
  ]);
  tasks.forEach((text, i) => recs.push({ kind: 'task', data: { text, assignee: '', done: false, order: 100 + i } }));
  recs.push({ kind: 'section', id: 'resources', data: { body: `More info and water levels: ${opts.routeUrl}\nReview the Split Rock Handbook: ${opts.handbookUrl}` } });
  effectiveTexts('pantry', DEFAULT_PANTRY).forEach((name, i) => recs.push({ kind: 'pantry', data: { list: 'pantry', name, qty: '', order: i } }));
  recs.push({ kind: 'section', id: 'otherFood', data: { body: 'Basic kitchen items (spices, butter, oil, salt):\nCoffee:\nSnacks: everyone\nDrinks: everyone' } });
  return recs;
}

/**
 * Whether a gear item shows on the trip's lists (v0.105): children's gear only while children are
 * coming, dog gear only while dogs are, and no group "Repair kit" line (repair kits have their own
 * bar, from paddlers' profiles). The Gear page and the trip home ring both use this.
 */
/**
 * Gear that only belongs on whitewater (v0.110): left off the lists on a flatwater trip.
 * Throw bags, bailers and painters stay: they're useful on any canoe trip.
 */
export const WHITEWATER_ONLY = /^(helmet|child helmet|river knife|pin kit|float bags?|float bags \/ saddles|flotation|thigh straps?|neoprene (gloves|socks)|whitewater canoes)\b/i;
export const gearShown = (g: { name: string; group?: string; category?: string; removed?: boolean }, meta: { children?: string; dogs?: string; paddling?: string }, kids: number, dogs: number) =>
  !g.removed
  && !(g.category === 'Children' && !(meta.children === 'yes' || kids > 0))
  && !((g.category === 'Dog Gear' || g.category === 'Dogs') && !(meta.dogs === 'yes' || dogs > 0))
  && !(g.group === 'communal' && /^repair kit/i.test(g.name.trim()))
  && !(g.group === 'communal' && g.category === 'Packing Gear')
  && !(meta.paddling === 'Flat Water' && WHITEWATER_ONLY.test(g.name.trim()));
