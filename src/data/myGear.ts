/**
 * "My Gear": the whitewater gear questions on the profile. Each answer feeds the trip gear list:
 * Yes marks the matching trip item "Have it"; No marks it "Need to borrow" (several people should bring pin kits and throw bags too).
 * `trip` is the matching item on a trip's gear list (added to the trip if it isn't there yet).
 */
export const GEAR_HANDBOOK_URL = 'https://www.splitrockoutdoors.ca/handbook/whitewater-gear#h.dre85ouoqvyy';

export type MyGearItem = { id: string; label: string; trip: { name: string; group: 'personal' | 'communal'; category: string } };

export const MY_GEAR: MyGearItem[] = [
  { id: 'pfd', label: 'Whitewater PFD ("personal flotation device")', trip: { name: 'PFD', group: 'personal', category: 'In the boat' } },
  { id: 'helmet', label: 'Helmet', trip: { name: 'Helmet', group: 'personal', category: 'In the boat' } },
  { id: 'knife', label: 'River knife', trip: { name: 'River knife', group: 'personal', category: 'In the boat' } },
  { id: 'footwear', label: 'River appropriate footwear', trip: { name: 'Toe-protected water shoes', group: 'personal', category: 'Clothing' } },
  { id: 'paddle', label: 'Whitewater paddle', trip: { name: 'Paddle', group: 'personal', category: 'In the boat' } },
  { id: 'pinkit', label: 'Pin kit', trip: { name: 'Pin kit', group: 'communal', category: 'Boats' } },
  { id: 'throwbag', label: 'Throw bag', trip: { name: 'Throw bags', group: 'communal', category: 'Boats' } },
];
