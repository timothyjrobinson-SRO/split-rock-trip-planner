/**
 * "TP To Do": unfinished work on the Trip Planner itself, shown on the home page so nothing gets forgotten.
 * priority: 1 = next up, 2 = soon, 3 = later. Items finished in a build get `done` (what was done) instead.
 * Ordering assumptions: shared hosting unblocks the most (live crew, invitations, privacy); then anything about
 * safety or position accuracy; then quick decisions that change how the planner behaves; then new features.
 */
export type TodoItem = { area: string; item: string; priority?: 1 | 2 | 3; done?: string;
  /** Where in the app it belongs (v0.16); worked out from the area when not set. */
  page?: string;
  /** Who it's assigned to (v0.16), e.g. Tim for backend and data work. */
  owner?: string;
  /** Review note it came from, and whether the note itself was empty or unclear. */
  note?: string; flag?: boolean };

/** The pages and places TP To Do is grouped by (v0.16), in app order. */
export const TODO_PAGES = ['Home', 'Profile', 'Plan a Trip and invitations', 'My Deckplate', 'Trip Details › River Details', 'Trip Details › Crew', 'Trip Details › Route Planner', 'Trip Details › Boats', 'Itinerary', 'Menu', 'Gear', 'Logistics', 'Map and river data', 'Backend and hosting', 'Review notes to clarify'];
const PAGE_OF_AREA: Record<string, string> = {
  Home: 'Home', Profile: 'Profile', Fleet: 'Profile', Trips: 'Plan a Trip and invitations', Deckplate: 'My Deckplate', Decisions: 'My Deckplate',
  Levels: 'Trip Details › River Details', 'Trip Details': 'Trip Details › River Details', Route: 'Trip Details › Route Planner', Boats: 'Trip Details › Boats',
  Itinerary: 'Itinerary', Links: 'Menu', Menu: 'Menu', Gear: 'Gear', Logistics: 'Logistics', Data: 'Map and river data', River: 'Map and river data', Hosting: 'Backend and hosting', Crew: 'Trip Details › Crew',
};
export const pageOf = (t: TodoItem) => t.page || (t.flag ? 'Review notes to clarify' : PAGE_OF_AREA[t.area] || 'Logistics');
/** A stable id for the Resolved button. */
export const todoId = (t: TodoItem) => { let h = 0; for (const c of t.area + t.item) h = (h * 31 + c.charCodeAt(0)) | 0; return 't' + (h >>> 0).toString(36); };
export const PRIORITY_LABEL: Record<number, string> = { 1: 'Next up', 2: 'Soon', 3: 'Later' };
export const PRIORITY_WHY: Record<number, string> = {
  1: 'Unblocks shared use, affects safety or map accuracy, or is a quick decision that changes how the planner behaves.',
  2: 'Features the crew will notice on a real trip, mostly once hosting is on.',
  3: 'Nice to have, waiting on something else, or needs more data first.',
};

export const APP_TODO: TodoItem[] = [
  { area: 'Hosting', item: 'Set up GitHub and shared hosting (Supabase) so the crew sees each other\'s changes live. Steps are in HOSTING.md.', priority: 1 },
  { area: 'Data', item: 'Confirm the Petawawa Lake Travers and McManus positions: the app is about 1.0 km and 1.4 km off Split Rock\'s own pins (Travers 45.960348, -78.063029; McManus 45.944963, -77.606285).', priority: 1 },
  { area: 'Data', item: 'Review the new destination data (20 Split Rock routes and The Massasauga): put-ins, campsites, and which routes have no Water Office gauge. Details are in src/data/destinations/DATA-PLAN.md.', priority: 1 },
  { area: 'Data', item: 'Check rapid and campsite positions on the map, and the emergency phone numbers, against real trips.', priority: 1 },
  { area: 'Profile', item: 'Check that epi-pen allergies show up properly in all trip planning documents (Full Itinerary, Critical tab, Crew, gear list) and that the Epi-Pen is added to the first aid gear.', priority: 1 },
  { area: 'Levels', item: 'Decide on Low / Medium / High water labels for the Petawawa gauge (proposed cutoffs: 25 and 60 cms).', priority: 1 },
  { area: 'Fleet', item: 'Decide whitewater or flat water for the 40 catalogue canoes whose makers don\'t say (list in "Canoes to decide (whitewater or flat water).md"). Until then, owners answer it in their boat profile.', priority: 1 },
  { area: 'Boats', item: 'Write the Split Rock definition of a "fully outfitted" boat (a draft is in the app for now).', priority: 1 },
  { area: 'Trips', item: 'Date polls: decide who can confirm the dates (planner only, or anyone) and whether to send reminders to people who have not voted.', priority: 1 },
  { area: 'Trips', item: 'Children on the plan are listed under the adult responsible for them, in addition to the paddler count. Decide whether children should count as paddlers (and have their own rows).', priority: 1 },
  { area: 'Trips', item: 'Refine the invitation email wording. v0.15 uses your draft ("You\'ve been invited to join a Trip on <route> by <planner>…"). Sending it automatically needs shared hosting; until then Create Trip Plan opens it in your mail app.', priority: 1 },
  { area: 'Trips', item: 'Send trip invitations automatically (email and in-app) once shared hosting is set up. Today the app opens a ready-to-send email.', priority: 2 },
  { area: 'Profile', item: 'Contact details are meant to be shared only with trip members and connections. Enforce this once shared hosting is set up (today every profile lives on the device that made it).', priority: 2 },
  { area: 'Trips', item: 'Tailor the Flat Water trip planner: it uses the whitewater planner for now (rapids, water levels and whitewater gear still show where they apply).', priority: 2 },
  { area: 'Trips', item: 'Build the Day Trip planner: its own itinerary and plan (little or no menu, less gear and logistics). "Plan a day trip" shows an under-development page for now.', priority: 2 },
  { area: 'Trips', item: 'Day trips with no date: build a date poll, or let the group set it by hand.', priority: 2 },
  { area: 'Route', item: 'Route Planner: add lunch spots, scouting notes and timing. v0.15 has Starting and End Points, rest days, per-day rapids and portages, shuttle times and travel days.', priority: 2 },
  { area: 'Deckplate', item: 'Create the Deckplate checklists (yours to define). v0.16 adds My To Do (every trip checklist item assigned to you); add any Deckplate-only checklists you want.', priority: 1 },
  { area: 'Decisions', item: 'Write the decision trees that fill My Decisions and Group Decisions. Only the decisions you have defined are in the app: Confirmed Paddler, trip dates, dogs, canoe rental and the tent discussion.', priority: 1 },
  { area: 'Decisions', item: 'Review where Trip Decisions should live outside the Deckplate (the Trip Decisions tab was removed from Trip Details).', priority: 2 },
  { area: 'Itinerary', item: 'Build the actual-trip interface: the running in-trip itinerary where the group records where they actually camped (removed from every day in v0.16, note 57).', priority: 2, note: '57' },
  { area: 'Decisions', item: 'Nudges and "Email this user" reach other paddlers only once shared hosting is on (nudges are saved with the trip today; email opens your mail app).', priority: 2 },
  { area: 'Data', item: 'Fill in the one-line access facts for every put-in and take-out (access difficulty, shuttle, parking). Most show "not yet rated" or "Parking not yet known" because the route data doesn\'t say.', priority: 1 },
  { area: 'Data', item: 'Check the route stats (km, Estimated Rapids, Required Portages). Many rapids have no class yet, and portage lengths are missing on some routes.', priority: 2 },
  { area: 'Trip Details', item: 'Check and extend the regional outfitters, paddling stores, maps and guidebooks added in v0.15 (items tagged "check" come from public listings).', priority: 2 },
  { area: 'Home', item: 'Hide "What\'s new" at launch (it is for the preview only).', priority: 3 },
  { area: 'Home', item: 'Build the Find Trips pathway. The Find Trips button was taken off the home page in v0.16 (note 1) until it exists.', priority: 3 },
  { area: 'Gear', item: 'Tailor Gear: master and trip-specific lists, big categories everyone chimes in on, personal packing lists, and specific lists for First Aid, Repair and Emergency.', priority: 2 },
  { area: 'Boats', item: 'Finish the "add missing outfitting" step: what to offer paddlers who are missing cages, float bags, kneeling pads or thigh straps (rent, buy, borrow, outfitting help).', priority: 2 },
  { area: 'Fleet', item: 'Build the "Repairs to Complete" list. Boats whose owners plan to outfit them go on it (already flagged in each boat profile).', priority: 2 },
  { area: 'Itinerary', item: 'Articulate how "Start my Trip" will display information: load destinations and pickups into Google Maps, reminders, and a presentation-only view for the road and the river.', priority: 2 },
  { area: 'Trip Details', item: 'Develop the location resources to include by default (fishing, hiking, outfitters, nearby towns, hospitals, etc.).', done: 'Partly done in v0.15.0: About the river now has tabs for water level (with a historical graph), fees and permits, outfitters and shuttles, maps, guidebooks and local emergency numbers. Fishing, hiking and towns are still to come.' },
  { area: 'Profile', item: 'Assess whether the canoe and trip training list (ORCKA and Paddle Canada) covers all of the canoeing courses, and which can be removed.', priority: 2 },
  { area: 'Profile', item: 'Decide how Experts provide proof of their formal training (upload a certificate? a reference?). For now they describe it in a text box.', priority: 2 },
  { area: 'Boats', item: 'Replace the boat drawings with Jacob\'s image package, including the outfitted versions shown when someone answers Yes to "Is your canoe outfitted?".', priority: 2 },
  { area: 'River', item: 'Let people add their own river (rapids, campsites, access points). "Another river" is a text box for now.', priority: 3 },
  { area: 'Fleet', item: 'Add C1 canoes and kayaks as boat categories (mostly solo, little or no gear space).', priority: 3 },
  { area: 'Fleet', item: 'Do we include an assessment that gauges space for gear?', priority: 3 },
  { area: 'Fleet', item: 'Fill in specs on missing boats: 71 catalogue boats are marked "Specs not found yet" (mostly discontinued or Royalex boats, and makers whose sites block automated reading: Clipper, Souris River, Hellman, Langford, Old Town, Dagger, older Mad River). Their drawings use typical proportions until then.', priority: 3 },
  { area: 'Fleet', item: 'Check specs from non-maker sources: Mad River (maker site blocks automated reading), Evergreen Starburst (maker closed), and Nova Craft (see notes in the catalogue).', priority: 3 },
  { area: 'Fleet', item: 'Solo outfitting position varies by boat (most tandems are paddled solo turned around, but not C1s etc.). Tweak per canoe type.', priority: 3 },
  { area: 'Profile', item: 'Develop a way for profile skill levels to upgrade based on trips, nominations, and self-assessment.', priority: 3 },
  { area: 'Profile', item: 'The "What kind of paddler are you?" survey is on the Profile (14 optional questions in 4 sections, saved part-way), and Home and Profile recommend it.', done: 'Done in v0.17.0' },
  { area: 'Profile', page: 'Profile', item: 'Paddler survey, next steps: use the answers for role suggestions (checked against training), mentoring pairs, a first-draft camp job plan, a goal-sharing summary on Crew, and crew matching and trip suggestions. Defaults for now: no per-trip goal check-in, no "paddler type" card, handbook roles only. Tell me if you want any of these differently.', priority: 2 },
  { area: 'Boats', item: 'Use the packing plans people fill in (barrels, packs, dog, float bags per space) to refine the load-out models and suggest a packing plan automatically from the gear list.', priority: 3 },
  { area: 'Boats', item: 'Repair reminders show in the app only. Decide whether they should also go out by email or phone notification.', priority: 3 },
  { area: 'Logistics', item: 'Decide whether Logistics gets a crew chat (once shared hosting is set up).', priority: 3 },
  { area: 'Trips', item: 'Reservation import: decide whether to read reservation details from a photo or PDF (needs an AI or OCR service and a server once hosting is set up) or from forwarded confirmation emails (Ontario Parks, outfitters). For now, details are typed in and the confirmation is attached.', priority: 3 },
  { area: 'Links', item: 'Link the cooking manual once it is published.', priority: 3 },
  { area: 'Trips', item: 'Add routes and rivers (and lakes and parks) to Plan a Trip, possibly chosen by region first (e.g. Ontario). Let users add their own, and ideally have the app gather the information for a new place.', done: 'Done in v0.13.0: Plan a Trip lists all 20 Split Rock routes plus The Massasauga, with each one\'s region. Adding your own place is still open (see "Let people add their own river").' },
  { area: 'Trips', item: 'Confirm the put-in and take-out options for each river (Petawawa: Lake Travers and Cedar Lake/Brent put-ins, McManus take-out; add others and check positions).', done: 'Done in v0.13.0: each destination now has its own put-ins and take-outs from the route data. Checking the positions is the "Confirm the Petawawa..." and "Review the new destination data" items.' },
  // ---- From the v0.16 review notes (91 notes on v0.15.0)
  { area: 'Levels', page: 'Trip Details › River Details', owner: 'Tim', note: '2', item: 'Make the Water Level section work: the historical record shows "Failed to fetch" in the review copy (the Water Office data can\'t be reached from the artifact). Needs a server-side fetch or a cached copy on our backend.', priority: 1 },
  { area: 'Trip Details', page: 'Trip Details › River Details', owner: 'Tim', note: '5', item: 'Connect the Split Rock website route pages and the app to the same backend source, so the app shows the website\'s route page and can\'t overwrite it.', priority: 1 },
  { area: 'Trip Details', page: 'Trip Details › River Details', note: '6', item: 'The River Details tab is called Route Details on flat water trips.', done: 'Done in v0.16.1' },
  { area: 'Route', page: 'Trip Details › Route Planner', owner: 'Tim', note: '15', item: 'Give every river its own distinct put-ins and take-outs from a static backend we control, with user suggestions (e.g. the Nith and Grand put-ins, including the pipeline put-in by Cedar Grove).', priority: 1 },
  { area: 'Route', page: 'Trip Details › Route Planner', owner: 'Tim', note: '16', item: 'Add all the campsites on each route, each with its name.', priority: 1 },
  { area: 'Itinerary', note: '24', item: 'Measure gear space in standard 115 L bag "spaces" for vehicles, trailers and boats (today it is None / Some / Lots, and trailers have a free-text estimate).', priority: 2 },
  { area: 'Itinerary', note: '45', item: 'Find Gear Stops and Find Pie Stops can\'t reach the OpenStreetMap store search from the review copy. v0.16 falls back to a Google Maps search link; check the in-app search once the app is hosted.', priority: 2 },
  { area: 'Profile', page: 'Backend and hosting', owner: 'Tim', note: '24', item: 'Set up the Split Rock Outdoor trailer as a shared trailer record (owners Tim, Stefan and Jacob). For now the app offers it to paddlers with those first names.', priority: 2 },
  { area: 'Itinerary', note: '46', item: 'Saved personal itineraries reach other paddlers\' profiles only once shared hosting is on (today they save on this device).', priority: 2 },
  { area: 'Menu', note: '85', item: 'Recipe cards: wire in your Split Rock recipe cards once they are ready (layout, ingredients and gear per card). Already working: the shopping list and the kitchen gear come from the recipes on the menu, scaled to the people eating, and the gear lands on the Gear page by itself.', priority: 2 },
  { area: 'Menu', note: '89', item: 'Link the Recipe database to the future Split Rock Outdoor Cookbook.', priority: 3 },
  { area: 'Gear', note: '90', item: 'Add the flat water boat kit (v0.16 uses the whitewater list under every boat).', priority: 2 },
  { area: 'Logistics', note: '37', item: 'Reminder for shuttle drivers to take their keys.', done: 'Done in v0.16.0: shuttle drivers get "take your keys" on their On the River checklist.' },
  // ---- Review notes that were missing, empty or unclear
  { area: 'Gear', page: 'Gear', note: '115', item: 'Kitchen gear by group size: v0.17 sets recommended numbers from a built-in table (pots, pans, stoves, filters, first aid kits, barrels and 115 L bags scale with the group). Decide on the shared gear list document so the numbers can be edited without a new app version.', done: 'Decided: a Google Sheet, "Split Rock Outdoors Trip Planner: Gear Lists", created with v0.17.1 and filled in with the app\'s lists and numbers.' },
  { area: 'Gear', page: 'Gear', note: '116', item: 'Gear list Google Sheet built (v0.17.1): one tab per list, a number for each group size from 2 to 12, season and notes columns. Next: review the numbers, then have the app read the Sheet (keeping its built-in copy for offline).', priority: 1 },
  { area: 'Gear', page: 'Gear', note: '117', item: 'Tailor the personal gear and clothing lists to the time of year and the weather forecast, once the gear list document has season columns.', priority: 2 },
  { area: 'My Deckplate', page: 'My Deckplate', note: '100', item: 'Test the Welcome to the Trip flow with someone newly added to a trip (the Deckplate now opens with a large Welcome card until they answer).', priority: 2 },
  { area: 'Profile', page: 'Profile', note: '105', item: 'Paddler card: "Paddles" was the boats you paddle and your skill in each (e.g. Tandem canoe: Intermediate). It is now labelled "Craft and skill". Keep it or take it off?', done: 'Taken off the paddler card for now (v0.17.1).' },
  { area: 'Gear', page: 'Gear', note: '124', item: 'Every gear list can add and remove items, and items the app adds say why (from the menu, a profile, Tent Arrangements, group size, a dog or children coming).', done: 'Done in v0.17.1. Removed items can be put back from the line under each list.' },
  { area: 'Trip Details', page: 'Trip Details', note: '121', item: 'Levels and weather tab removed; the levels are on River Details.', done: 'Done in v0.17.1' },
  { area: 'Review', flag: true, note: '8', item: 'Note 8 is missing: the Crew notes go from 7 to 9. Was something meant to go here?', priority: 1 },
  { area: 'Review', flag: true, note: '18', item: 'Note 18: the time we get off the river is a guess, so the travel day after the trip and the last river day now say ETA.', done: 'v0.16.0' },
  { area: 'Review', flag: true, note: '21', item: 'Note 21 ends with an unfinished sentence: "If a paddler says they can drive." v0.16 asks drivers to pick a saved vehicle or add one. What else should happen?', priority: 1 },
  { area: 'Review', flag: true, note: '29', item: 'Note 29 repeated note 28 (remove Accommodation). Confirmed as the same change.', done: 'Done in v0.16.0' },
  { area: 'Review', flag: true, note: '47', item: 'Note 47: Itinerary has Trip Itinerary, Pre-Trip, On the River and Post-Trip tabs; the Prep checklist moved to Logistics. Confirmed.', done: 'Done in v0.16.0' },
  { area: 'Review', flag: true, note: '56', item: 'Note 56 says "Only add this" with nothing after it. What should be added?', priority: 1 },
  { area: 'Review', flag: true, note: '86', item: 'Note 86: keep the Days / Cooking-for panel for now, made cleaner (folded into one line under the menu survey).', done: 'Done in v0.16.0' },
  { area: 'Review', flag: true, note: '92', item: 'Note 92: the dog food list is just a reminder for the owner to pack it; no amounts suggested.', done: 'Done in v0.16.0' },
];
