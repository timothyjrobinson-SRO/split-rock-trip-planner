/** Options for paddler profiles. Edit these lists to tweak the profile form. */

export const SKILL_LEVELS = [
  { id: 'new', label: 'New to whitewater', detail: 'Flatwater only, or never paddled moving water.' },
  { id: 'novice', label: 'Novice', detail: 'Some swifts and C1. Learning eddy turns and ferries with help.' },
  { id: 'intermediate', label: 'Intermediate', detail: 'Comfortable on C2. Reliable eddy turns, ferries, scouting with the group.' },
  { id: 'advanced', label: 'Advanced', detail: 'Comfortable on C3. Reads water, picks lines, can lead a boat through.' },
  { id: 'expert', label: 'Expert / trip leader', detail: 'C3-C4, leads groups, runs safety and rescue.' },
];

export const CLASSES = ['Flatwater', 'Swifts', 'C1', 'C2', 'C3', 'C4'];

export const SKILLS = [
  'Reading water and picking lines',
  'Eddy turns (in and out)',
  'Front and back ferries',
  'Back paddling / slowing down',
  'Scouting rapids',
  'Lining and tracking',
  'Self-rescue and swimming position',
  'Throwing a throw bag',
  'Boat-over-boat / canoe rescue',
  'Pin and wrap recovery (Z-drag)',
  'Map and compass navigation',
  'Fire, tarp and camp craft',
];

export type CertDef = { id: string; label: string; group: string; levels?: string[]; hasExpiry?: boolean };

export const CERTS: CertDef[] = [
  // Rescue
  { id: 'swr', label: 'Swiftwater / Whitewater Rescue (Rescue 3 SRT, WRT, ORCA SWR)', group: 'Rescue', levels: ['Awareness', 'Technician', 'Advanced', 'Instructor'], hasExpiry: true },
  { id: 'rope', label: 'Rope / technical rescue', group: 'Rescue', hasExpiry: true },
  { id: 'lifesaving', label: 'Lifesaving (Bronze Cross, NLS, lifeguard)', group: 'Rescue', hasExpiry: true },
  // Medical
  { id: 'firstaid', label: 'First Aid + CPR', group: 'First aid', levels: ['Emergency', 'Standard'], hasExpiry: true },
  { id: 'wfa', label: 'Wilderness First Aid (WFA, 16 to 40 hr)', group: 'First aid', hasExpiry: true },
  { id: 'wfr', label: 'Wilderness First Responder (WFR, 70 to 80 hr)', group: 'First aid', hasExpiry: true },
  { id: 'wemt', label: 'Wilderness EMT / paramedic / nurse / physician', group: 'First aid', hasExpiry: true },
  // Paddling
  { id: 'orca-canoe', label: 'ORCA canoe (moving water / whitewater)', group: 'Paddling', levels: ['Intro to Moving Water', 'Moving Water 1', 'Moving Water 2', 'Whitewater 1', 'Whitewater 2', 'Whitewater 3'] },
  { id: 'pc-canoe', label: 'Paddle Canada canoe', group: 'Paddling', levels: ['Lake Canoe', 'Moving Water Canoe', 'Canoe Tripping', 'Whitewater'] },
  { id: 'aca', label: 'ACA canoe / swiftwater', group: 'Paddling' },
  { id: 'pcoc', label: 'Pleasure Craft Operator Card', group: 'Paddling' },
  // Instructor
  { id: 'orca-instr', label: 'ORCA instructor', group: 'Instructor', levels: ['Moving Water', 'Whitewater', 'Instructor Trainer'], hasExpiry: true },
  { id: 'pc-instr', label: 'Paddle Canada instructor', group: 'Instructor', levels: ['Lake', 'Moving Water', 'Tripping', 'Instructor Trainer'], hasExpiry: true },
  { id: 'rescue-instr', label: 'Rescue instructor (SWR / WRT)', group: 'Instructor', hasExpiry: true },
  // Other
  { id: 'radio', label: 'Marine radio (ROC-M)', group: 'Other' },
  { id: 'guide', label: 'Professional guide / outdoor leadership', group: 'Other' },
];

export const SIDES = ['Left', 'Right', 'Either'];
export const POSITIONS = [
  { id: 'solo', label: 'Solo' },
  { id: 'stern', label: 'Tandem stern' },
  { id: 'bow', label: 'Tandem bow' },
];
export const PREF_LEVELS = ['Prefer', 'Happy to', 'Rather not'];

export const ROLES = [
  { id: 'planner', label: 'Planner', icon: '📋', detail: 'Permits, logistics, keeping everyone organized.' },
  { id: 'cartographer', label: 'Cartographer', icon: '🗺', detail: 'Maps, route finding, distances.' },
  { id: 'chef', label: 'Chef', icon: '🍳', detail: 'Menu planning and running the kitchen.' },
  { id: 'medic', label: 'Medic', icon: '⛑', detail: 'First aid kit and first response.' },
  { id: 'bard', label: 'Bard', icon: '🪕', detail: 'Music, stories, morale.' },
];

/** Tripping interests (v0.102): what someone enjoys doing on a trip. Replaced "Role on a camping trip". */
export const INTERESTS = ['Pre-planning', 'Cooking', 'Singing', 'Playing an instrument', 'Cartography', 'First aid', 'Bush craft'];

export const TRIP_PREFS: { id: string; label: string; options: string[] }[] = [
  { id: 'dayLength', label: 'Paddling days', options: ['Short days', 'No preference', 'Long days'] },
  { id: 'portages', label: 'Portages', options: ['Portage light', 'No preference', 'Portage heavy is fine'] },
  { id: 'whitewater', label: 'Whitewater', options: ['Mellow', 'Some challenge', 'Push my limits'] },
  { id: 'layover', label: 'Rest days', options: ['Want them', 'No preference', 'Keep moving'] },
  { id: 'mornings', label: 'Mornings', options: ['Early start', 'No preference', 'Slow mornings'] },
  { id: 'sleep', label: 'Sleeping', options: ['Tent', 'Hammock', 'Either', 'Under the stars', 'No preference'] },
];

/** Other (camping) gear on the optional part of the profile. Whitewater gear is in My Gear (myGear.ts), boats in My fleet. */
/** Kinds of satellite device (v0.17, note 97). */
export const SAT_KINDS = ['Satellite texting', 'Satellite communication device', 'Satellite phone'];

export const OWNED_GEAR: { id: string; label: string; match: string[]; communal?: boolean; detailHint?: string }[] = [
  { id: 'drysuit', label: 'Drysuit', match: ['Cold-weather paddling clothes'] },
  { id: 'wetsuit', label: 'Wetsuit', match: ['Cold-weather paddling clothes'] },
  { id: 'drybag', label: 'Dry bags / barrel', match: ['Large dry bag for soft gear'] },
  { id: 'tent', label: 'Tent', match: ['Tent or a place in a tent'] },
  { id: 'sleeping', label: 'Sleeping bag + mat', match: ['Sleeping bag', 'Sleeping mat'] },
  { id: 'stove', label: 'Stove', match: ['Canister stove + fuel'], communal: true },
  { id: 'filter', label: 'Water filter', match: ['Gravity water filter'], communal: true },
  { id: 'inreach', label: 'Satellite messenger', match: ['Satellite messenger (inReach)'], communal: true },
  { id: 'firstaidkit', label: 'First aid kit', match: ['First aid kit'], communal: true },
];
