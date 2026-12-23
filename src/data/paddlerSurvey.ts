/**
 * "What kind of paddler are you?" (v0.17): the Paddler Type Survey on the profile.
 * 13 questions in 4 sections, plus an optional note at the end (v0.47), from the Split Rock handbook ("Allocating roles"),
 * the Goal-sharing discussion guide and the Tripping labour discussion.
 * Self-description only: no scores. Answers can be saved part-way.
 */
export type SurveyQ =
  | { id: string; n: number; kind: 'multi'; label: string; options: string[]; max?: number; exclusive?: string }
  | { id: string; n: number; kind: 'single'; label: string; options: string[] }
  | { id: string; n: number; kind: 'sliders'; label: string; pairs: [string, string][] }
  | { id: string; n: number; kind: 'grid'; label: string; answers: string[]; rows: { name: string; hint?: string }[] }
  | { id: string; n: number; kind: 'text'; label: string; placeholder?: string; maxWords?: number; optional?: boolean };

export type SurveySection = { title: string; minutes: number; qs: SurveyQ[] };

const SKILLS = [
  'Reading whitewater and running rapids', 'Strokes, eddy turns and ferries', 'Solo paddling', 'Swiftwater rescue and throw bags',
  'Wilderness first aid', 'Map, compass and GPS navigation', 'Trip planning and logistics', 'Menu planning and camp cooking',
  'Portaging and packing a canoe', 'Lining and poling', 'Fire craft and camp set-up', 'Boat repair and outfitting',
  'Photography and filming', 'Weather and water level reading',
];

export const SR_ROLES: { name: string; hint: string }[] = [
  { name: 'Lead planner', hint: 'Coordinates dates, shuttle, and getting there and back' },
  { name: 'Cartographer', hint: 'Tracks where we are and how far is left; helps set daily distance and camp spots' },
  { name: 'Head chef', hint: 'Oversees the meal plan and cooking gear' },
  { name: 'Quartermaster', hint: 'Accounts for shared gear; checks everything is packed and loaded' },
  { name: 'Treasurer', hint: 'Tracks spending and makes sure everyone settles up' },
  { name: 'First aid responder', hint: 'The go-to person when someone needs first aid' },
  { name: 'River rescue specialist', hint: 'Leads if a complex rescue comes up (needs swiftwater training)' },
  { name: 'The Bard', hint: 'Keeps spirits up, reads group morale, calls for a break or a snack' },
  { name: 'Media specialist', hint: 'Makes sure photos and video happen and gathers them afterward' },
];

export const PADDLER_SURVEY: SurveySection[] = [
  {
    title: 'The trips you like', minutes: 1, qs: [
      { id: 'tripTypes', n: 1, kind: 'multi', label: 'What kinds of trips do you enjoy?', options: ['Whitewater river trips', 'Flatwater lake or park trips', 'Day trips', 'Remote or wilderness trips', 'Base-camp trips (set up once, explore from there)', 'Shoulder-season trips (spring or fall, cold water)', 'Family or kid-friendly trips', 'Trips with fishing, hiking or other side activities'] },
      { id: 'tripLengths', n: 2, kind: 'multi', label: 'How long do you like trips to be?', options: ['A day', 'A weekend (2 to 3 days)', '4 to 6 days', 'A week or more', 'Two weeks or more'] },
      { id: 'priorities', n: 3, kind: 'multi', max: 4, label: 'What matters most to you on a trip? (choose up to 4)', options: ['Rest and relaxation', 'Good time with the group', 'Pushing my skills', 'Some quiet time on my own', 'Laughing and letting loose', 'Being immersed in nature, away from daily life', 'Lots of good whitewater', 'Great camp food', 'Keeping costs low', 'Not feeling rushed', 'Covering big distances', 'Adrenaline and excitement', 'Being recognized for what I bring to the group'] },
      { id: 'rhythm', n: 4, kind: 'sliders', label: 'Your trip rhythm', pairs: [['Up early and on the water', 'Sleep in and start slow'], ['Short, easy paddling days', 'Long, big-kilometre days'], ['Play it safe', 'Go for the bigger lines'], ['Keep it cheap', 'Happy to spend for comfort']] },
      { id: 'bestTrips', n: 5, kind: 'text', label: 'Finish the line: "My best trips are ___."', placeholder: '6 words or fewer', maxWords: 6 },
    ],
  },
  {
    title: 'Roles and camp work', minutes: 2, qs: [
      { id: 'roles', n: 6, kind: 'grid', label: 'The Split Rock trip roles', answers: ['Love it', 'Happy to help', 'Rather not', 'Want to learn'], rows: SR_ROLES },
      { id: 'jobs', n: 7, kind: 'grid', label: 'Camp jobs', answers: ['Happy to do', 'No preference', 'Rather not'], rows: ['Trip planning', 'Driving', 'Cooking meals', 'Collecting firewood', 'Minding the fire (feeding, sawing, chopping)', 'Setting up shared spaces (tarps, bug tent, fire pit)', 'Dishes', 'Filtering water', 'End-of-night clean-up and lock-up'].map((name) => ({ name })) },
      { id: 'sharing', n: 8, kind: 'single', label: 'How do you like camp work to be shared?', options: ['Agree on roles before the trip and stick to them', 'A rotating daily job schedule', 'Talk about it before, then sort it out as we go', "Whoever cooks doesn't do dishes", 'No preference'] },
    ],
  },
  {
    title: 'Learning and teaching', minutes: 1, qs: [
      { id: 'learn', n: 9, kind: 'multi', label: 'What would you like to learn or get better at?', options: SKILLS },
      { id: 'teach', n: 10, kind: 'multi', label: 'What are you happy to teach or help others with?', options: SKILLS },
    ],
  },
  {
    title: 'You around camp', minutes: 1, qs: [
      { id: 'wired', n: 11, kind: 'sliders', label: "How you're wired", pairs: [['I recharge with alone time', 'I recharge around people'], ['I like to take the lead', "I'm happy to follow"], ['I like everything planned', 'I go with the flow'], ['I speak up right away', 'I need time to think first'], ['Quiet listener by the fire', 'Storyteller and song-starter']] },
      { id: 'hardTimes', n: 12, kind: 'multi', max: 2, label: 'When things get hard (bad weather, a long portage, a swim), I usually... (choose up to 2)', options: ['Get practical and start fixing things', 'Lift the mood with humour', 'Check in on how others are doing', 'Go quiet and push through', 'Look to someone else to make the call'] },
      { id: 'hardFor', n: 13, kind: 'multi', exclusive: 'None of these', label: 'Anything that makes a trip hard for you?', options: ['Cold or wet for days', 'Long portages', 'Early starts', 'Late nights', 'Big groups', 'Bugs', 'Uncertain plans', 'None of these'] },
      { id: 'anythingElse', n: 0, kind: 'text', optional: true, label: 'Anything else the crew should know about how you trip?', placeholder: 'Optional' },
    ],
  },
];

/** Every question, including the optional note. */
export const ALL_SURVEY_QS = PADDLER_SURVEY.flatMap((s) => s.qs);
/** The 13 counted questions: the optional note doesn't count towards "done" (v0.47). */
export const isOptionalQ = (q: SurveyQ) => q.kind === 'text' && !!q.optional;
export const SURVEY_QS = ALL_SURVEY_QS.filter((q) => !isOptionalQ(q));

export type SurveyAnswers = Record<string, string | string[] | number[] | Record<string, string>>;

export const answered = (a: SurveyAnswers | undefined, q: SurveyQ) => {
  const v = a?.[q.id];
  if (v == null) return false;
  if (typeof v === 'string') return !!v.trim();
  if (Array.isArray(v)) return v.some((x) => x != null && x !== '');
  return Object.keys(v).length > 0;
};
export const surveyProgress = (a?: SurveyAnswers) => SURVEY_QS.filter((q) => answered(a, q)).length;
