/** Boat types and outfitting. Later: a list of models from the major canoe manufacturers. */
export type BoatType = 'Tandem canoe' | 'Solo canoe' | 'Kayak';
export const BOAT_TYPES: { id: BoatType; seats: ('bow' | 'stern' | 'solo')[]; canoe: boolean }[] = [
  { id: 'Tandem canoe', seats: ['bow', 'stern'], canoe: true },
  { id: 'Solo canoe', seats: ['solo'], canoe: true },
  { id: 'Kayak', seats: ['solo'], canoe: false },
];
export const seatsOf = (t?: string) => BOAT_TYPES.find((b) => b.id === t)?.seats || [];
export const isCanoe = (t?: string) => !!BOAT_TYPES.find((b) => b.id === t)?.canoe;

/** Placeholder definition until Split Rock writes its own. */
export const FULLY_OUTFITTED =
  'Fully outfitted (draft definition): flotation cages or lacing, float bags filling the open ends, kneeling pads, thigh straps, and painter lines bow and stern.';

export const OUTFIT_ITEMS = [
  { id: 'cages', label: 'Do you have cages for flotation?' },
  { id: 'floatBags', label: 'Do you have float bags?' },
  { id: 'kneelingPads', label: 'Do you have kneeling pads?' },
  { id: 'thighStraps', label: 'Do you have thigh straps?' },
] as const;
export const OUTFIT_SHORT: Record<string, string> = { cages: 'flotation cages', floatBags: 'float bags', kneelingPads: 'kneeling pads', thighStraps: 'thigh straps' };
