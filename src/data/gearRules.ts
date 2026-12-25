/**
 * Recommended numbers for shared gear, worked out from group size (v0.17, notes 115 and 116).
 *
 * This is a first version kept in the app. The plan is to move it to a gear list document we control
 * (one row per item: section, item, how many for each group size, season, notes) that the app reads,
 * so the lists can be refined without a new app version.
 *
 * `n` is the number of people on the trip (paddlers plus children).
 */
export type GearRule = { name: string; section: string; qty: (n: number) => number; note?: string };

const per = (k: number) => (n: number) => Math.max(1, Math.ceil(n / k));
const one = () => 1;

export const GEAR_RULES: GearRule[] = [
  // Kitchen Gear: sized to the group
  { name: 'Pots', section: 'Kitchen Gear', qty: (n) => (n <= 4 ? 2 : n <= 8 ? 3 : 4), note: 'Nesting set; one large pot for 6 or more' },
  { name: 'Frying pan', section: 'Kitchen Gear', qty: (n) => (n <= 6 ? 1 : 2) },
  { name: 'Kettle', section: 'Kitchen Gear', qty: (n) => (n <= 8 ? 1 : 2) },
  { name: 'Stove & fuel', section: 'Kitchen Gear', qty: per(4), note: 'One burner for about 4 people' },
  { name: 'Backup stove & fuel', section: 'Kitchen Gear', qty: one },
  { name: 'Water filter', section: 'Kitchen Gear', qty: per(6), note: 'Gravity filter, one per 6 people' },
  { name: 'Backup filter', section: 'Kitchen Gear', qty: one, note: 'Or purification tablets' },
  { name: 'Wash basin, soap and dishtowels', section: 'Kitchen Gear', qty: one },
  { name: 'Hot gloves', section: 'Kitchen Gear', qty: (n) => (n <= 6 ? 1 : 2) },
  { name: 'Kitchen utensils', section: 'Kitchen Gear', qty: one },
  // Emergency Gear
  { name: 'First aid kit', section: 'Emergency Gear', qty: (n) => Math.max(2, Math.ceil(n / 4)), note: 'More than one on a group trip' },
  { name: 'Satellite communication device', section: 'Emergency Gear', qty: one },
  { name: 'Repair kit', section: 'Emergency Gear', qty: one },
  { name: 'Emergency fire kit', section: 'Emergency Gear', qty: one },
  // Packing Gear (note 116): 2 people = 1 kitchen barrel, 1 food barrel, one 115 L bag; each extra person adds a 115 L bag.
  { name: 'Kitchen barrel', section: 'Packing Gear', qty: per(6), note: '60 L barrel with harness' },
  { name: 'Food barrel', section: 'Packing Gear', qty: per(4), note: '60 L barrel with harness' },
  { name: '115 L dry bag', section: 'Packing Gear', qty: (n) => Math.max(1, n - 1), note: 'Shared soft gear: tents, tarps, group kit' },
];

export const ruleFor = (name: string) => {
  const k = name.toLowerCase().trim();
  return GEAR_RULES.find((r) => r.name.toLowerCase() === k);
};

/**
 * How many of a shared item the group needs (v0.88): the number someone set, else the menu's count,
 * else the group-size rule, else the list's own number. The Gear page and the trip home progress
 * ring both use this, so "covered" means the same thing in both places.
 */
export const recommendedQty = (g: { name: string; need?: number; qty?: number; fromMenu?: boolean }, groupSize: number) =>
  g.need ?? (g.fromMenu ? g.qty : undefined) ?? ruleFor(g.name)?.qty(groupSize) ?? g.qty ?? 1;
