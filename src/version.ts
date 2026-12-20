/**
 * App version. Alpha builds stay below 1.0.
 * Every update adds an entry at the top: bump the last number for small updates,
 * the middle number for a new section. APP_VERSION is always the newest entry.
 */
export const CHANGELOG: { version: string; date: string; notes: string[] }[] = [
  {
    version: '0.22.0',
    date: '2026-12-19',
    notes: [
      'Comments: cards where the crew might talk things over (trip basics, decisions, route, menu, shopping, each gear list, boats, tents, crew, costs, safety, checklists, notes and more) have a 💬 Comments drop-down at the bottom, with replies, editing and deleting your own.',
      'New comments show as a pink "N new" badge on the card, even when it is closed, and on a 🔔 bell at the top of every trip page that lists them and jumps straight to each one.',
      'Email summaries of new comments, hourly or daily, either replies to you and cards you have commented on, or every comment. Each person sets their own in their profile under Notifications, confirms their email with a code first, and can unsubscribe from any email.',
    ],
  },
  {
    version: '0.21.0',
    date: '2026-12-19',
    notes: [
      'New paddler profile builder: four short steps (contact, paddling, training, health) with progress, Back and Next, a check of what is still missing before moving on, and a review at the end. Contact fields fill in from your browser, and phone numbers format themselves.',
      'Your profile is now a short overview: the paddler card, one call to action, and every part as a row with a summary that opens in its own window.',
      'Material Design 3 layout across the app: an 8-point spacing grid, clear type sizes, 40-point buttons, outlined text fields with floating labels, proper tabs, and white cards on a light grey page.',
      'Far less on screen: "More options", adding tasks, receipts and notes, meal cooks and planners, map tools and report exports all open in a window or a ⋮ menu instead of sitting on the page.',
      'Cleaner top bar: the trip name, a critical-info button, your avatar to choose who you are, and a ⋮ menu with Share.',
      'The crew list reads as a list on phones.',
    ],
  },
  {
    version: '0.20.0',
    date: '2026-12-11',
    notes: [
      'New look matching the SRO Content Hopper: white pages, light bordered cards, a frosted white top bar, pink as the one action colour, segmented tabs, small labels above fields, and monospaced numbers.',
      'The design rules are written down in DESIGN-POLICY.md so every Split Rock tool can follow them.',
    ],
  },
  {
    version: '0.19.0',
    date: '2026-12-10',
    notes: [
      'A cleaner look everywhere: more breathing room, clear heading sizes, navy main buttons with pink accents, bigger touch targets, and nothing wider than a phone screen.',
      'Less on screen at once: optional questions and power-user tools are folded into sections and "More options" you open when you need them.',
      'Profile: the required questions are five short sections that show what is left, and the optional extras are folded away. About half the length it was.',
      'Gear: every list folds up with its item count, and the remove and add tools only appear under Edit lists. About a sixth of the length it was.',
      'My Deckplate leads with what you need to do; trip basics show as a summary with Change dates or route underneath.',
      'Menu: on phones each day is its own card. Costs and Notes open their forms only when you add something.',
      'The join prompt and reminders show on My Deckplate instead of every page. Review mode is off unless the app is opened with ?review=1.',
      'Security: profiles can no longer be read in bulk or changed by anyone but their owner; uploads are checked; only the app\'s own scripts can run.',
    ],
  },
  {
    version: '0.18.0',
    date: '2026-12-10',
    notes: [
      'Tim\'s version, now hosted on GitHub Pages.',
      'Shared trips are saved in a Google Sheet (through Apps Script) instead of Supabase. The app still works with no signal: changes wait on the phone and are sent when signal returns, and the app checks for other people\'s changes every 20 seconds while it is open.',
      'Photos and files are saved to Google Drive. Taken with no signal, a smaller copy is kept with the trip instead.',
    ],
  },
  {
    version: '0.17.1',
    date: '2026-11-23',
    notes: [
      'Trip Details: the tabs stay big but fit on one line, and the Levels and weather tab is gone (the levels are on River Details).',
      'Gear: every table has the same layout (Item, Recommended, then a column per person), including Camp Gear, Personal Gear, Clothing, Dog Gear and a new Children\'s Gear list.',
      'Gear: anything the app adds says why, like "from the menu", "from a profile", "from Tent Arrangements", "group size", "dog coming" or "children coming", with a line explaining it.',
      'Gear: every list, the boat kit included, can add and remove items. Removed items can be put back from the line under the list.',
      'Paddler card: "Craft and skill" is off the card for now.',
      'The gear lists and their group-size numbers are now in a Google Sheet, ready to edit.',
      'The app uses its full name everywhere: Split Rock Outdoors Trip Planner.',
      'Home: the line under the title is gone for now.',
    ],
  },
  {
    version: '0.17.0',
    date: '2026-11-23',
    notes: [
      'Paddler survey: "What kind of paddler are you?" on the Profile. 14 optional questions in 4 sections (trips you like, roles and camp work, learning and teaching, you around camp), saved as you go. Home and Profile recommend it for tailoring trip suggestions.',
      'Gear: shared lists are tables. Each item has a recommended number and a column for each paddler, and once enough people tick it nobody else can. Kitchen, emergency and packing numbers follow the group size; camp gear is set by hand. Tents are listed for the people in them.',
      'Gear: a Packing Gear list (kitchen barrel, food barrel, 115 L dry bags) worked out from the group size replaces the blue barrels line.',
      'Gear: Personal Gear and Clothing are separate tables with a column for each paddler (and each child). Dog Gear is named for the dog when there is one, with a column per dog when there are more.',
      'Children: no separate children section; the adult responsible gets "Ensure you have children\'s medication" on their To Do.',
      'Profile: answers are one size everywhere, No preference for sleeping, Drysuit and Wetsuit apart, several tents with how many each sleeps, satellite device type, a clear "willing to lend this trailer?" question, and email and phone numbers must be complete.',
      'Welcome to the trip: a large Welcome card at the top of the Deckplate, your saved vehicles and trailers to pick from, Yes or No for children and dogs before adding them, "I want to hammock" (shown on Tent Arrangements), and no carpool meeting spot.',
      'Paddler card: the member number is replaced by Split Rock waves, and Paddles is now "Craft and skill".',
      'River Details: the trip\'s emergency plan (satellite messenger, home contact, overdue time) can be filled in right there.',
      'Itinerary: Trip Itinerary is the last tab, the tabs are bigger, and the last river day ends with Take Out or Shuttle like day 1.',
      'Menu: On the road is a choice in each travel-day cell, and each meal has "Who\'s responsible for planning?" (plan, prep and buy, which goes on their To Do) as well as who\'s cooking.',
    ],
  },
  {
    version: '0.16.1',
    date: '2026-11-23',
    notes: [
      'Gear: the kitchen gear the menu\'s recipes need now goes onto Kitchen Gear by itself (tagged "from the menu"), with pots and pans scaled to the number of people eating, and comes off again when no recipe needs it.',
      'River Details is called Route Details on flat water trips.',
      'Getting off the river is an estimate, so the travel day after the trip and the last river day say ETA.',
      'Pre-Trip: a paddler who can\'t drive is asked whether they need a ride before their card is done, and a travel card stays open while you finish it.',
    ],
  },
  {
    version: '0.16.0',
    date: '2026-11-23',
    notes: [
      'Home: the Find Trips button is gone for now, and there is a TP To Do page (what is still to build, grouped by page, with who it is assigned to and a Resolved button).',
      'River Details: the first tab is now River Details, and Maps & Guides is one tab in two columns. Maps lists real maps for the route with prices and where to buy them, and an Add a Map button (search online and link it, or enter it by hand). Guides starts with the Split Rock route page for the route. Trip emergency plan (GPS points, satellite messenger, home contact, overdue time, crew medical alerts) moved here from the itinerary.',
      'Crew: a Group Details table (closed until you open it) with emergency contacts and shared medical information, and the Pre-Trip To Do List with "Confirm Emergency Contact Details" for every paddler. Emergency contacts take an email too; the phone is required.',
      'Profile: Home address (only paddling partners and trip members see it), vehicles (make and model, colour, plate, passenger, rooftop and towing capacity) with a Trailers tab, lending (boats and gear you would lend), and "Pin kit carried on person at all times".',
      'Welcome to the trip: a short questionnaire when you join. Travel (filled in from your profile, pick your vehicle and trailer, borrowed trailers picked up in advance or on the way), children and dogs, your boat (yours, a seat in a boat already going, or rent or borrow from someone willing to lend), and return trip plans.',
      'Route Planner: real put-in and take-out names, day 1 starts with Put In (pick the put-in and a time) or Shuttle (meeting location with a map link, meet time and shuttle length, which feed the driving plan). Travel days before the trip show Pick up and Carpool from the Pre-Trip plan; travel days after show Take Out and ETA (getting off the river is an estimate).',
      'Itinerary: Trip Itinerary, Pre-Trip, On the River and Post-Trip are now tabs at the top. Trip Itinerary is the overview: the calendar with each day\'s start and stop, then Travel Plans, Accommodations, Shuttle & Parking and a boats diagram.',
      'Pre-Trip: drivers and passengers side by side (driver, starting point, passengers with pick-up type and time, boats and gear space, and a trailer tab), a travel schedule with boxes for missing times, the shuttle as Yes (paid), Yes but Self Shuttle, or No, accommodation as a reservation upload, travel cards only for paddlers with something missing, and Save Pre-Trip Itinerary (a master driving plan plus each paddler\'s own, saved to their profile and Deckplate). The roof-space warning only shows when the boats actually going won\'t fit.',
      'On the River: the Route Planner\'s days, editable, with Rest Days and the km, rapids and portages for each day.',
      'Post-Trip: Take Out first, Return Rentals (leave at the take-out or return to the outfitter), the return shuttle, and the ride home built from everyone\'s return trip plans.',
      'Logistics: Checklists (Pre-Trip To Do List, On the River, Post-Trip; each paddler\'s items show on My To Do and the group sees who hasn\'t finished), Safety on the River, and Post-Trip Debrief and Checklist. Reservations take a type and a cost (or No cost) and flow into Costs.',
      'Menu: starts with a short survey (travel days, the categories to plan, shared or one person), then a table of days by meals with a cook pull-down for each. General Pantry and Libations at the bottom, and a food list for each dog, assigned to its owner. Cook on the river is gone.',
      'Gear: one list in sections. Boats lists each boat going with its kit (painters, flotation, spare paddle, bailer, skirt, pin kit, throw bag, a radio per paddler), then Camp Gear (with the tents), Kitchen Gear, Emergency Gear, Dog Gear when a dog is coming, and Personal gear in one list with subheadings.',
    ],
  },
  {
    version: '0.15.0',
    date: '2026-11-23',
    notes: [
      'Home: your trips in three columns (planning, joined, taken), and Plan Your Trip has Join Trip (with your invitations) and Find Trips buttons.',
      'Plan Your Trip: a first question for the trip name, "paddlers" everywhere, bigger pink answer pills, and a stats bar for the stretch you pick (total km, estimated rapids Class I and above, required portages).',
      'Each put-in and take-out has a one-line description: access, shuttle, parking and flat water only.',
      'Paddlers: pick from your paddling partners, or type to get suggestions from your friends. Type an email and an invitation goes out when you create the plan.',
      'Children and dogs: new wording, a whitewater or portage question for dogs, and an offer to add each new one to that paddler\'s profile.',
      'Reservations: as many as you need, with number, dates, site numbers and the confirmation, plus a conflict warning. They are saved to a new Reservations page in Trip Details. The canoe rental takes a confirmation too.',
      'Create Trip Plan saves the trip to your profile and opens a pop-up: Return to Home Page or Start Adding Trip Details.',
      'My Deckplate is now a dashboard with Trip Decisions: My Decisions (what\'s waiting on you) and Group Decisions (a chart of who has answered, with Nudge and, for the planner, Email). Confirmed Paddler asks Yes, Maybe or No.',
      'Crew and Skills moved to Trip Details with a streamlined paddler table: whether they\'re coming, the important details, and their profile.',
      'River page: the trip at a glance, then About the river in tabs: details, water level (live reading and a historical graph for your dates), fees and permits, outfitters and shuttles, maps, guidebooks, and local emergency numbers.',
      'Route Planner: Starting Point and End Point (each day starts where the last one ended), rest days, a collapsible list of each day\'s rapids and portages, shuttle and put-in times, and travel days.',
    ],
  },
  {
    version: '0.14.1',
    date: '2026-11-23',
    notes: [
      'Review copy: a private link where review notes save straight to a shared list Claude can read, and come back on any device you open it on.',
    ],
  },
  {
    version: '0.14.0',
    date: '2026-11-23',
    notes: [
      'Review mode: press 💬 Review (bottom left), then click anything on any screen to leave a note. Quick picks include "Bigger text" and "Change the options", or type your own. Notes are pinned to the spot with a number and listed by screen. Copy all puts them on your clipboard to paste into the chat. In the shared preview they are also saved where Claude can read them.',
      'TP To Do is sorted into Next up, Soon and Later, with a line on why. Finished items move to Done with a note on what was done.',
    ],
  },
  {
    version: '0.13.1',
    date: '2026-11-23',
    notes: [
      'Plan Your Trip ends with a Save Trip button: it saves the trip and builds the full plan, and the trip then shows on your home page.',
      '"Save and finish later" at the top of Plan Your Trip keeps your answers, and "Continue planning" on the home page brings you back to them.',
    ],
  },
  {
    version: '0.13.0',
    date: '2026-11-23',
    notes: [
      'Plan a Trip: all 20 Split Rock routes plus The Massasauga (the first Flat Water destination, with all 134 campsites from Ontario Parks).',
      'Flat Water trips can now be planned (built on the whitewater planner). The destination list shows only the routes that fit the kind of paddling you pick.',
      'Every catalogue canoe is marked as a whitewater or flat water boat, going by what its maker says it is for (Kevlar boats with no stated use count as flat water). For boats the maker doesn\'t say, the owner picks.',
      'Flat water boats can\'t be chosen for whitewater trips (in Plan a Trip and on the Boats tab). Whitewater boats can go on any trip.',
      'Flat water boat profiles skip the outfitting questions (flotation, cages, float bags, thigh straps, kneeling pads) but still ask about painters and a bailer. Flat water trips skip the outfitting questions on the Boats tab too.',
      'Routes without a Water Office gauge say so on the Daily Information panel, the Conditions and Critical tabs and the trip report, instead of showing a blank gauge.',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-11-23',
    notes: [
      'Paddlers added without a profile: "I\'m (name): create my profile" on the Crew tab (or the banner) starts a profile with the name the planner entered. When it\'s done, the trip links it to them and fills in their details, keeping their place in boats, tents and the menu. Or email them a link to make one.',
      'Add or remove paddlers any time, with no limit: by name (also on My Deckplate), from your connections, or from a profile link. Removing someone clears them from boat seats, tents, travel answers, gear, menu jobs, the date poll and their children and dogs.',
      'The menu cooks for the crew plus any children, and follows the crew as people are added or removed (extra guests can still be added).',
      'Dog profiles: size (small, medium, large), male or female, and neutered or spayed.',
    ],
  },
  {
    version: '0.11.0',
    date: '2026-11-23',
    notes: [
      'Plan Your Trip: separate buttons for overnight and day trips (day trips: under development).',
      'The questions are now in three sections: Trip Details, Trip Participants and Trip Logistics.',
      'No dates yet? Pick several date ranges on a calendar and the crew votes on them. The plan uses Day 1, Day 2 until dates are confirmed.',
      'New Trip Decisions to be Made tab (Trip Details): the date poll, canoe rental, tent discussion, open questions and what is still to plan.',
      'Participants: type a name or pick from your connections (people you have paddled with come first), choose a boat from their fleet, and fill in someone by hand or invite them by email.',
      'Children are listed under the participant responsible for them; dogs are assigned to their person (pick from their profile).',
      'Base camping: participants with different travel plans (arrive late, leave early or stay on). The itinerary shows who comes and goes, with an additional itinerary for anyone staying on, and the menu cooks for the people at camp each day.',
      'Trip Logistics: a reservation to build around (attach the confirmation), canoe rental (with pick-up and drop-off in the itinerary), shared or individual tents, and a rest day for expeditions.',
      'New Tent Arrangements tab: overhead tents with a sleeping bag for each person. Profile: "I need my own tent".',
      'Itinerary: drivers can offer to carpool or meet up on the way (place and time).',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-11-22',
    notes: [
      'Six bigger tabs: My Deckplate (your paddler card, trip basics, crew), Trip Details (river and resources, route, boats, map, levels), Itinerary (with the prep checklist), Menu, Gear and Logistics (costs, notes, trip report). Your profile is one tap away from My Deckplate.',
      'Daily Information: a floating panel on every trip page with the water level, the weather hour by hour (with sunrise and sunset) and the fire rating. Hide it to a small button. With no cell service it shows the last readings saved on the device.',
      'Weather now shows sunrise and sunset for every day; tap a day for its hourly forecast.',
      'Each day on the river can be "No specific campsite": paddle as far or as little as you like. Pick where you actually camped and the next days recalculate their distances, offline too.',
      'The "check your itinerary" prompt now only appears once the days have been filled out the first time.',
      'Crew safety and skills: paddling side removed; top certifications show after each name.',
      'Menu: the first and last day can mark meals "On the road" or remove them; Snacks for every day; General Pantry and Libations lists at the top of the menu plan (they also show on the shopping list).',
      'Boats: every boat drawn overhead to the same scale from its real length and width, with stick-figure paddlers in their seats paddling on their side. Plan the packing in each space (barrels, packs, dog, float bags) and see what fits. Four load-out models to start from, including solo in a tandem with a dog.',
      'Bigger "Trip Planner" on the opening screen.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-11-22',
    notes: [
      'Plan a Trip ends with a "Create Trip" button that builds the whole trip from your answers: itinerary and calendar (put-in, take-out, shuttle), a menu for every day on the water from the Split Rock recipes, the gear list, prep tasks, info sections, crew and invitations.',
      'Everything it creates can be edited.',
      '"Finish your trip plan" prompts on the River and Itinerary tabs walk the crew through what is left (dates, crew, pre-trip questions, travel, boats, daily route, cooks, shared gear, safety plan) and tick off as answers come in.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-11-22',
    notes: [
      'Plan a Trip: "Are you bringing any children (under 18) on the trip?" and "Are you bringing a dog on the trip?". On Yes, add each child (name, age, whitewater or portage, PFD, helmet) or dog (name, breed, age, PFD).',
      'Children and dogs are saved on your profile (new "Children and Dogs" section) and can be picked again for future trips.',
      'The trip plan lists who is coming, and anything a child or dog still needs (PFD, helmet) goes on the gear list by name.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-11-22',
    notes: [
      'Profile: "Which side do you predominantly paddle on?" is now its own section.',
      'Your Details: current address (replaces home town) and a required emergency contact (name, relationship, phone).',
      'Save profile button, and a paddler card (library-card style) built from your profile, shown on your profile and the home page.',
      'TP To Do is now a checklist: tick items off and they move to Done.',
    ],
  },
  {
    version: '0.6.2',
    date: '2026-11-22',
    notes: ['TP To Do: "Fill in specs on missing boats".'],
  },
  {
    version: '0.6.1',
    date: '2026-11-22',
    notes: ['Boat catalogue: every boat from the pick list added, 154 models from 18 makers (Esquif, Nova Craft, Swift, Mad River, Dagger, Wenonah, Old Town, Bell, Northstar, H2O, Abitibi, Souris River, Clipper, Hellman, Langford, Scott, Buffalo, Evergreen). 71 are still waiting on published specs.'],
  },
  {
    version: '0.6.0',
    date: '2026-11-22',
    notes: [
      'Plan a Trip: questions that build a draft trip (paddling type, trip type, date or nights and dates, destination with put-in and take-out, travel days, crew, children, dogs). Flat Water is marked as coming soon.',
      'Trip calendar with travel days to and from the river, on the River tab and in the Full Itinerary.',
      'Connections: connect with other paddlers by their profile link, then pick them when planning a trip. Invitations for connections and by email, with a ready-to-send invitation email; invite status on the Crew tab.',
      'Children and dogs: their own plan section, gear and prep tasks when they are coming.',
      'Several trips at once, each planned on its own. The Petawawa 2026 example is still on the home page.',
      'Split Rock Outdoors branding: the logo when the app starts and on every page, and the Split Rock colours and fonts.',
    ],
  },
  {
    version: '0.5.1',
    date: '2026-11-22',
    notes: ['My Gear: a No on pin kit or throw bag now shows "Need to borrow" on trips, since several people should bring them.'],
  },
  {
    version: '0.5.0',
    date: '2026-11-22',
    notes: [
      'My Gear: Yes/No for a whitewater PFD (and whether it is a rescue PFD), helmet, river knife, river footwear, whitewater paddle, pin kit and throw bag, with a link to the Whitewater Canoeing Gear page.',
      'Your My Gear answers fill in each trip gear list: Yes is "Have it", No is "Need to borrow" (pin kits and throw bags too, since several people should bring them). Changes to your profile follow through to your trips, but anything you set by hand on a trip stays.',
      'Rescue PFDs are listed on the trip gear list. River knife added to the trip gear list.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-22',
    notes: [
      'My Fleet: add your boats (kind, maker, model, material) with colour, outfitting for tandem and/or solo, dedicated gear, spray deck and condition. Each boat gets an editable profile name, e.g. "Robin\'s Pocket Canyon".',
      'Boat catalogue of about 45 models (Esquif, Nova Craft, Swift, Mad River, Evergreen) with a plan and side drawing from the published specs, tinted in your boat\'s colour, with outfitting marked and an estimated interior volume.',
      'Trip Boats: pick which fleet boat you are bringing (a tandem outfitted only for solo counts as a solo boat) and offer your other boats to borrow.',
      'Profile photo, shown on the crew list, the top bar, boat seats and your profile.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-11-22',
    notes: [
      'New mandatory profile: Your Details, Your Paddling Profile, Your Safety Profile, Your Medical Profile.',
      'Skill level and trip experience for each kind of boat you paddle; paddling side; tandem bow/stern experience.',
      'Training with expiry dates (swimming, canoe courses from ORCKA and Paddle Canada, rescue, first aid), listed as "Expired 2024" when out of date.',
      'Medical details shared only with your trips: conditions, daily medication reminders, epi-pen allergies (added to the first aid gear and emergency info), dietary needs.',
      '"Proceed to next step: My Fleet" or "Skip for now", with reminders until My Fleet is started.',
      'A profile is required to join a trip; trip leaders can still add people without one (shown as "No profile").',
      'Version number and "What\'s new" list; TP To Do list.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-11-22',
    notes: [
      'Boats: boat questions, seat diagrams, "Needs a ride", repair reminders.',
      'Route tab (placeholder) that updates the itinerary, with a confirm prompt when days or time are added.',
      'Full Itinerary with emergency services and the search and rescue region, shareable by email.',
      'Itinerary: Pre-Trip, On the River and Post-Trip questions.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-19',
    notes: [
      'First alpha: river info, rapid map, water levels and weather, Critical tab, planning guide, menu and shopping list, gear lists, costs, notes, campsite photos, trip reports, paddler profiles, sharing.',
    ],
  },
];
export const APP_VERSION = CHANGELOG[0].version;
export const VERSION_LABEL = `v${APP_VERSION} alpha`;
