/**
 * Starter recipe database. Placeholder until the Split Rock cooking manual is released:
 * each recipe can carry a `manualUrl` that will point to its page in the manual.
 *
 * Quantities are for `serves` people and are scaled to the group size in the menu planner.
 * `type: 'grocery'` = buy for this trip; `type: 'staple'` = usually on hand in the kitchen kit.
 */
export type Ingredient = { name: string; qty: number; unit: string; type: 'grocery' | 'staple'; note?: string };
export type Recipe = {
  id: string;
  name: string;
  meal: ('Breakfast' | 'Lunch' | 'Supper' | 'Dessert' | 'Snack')[];
  serves: number;
  /** A line or two about the dish (v0.117). */
  description?: string;
  prepAtHome?: string;
  ingredients: Ingredient[];
  gear: string[];
  steps: string[];
  tips?: string;
  manualUrl?: string;
  custom?: boolean;
  /** Who added it (v0.117): their profile id, or trip person id, and name. They and leaders can edit it. */
  by?: string;
  byName?: string;
  edited?: string;
};

export const COOKING_MANUAL_URL = 'https://www.splitrockoutdoors.ca/'; // placeholder until the manual is live

export const RECIPES: Recipe[] = [
  {
    id: 'bacon-eggs-hash', name: 'Bacon, eggs and hashbrowns', meal: ['Breakfast'], serves: 6,
    prepAtHome: 'Crack eggs into a leak-proof bottle (keeps 2 days cool). Pre-cook bacon to save fuel if you like.',
    ingredients: [
      { name: 'Dried hashbrowns', qty: 2, unit: 'cartons', type: 'grocery' },
      { name: 'Bacon', qty: 2, unit: 'packs', type: 'grocery' },
      { name: 'Eggs', qty: 12, unit: '', type: 'grocery' },
      { name: 'Onion', qty: 1, unit: '', type: 'grocery' },
      { name: 'Ketchup', qty: 1, unit: 'squeeze bottle', type: 'grocery' },
      { name: 'Butter', qty: 3, unit: 'tbsp', type: 'staple' },
      { name: 'Oil', qty: 2, unit: 'tbsp', type: 'staple' },
      { name: 'Salt and pepper', qty: 1, unit: 'pinch', type: 'staple' },
    ],
    gear: ['Large frying pan', 'Pot for rehydrating', 'Spatula', 'Stove + fuel'],
    steps: [
      'Rehydrate hashbrowns in hot water for 10 to 15 minutes, then drain well.',
      'Fry bacon in batches; keep warm in a covered pot. Leave some fat in the pan.',
      'Fry diced onion in the bacon fat, add hashbrowns, press flat and crisp both sides.',
      'Scramble eggs with butter on low heat. Season and serve.',
    ],
  },
  {
    id: 'pancakes-sausage', name: 'Pancakes and cured sausage', meal: ['Breakfast'], serves: 6,
    ingredients: [
      { name: 'Kodiak pancake mix', qty: 1, unit: 'box', type: 'grocery' },
      { name: 'Cured sausage', qty: 2, unit: 'links', type: 'grocery' },
      { name: 'Maple syrup', qty: 500, unit: 'ml', type: 'grocery', note: 'Decant into a Nalgene' },
      { name: 'Butter', qty: 4, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Large frying pan or griddle', 'Mixing bowl or bag', 'Spatula', 'Stove + fuel'],
    steps: ['Mix pancake mix with water to a pourable batter.', 'Slice and brown the sausage; set aside.', 'Butter the pan, cook pancakes on medium-low until bubbles pop, flip.', 'Serve with warm syrup and sausage.'],
  },
  {
    id: 'loaded-oats', name: 'Loaded quick oats', meal: ['Breakfast'], serves: 6,
    prepAtHome: 'Pre-bag oats with brown sugar, milk powder, dried fruit and nuts.',
    ingredients: [
      { name: 'Quick oats', qty: 6, unit: 'cups', type: 'grocery' },
      { name: 'Milk powder', qty: 1, unit: 'cup', type: 'grocery' },
      { name: 'Dried fruit mix', qty: 2, unit: 'cups', type: 'grocery' },
      { name: 'Nuts / seeds', qty: 1.5, unit: 'cups', type: 'grocery' },
      { name: 'Brown sugar', qty: 0.75, unit: 'cup', type: 'grocery' },
      { name: 'Peanut butter', qty: 0.5, unit: 'cup', type: 'staple' },
      { name: 'Cinnamon', qty: 1, unit: 'tsp', type: 'staple' },
    ],
    gear: ['Large pot', 'Stove + fuel', 'Ladle'],
    steps: ['Boil about 12 cups of water.', 'Stir in the pre-mixed bag; cover and let stand 3 minutes.', 'Top with peanut butter.'],
  },
  {
    id: 'birria-tacos', name: 'Smoked pork (birria-style) tacos', meal: ['Supper'], serves: 6,
    prepAtHome: 'Smoke and dehydrate the pork; dehydrate refried beans and rice; vacuum-seal.',
    ingredients: [
      { name: 'Tortillas', qty: 18, unit: '', type: 'grocery' },
      { name: 'Smoked pork, dehydrated', qty: 1, unit: 'bag', type: 'grocery' },
      { name: 'Refried beans, dehydrated', qty: 1, unit: 'bag', type: 'grocery' },
      { name: 'Rice, dehydrated', qty: 1, unit: 'bag', type: 'grocery' },
      { name: 'Avocado', qty: 3, unit: '', type: 'grocery' },
      { name: 'Cilantro', qty: 1, unit: 'bunch', type: 'grocery' },
      { name: 'Red onion', qty: 1, unit: '', type: 'grocery' },
      { name: 'Manchego cheese', qty: 250, unit: 'g', type: 'grocery' },
      { name: 'Hot sauce', qty: 1, unit: 'bottle', type: 'grocery' },
      { name: 'Oil', qty: 2, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Two pots', 'Frying pan', 'Cutting board + knife', 'Stove + fuel'],
    steps: ['Rehydrate pork, beans and rice separately in hot water (15 to 20 minutes).', 'Warm the pork in a little oil until edges crisp.', 'Warm tortillas in a dry pan.', 'Chop onion, cilantro and avocado; slice cheese. Build tacos.'],
  },
  {
    id: 'chili', name: 'Brent’s chili', meal: ['Supper'], serves: 6,
    prepAtHome: 'Make chili at home, dehydrate or freeze flat in a bag (frozen works as an ice pack for night 1).',
    ingredients: [
      { name: 'Chili (frozen or dehydrated)', qty: 1, unit: 'batch', type: 'grocery' },
      { name: 'Cheddar', qty: 250, unit: 'g', type: 'grocery' },
      { name: 'Bread or tortilla chips', qty: 1, unit: 'bag', type: 'grocery' },
      { name: 'Oil', qty: 1, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Large pot', 'Ladle', 'Stove + fuel'],
    steps: ['Thaw or rehydrate the chili.', 'Heat slowly, stirring so it does not burn.', 'Top with cheese and serve with bread or chips.'],
  },
  {
    id: 'pasta', name: 'Pasta with sausage and tomato sauce', meal: ['Supper'], serves: 6,
    ingredients: [
      { name: 'Pasta', qty: 900, unit: 'g', type: 'grocery' },
      { name: 'Tomato sauce (dehydrated or jar decanted)', qty: 1, unit: 'L', type: 'grocery' },
      { name: 'Cured sausage or pepperoni', qty: 300, unit: 'g', type: 'grocery' },
      { name: 'Parmesan', qty: 200, unit: 'g', type: 'grocery' },
      { name: 'Garlic', qty: 1, unit: 'head', type: 'grocery' },
      { name: 'Olive oil', qty: 3, unit: 'tbsp', type: 'staple' },
      { name: 'Italian seasoning', qty: 1, unit: 'tbsp', type: 'staple' },
      { name: 'Salt', qty: 1, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Large pot', 'Second pot or pan for sauce', 'Strainer or pot lid', 'Stove + fuel'],
    steps: ['Boil salted water and cook pasta.', 'Meanwhile fry sliced sausage and garlic in oil, add sauce and seasoning, simmer.', 'Drain pasta (strain greywater 200 m from water), toss with sauce, top with parmesan.'],
  },
  {
    id: 'indian-curry', name: 'Butter chicken and rice', meal: ['Supper'], serves: 6,
    prepAtHome: 'Dehydrate cooked chicken and sauce, or bring retort pouches.',
    ingredients: [
      { name: 'Basmati rice (instant)', qty: 4, unit: 'cups', type: 'grocery' },
      { name: 'Butter chicken sauce', qty: 2, unit: 'pouches', type: 'grocery' },
      { name: 'Chicken (canned or dehydrated)', qty: 3, unit: 'cans', type: 'grocery' },
      { name: 'Naan', qty: 6, unit: '', type: 'grocery' },
      { name: 'Butter', qty: 2, unit: 'tbsp', type: 'staple' },
      { name: 'Garam masala', qty: 1, unit: 'tsp', type: 'staple' },
    ],
    gear: ['Two pots', 'Frying pan for naan', 'Stove + fuel'],
    steps: ['Cook rice.', 'Heat sauce with chicken and a little butter and garam masala.', 'Warm naan in a buttered pan. Serve.'],
  },
  {
    id: 'wraps-lunch', name: 'DIY wraps', meal: ['Lunch'], serves: 6,
    ingredients: [
      { name: 'Tortillas', qty: 12, unit: '', type: 'grocery' },
      { name: 'Hard salami', qty: 300, unit: 'g', type: 'grocery' },
      { name: 'Hard cheese', qty: 300, unit: 'g', type: 'grocery' },
      { name: 'Hummus (powder or squeeze)', qty: 1, unit: 'pack', type: 'grocery' },
      { name: 'Peanut butter', qty: 0.5, unit: 'cup', type: 'staple' },
    ],
    gear: ['Knife', 'Cutting board'],
    steps: ['Lay everything out on a lid at the lunch stop; everyone builds their own.'],
  },
  {
    id: 'smores-bannock', name: 'Cinnamon bannock', meal: ['Dessert'], serves: 6,
    prepAtHome: 'Pre-mix flour, baking powder, salt, sugar and milk powder in a bag.',
    ingredients: [
      { name: 'Bannock mix (flour, baking powder, milk powder, sugar)', qty: 1, unit: 'bag', type: 'grocery' },
      { name: 'Cinnamon sugar', qty: 0.25, unit: 'cup', type: 'grocery' },
      { name: 'Butter', qty: 4, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Frying pan', 'Stove or fire'],
    steps: ['Add water to the bag and knead to a soft dough.', 'Flatten into cakes and fry in butter on low heat, 6 to 8 minutes per side.', 'Dust with cinnamon sugar.'],
  },
  {
    id: 'cheesecake', name: 'No-bake cheesecake', meal: ['Dessert'], serves: 6,
    ingredients: [
      { name: 'No-bake cheesecake kit', qty: 1, unit: 'box', type: 'grocery' },
      { name: 'Milk powder', qty: 0.5, unit: 'cup', type: 'grocery' },
      { name: 'Butter', qty: 3, unit: 'tbsp', type: 'staple' },
    ],
    gear: ['Mixing bowl', 'Spoon'],
    steps: ['Mix the crust with melted butter and press into a bowl.', 'Whisk filling with cold river water and milk powder; spoon over crust.', 'Chill in the river in a sealed container for 30 minutes.'],
  },
];
