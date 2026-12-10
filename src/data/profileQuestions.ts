/** Questions and answer lists for the mandatory profile. Edit the wording here. */

export const CRAFTS = ['Canoe', 'Kayak', 'Solo Canoe'] as const;
export type Craft = (typeof CRAFTS)[number];

export const NO_EXPERIENCE = 'I have no experience.';
export const SKILL_OPTIONS = [
  NO_EXPERIENCE,
  'Novice/Beginner (brand new to paddling)',
  'Advanced Beginner - Flat Water Only (have some experience paddling flat water)',
  'Advanced Beginner - Moving Water (have some experience paddling moving water)',
  'Intermediate - Flat Water (comfortable paddling flat water)',
  'Intermediate - Moving Water (have run rivers with swifts and Class I)',
  'Intermediate - White Water (have run moving water with rapids above Class I but am still learning)',
  'Advanced - Flat Water (have trip and big water experience)',
  'Advanced - White Water (considerable experience running Class III and above)',
  'Expert - White Water (formally trained, guide, or professional)',
];
export const EXPERT = SKILL_OPTIONS[SKILL_OPTIONS.length - 1];
/** "Intermediate - White Water (have run…)" → "Intermediate - White Water" */
export const shortSkill = (s?: string) => (!s || s === NO_EXPERIENCE ? 'No experience' : s.replace(/\s*\(.*\)\s*$/, ''));

export const TRIP_OPTIONS = [
  'No trip experience.',
  'I have camped, but not in the backcountry.',
  'I have tripped in the backcountry, but only on flat water or moving water with nothing above Class I.',
  'I have participated in an overnight whitewater trip (1-5 trips).',
  'I have been on numerous whitewater trips (5-10 trips).',
  'I have considerable experience with whitewater tripping (10+ trips).',
  'I have experience guiding and/or leading whitewater trips.',
];
/** Options c to g: backcountry tripping and up. */
export const hasBackcountry = (t?: string) => !!t && TRIP_OPTIONS.indexOf(t) >= 2;
export const TANDEM_EXP = ['Bow only', 'Stern only', 'Bow and stern experience'];
export const SIDE_OPTIONS = ['Right side', 'Left side'];

export const SWIM_CERTS = ['Bronze Star', 'Bronze Cross', 'Bronze Medallion', 'Swim & Lifesaving Instructor', 'National Lifeguard'];

/**
 * Canoe and trip courses. ORCKA levels come from ORCKA's course finder (app.orcka.ca, Nov 2026).
 * Paddle Canada: Lake Canoe and Moving Water Canoe streams, skills and instructor courses (manuals.paddlecanada.com, Nov 2026).
 */
export const CANOE_COURSES: { group: string; items: string[] }[] = [
  { group: 'ORCKA: Basic Canoeing', items: ['Introduction to Safe Canoeing', 'Basic Canoeing', 'Basic Canoeing Level 1', 'Basic Canoeing Level 2', 'Basic Canoeing Level 3', 'Basic Canoeing Level 4'] },
  { group: 'ORCKA: Canadian Style Paddling', items: ['Canadian Style Paddling Level 1A', 'Canadian Style Paddling Level 1B', 'Canadian Style Paddling Level 1', 'Canadian Style Paddling Level 2A', 'Canadian Style Paddling Level 2B', 'Canadian Style Paddling Level 2', 'Canadian Style Paddling Level 3'] },
  { group: 'ORCKA: Moving Water Canoeing', items: ['Moving Water Canoeing Level 1A', 'Moving Water Canoeing Level 1B', 'Moving Water Canoeing Level 1', 'Moving Water Canoeing Level 2A', 'Moving Water Canoeing Level 2B', 'Moving Water Canoeing Level 2', 'Moving Water Canoeing Level 3A', 'Moving Water Canoeing Level 3B', 'Moving Water Canoeing Level 3'] },
  { group: 'ORCKA: River Running', items: ['River Running Level 1A', 'River Running Level 1B', 'River Running Level 1', 'River Running Level 2A', 'River Running Level 2B', 'River Running Level 2', 'River Running Level 3A', 'River Running Level 3B', 'River Running Level 3'] },
  { group: 'ORCKA: Canoe Tripping', items: ['Introduction to Canoe Tripping', 'Canoe Tripping Level 1A', 'Canoe Tripping Level 1B', 'Canoe Tripping Level 1', 'Canoe Tripping Level 2', 'Canoe Tripping Level 3', 'Canoe Tripping Day Trip Leader'] },
  { group: 'ORCKA: Voyageur Canoe', items: ['Voyageur Canoe Level 1A', 'Voyageur Canoe Level 1B', 'Voyageur Canoe Level 1', 'Voyageur Canoe Level 2A', 'Voyageur Canoe Level 2B', 'Voyageur Canoe Level 2', 'Voyageur Canoe Level 3A', 'Voyageur Canoe Level 3B', 'Voyageur Canoe Level 3'] },
  { group: 'ORCKA: Kayak', items: ['Introduction to Safe Kayaking', 'Flatwater Kayaking A', 'Flatwater Kayaking B', 'Flatwater Kayaking', 'Coastal Kayaking Level 1', 'Coastal Kayaking Level 2', 'Moving Water Kayaking Level 1', 'Moving Water Kayaking Level 2', 'Kayak Tripping Day-Trip Leader', 'Kayak Tripping Level 1A', 'Kayak Tripping Level 1B', 'Kayak Tripping Level 1', 'Kayak Tripping Level 2'] },
  { group: 'Paddle Canada: Lake Canoe skills', items: ['Lake Canoe Safety and Rescue Clinic', 'Lake Canoe Waterfront Tandem Skills', 'Lake Canoe Basic Tandem Skills', 'Lake Canoe Introduction Tandem Skills', 'Lake Canoe Intermediate Tandem Skills', 'Lake Canoe Advanced Tandem Skills', 'Lake Canoe Introduction Solo Skills', 'Lake Canoe Intermediate Solo Skills', 'Lake Canoe Advanced Solo Skills'] },
  { group: 'Paddle Canada: Lake Canoe instructor', items: ['Lake Canoe Waterfront Tandem Instructor', 'Lake Canoe Basic Tandem Instructor', 'Lake Canoe Introduction Tandem Instructor', 'Lake Canoe Intermediate Tandem Instructor', 'Lake Canoe Advanced Tandem Instructor', 'Lake Canoe Introduction Solo Instructor', 'Lake Canoe Intermediate Solo Instructor', 'Lake Canoe Advanced Solo Instructor'] },
  { group: 'Paddle Canada: Moving Water Canoe skills', items: ['Moving Water Canoe Safety and Rescue Clinic', 'Moving Water Canoe Basic Tandem Skills', 'Moving Water Canoe Introduction Tandem Skills', 'Moving Water Canoe Intermediate Tandem Skills', 'Moving Water Canoe Advanced Tandem Skills', 'Moving Water Canoe Introduction Solo Skills', 'Moving Water Canoe Intermediate Solo Skills', 'Moving Water Canoe Advanced Solo Skills'] },
  { group: 'Paddle Canada: Moving Water Canoe instructor', items: ['Moving Water Canoe Basic Tandem Instructor', 'Moving Water Canoe Introduction Tandem and Solo Instructor', 'Moving Water Canoe Intermediate Tandem and Solo Instructor', 'Moving Water Canoe Advanced Tandem and Solo Instructor'] },
];

export const RESCUE_CERTS = ['Whitewater Rescue', 'Whitewater Rescue Technician', 'Swiftwater Rescue Technician', 'Swiftwater Safety and Rescue for Fieldwork', 'Wilderness First Responder'];
export const FIRST_AID_CERTS = ['Basic First Aid', 'Intermediate First Aid', 'CPR Level A', 'CPR Level B', 'CPR Level C', 'Basic Life Support', 'First Responder / Emergency Medical Responder', 'Wilderness & Remote First Aid'];

export const DIETS = [
  'My diet is complicated and I tend to make all of my own food.',
  'Vegetarian',
  'Pescatarian',
  'Vegan',
  'Gluten free',
  'Food allergy/sensitivity',
  'Religious restrictions',
];
export const DIET_ALLERGY = 'Food allergy/sensitivity';
export const DIET_RELIGIOUS = 'Religious restrictions';
