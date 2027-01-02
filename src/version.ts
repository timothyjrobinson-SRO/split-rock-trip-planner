/**
 * App version. Alpha builds stay below 1.0.
 * Every update adds an entry at the top: bump the last number for small updates,
 * the middle number for a new section. APP_VERSION is always the newest entry.
 */
export const CHANGELOG: { version: string; date: string; notes: string[] }[] = [
  {
    version: '0.206.0',
    date: '2027-01-02',
    notes: ['Gear shed and the SRO Gear Lending Library keep their own categories. When you list gear from your gear shed, you pick a library category for each item (it starts on a match for your own category or subcategory, or Other). After that, changing a category in either app no longer changes it in the other. Everything else (name, maker, description, condition, who can borrow it, photos and so on) still stays in step. Items already linked keep working.'],
  },
  {
    version: '0.205.21',
    date: '2027-01-02',
    notes: ['Roster page and Roster widget: the "Confirm" button only shows on your own row, while you\'re not confirmed yet. Everyone else shows their status mark. On the Roster page, trip leaders get a small pencil beside each other paddler to confirm (or change) their status for them.'],
  },
  {
    version: '0.205.20',
    date: '2027-01-02',
    notes: ['Shuttle card (and the other cards built the same way, like Getting there): the row titles (Type, From, To, Drive, Details, Notes) are now the same near-black as the card\'s title, instead of grey.'],
  },
  {
    version: '0.205.19',
    date: '2027-01-02',
    notes: ['Pre-trip: the Whitewater safety quiz card folds up and starts closed, with "0 of 6 done" still showing under its title. Tap it to open. The to-do list\'s "Go to the quiz" link opens it for you (as does any link that jumps to a folded card).'],
  },
  {
    version: '0.205.18',
    date: '2027-01-02',
    notes: ['Field titles are never smaller than what they label: in the Shuttle card and other details lists, form fields, checklists, timeline dates and meal lines, titles are now the same size as their content and bold.', 'Accommodations before and after the trip: when they\'re not needed, the card just says "No accommodations needed." in plain text with a pencil to change it, instead of the green tick and the "We do need accommodations" link.'],
  },
  {
    version: '0.205.17',
    date: '2027-01-02',
    notes: ['Shared and SRO boats: when you look at another paddler\'s boats (their boat list, or a trip\'s boat plan), the boats you share with them now come from your own up-to-date copy, with the photos and lending setting, and any shared boats missing from their copy are added. Their own copy only caught up when they opened their profile, so it could be days behind.'],
  },
  {
    version: '0.205.16',
    date: '2027-01-02',
    notes: ['Trip header: the "7 paddlers" count beside the pictures is gone (the Roster widget still has the numbers). The pictures still open the roster.'],
  },
  {
    version: '0.205.15',
    date: '2027-01-02',
    notes: ['A bit more space between cards on every page (24 px, was 16). The home page widgets keep their spacing.'],
  },
  {
    version: '0.205.14',
    date: '2027-01-02',
    notes: ['Trip header: shows up to 9 paddlers\' pictures before the "+ more" count (it was 6).'],
  },
  {
    version: '0.205.13',
    date: '2027-01-02',
    notes: ['Roster page: paddlers who aren\'t confirmed yet show a "Confirm" button instead of a question mark; tapping it confirms them straight away (your own, or anyone\'s for trip leaders). Once confirmed, the tick opens the usual choices to change it.', 'Fix: the trip\'s planner couldn\'t take back their own confirmation. Choosing TBD left the answer blank, and a blank answer counts the planner as confirmed, so it bounced back. TBD is now saved as its own answer.'],
  },
  {
    version: '0.205.12',
    date: '2027-01-02',
    notes: ['Gear → Boats: each boat\'s box gives the name its full width (long names wrap instead of being cut off), the pencil sits in the bottom right corner, and the ✕ is gone. To take a boat off the trip, open it with the pencil and choose "Remove this boat" at the bottom; it still asks before removing.'],
  },
  {
    version: '0.205.11',
    date: '2027-01-02',
    notes: ['Roster widget: a paddler who\'s going gets the small green tick on their picture, like the faces on the to-do list, instead of a tick off to the side. Maybe, invited and not going keep their marks at the side.'],
  },
  {
    version: '0.205.10',
    date: '2027-01-02',
    notes: ['Gear → Boats: the Boats card lists its boats in two columns on wider screens, so six boats fit without the card stretching well past the pack-space card beside it. The "Paddlers" word before the names is dropped there to make room.'],
  },
  {
    version: '0.205.9',
    date: '2027-01-02',
    notes: ['Main tab names are now navy (the trip\'s second colour, SRO navy by default); the open tab stays pink. In dark mode they use a light navy so they still read.', 'Trial look (?look=navy): the footer box at the bottom of the home page has proper padding, with "How was this made?" inside it on the same line.'],
  },
  {
    version: '0.205.8',
    date: '2027-01-02',
    notes: ['Trial look (?look=navy): at some window sizes the home page tiles vanished behind the background map and only came back on hover. They now always sit above it, on a slightly firmer background. The "days to go" words in the countdown read properly again.'],
  },
  {
    version: '0.205.7',
    date: '2027-01-02',
    notes: ['Trial look, off unless you open a trip\'s home page with ?look=navy on the end of the address (?look=plain turns it off): a navy band under the top bar that fades slowly into the page, the trip photo back in its rounded frame, and a background map with many more contour lines and no place names, roads or borders.'],
  },
  {
    version: '0.205.6',
    date: '2027-01-02',
    notes: ['Trial, on trips whose banner is the river map (laptops and tablets): the map is the background of the whole home page, a little darker, staying put as the page scrolls, and the tiles are slightly see-through over it.'],
  },
  {
    version: '0.205.5',
    date: '2027-01-02',
    notes: ['Roster: no "Member" label either. No crown means a member; leaders still have the pencil to change someone\'s role.'],
  },
  {
    version: '0.205.4',
    date: '2027-01-02',
    notes: ['Roster: trip leaders have a small black crown to the right of their name instead of a "Trip leader" label (hover or a screen reader says "Trip leader"). Editors keep their Editor label.'],
  },
  {
    version: '0.205.3',
    date: '2027-01-01',
    notes: [
      'SRO Gear Lending Library card: shows only the 8 newest items added to the library (and how many there are in all). Searching looks through the whole library on the server, up to 30 matches, so the card stays light as the library grows. Needs the new Code.gs.',
      'Gear: everybody\'s name pill has its own colour (Bringing, Needs one, Can lend), the same person in the same colour everywhere.',
    ],
  },
  {
    version: '0.205.2',
    date: '2027-01-01',
    notes: ['Home page header on laptops and tablets: a thinner band (about 320 px instead of 400), with a slightly smaller trip name and tighter spacing.'],
  },
  {
    version: '0.205.1',
    date: '2027-01-01',
    notes: ['Home page header on laptops and tablets: the trip photo fills the left third of the screen, edge to edge from the tabs to the bottom of the header, with the trip name and details beside it. Phones keep the photo on top.'],
  },
  {
    version: '0.205.0',
    date: '2027-01-01',
    notes: [
      'Sign in without Google: "Create an account with email" on the sign-in page. People type their name and email, get a 6-digit code by email, and they\'re in. "Sign in with email" does the same on another device. Needs the new Code.gs.',
      'Email accounts work like Google ones: trips, invites, join requests, roles, profiles, comments, the gear library link and the emails. If someone already has a Google account with that address, the code signs in to that same account (and the other way round), so nobody ends up with two.',
      'Codes last 15 minutes, allow 5 tries, and at most 5 a day go to one address.',
      'The account card says how the account signs in, and Google Drive features note that they need a Google account.',
    ],
  },
  {
    version: '0.204.10',
    date: '2027-01-01',
    notes: ['About the trip: the paddling distance shows its unit beside the number, in miles for anyone who chose miles in their profile.'],
  },
  {
    version: '0.204.9',
    date: '2027-01-01',
    notes: ['Comments on About the trip, Water level, Emergency services, External route resources and Trip itinerary sit inside their card, with rounded corners, like the other cards.'],
  },
  {
    version: '0.204.8',
    date: '2027-01-01',
    notes: ['About the trip: a Trip notes section for anything else the crew should know.'],
  },
  {
    version: '0.204.7',
    date: '2027-01-01',
    notes: ['Invite someone: more room around the fields, and the Make an invite link button lines up with its field.'],
  },
  {
    version: '0.204.6',
    date: '2027-01-01',
    notes: [
      'Discussions: a link icon on each discussion copies its address, ready to paste anywhere.',
      'Links to a discussion show its title in announcements, comments and discussions, and open in the planner instead of a new tab.',
    ],
  },
  {
    version: '0.204.5',
    date: '2027-01-01',
    notes: [
      'Home page: an announcement\'s title is now the big pink line on its tile. It always stays on one line, getting smaller on narrow screens.',
      'Writing an announcement: the window has a title field, up to 5 words.',
      'The Announcements icon is the same size as the icons on the other tiles.',
    ],
  },
  {
    version: '0.204.4',
    date: '2027-01-01',
    notes: ['Roster tile: names in three columns on wide screens (up to 15 shown). With more than 12 paddlers the names, faces and ticks get smaller and fit four to a row (up to 24 shown).'],
  },
  {
    version: '0.204.3',
    date: '2027-01-01',
    notes: [
      'Home page tiles: a smaller icon at the top left, with the label and the big pink line beside it; the rest of each tile uses its full width.',
      'Announcements: a plus in a circle writes a new one (a pencil suggested editing an old one).',
    ],
  },
  {
    version: '0.204.2',
    date: '2027-01-01',
    notes: ['Home page: the Discussions tile is a small tile like the others (a big pink "3 unread" or "All read", and the latest discussion), placed after Roster, which is back beside Announcements.'],
  },
  {
    version: '0.204.1',
    date: '2027-01-01',
    notes: [
      'Announcements widget: leaders write a new one from a small pencil button (it opens a short window) instead of an always-open box.',
      'The Announcements window has more room around and below the Scheduled reminders section.',
      'A new Discussions tile on the home page, next to Announcements: how many unread posts there are, and the discussions they\'re in with the latest line from each.',
    ],
  },
  {
    version: '0.204.0',
    date: '2027-01-01',
    notes: [
      'Announcements are separate from Discussions: short messages from the trip leaders, right in the Announcements widget on the home page. It shows the latest (a pinned one first), leaders post from it, and "Previous announcements" opens all of them in a window to scroll back through.',
      'Announcements no longer appear in Discussions, and the widget no longer says Discussions. Links from the bell and emails open the announcement on the home page.',
      'Scheduled reminders (leaders) moved into the Announcements window, since that\'s where they get posted.',
    ],
  },
  {
    version: '0.203.11',
    date: '2026-12-31',
    notes: ['Task window: a Save button at the bottom ("Changes save as you go" beside it). It saves anything still being typed, like notes or a new name, and closes the window.'],
  },
  {
    version: '0.203.10',
    date: '2026-12-31',
    notes: ['Task window: rename a task right in its title (tap the name or the pencil; Enter saves). "Set responsibility ▾" opens who does it, the defaults tick and Delete task inside the window, pushing the rest down, instead of a second window on top.'],
  },
  {
    version: '0.203.9',
    date: '2026-12-31',
    notes: ['Opening a task\'s comment from Discussions or the bell now goes step by step: the to-do board shows, the task\'s row (or card) scrolls into view and flashes pink, then its window opens and the comment flashes.'],
  },
  {
    version: '0.203.8',
    date: '2026-12-31',
    notes: [
      'To do: boat repair jobs always carry a new Repairs label (it can be filtered like the others).',
      'Profile pictures on tasks sit side by side instead of overlapping, and the done tick is drawn cleanly on top.',
      'Opening a task\'s comments from Discussions (or the bell) goes to the to-do board, opens that task\'s window and its comments, and flashes the comment.',
    ],
  },
  {
    version: '0.203.7',
    date: '2026-12-31',
    notes: ['To do list: profile pictures in the Who column stack three to a row (and the "0 of 6 answered" text wraps), so the task names get more room, especially on phones.'],
  },
  {
    version: '0.203.6',
    date: '2026-12-31',
    notes: [
      'To do labels: Food, Gear, Permits, Travel, Safety and Boats, plus any the trip adds ("+ New label" in a task). They show on cards and in the list, and the bar has a label filter.',
      'Due-date emails: the day before a task is due, the people still on it get an email (for a group task, the trip\'s leaders). Needs the new Code.gs.',
      'Every column (except Done) has its own "+ Add a task", so a new task can start in Started or Needs review.',
      'Start dates: a task with a start date still ahead is tucked away under "Starting later" until then.',
      'Archive: a done task can be archived from its window, which takes it off the board without deleting it. "Archived" in the bar shows them, and "Restore to the board" brings one back.',
    ],
  },
  {
    version: '0.203.5',
    date: '2026-12-31',
    notes: [
      'To do: List is the first and standard view. Click any column heading (Task, Who, Due, Stage, Status) to sort by it; click again to reverse. Done tasks stay at the bottom.',
      'The Who column shows profile pictures with a tick on each person who has done their part; hover to see everyone\'s names.',
      'A bigger task window: a tick box beside the task name, status, due date, who (tap a face to tick their part), notes, a checklist of smaller steps with a progress bar, files and pictures, and the comments at the bottom.',
      'Cards show the due date (red once it\'s late), checklist progress, files and notes at a glance. More room around the board and its toggles.',
    ],
  },
  {
    version: '0.203.4',
    date: '2026-12-31',
    notes: ['Task lists (the board\'s List view and the Post-trip checklist): done tasks move to the bottom and are hidden until you press "Show done".'],
  },
  {
    version: '0.203.3',
    date: '2026-12-31',
    notes: ['To do board: Cards and List are a toggle, like Show all and Only mine, instead of tabs.'],
  },
  {
    version: '0.203.2',
    date: '2026-12-31',
    notes: [
      'Tasks: "Who does it" can be several people (each ticks their own part), as well as everyone or the group.',
      'To do: the checkbox icon is black and white, and the comment count on cards uses a plain line icon.',
      'Task windows opened from the board close with the ✕ only (no extra Close button).',
      'Phones: the new-version bar is one short line ("New version ready" and Reload) and stays clear of the feedback button.',
    ],
  },
  {
    version: '0.203.1',
    date: '2026-12-31',
    notes: ['To do board: the trip-plan prompts (Set the trip dates, How are you getting there?, Boats, Fill the crew, the Pre-trip questions) are cards on the board now. They tick themselves, so they move by themselves: Waiting, Started once some answers are in, Done when they\'re all in. Trying to drag one explains this and offers a button to the place to answer it.'],
  },
  {
    version: '0.203.0',
    date: '2026-12-31',
    notes: [
      'Trip plan › To do is now a board: Waiting, Started, Needs review and Done, with a Cards view (drag cards between columns) and a List view (change the status from a menu). Tap a card for its ticks, people, comments and edit pencil.',
      'Show all or Only mine, a stage menu (pre-trip, on the river, post-trip, or all), and Full width to stretch the board from edge to edge.',
      'Done means ticked off, so every automation still works: moving a card to Done ticks it (asking first when it would tick other people\'s parts), and moving it out unticks it. Tasks that tick themselves (the safety quiz, the Welcome questions, library pick-ups and returns, tent requests) can\'t be moved in or out of Done by hand; the board says where they get done. Automatic tasks are marked and say where their wording comes from.',
    ],
  },
  {
    version: '0.202.6',
    date: '2026-12-31',
    notes: ['Meal plan by person: the role sits on the day line ("Day 2 · Dinner · Plans and cooks") instead of in a tag off to the side.'],
  },
  {
    version: '0.202.5',
    date: '2026-12-31',
    notes: ['Meal plan by person: each meal shows just "Day 2 · Dinner", without the date.'],
  },
  {
    version: '0.202.4',
    date: '2026-12-31',
    notes: ['Edit theme: changes are a draft until you press Save theme, then confirm ("Everyone on the trip will see the new look. Save it?"). The page shows the draft colours while the window is open; ✕, Cancel, Escape or a click outside leave without saving and put the trip\'s look back. This includes a new trip photo chosen in the window.'],
  },
  {
    version: '0.202.3',
    date: '2026-12-31',
    notes: ['Home page Map tile: always shows the distance to paddle, never a pin count. It adds up the days when they have distances; otherwise it measures the river from the put-in to the take-out.'],
  },
  {
    version: '0.202.2',
    date: '2026-12-31',
    notes: ['Edit theme: each colour choice shows one dot, the colour itself, with a line under each row saying where that colour is used. The suggested second colour is marked "Suggested".'],
  },
  {
    version: '0.202.1',
    date: '2026-12-31',
    notes: [
      'Fixed: browsers that still had a page from before v0.200 open could stay stuck on that old version however often they refreshed. A new version now takes over by itself once it has downloaded; the "new version is ready" bar still offers the reload, and a page left in the background reloads on its own.',
    ],
  },
  {
    version: '0.202.0',
    date: '2026-12-31',
    notes: [
      'Edit theme: a trip can have its own logo, shown in the top bar in place of the SRO one (kept as a PNG so see-through backgrounds stay see-through).',
      'Edit theme: a heading font for the trip: Lexend (SRO), Fraunces (a friendly serif) or Nunito (rounded).',
      'Edit theme: drag the preview (or use the arrow keys) to choose which part of the banner picture or blurred photo shows.',
      'Saved looks: save a trip\'s colours, font, logo and banner under a name (a club, a regular group), use it on another trip, and choose one for your new trips to start with. Kept with your profile.',
      'Dark mode: in the ⋮ menu, Appearance cycles between matching your device, light and dark. Theme colours lighten so text stays readable on the dark background. Printing always uses the light colours.',
      'The trip book shows the trip\'s banner (or photo) and logo at the top in its colours, and the float plan page for people at home uses the trip\'s colours, font, logo and banner (after its link is next updated).',
    ],
  },
  {
    version: '0.201.0',
    date: '2026-12-31',
    notes: [
      'Edit theme (leaders, beside "Arrange the home page"): the trip photo, the banner behind the header and the trip\'s two colours, with a live preview.',
      'Banner choices: the blurred trip photo, the river map, a picture of its own, or none. An uploaded banner is cropped to a wide 5:2 strip, shrunk to 2000 px across, and washed with white so the header text stays readable; leaders can make the wash lighter or stronger.',
      'Six colour themes (SRO pink, orange, blue, green, red, purple), each paired with a deep partner colour; any main colour can go with any partner. The whole planner repaints, and text colours adjust so they stay readable (dark text on the orange and green buttons).',
      'SRO pink text and buttons are a touch deeper (#DC1E80) so small pink text on white reaches the 4.5:1 reading standard. Big numbers, borders and highlights keep the original pink.',
      'The picture behind the header now starts drifting as soon as the page scrolls, and drifts further (half the scroll speed).',
    ],
  },
  {
    version: '0.200.2',
    date: '2026-12-31',
    notes: [
      'Home page: the Roster tile\'s big number is the confirmed paddlers ("4 paddlers"), with "2 yet to be confirmed" under it.',
      'Home page tiles: the label at the bottom (Roster, Route info, My details…) sits on the right, beside the arrow.',
      'Boat cards: the owner and boat name stay at the top whether or not there\'s an "Awaiting repair" tag beside them.',
    ],
  },
  {
    version: '0.200.1',
    date: '2026-12-31',
    notes: ['Boat cards: the wrench (add a repair) sits just before the hull name, and the owner\'s name and the boat\'s name have an ordinary space between them.'],
  },
  {
    version: '0.200.0',
    date: '2026-12-31',
    notes: [
      'New versions arrive faster: while the planner is open it checks for a new version every minute (and whenever you come back to it). When one is ready, a small bar says so with a Reload button; if the planner is in the background, it switches over by itself.',
    ],
  },
  {
    version: '0.199.3',
    date: '2026-12-31',
    notes: ['Boats in a trip: a small wrench beside each boat\'s name adds a repair to that boat right there.'],
  },
  {
    version: '0.199.2',
    date: '2026-12-31',
    notes: ['Boats in a trip: the photo is about half as wide on laptops, so the diagram has more room.'],
  },
  {
    version: '0.199.1',
    date: '2026-12-31',
    notes: [
      'Home page map tile: the big number is now the trip\'s total paddling distance, with the rapids, campsites and other spots underneath. It shows the number of pins only while the route has no distance yet.',
    ],
  },
  {
    version: '0.199.0',
    date: '2026-12-31',
    notes: [
      'Boats in a trip show the boat\'s photo (from its owner\'s boat list). On laptops the photo sits on the left with the diagram beside it; on phones it sits above.',
      'A boat with no photo (for example a guest\'s boat brought just for this trip) keeps the centred diagram with a small "Add a photo of this boat" link. That photo is kept with the trip, and can be changed or removed.',
    ],
  },
  {
    version: '0.198.0',
    date: '2026-12-31',
    notes: [
      'Boat repairs can be edited where you see them. In a trip (Gear › Boats), the Repairs before the trip card has + Add a repair and a pencil on each repair (what, who, finish by, done, delete).',
      'In your boat list and gear shed, a boat\'s details let you add, change, tick off and delete its repairs for each trip it\'s on.',
    ],
  },
  {
    version: '0.197.2',
    date: '2026-12-31',
    notes: [
      'Roster: in a paddler\'s role window, "Remove from the trip" is now "Take away their access", and its warning says plainly that it locks them out of the trip on every device (and how to tidy the roster without doing that).',
    ],
  },
  {
    version: '0.197.1',
    date: '2026-12-31',
    notes: [
      'My to do: the tasks that tick themselves (safety quiz, Welcome questions) sit on one line like the others, instead of the circle on a line of its own.',
    ],
  },
  {
    version: '0.197.0',
    date: '2026-12-31',
    notes: [
      'Comments and discussions: the profile photo now sits inside the card beside the name, so they take less room.',
      'Every reply has its own Reply button. Answers show indented under what they answer, two levels deep at most (deeper answers stay at the second level and say who they are replying to).',
    ],
  },
  {
    version: '0.196.0',
    date: '2026-12-31',
    notes: [
      'Tents: to stay in someone else\'s tent, tap "Ask to stay here". The tent\'s owner (or a trip leader) accepts or says no thanks, like accepting a ride. Owners get a to-do until they answer. Only the owner and leaders can change who is in a tent.',
      'To do: "Answer the Welcome to the Trip questions" now lists everyone, with a tick for those who have answered, like the other everyone-tasks.',
    ],
  },
  {
    version: '0.195.1',
    date: '2026-12-31',
    notes: [
      'Scheduled reminders moved to the bottom of the Discussions page (leaders only). When one goes out, it is posted in Announcements at the top.',
    ],
  },
  {
    version: '0.195.0',
    date: '2026-12-31',
    notes: [
      'Scheduled reminders: trip leaders can schedule a reminder in Announcements with a date and time. At that time the planner emails the trip leaders and posts the reminder as an announcement (for example, when campsite bookings open two weeks ahead).',
    ],
  },
  {
    version: '0.194.1',
    date: '2026-12-31',
    notes: [
      'Fixed: a paddler could end up on the roster twice when a device opened the trip before it had heard back from the planner\'s data. Devices now wait for that before adding you.',
      'Any second entry for the same paddler is folded into the first by itself: their answers, ticks and jobs move across (the newer answer wins) and the extra entry goes.',
    ],
  },
  {
    version: '0.194.0',
    date: '2026-12-31',
    notes: [
      'Suggested gear: Personal items (now including the drive-home bag) have no Have it / Need to borrow / Can lend switch, and the sub-sections have clear headings.',
      'Group gear and Borrow / lend: who is bringing, who needs one and who can lend each have their own column.',
      'Gear shed: Lending and Hide from others are no longer in a grey box.',
      'Comments: Reply is a solid navy button.',
      'Magnetawan: the seasonal flow chart (median, record high and low, today and this year), worked out from the whole Britt gauge record.',
      'New trips no longer get the Split Rock Handbook line in External route resources.',
    ],
  },
  {
    version: '0.193.0',
    date: '2026-12-30',
    notes: [
      'Gear shed and the SRO Gear Lending Library work together: from the library\'s Add equipment, open your gear shed, tick what you\'d like to lend and list it in one go.',
      'Listed items stay in step both ways: change the name, maker, description, condition, quantity, lending choice or photos in either place and the other follows.',
      'Listed items show a "Library" tag in your gear shed. Deleting one from the gear shed keeps it in the library.',
    ],
  },
  {
    version: '0.192.0',
    date: '2026-12-30',
    notes: [
      'Distances show in kilometres and metres everywhere, with no miles alongside (the measuring tool included).',
      'New Measurements setting in your profile: choose Miles and feet and every distance, river marker ("mi 40.8"), paddling speed and wind speed (mph) shows that way for you. Only changes what you see.',
    ],
  },
  {
    version: '0.191.0',
    date: '2026-12-30',
    notes: [
      'The profile, gear shed and boats pages now have the same top bar ends as a trip: sync status, the version, your photo (opens your profile) and the \u22ee menu (My profile, My gear shed, My boats, All trips).',
      'Sync status and version show in the top bar on phones too: the sync status as its coloured dot with the version small beside it, and a long trip name shortens to make room.',
    ],
  },
  {
    version: '0.190.0',
    date: '2026-12-30',
    notes: [
      'Your personal gear library is now your Gear shed everywhere ("Tim\u2019s gear shed", "Open my gear shed"), so it isn\u2019t mixed up with the SRO Gear Lending Library.',
      'The \u22ee menu at the top right has My gear shed, under My profile.',
    ],
  },
  {
    version: '0.189.0',
    date: '2026-12-30',
    notes: ['Maps: a \U0001F4CF Measure tool. Tap the map or any pin to add points; it shows the straight-line distance for each leg and in total (km and miles), and, when the points are on the route, the distance along the river too. Drag points to adjust, Undo point or Backspace to take the last one off, Clear, or Escape to stop. Distances are worked out on the earth\u2019s true shape (WGS84), accurate to well under a metre.'],
  },
  {
    version: '0.188.0',
    date: '2026-12-30',
    notes: ['Maps: clicking a pin opens its details beside the map straight away (as well as its pop-up), and clicking another pin switches to that one. In full screen, the pop-up alone shows.'],
  },
  {
    version: '0.187.0',
    date: '2026-12-30',
    notes: ['The app version shows in small, faint type in the top bar, beside the sync status (on wider screens; phones still have it at the foot of each page).'],
  },
  {
    version: '0.186.0',
    date: '2026-12-30',
    notes: ['Maps: rapids are numbered in the order the river flows past them, worked out from where they sit on the route. Adding or moving one renumbers every rapid below it, on the map, in the List, Route info and the trip book. The manual Order box only shows where a river has no route line.'],
  },
  {
    version: '0.185.1',
    date: '2026-12-30',
    notes: ['SRO Gear Lending Library card: your own gear in the library now shows too, tagged Yours (it was left out before).'],
  },
  {
    version: '0.185.0',
    date: '2026-12-30',
    notes: [
      'Borrow and lend: each item fits on one line: the item, who needs one (with smaller Borrow from \u2026 and I can lend it buttons) and who can lend it.',
      'Maps: Undo while editing the map (the \u21b6 Undo button in the edit bar, or Ctrl/\u2318+Z). It takes back adding, moving, editing, recolouring, removing or hiding a pin, and moving a pin to the river map, newest first.',
    ],
  },
  {
    version: '0.184.0',
    date: '2026-12-30',
    notes: [
      'Gear \u203a Borrow / lend has an SRO Gear Lending Library card. Library members see the gear the library would show them, with what\u2019s free over the trip\u2019s dates, a search, categories and each item\u2019s details, plus a link to browse and request in the library. Read straight from the library\u2019s own Sheet; nothing is changed there.',
      'Library bookings that touch a trip come into it: the card lists the crew\u2019s bookings, the borrower gets Pick up \u2026 and Return \u2026 by \u2026 on their to-do lists (ticked off by the library as it\u2019s picked up and checked back in), Gear to return includes them, and My details reminds you to pick up and return library gear as the dates get close.',
    ],
  },
  {
    version: '0.183.0',
    date: '2026-12-30',
    notes: [
      'Maps: pins can have their own colour. In Edit the map, open a pin\u2019s Icon and colour and pick one of 12 colours, or Default. The map, its pop-up, the List view and the details pane all use it.',
      'Maps: a description (or any other field) no longer turns to capital letters while you edit it.',
    ],
  },
  {
    version: '0.182.2',
    date: '2026-12-30',
    notes: ['"From Google Drive" is back, now that the app\u2019s Google sign-in is published.'],
  },
  {
    version: '0.182.1',
    date: '2026-12-30',
    notes: ['A Privacy page (planner.splitrockoutdoors.ca/privacy/), linked at the foot of every page, explaining what the planner keeps, where, and the Google permissions it uses.'],
  },
  {
    version: '0.182.0',
    date: '2026-12-30',
    notes: [
      'Roster page, tidied (especially on phones): one line per paddler with their photo (tap for contact details), their name (tap for their profile), any important details under it, the same status icon as the home page roster card (\u2713 confirmed, ? not decided, \u2709 invited, \u2715 declined) and their role. Tap the icon to change your own answer or, as a trip leader, anyone\u2019s; that window also has Remove from the trip. "Confirmed for the trip", See profile and the Remove button are gone, and a plain Member role only shows to leaders.',
    ],
  },
  {
    version: '0.181.1',
    date: '2026-12-30',
    notes: ['"From Google Drive" buttons are hidden for now, until Google sign-in for the app is out of testing. Cropping stays.'],
  },
  {
    version: '0.181.0',
    date: '2026-12-30',
    notes: ['Personal gear list: an "Open my gear library" button beside + Add from my gear.'],
  },
  {
    version: '0.180.2',
    date: '2026-12-30',
    notes: [
      'Maps: the pin pop-up has a Drive button beside 📷 Photo, so you can add a photo from Google Drive without opening the details.',
    ],
  },
  {
    version: '0.180.1',
    date: '2026-12-30',
    notes: [
      '"From Google Drive" is switched on.',
      'My boats: notes no longer show on the boat cards; they\u2019re in the boat\u2019s details with everything else.',
    ],
  },
  {
    version: '0.180.0',
    date: '2026-12-30',
    notes: [
      'Crop pictures as you add them, everywhere a picture goes in: gear and boats, profile photos, the trip cover, announcements, map pin photos and uploaded maps, receipts, notes, discussions, the trip report, booking confirmations and ideas & bugs. Drag the frame, drag a corner to resize, rotate a quarter turn, or pick a shape (Free, Square, 4:3, 16:9). Skip keeps the whole picture; with several pictures, Skip the rest. Profile photos start square, gear and boats 4:3.',
      '"From Google Drive" beside those upload buttons picks pictures (and PDFs for maps and confirmations) straight from your own Google Drive, then crops and uploads them like any other. Shows once the app\u2019s Google API key is set.',
    ],
  },
  {
    version: '0.179.0',
    date: '2026-12-30',
    notes: [
      'Borrow / lend lists each item once: who needs one (with Borrow from \u2026 or I can lend it, then who they\u2019re borrowing from and a handed-over tick), and everyone who can lend it. Items with spares but nobody asking follow under Spares on offer.',
    ],
  },
  {
    version: '0.178.0',
    date: '2026-12-30',
    notes: [
      'Personal gear \u203a Suggested gear, restyled like Group gear: one row per item with a flat three-way switch (Have it, Need to borrow, Can lend) on the right, and in line under the item who else has one and, when you need to borrow, who can lend it to you. The old table and its columns are gone.',
    ],
  },
  {
    version: '0.177.0',
    date: '2026-12-30',
    notes: [
      'Group gear: the names of the people bringing an item now sit right after the item name on the same line, side by side, instead of stacking at uneven spots on the far right.',
    ],
  },
  {
    version: '0.176.0',
    date: '2026-12-30',
    notes: [
      'Group gear, remade: compact rows with one "Can bring" box each (a new rounded checkbox that fills pink with a white tick), the item, and the first names of everyone bringing it as small blue chips on the same row. No recommended column and no limit on how many people tick an item.',
      'Maps: the map card has three tabs: Map, List and Distance planner. List puts rapids, portages, campsites and other points in one list in route order, with filter chips; picking one opens the same details pane beside it. The separate Rapids, Portages, Campsites and Distance planner cards are gone.',
    ],
  },
  {
    version: '0.175.0',
    date: '2026-12-30',
    notes: [
      'Map details (campsites, rapids, portages and other points) restyled: a coloured kind label over the name, the km and position on one line, details as label-over-text rows (hazards marked in pink), and clear sections for the trip note and photos. Example text removed from the note, link and position fields.',
      'Photos on map pins open large in a viewer, from the details or straight from the map pop-up, with arrows to step through them. Whoever added a photo, and trip leaders and SRO members, can delete it there.',
      'Trip leaders and SRO members choose where a new pin photo goes: the river map (every trip) or this trip only. Everyone else\u2019s photos stay with their trip.',
      'Maps: a Full screen button in the map toolbar (beside Edit the map), as well as the square button under the zoom.',
      'The comments bar at the bottom of the map details now sits straight inside the pane.',
      'Route info: comments at the bottom of the Water level card.',
    ],
  },
  {
    version: '0.174.0',
    date: '2026-12-30',
    notes: [
      'Ideas & bugs board: uses the whole window and takes the look of the Catch that eddy board: white page, underlined tabs, grey columns with pinned headings and counts, cards with coloured ID chips, a two-line preview and severity, a pink + to add a card, and each card\u2019s details in a side drawer (Escape closes it). The list and Copy for Claude views match.',
      'Plan your trip: more room above the Start over and Save and finish later buttons.',
    ],
  },
  {
    version: '0.173.0',
    date: '2026-12-29',
    notes: [
      'Repairs before the trip: the countdown ("155 days left") now follows the repair text in line instead of taking its own column, so rows aren\u2019t squeezed on phones. SRO boats no longer read "Tim Robinson\u2019s SRO\u2019s \u2026".',
    ],
  },
  {
    version: '0.172.0',
    date: '2026-12-29',
    notes: [
      'Gear library: more space around the page title, below the icon band and above the search and sort tools.',
    ],
  },
  {
    version: '0.171.0',
    date: '2026-12-29',
    notes: [
      'Flat menus: the sort and view switches (gear library and elsewhere) lose their inner grey track and shadow, to match the flat SRO style.',
    ],
  },
  {
    version: '0.170.0',
    date: '2026-12-29',
    notes: [
      'Gear library on phones: boats no longer say "Boat details", so their names have room; tapping a boat still opens its details.',
    ],
  },
  {
    version: '0.169.0',
    date: '2026-12-29',
    notes: [
      'My boats: "Hide from others" under the Lending choice in each boat\u2019s editor. A hidden boat doesn\u2019t show when others browse your boats or your gear library, and is tagged "Hidden from others" on your own card.',
    ],
  },
  {
    version: '0.168.0',
    date: '2026-12-29',
    notes: [
      'My boats: each boat card shows its notes in a Notes section (up to three lines), and the boat\u2019s details have their own Notes section above Repairs.',
    ],
  },
  {
    version: '0.167.0',
    date: '2026-12-29',
    notes: [
      'My boats: every boat, SRO boats included, has a Lending choice in its editor (Not for lending, Core SRO members, Core SRO members and guests), the same as the gear library. It shows in the boat\u2019s details and as a tag on its card. Boats already marked "willing to lend" start as Core SRO members.',
    ],
  },
  {
    version: '0.166.0',
    date: '2026-12-29',
    notes: [
      'The ride home: "Worked out from the return plans" is no longer a big pink button. If you haven\u2019t picked a driver, a quiet line says so; tap a picked chip again to clear it.',
      'Whitewater safety quiz: the SRO waves show while the quiz loads in its pop-up.',
      'Gear library: each item has a Lending choice (Not for lending, Core SRO members, Core SRO members and guests) in the item editor and right in its details, plus "Hide from others" so it doesn\u2019t show when others browse your library. Hidden items are marked for you, and hidden gear isn\u2019t offered for lending.',
      'Gear library: the "Host this data in your own Google Drive account." link is underlined.',
      'Boat details on wider screens: the picture takes the left half, with the main facts beside it and the rest full width below.',
    ],
  },
  {
    version: '0.165.0',
    date: '2026-12-29',
    notes: [
      'Whitewater safety quiz: it now opens in a large pop-up, so you stay in the planner, and your score shows as soon as you finish. The card moved to Trip plan \u203a Pre-trip (off My details and the To do tab).',
      'The quiz task stays on everyone\u2019s Pre-trip to do list, ticked for each paddler who has passed or had it waived (it can\u2019t be ticked by hand), with a "Go to the quiz" link that scrolls to the card and flashes it.',
      'Only trip leaders see scores and waivers; everyone else sees a tick for each paddler who has met the requirement.',
    ],
  },
  {
    version: '0.164.0',
    date: '2026-12-29',
    notes: [
      'New trip requirement on whitewater trips: everyone passes the SRO Whitewater safety quiz (80%), or a trip leader waives it. A Whitewater safety quiz card on My details and the To do tab opens the site\u2019s own quiz with your name filled in, and your score comes back by itself. It lists the whole crew (passed, waived, not passed yet, not taken), with Waive and Undo waiver for leaders. A pass is kept on your profile, so it counts on every trip. Until then it\u2019s on your Pre-trip to do list.',
      'Driver starting points typed in but not found on the map are looked up again, so the route can be planned; if that still fails, the card says so instead of asking for a start that\u2019s already there.',
      'Pre-trip: the Reservations card is gone (reservations stay in Trip details \u203a Reservations).',
    ],
  },
  {
    version: '0.163.0',
    date: '2026-12-29',
    notes: [
      'Trip plan: every card title has an icon (to do lists, shuttle, accommodations, transportation, children and dogs, skills review, itinerary, the ride home, gear clean-up, gear to return, photo albums, debrief).',
      'Transportation: boats not loaded yet and paddlers still needing a ride are listed together in a small "Pending issues" box.',
      '"Ride home" is now "The ride home".',
      'Accommodations: a blank entry (opened, then closed without filling in) no longer shows as a bare "Accommodation" and no longer hides "Not needed for this trip"; closing an empty one now discards it.',
    ],
  },
  {
    version: '0.162.0',
    date: '2026-12-29',
    notes: [
      'Shuttle card: the map pin beside From and To is no longer part of the link (only the place name is underlined). The map has a "Shuttle route" caption, and a new Distance row gives the road distance, worked out automatically from the two ends.',
      'Missinaibi: the Foleyet train station now points at the station itself rather than the middle of town, so the shuttle map starts at the station.',
    ],
  },
  {
    version: '0.161.0',
    date: '2026-12-29',
    notes: ['Shuttle card: a Google map of the shuttle drive sits to the right of the details (below them on phones), from where the shuttle starts (the take-out, or the route\u2019s own start such as Foleyet on the Missinaibi) to where it ends (the put-in or drop-off). It follows the From and To in the card, so changing either updates the map.'],
  },
  {
    version: '0.160.0',
    date: '2026-12-29',
    notes: ['Transportation: the driver cards and the vehicle cards are one list now, at the top, in the vehicle card style (people, seats, boats on each rack). Each card has a Travel plan button that opens the driving details: starting point, pick-ups, gear space, trailer, leave time, route, schedule and Google Maps directions. Names, vehicle, seats and boat counts are no longer repeated.'],
  },
  {
    version: '0.159.3',
    date: '2026-12-29',
    notes: ['Roster: the Crew activity link sits to the right of the paddler count.'],
  },
  {
    version: '0.159.2',
    date: '2026-12-29',
    notes: ['The line under every row of folder tabs is plain SRO pink again (the pink-to-navy gradient is undone).'],
  },
  {
    version: '0.159.1',
    date: '2026-12-29',
    notes: ['The pink-to-navy tab line now covers every row of folder tabs: Food, Gear, and the tabs inside Boats, Vehicles and elsewhere, not just the section tabs.'],
  },
  {
    version: '0.159.0',
    date: '2026-12-29',
    notes: ['The line under the section tabs (Roster, Route info and so on) runs from SRO pink to navy. The open tab\u2019s outline takes the same gradient at its spot, so it joins the line without a seam.'],
  },
  {
    version: '0.158.0',
    date: '2026-12-29',
    notes: ['Topo header (Missinaibi trial): zoomed out a step so more country shows around the route, and it now drifts slower than the page as you scroll (parallax). Skipped on devices set to reduce motion.'],
  },
  {
    version: '0.157.0',
    date: '2026-12-29',
    notes: [
      'Trial on the Missinaibi 2027 trip: on wide screens, the trip header\u2019s background is a topo map of the trip\u2019s own river (the Paddler\u2019s Topo map, washed into pale lavender and slightly blurred, with the route a shade darker). It\u2019s drawn once and saved on the device, so it loads instantly and works offline after that.',
      'Profiles: other paddlers can browse your gear library and your boats (Browse ___\u2019s gear library / boats on your profile). Browsing only: nothing can be changed, and private notes stay hidden. A library kept in your own Google Drive can\u2019t be browsed.',
    ],
  },
  {
    version: '0.156.1',
    date: '2026-12-29',
    notes: ['Boat details and the boat editor are a little narrower (880px, between the old 760px and 1000px).'],
  },
  {
    version: '0.156.0',
    date: '2026-12-29',
    notes: ['Boats: Fibreglass and Kevlar are always in the material list, with Royalex and Royalex Lite.'],
  },
  {
    version: '0.155.0',
    date: '2026-12-29',
    notes: [
      'Boat details: wider, the photo fills its frame edge to edge (cropped to fit), and Edit is a plain outlined button beside a pink Done.',
      'Boat editor: outfitting is three lists of tick boxes: Outfitting (grab handles, flotation cages, skid plates), Tandem outfitting (kneeling pads, thigh straps) and Solo outfitting (kneeling pads, thigh straps, saddle, foot braces). Any tick counts as outfitted; ticks under Tandem or Solo say which way. Older answers carry over.',
    ],
  },
  {
    version: '0.154.0',
    date: '2026-12-28',
    notes: [
      'Profile: the My boats card shows how many boats, with an "Open my boat list" button, like the gear library card.',
      'Boat editor: fields line up (material is a normal field; condition and name get more room), and the maker\u2019s description, weight and link are gone, as is the handbook line under outfitting. Pasting a copied picture while editing a boat (or a gear item) adds it to the photos.',
      'Boats without a photo: a solo canoe is drawn a little shorter and slightly slimmer with one seat; a kayak gets its own drawing. SRO boats have a pink pill.',
    ],
  },
  {
    version: '0.153.0',
    date: '2026-12-28',
    notes: [
      'My boats has its own page (from the pen on the My boats card), in the gear library\u2019s style: a card per boat with its picture, or a plain canoe drawing when there isn\u2019t one. Tap a card for its details; Edit opens one form with everything, in sections (the boat, photos, outfitting, gear that stays with it, owners and lending, notes) instead of a run of questions.',
      'Boats can have several photos, added the same way as gear library items, with a carousel in the boat\u2019s details. Boats also have a notes box.',
    ],
  },
  {
    version: '0.152.0',
    date: '2026-12-28',
    notes: [
      'Profile: My whitewater gear, Camping gear I own and Lending are gone from the profile; the gear library covers them now. "Needed to join a trip" is now "Critical info". The Vehicles and trailers card lists each vehicle and trailer. My repair kit starts closed.',
      'Gear library: boats from My boats show in the Boats (or Canoes) category on their own, read-only, each with a "Boat details" link to the same boat details as the boat list. The + on that category explains that boats are managed in the boat list, with a button to open it. Items can\u2019t be dragged into that category.',
    ],
  },
  {
    version: '0.151.0',
    date: '2026-12-28',
    notes: [
      'Gear library items can have several photos. Pick many at once, remove any, and choose which is the main one (shown on the card and in lists). Opening the item shows them as a carousel: arrows, dots, swipe on a phone, or the arrow keys.',
      'The icons in the gear library header come in a new random order on each visit.',
      'The line down the side of a subcategory, and the line that shows where a dragged category will land, run from SRO pink to navy.',
    ],
  },
  {
    version: '0.150.2',
    date: '2026-12-28',
    notes: ['Gear library: the icon band runs from SRO pink to SRO navy (#0F1253). Category names are larger (20px) than the items under them; subcategory names sit between the two.'],
  },
  {
    version: '0.150.1',
    date: '2026-12-28',
    notes: ['Gear library icon band: the pink-to-blue gradient is now the band\u2019s background, with white icons on it.'],
  },
  {
    version: '0.150.0',
    date: '2026-12-28',
    notes: [
      'Gear library: each category and subcategory heading has a + beside its pen to add an item straight into it.',
      'The icon band at the top is now a straight, evenly spaced row, shaded from SRO pink on the left to SRO blue on the right.',
      'Only "Host this data in your own Google Drive account." is the link; the sentence after it is plain text.',
    ],
  },
  {
    version: '0.149.0',
    date: '2026-12-28',
    notes: ['Gear library page: a pale pink band of gear icons across the top, scattered like wallpaper (pans, pots, packs, boots, compass, map, axe, saw, fishing pole and more). Always one row; it repeats on wide screens.'],
  },
  {
    version: '0.148.0',
    date: '2026-12-28',
    notes: [
      'Gear library: the Drive option at the bottom now reads "Host this data in your own Google Drive account. It will still be accessible here, but will live in your account." with a one-colour Drive icon.',
      'Categories can be reordered: drag a category by its heading, or use the up and down arrows that appear with the pen. New categories go to the bottom.',
    ],
  },
  {
    version: '0.147.1',
    date: '2026-12-28',
    notes: ['Gear library intro now reads: "Build your own personal gear list. Draw from this list within any trip."'],
  },
  {
    version: '0.147.0',
    date: '2026-12-28',
    notes: [
      'Gear library: subcategories inside categories (like Paddling \u203a Helmets). Add one from the pen beside a category (+ Subcategory), or pick or start one in the item form.',
      'Subcategories show as their own groups inside the category, each with a pen to rename or delete. Drag items into a subcategory, or onto the category to take them out. Deleting a subcategory keeps its items in the category.',
    ],
  },
  {
    version: '0.146.0',
    date: '2026-12-28',
    notes: [
      'Gear library: an optional link at the bottom, "Keep it in my Google Drive instead". The library is then saved as a file in a "SRO Trip Planner" folder in the person\u2019s own Google Drive (photos too), instead of on their profile. The app can only see the files it makes there.',
      'Each device keeps a copy, so the library opens straight away and works offline. A line at the bottom shows when it last synced, with Sync now. A new device shows a "Load it from Google Drive" button.',
      'If the file is deleted or moved in Drive, the library says so and can save its copy as a new file. "Keep it on my profile instead" moves it back, with its photos.',
    ],
  },
  {
    version: '0.145.1',
    date: '2026-12-28',
    notes: ['Gear library: the Quantity box can be cleared while typing, so 1 can be replaced with any number. Left empty, it goes back to 1.'],
  },
  {
    version: '0.145.0',
    date: '2026-12-28',
    notes: ['Gear library card view shows two columns of cards on phones, with slightly smaller text to fit.'],
  },
  {
    version: '0.144.0',
    date: '2026-12-28',
    notes: ['Gear library: categories and sets no longer show Rename and Remove all the time. A small pen beside the name turns it into a field to rename it (Enter saves, Esc cancels), with a trash can beside it to delete.'],
  },
  {
    version: '0.143.0',
    date: '2026-12-28',
    notes: [
      'Gear library: new default categories (Shelters, Paddling, Sleep systems, Camp kitchen, Storage, Outdoor tech, Canoes, Clothing, Safety, Tools, Furniture, Other). Libraries already saved keep their own.',
      'Each item has "More details", hidden until opened: size, condition (New to Requires repair), replacement value, included components, lending access (core members, or core members and guests) with lending instructions, and private notes. Items needing repair show a red tag.',
      'Sets: group gear for an outing, like "Day paddle", whatever its category. An item can be in any number of sets. See them with the new "By set" sort, tick sets in the item form, or use Choose gear on a set. On a trip, the Personal gear list can add a whole set at once.',
    ],
  },
  {
    version: '0.142.0',
    date: '2026-12-28',
    notes: ['The gear library page is titled with the person\u2019s first name ("Bill\u2019s gear library").', 'On phones it goes edge to edge in white (no grey frame around it), for more room. Larger screens keep the white card on grey.'],
  },
  {
    version: '0.141.0',
    date: '2026-12-28',
    notes: ['My gear library page: a floating pink + in the bottom-right corner adds an item. The feedback button moves up above it on this page.', 'On phones, the library fits the screen: the search box takes the full width, the sort buttons are shorter (Category, Location, A–Z, Newest) and long item names end in "…" instead of running off the card.'],
  },
  {
    version: '0.140.0',
    date: '2026-12-28',
    notes: ['My gear library: each item has a Quantity. More than one shows as a small ×2 beside the name, in the library and in the Personal gear list.', 'Gear brought over from profile answers picks up counts written like "x2", and no longer gets a generic description.'],
  },
  {
    version: '0.139.1',
    date: '2026-12-28',
    notes: ['My gear library now starts with the gear people already entered on their profile: Camping gear I own (one item per thing listed in its details, like each stove or sleeping bag), My tents and My whitewater gear. If more is added there later, the library offers to add it.'],
  },
  {
    version: '0.139.0',
    date: '2026-12-28',
    notes: ['My gear library: each item has an optional Storage location (places you\'ve used before are suggested as you type). It shows in the list, on cards and in the item\'s details, is searchable, and there\'s a new "By location" sort. The trip\'s Personal gear list shows it too, for packing.'],
  },
  {
    version: '0.138.1',
    date: '2026-12-28',
    notes: ['The app version (and the "How was this made?" note) now shows at the bottom of the profile and gear library pages too.'],
  },
  {
    version: '0.138.0',
    date: '2026-12-28',
    notes: [
      'My gear library opens on its own full page (from the profile card\'s "Open my gear library" button or its pencil, and from a trip\'s Personal gear list), with room for wider category boxes and more cards per row.',
      'Profile: space above a full-width card (like Trip history) when it sits under a row of cards.',
    ],
  },
  {
    version: '0.137.0',
    date: '2026-12-28',
    notes: [
      'Maps: Uploaded maps moved to the bottom of the page. Portages and Rapids are collapsible and start closed.',
      'Hazards on this trip no longer has a comment bar.',
      'Switching a trip between whitewater and flatwater is for leaders only and asks for confirmation first.',
      'My gear library (profile › Boats and gear): an optional list of the gear you own, outside any trip. Suggested categories (Camp gear, Kitchen gear, Boat gear, Whitewater gear, Clothing, Sleep system, Safety and first aid, Electronics, Personal items) plus your own; rename or remove any. Drag items between categories. List or card view (photos edge to edge on cards), sorted by category, A–Z or newest, with search. Each item has a name, optional brand, description and photo (upload, or take one with the camera on a phone); tap an item to see it.',
      'Gear › Personal gear: the trip\'s list is now "Suggested gear", and a new "Personal gear list" card lets you add what you\'re bringing from your gear library and tick things off as you pack.',
    ],
  },
  {
    version: '0.136.2',
    date: '2026-12-28',
    notes: ['The canoe icon beside each roof rack and trailer spot is always a filled blue Canyon shape, including empty spots.'],
  },
  {
    version: '0.136.1',
    date: '2026-12-28',
    notes: [
      'Vehicle cards use a car, van or pickup icon from the same icon set as the tents, in place of the drawing. Loaded canoes show as blue Canyon shapes.',
    ],
  },
  {
    version: '0.136.0',
    date: '2026-12-28',
    notes: [
      'Comments and discussions have more room: more padding inside each comment and around the Reply, Edit and Delete buttons, more space between comments and replies, a taller comment box, and more space in discussion posts, topic lists and announcements.',
    ],
  },
  {
    version: '0.135.0',
    date: '2026-12-28',
    notes: [
      'Vehicles and trailers: each vehicle is now one card with a side view (car, van or pickup, towing its trailer when it has one, with a pink canoe on the roof or trailer for each loaded spot), "# of # seats filled" and "# of # canoe slots filled", the riders with their profile pictures and full names (the driver first, marked Driver), and a Boats part with the canoe pickers for the roof rack and the trailer.',
    ],
  },
  {
    version: '0.134.0',
    date: '2026-12-28',
    notes: [
      'Trip plan has a new To do tab, second after Trip decisions, with the pre-trip to do list. Pre-trip now holds the shuttle, accommodations and transportation. Links to the to do list (home tile, My tasks, timeline) go to the new tab.',
      'Vehicles and trailers: each drawing is centred in its card, the car corners are less rounded, and canoes use a small pink Canyon-shaped icon. The canoe pickers read as text, like the people pickers ("+ Add a canoe" or the boat\'s name), inside each card. More space above the "Not loaded yet" line.',
    ],
  },
  {
    version: '0.133.0',
    date: '2026-12-28',
    notes: [
      'Web addresses typed into notes (http, https or www.) now show as links across the app: notes fields, shuttle and safety notes, reservations, map campsites, recipes and more.',
      'Notifications: what you have read (comments, tags, announcements, discussions) is now kept with your account in the trip data, so it carries across devices.',
      'The bell now has a NEW section and an OLD section (the last 30 days). Every notification has an ✕ to dismiss it, and there\'s a Dismiss all button at the top.',
      'Vehicles and trailers: at the bottom of Transportation, each vehicle is drawn from above (car, van or pickup) with the faces of who rides in it, and each trailer with its canoe spots. Pick which canoe goes on each roof rack spot or trailer spot here, or from "Carried on" on each boat\'s card in Boats; both use the same data.',
    ],
  },
  {
    version: '0.132.0',
    date: '2026-12-28',
    notes: [
      'Transportation: the planner no longer puts riders in cars by itself. "Suggested rides" at the top of the card pairs each paddler who needs a ride with the driver who has the smallest detour; the ride is set once the driver and the passenger both accept (leaders can accept for both). "No thanks" drops that pairing and suggests the next driver. The * note is gone.',
      'The first-time tour is now remembered on your profile, so it shows once per person instead of once per device.',
      'Comment boxes grow with their text and no longer show a scroll bar.',
      'Reply is now a clear button on each comment. The app owner can drag a comment onto another (or use "Move under…") to make it a reply, with Undo.',
      'Boat cards: the hull size line stays right-aligned.',
    ],
  },
  {
    version: '0.131.0',
    date: '2026-12-28',
    notes: [
      'Welcome announcement: when someone sets themselves as confirmed, the trip planner posts "[name] is in!" in Announcements (once per person).',
      'Comments inside group decisions line up with the decision box (no more overhanging line, even padding).',
      'Accommodations before and after the trip: roomier form, an SRO-style "Choose a picture or PDF" button instead of the browser\'s file box, and a "Not needed for this trip" option.',
      'Boats you\'re willing to lend: a new question on each boat in My fleet (kept in step with the profile\'s Lending section). Only those boats can be offered to borrow on a trip, and only those show under "Available to borrow". Club boats are left out.',
      'Add a boat: if the owner or type is missing, the dialog now says so instead of doing nothing.',
    ],
  },
  {
    version: '0.130.0',
    date: '2026-12-28',
    notes: [
      'Boat plan: a boat with an unfinished repair shows "🔧 Awaiting repair" at the top right of its card (hover for what needs doing). It goes away when the repairs are ticked off.',
      'Fixed the ⋮ button in the top bar: its dots are centred in the circle again.',
    ],
  },
  {
    version: '0.129.0',
    date: '2026-12-28',
    notes: [
      'Comment bars: the pulsing "new" (and the tagged alert) now sit right beside the word Comments.',
      'Comments on cards can be marked ✓ Resolved. The comment and its replies leave the card (a short note links to them) and stay in Discussions › Comments on cards under "Show resolved", where Reopen puts them back on the card. Resolved comments no longer count as new or ring the bell.',
    ],
  },
  {
    version: '0.128.0',
    date: '2026-12-28',
    notes: [
      'First-time tour: the first time someone opens a trip\'s home page on a device, six short tips point out the home page, Trip details, Trip plan, My details, Food and gear, and the profile picture. Next, Back, Skip and Escape work; it doesn\'t come back unless someone picks "Show the tour again" in the ⋮ menu.',
    ],
  },
  {
    version: '0.127.0',
    date: '2026-12-28',
    notes: [
      'Flatwater trips: leaders can switch a trip between whitewater and flatwater in About the trip. On flatwater trips the water level card is hidden, the hazard choices swap rapids for big lake crossings and cold water, the map leads with portages and campsites (with a Portages list and "route" wording), Add a boat skips the outfitting questions, the starter tasks talk about wind instead of water levels, the home Water tile shows the wind forecast, and Crew safety and skills lists flatwater experience and backcountry trips.',
      'Flatwater trips can add a wind-bound spare day in the trip itinerary. It sits just before the last day; if it isn\'t needed, the group comes out a day early. The safety plan has a "Wind and lake-crossing rules" field.',
      'Float plan link: a read-only page for the people at home (no sign-in): route, dates, who\'s going, each day\'s plan, check-ins, when to call for help and whom to call. Make it from the safety card. The safety plan also has a check-in plan field.',
      'Trip book: the whole plan laid out for printing or saving as a PDF (crew and emergency contacts, safety plan and emergency services, day by day, rapids and portages, menu, group gear, and optional medical notes). In the ⋮ menu and the safety card.',
      'Get ready for offline now also brings the trip, river map, crew profiles, recipes and default lists up to date, saves the latest weather, water level and fire danger, and keeps the fonts and the crew\'s profile photos for use without signal.',
    ],
  },
  {
    version: '0.126.0',
    date: '2026-12-28',
    notes: [
      'Notifications: the bell in the top bar rings every few seconds and its badge pulses while something is new. It lists where you were tagged, new announcements, new discussions and replies, and new comments on cards. "Mark all as read" clears them all.',
      'Each group decision has its own comments. The old single thread at the bottom only shows if it already has comments.',
      'Comments added to: Accommodations before the trip, Accommodations after the trip, Ride home, Gear clean-up and return, Gear to return, and Google photo albums.',
    ],
  },
  { version: '0.125.1', date: '2026-12-28', notes: [
    'Menu plan: the meal you drag keeps its card shape instead of stretching into a tall strip, and holding it near the top or bottom of the screen scrolls the page to reach other days.',
  ] },
  { version: '0.125.0', date: '2026-12-28', notes: [
    'Menu plan: drag a meal to another day in the same column (on a touch screen, press and hold first). If that day already has a meal, it bounces to the nearest free day in the column.',
  ] },
  { version: '0.124.0', date: '2026-12-28', notes: [
    'Crew activity (leaders only, from the Roster card): when each paddler last used the app, their last change to the trip and what it was to, and how many changes they made this week and in all.',
  ] },
  { version: '0.123.0', date: '2026-12-28', notes: [
    'Trip map: a watchdog keeps the topo background from staying blank. For the first 40 seconds and after every pan or zoom it resizes the background if it has no size, clears a stuck zoom that stops it following the map, and rebuilds it if no map tiles have arrived after 9 seconds (up to 4 times).',
  ] },
  { version: '0.122.0', date: '2026-12-27', notes: [
    'Route info: Hazards on this trip sits right after Fire danger, a third of the width.',
    'Ideas & bugs, after the Catch that eddy board: the board scrolls in its own box with the column headings always in sight; every column runs to the bottom, so a card can be dropped anywhere in it; drag the empty space with a mouse to scroll; ✓ Done on each card (with Undo); and a Move to menu on phones.',
  ] },
  { version: '0.121.0', date: '2026-12-27', notes: [
    'Water levels chart: this year\'s daily flow as a pink line. The live gauge keeps 30 days, so each day is saved on the trip as people open the chart and the line fills in through the season.',
    'Ideas & bugs: the owner can drag cards between columns (mouse or touch), including onto a Done column. The card pop-up\'s Done button saves any field you were in before closing.',
    'Trip home on phones: smaller big numbers and short lines so more fits.',
    'Roster tile: a green ✓ (or ? for undecided) in a circle instead of the word, so names are never cut off; long names wrap.',
    'Recipes: more space around the Split Rock cooking manual link.',
    'Whitewater skills review: the groups flow into columns with no big gaps.',
  ] },
  { version: '0.120.0', date: '2026-12-27', notes: [
    'About the trip: a "# of rapids" field. The Missinaibi template fills it in by route: 14 rapids class 2 and above from Missinaibi Lake to Mattice, 12 from Peterbell.',
    'Trip home: on Missinaibi trips the Map tile shows the river\'s real shape.',
  ] },
  { version: '0.119.0', date: '2026-12-27', notes: [
    'Gear: Emergency gear (and the other group lists) only show on Group gear. The Personal gear tab is just your personal gear list, open from the start.',
  ] },
  { version: '0.118.0', date: '2026-12-27', notes: [
    'Recipes: when the amounts are changed to fit your group, the recipe says so ("Amounts changed from serves 6 to your group of 4"), with a switch to keep it as written.',
  ] },
  { version: '0.117.0', date: '2026-12-27', notes: [
    'Food: comment bars on Libations, Camp cooking agreements and Kitchen gear the menu needs.',
    'Discussions: a "Comments on cards" section lists every card\'s comment thread, newest first, with new counts. Tap one to open it on its page.',
    'Recipes: a Description field under Serves. Whoever added a recipe, trip leaders and the app owner can edit it after it\'s saved, including the starter recipes.',
  ] },
  { version: '0.116.0', date: '2026-12-26', notes: [
    'Trip home: tile icons are SRO navy and the big numbers SRO pink.',
    'Gear › Personal gear: one list instead of two. Each item has your own Have it, Need to borrow and Can lend boxes, and a column of who else has one. When you need to borrow something, the people offering to lend it show beside it.',
  ] },
  { version: '0.115.0', date: '2026-12-26', notes: [
    'Trip home: the Group to do tile says "# tasks". The trip name at the top is pure black.',
    'Boats: the pack space note adds that the smaller boat-bag spaces are not tracked here.',
  ] },
  { version: '0.114.0', date: '2026-12-26', notes: [
    'Tents: finding a tent spot is no longer a group decision. On shared-tent trips it is on each paddler\'s own to do list until they are in a tent.',
    'Pre-trip: the Trip set-up card is gone. Its answers live in the Shuttle card and a new Accommodations before the trip card, which matches the one after the trip.',
    'Shuttle card: From and To can each be changed. Missinaibi from Peterbell: From is the Foleyet train station (where paddlers board the train), To is Mattice, with the directions link. Saved to the template.',
    'Comments: when someone tags you in a card\'s comments, a pulsing pink ! shows on that card\'s Comments bar until you open it.',
  ] },
  { version: '0.113.4', date: '2026-12-26', notes: [
    'Trip home: the progress circles on the Menu, Group gear and Tents tiles use the same blue.',
  ] },
  { version: '0.113.3', date: '2026-12-26', notes: [
    'Trip home: every tile icon is SRO pink, and every tile name and page link is the same blue.',
  ] },
  { version: '0.113.2', date: '2026-12-26', notes: [
    'Trip home: the Water tile shows the average flow for today\'s date (and how today compares) instead of the station number.',
  ] },
  { version: '0.113.1', date: '2026-12-26', notes: [
    'Trip photo: with no photo yet, a leader can paste a copied picture anywhere on the trip home page (Ctrl+V, or ⌘V on a Mac). The hint says how, and it is hidden on phones and tablets, where dragging and pasting don\'t apply.',
  ] },
  { version: '0.113.0', date: '2026-12-26', notes: [
    'Trip cards: a long word in a trip name shrinks the title to fit instead of being cut in half. Only a word too long to fit even at a small size still breaks.',
  ] },
  { version: '0.112.0', date: '2026-12-26', notes: [
    'Shuttle card: From (the take-out) and To (the put-in), each a Google Maps link that leaders can change, plus the drive time and a directions link.',
    'Magnetawan template: the shuttle from the Indian Narrows boat launch to the Ahmic Harbour launch is 31 min, with its Google Maps directions.',
    'Opening an announcement from the home page no longer scrolls its title under the header.',
    'Discussions: a pin beside Announcements.',
  ] },
  { version: '0.111.0', date: '2026-12-26', notes: [
    'Trip home on wide screens: each tile has a large icon centred on its left, with the text beside it.',
    'Gear: the Personal gear tab drops Camp and Kitchen gear, and "Everyone brings their own" is now "Suggested camp gear", with a 60 L and a 30 L barrel each. Group gear\'s Packing gear section is gone and Camp gear keeps its plain name there.',
    'Magnetawan: About the trip shows 2 required portages.',
    'Discussions and announcements: pictures show at two thirds of the width with more space above them. Tapping one fills the screen, with an × in the top right corner to close it.',
    'Trip decisions: no example text in the Add a decision form. Leaders can add a poll with choices, not just Yes, Maybe or No. Whoever posted a decision, and trip leaders, can delete it. Previous decisions shows the results once you have answered.',
  ] },
  { version: '0.110.0', date: '2026-12-26', notes: [
    'Plan a trip: the second question asks whether it is a flatwater or a whitewater canoe trip.',
    'Flatwater trips leave whitewater gear off the gear lists (helmets, river knives, pin kit, float bags, thigh straps, neoprene gloves and socks), drop float bags and thigh straps from Canoe accessories needed, and skip the whitewater skills review in Pre-trip.',
  ] },
  { version: '0.109.1', date: '2026-12-26', notes: [
    'Gear: "Shared gear list" is now "Group gear", and Camp gear is "Suggested camp gear". Boats come off both gear tabs (they keep their own tab).',
    'Gear: the crew\'s personal gear and clothing tables moved from Group gear to the Personal gear tab, under "Personal gear list".',
    'Gear: no green tick before item names on the Personal gear tab; the green Have it button already shows it.',
  ] },
  { version: '0.109.0', date: '2026-12-26', notes: [
    'Trip home: Discussions and Roster are the two big tiles, Discussions first. It shows the latest announcement (or newest discussion) with no update count. For you is a small tile ("3 tasks"). The Route info tile is gone.',
    'Trip home: tablets get three tiles across and a one-column roster; Menu, Group gear and Tents show the count first with the ring underneath; one background colour for the whole page.',
    'Trip home: "Arrange the home page" at the bottom lets each person reorder or hide tiles.',
    'Trip map: the topo background redraws itself if it came up blank, instead of needing a page refresh.',
    'Ride home: "I\'m riding home with" is now a row of SRO pill buttons with each driver\'s picture.',
    'Food: General Pantry inside the shopping list has the same columns: Qty, Buyer, Bought, Packed.',
    'Gear: Boats sit under Camp gear in the shared gear list. Leaders can edit lists on the Personal gear tab too, including Everyone brings their own. Add boxes only open after pressing "+ Add".',
  ] },
  { version: '0.108.6', date: '2026-12-26', notes: [
    'Profile: Health and diet has a stethoscope icon instead of a lock.',
    'About the trip: "Distance" is now "Paddling distance", and the route moved from Trip dates to just above it.',
  ] },
  { version: '0.108.5', date: '2026-12-26', notes: [
    'Boats: the card is now "Canoe accessories needed".',
    'My boats: Royalex shows once in the material list, without "no longer made". "Is your canoe outfitted?" is gone; the tandem / solo / not outfitted question answers it.',
    'Profile: every card folds up with its title. Empty cards start closed, and the cards flow in columns so short cards no longer leave big empty spaces.',
  ] },
  { version: '0.108.4', date: '2026-12-26', notes: [
    'Announcements are now a discussion of their own, always first on the Discussions page. Leaders post there.',
    'Trip home: the announcements panel is gone; the Discussions tile shows a short snippet of the latest announcement and opens it in full.',
    'Trip home: less space between the trip photo and the first tile.',
  ] },
  { version: '0.108.3', date: '2026-12-26', notes: [
    'Trip home: the Boats tile names the kind of boat ("2 tandem canoes"); with a mix it shows the total and lists each kind.',
  ] },
  { version: '0.108.2', date: '2026-12-26', notes: [
    'Trip home tiles: each name has its own icon again, shows just the section ("Weather"), and is a little larger.',
    'Food: the General Pantry is now edited inside the Shopping list card; the separate copy is gone.',
    'Boats: "Paddlers" before the names in the boat list. Need a seat is half width, beside a new Canoe accessories card that totals bailers, painters, float bags and thigh straps from the canoes on the trip.',
  ] },
  { version: '0.108.1', date: '2026-12-26', notes: [
    'Paddler survey: once every question is answered, it shows a green "Survey complete" message instead of saying it takes about 5 minutes. Its profile card says "Complete".',
  ] },
  { version: '0.108.0', date: '2026-12-26', notes: [
    'Trip home is now a page of at-a-glance tiles under the trip photo. Each tile shows one big fact and opens its page when tapped.',
    'Tiles: For you, Roster (with full names), Group to do, Weather, Water, Fire, Menu, Gear, Boats, Updates, Tents, Route info, Costs and Trip map.',
    'Each tile is labelled and coloured by the part of the app it comes from. Announcements stay below the tiles.',
  ] },
  {
    version: '0.107.0',
    date: '2026-12-26',
    notes: [
      'Fire danger: when the fire service answers but has no rating for the spot (usual outside fire season), the card now says "No current danger" instead of "Couldn\'t reach the fire service".',
      'Recipe database: each recipe has a down arrow to show it opens.',
      'Shopping list: the columns line up in every section.',
      'Food: the General Pantry card moved from Menu plan to Shopping.',
    ],
  },
  {
    version: '0.106.0',
    date: '2026-12-26',
    notes: [
      'Top bar: My details now comes after Trip plan.',
      'Menu plan: only "Day 1" and so on are bold; the date sits under it in regular type, and the day column is a little wider.',
      'Food: icons on every card title (Build your menu, Shopping list, Kitchen gear the menu needs, Recipe database).',
      'Roster: the paddler count sits under the title with the standard spacing.',
      'Route info: "This trip\'s emergency plan" takes notes; medical details there open only when someone asks to see them.',
    ],
  },
  {
    version: '0.105.0',
    date: '2026-12-26',
    notes: [
      'Food: a "Camp cooking agreements" card. One agreement reads as a sentence; two or more are numbered.',
      'Profile: an optional "My repair kit" list.',
      'Gear: a "Repair kits" bar on the shared list links to each crew member\'s repair kit, which opens in a pop-up. "Repair kit" is no longer a line under Emergency gear.',
      'Gear: children\'s gear only shows while children are coming on the trip.',
      'Gear: the personal gear section bars repeat everyone\'s names over their columns.',
      'Gear: in "Edit lists", drag items by the ⠿ handle to reorder them (mouse or finger).',
      'Boats: the boat list shows just each boat and its paddlers, with their pictures.',
    ],
  },
  {
    version: '0.104.0',
    date: '2026-12-26',
    notes: [
      'Gear: in "Edit lists", trip leaders can change any item\'s wording, notes and section with its pencil, including the items every trip starts with.',
      'The starting gear lists, to do tasks, post-trip tasks and pantry items can now be updated without a new app version.',
      'Boats: "Needs a seat" is now "Need a seat".',
    ],
  },
  {
    version: '0.103.0',
    date: '2026-12-26',
    notes: [
      '"Menu" in the top bar is now "Food".',
      'Menu plan: the day columns share the width evenly and every meal sits at the top left of its cell.',
      'Pantry and Libations: "Who\'s bringing" uses the small person picker; amounts are narrow with no dash; the add fields appear after "+ Add".',
      'Recipe database: recipe names at the standard size.',
      'Meal plan by person: profile pictures beside each name.',
      'Headings: icons on the card titles in Trip details, My details, Food and Boats; no pink tile behind heading icons; "Crew safety and skills" is a full-size title; "Trip dates" is a smaller sub-heading without an icon.',
    ],
  },
  {
    version: '0.102.0',
    date: '2026-12-26',
    notes: [
      'Map: an "✎ Edit the map" button, and a clear edit mode: a navy tool bar, a pink outline around the map and an "Editing" tag on it.',
      'Card titles are one size across the app (My details, Menu, Trip decisions, Gear, Boats, Post-trip shortcuts and more).',
      'Shopping list: the Buyer is a small "+ Buyer" link that opens the list of people, instead of a field on every row.',
      'Recipe database: an SRO-style search box on the right.',
      'Roster: "Emergency contacts and medical information" is a regular card, closed to start. Medical details open only in a pop-up. Epi-pen shows Yes, No or ?, and ⚠ marks anyone who hasn\'t filled theirs in.',
      'Profile: "Tripping interests" replaces "Role on a camping trip"; "I need my own tent" is gone; section headings are regular headings; "People and history" is now "Other".',
      'To do lists: "Pre-trip to do list" and "Post-trip to do list"; My to do says where each task came from; the legend shows the pink ticked box for done. Trip leaders can reword or remove the standard post-trip tasks.',
      'Costs: the "per person if split evenly" line is gone.',
      '"Things to think about" looks like something that opens.',
    ],
  },
  {
    version: '0.101.0',
    date: '2026-12-25',
    notes: [
      'Map: deleting a river pin now asks "Delete for this trip" or "Delete for all trips". Pins hidden on one trip come back from the map\'s ⋮ menu. The delete button is now red with white text. "SRO Maps" is now "Trip map".',
      'Post-trip: the Settle up and Trip report shortcuts are at the bottom.',
      'Route info: every card has the same header (pink icon tile and title), with icons added for Weather, Water level, Fire danger and Safety on the river.',
      'Route info: "Route resources" moved here from Pre-trip as "External route resources".',
      'Hazards on this trip: just the tags, left-aligned, each with an icon.',
      'Fire danger: when there\'s no rating (usual outside fire season) it shows a green "No current danger".',
      'Water level chart: the green spring-peak dot is gone.',
      'Home: "All tasks" sits top right of the Group to do list, like Details on the other cards; the Roster card\'s spacing matches.',
      'Prep to-do list: a legend for the tick shapes. "How are you getting there?" now links to My travel answers.',
      'Transportation: each driver\'s card holds its travel schedule, and the individual travel summaries are part of the card.',
      'Reservations: a note above the list, for what still needs booking.',
      'Roster page: card titles at the standard size.',
    ],
  },
  {
    version: '0.100.0',
    date: '2026-12-25',
    notes: [
      'Post-trip: a new Google photo albums card. Add a link to the main photo album and to a photo and video dump; once added, each is a button that opens the album. The pencil changes or removes them.',
      'The main tabs along the top are one size bigger.',
      'Boats: on wide screens the Boats card and the Pack space summary sit side by side at the top.',
      'Map: while editing, select a pin and press Delete; a box asks you to confirm before it goes.',
      '"Details & comments" in a pin\'s pop-up is now a button.',
      'GPS points written anywhere in Route info (like the evacuation points) open in Google Maps.',
      'About the trip: the description and the trip dates get equal space. New "# of portages" under the distance.',
      '"Rapids, hazards and portages" is now "Hazards on this trip": tick remote (helicopter evacuation only), large waterfalls, level 4+ rapids or forest fires, or add your own.',
    ],
  },
  {
    version: '0.99.0',
    date: '2026-12-25',
    notes: [
      'Map pins: add photos to any pin (rapids, campsites, points and trip notes), not just campsites. On a phone, "Take a photo" opens the camera straight away; there is also a 📷 Photo button in each pin\'s pop-up.',
      'Route info: Trip dates now sit inside the About the trip card, in a second column on wider screens.',
      'Route info: the Permits and fees card (now in Reservations and permits) and the Maps and guides card are gone.',
      'Emergency services fill in by themselves for every preset river: nearest hospitals, police and search and rescue, the park office and the access points as evacuation points. Change any of it for a trip with the pencil.',
      'Missinaibi: the Peterbell launch is now the spot under the train bridge (48.59858, -83.33686). The emergency plan uses it whenever the trip starts at Peterbell, including when the crew rides the train from Foleyet.',
    ],
  },
  { version: '0.98', date: '2026-12-25', notes: [
    'My details: the first card is titled "Summary", and "Change my travel answers" sits at the bottom of the My travel card.',
    'The corner icon (trip top bar and home page) is the same pink "P" mark as the browser tab and the installed app.',
    'Ideas & bugs: the button stays available over an open pop-up, so you can comment on the pop-up itself (the picture includes it). On phones it tucks into the right edge while a pop-up is open. Esc now closes only the top pop-up.',
    'Post-trip: "Accommodations after the trip" and "Gear clean-up and return" no longer ask a yes/no question. Each shows what has been added, or a short note that nothing has, with a button to add it. The clean-up tips are tucked under "Things to think about".',
    'Reservations: the card is now "Reservations and permits".',
  ] },
  { version: '0.97', date: '2026-12-25', notes: [
    'SRO Maps: the GPS button is now "Track my location", with a small ? beside it that explains what it shows, how it behaves on the river (no signal, battery, when it stops), that your location stays private, and how to plan from a spot at home.',
    'Pop-ups on phones: titles no longer sit against the left edge when the close button is on the right.',
  ] },
  { version: '0.96', date: '2026-12-25', notes: [
    'SRO Maps: the detail panel beside the map no longer has its own scroll bars; it grows with its content, and on wide screens the map stays in view while you scroll it. Pop-ups are taller and scroll without a visible bar.',
    'SRO Maps: rapids are light blue, campsites green, warnings orange.',
    'SRO Maps: points named for a train or station (Foleyet) get a train icon.',
    'SRO Maps: when editing a pin, "Icon" shows its current icon; "Change" opens a choice of 18 icons (train, car, portage, canoe, falls, warning, lunch, fire, water, photo spot and more), or Default.',
    'SRO Maps: no more "No notes yet" text in empty pop-ups.',
  ] },
  { version: '0.95', date: '2026-12-25', notes: [
    'SRO Maps: two layers. The river\'s own map (shared by every trip on the river) and "This trip". When a leader or SRO member adds a rapid, campsite or point, they choose "Just this trip" or the river map; everyone else adds to this trip.',
    'SRO Maps: any river mark can have a note for this trip only ("We scout from river left", "Camp here night 3"). It shows in pink in the pop-up, and the marker gets a small pink dot.',
    'SRO Maps: this trip\'s own marks have a pink rim. Two switches above the map show or hide each layer. A trip mark can be moved onto the river map with "Add to the … map" (leaders and SRO members).',
    'SRO Maps: changing the river map itself is for trip leaders and SRO members; others see its details read-only and can add trip notes.',
    'Map pop-ups: more room around the text, and the buttons stay visible at the bottom.',
  ] },
  { version: '0.94', date: '2026-12-25', notes: [
    'SRO Maps: the map now uses the "Paddler\'s Topo" style from the Split Rock route map: soft greens, blue rivers and lakes, hill shading and contour lines with heights. It needs no key and has no usage limits (OpenFreeMap, with free elevation data). Satellite is still one tap away.',
    'Offline: "Get ready for offline" and the map\'s own save keep the topo map along the route: the map itself, the lettering and the elevation behind the shading and contours.',
  ] },
  { version: '0.93.1', date: '2026-12-25', notes: [
    'SRO Maps: CARTO, who supply the plain street map under the SRO colours, now ask for a free key. Until the key is added, the map shows satellite photos only (no "API key required" message); with the key in place the Map / Satellite switch comes back.',
  ] },
  { version: '0.93', date: '2026-12-25', notes: [
    'SRO Maps: a new map in the Split Rock colours is the default: water in soft navy-blue, land near-white, woods and parks the faintest pink, place names in navy, and the route in pink with a white edge. A Map / Satellite switch sits on the map; the choice is remembered on each device.',
    'SRO Maps: new markers: solid round badges with a white rim (rapids numbered in their class colour, campsites navy with a tent, put-ins pink, hazards red). The dotted rings are gone; a position still to be checked shows a small amber dot, only while editing the map.',
    'SRO Maps: tapping a marker opens a pop-up with everything known about it: class, km, portage, scouting, how to run it, water levels, length, notes, hazards (highlighted), photos and links. "Details & comments" and "Add or edit" open the full panel. Rapids have three new fields to fill in as we learn more: How to run it, Water levels, Length.',
    'SRO Maps: a full-screen button under the zoom buttons. Esc or the same button brings it back.',
    'Offline: "Get ready for offline" and the map\'s own save now offer the SRO map and Satellite.',
  ] },
  { version: '0.92.1', date: '2026-12-25', notes: [
    'Pack space summary: "set to personal packs" replaces "set to personal dry bags", and the "free for shared gear" numbers are green.',
    'Canoe pack spaces: the smaller boat-bag spaces are a clearer blue again instead of a greyish navy.',
  ] },
  { version: '0.92', date: '2026-12-25', notes: [
    'Canoe pack spaces: no more green. Filled spaces are solid, darker pink (large) or navy (boat bags); empty spaces are a pale wash of the same colour with 45° stripes and a dashed outline. Every space\'s number now sits in its middle. The key under the diagram is back to pink and navy.',
  ] },
  { version: '0.91.1', date: '2026-12-25', notes: [
    'Canoe pack spaces: empty spaces have a darker green outline to go with their light green fill.',
  ] },
  { version: '0.91', date: '2026-12-25', notes: [
    'Trip home on phones: Recent updates now sits second from the bottom, after the other cards.',
    'Trip home: the "At a glance" card is gone.',
    'Menu: no more ✕ on the meal and snack boxes. Open the meal and use "Delete this meal" (or "Delete all snacks for this day"); it asks before deleting.',
    'Canoe pack spaces: empty spaces are light green, so free room stands out. Filled spaces keep their pink and navy.',
  ] },
  { version: '0.90', date: '2026-12-25', notes: [
    'Trip details is now the first tab after Home, before My details.',
    'Water level card and widget: under the current flow, in smaller type, the average flow for today\'s date (the median of every year on record) and how today compares. Shown for rivers with a seasonal flow chart.',
    'The Ideas & bugs board opens in a new window, so the planner stays where you left it.',
  ] },
  { version: '0.89', date: '2026-12-25', notes: [
    'Boats: each boat\'s pencil and ✕ sit together in its top-right corner, and the status tags line up underneath the boat\'s name, so the ✕ no longer drops onto a line of its own on phones. The "+ Add a boat" button is a tidier size and lines up with the Boats heading.',
  ] },
  { version: '0.88.1', date: '2026-12-25', notes: [
    'Fixed on phones: tall pop-ups (Edit boat, sending a bug report and others) ran off the bottom of the screen and could not be scrolled, which also hid their buttons. They now fill the screen and scroll inside.',
  ] },
  { version: '0.88', date: '2026-12-25', notes: [
    'Planning progress on the trip home page: each ring now counts exactly what its page shows. Meals only count the meal types and days in the menu table (a dessert left over when desserts are off no longer counts). Group gear uses the same "how many needed" numbers as the Gear page. Tents count only people on the trip. Route info counts only the sections the page shows, so it can reach 100%.',
    'Tents: the tent cards use the same tent icon as My details and the rest of the app.',
  ] },
  { version: '0.87', date: '2026-12-25', notes: [
    'Boats: a new "Pack space summary" card at the bottom shows how many large spaces the canoes have in total, how many are set to personal dry bags and how many are still free for shared gear, with a boat-by-boat table. Two merged spaces count as one.',
  ] },
  { version: '0.86', date: '2026-12-24', notes: [
    'Trip itinerary on phones: the time sits at the start of the title and long titles wrap back under it, instead of squeezing into a narrow column. The names of who an item is for go underneath the title, and the icons are a little smaller to leave more room for the text.',
  ] },
  { version: '0.85', date: '2026-12-24', notes: [
    'Group to do list: "And 2 more" (or however many) is now a link to the full task list.',
    'A lighter outline check-box icon for to-do lists, closer in weight to the other icons. The Offline card has an icon too.',
  ] },
  { version: '0.84', date: '2026-12-24', notes: [
    'Route info: About the trip is now second from the top, right under Trip dates.',
    'Trip itinerary: every item\'s edit window has "Who this is for" checkboxes, including the items the app adds by itself (meet-ups, rides, the shuttle). Unticked people don\'t see the item with "Just me" on, and the item shows who it\'s for.',
    'Trip itinerary: all the circles are pink now. The different colours didn\'t mean much.',
  ] },
  { version: '0.83', date: '2026-12-24', notes: [
    'Offline: "Get ready for offline" (in the ⋮ menu and a new Offline card on the trip home page) saves the trip\'s photos, uploaded maps, PDFs, receipts and crew photos on the device, plus the map along the route. Press it again later and only new files download.',
    'Saved pictures show from the device everywhere in the app, with or without signal.',
    'Uploaded PDF maps that are saved on the device open inside the app, page by page, so they work on the river.',
  ] },
  { version: '0.82', date: '2026-12-24', notes: [
    'Trip details: Roster is now the first tab, and "Trip info" is now "Route info".',
    'Tents: each card keeps its own height and the cards flow down the columns, with no gaps from lining up rows.',
    'Maps: the "Map images" card is now "Uploaded maps" and takes PDFs as well as pictures. A PDF opens in a new tab.',
    'Offline: photos and map pictures from the shared Google Drive are kept on the device once they have been seen.',
  ] },
  { version: '0.81.4', date: '2026-12-24', notes: [
    'Tents: fixed own tents multiplying. Changing your automatic own tent to sleep more people made the app add another one; now it only adds one for someone who has no tent at all.',
    'Seasonal flow chart: a small, steady pink dot marks the exact current flow, with the pulse rippling out around it.',
  ] },
  { version: '0.81.3', date: '2026-12-24', notes: [
    'Tents: someone who isn\'t coming (declined, or following as an observer) no longer gets an automatic tent, and loses the one made for them. This removes the "Unknown\'s tent".',
    'Names of people who are now observers show properly instead of "Unknown".',
  ] },
  { version: '0.81.2', date: '2026-12-24', notes: ['Seasonal flow chart: always loads the chart that matches the app version, so changes to the chart show straight away.'] },
  { version: '0.81.1', date: '2026-12-24', notes: [
    'Trip home: the Details links on Weather, Water level and Fire danger, "All tasks", and the Pre-trip tasks tile take you straight to that card on its page, which flashes once.',
    'Seasonal flow chart: the current flow is a bigger, pink, double-ripple pulse; the median\'s spring peak is now green.',
  ] },
  { version: '0.81.0', date: '2026-12-24', notes: [
    'Seasonal flow chart: today\'s flow from the gauge is a labelled, pulsing green dot on today\'s date, and it\'s in the legend ("Current flow, Dec 24").',
    'Boat names include the colour, so look-alike boats are easy to tell apart: "SRO\'s Green Esquif Canyon". The trip\'s Boats list and boat cards use the fleet\'s name as it is now.',
  ] },
  { version: '0.80.2', date: '2026-12-24', notes: ['My boats: Royalex and Royalex Lite are in the material list for every canoe (no longer made, but plenty of older boats are), and "Something else" lets you type any material.'] },
  { version: '0.80.1', date: '2026-12-24', notes: [
    'Water level card (renamed from Water levels): the number reads "Current flow:".',
    'Seasonal flow chart: fixed a blank chart on some devices (the offline cache could answer the chart\'s page with the app instead). If it still doesn\'t draw, a link opens it on its own.',
  ] },
  { version: '0.80.0', date: '2026-12-24', notes: [
    'Trip details, Water levels: the Split Rock seasonal flow chart (daily median, record high and record low over the gauge\'s whole record) for trips on the Petawawa, Missinaibi, Madawaska, Nith and Saugeen. The card goes full width when it has one.',
  ] },
  { version: '0.79.1', date: '2026-12-24', notes: ['Roster card: only your own name has the confirmation dropdown. Roster page: leaders change someone else\'s status with a small pencil.'] },
  { version: '0.79.0', date: '2026-12-24', notes: [
    'Roster card and Roster page: set confirmation status right there: TBD, Confirmed or Declined. Everyone sets their own; leaders and editors can set anyone\'s.',
    'Declining for yourself: confirm it, then choose to stay as an observer (view only, not on the crew) or leave the trip. Leaders see observers under the roster and can bring them back. Needs the updated Apps Script.',
    'My boats: SRO club boats. Choose "SRO" as the co-owner and the boat goes in every SRO member\'s fleet (Tim, Jacob, Stefan); on trips it\'s "SRO\'s …".',
    'Profile, My boats: the pencil is gone from the card; tap a boat to see it and edit from there. The boat details have a close ✕ at the top right, and there\'s a "+ Add a boat" link on the card.',
  ] },
  { version: '0.78.1', date: '2026-12-24', notes: ['Menu: the "Shopping & packing" tab is now called "Shopping".'] },
  { version: '0.78.0', date: '2026-12-24', notes: [
    'My to do (My details): a "Just for me" list. Add your own tasks with an optional date, tick them, edit or delete them. Nobody else sees them in the app.',
    'At a glance: the crew line now counts the same way as the Roster card ("1 confirmed, 5 not answered yet").',
    'Clean-up: trip records saved before v0.70 that held copies of themselves are saved again without the copies (one person record was 1.5 MB).',
  ] },
  { version: '0.77.1', date: '2026-12-24', notes: [
    'Trip home page on tablets and large phones: the two columns of widgets stack independently, so a short card no longer leaves an empty gap beside a tall one.',
  ] },
  { version: '0.77.0', date: '2026-12-24', notes: [
    'Profile, My boats: tap a boat to see its details: make, size, colour, condition, outfitting, dedicated gear, any repairs (to do and done) from your trips, and which trips it is on.',
    'Co-owned boats: add a co-owner to a boat in My boats. The boat then shows in their My boats too ("Tim and Bill\'s Starburst"), changes by either owner reach the other, and removing it only takes it out of your own fleet. Needs the updated Apps Script.',
  ] },
  { version: '0.76.2', date: '2026-12-24', notes: [
    'Swift Dumoine drawing: much gentler asymmetry. Widest 3% behind the middle, with a bow only a little finer than the stern.',
  ] },
  { version: '0.76.1', date: '2026-12-24', notes: [
    'Hull drawings show each model’s own thwarts: behind the bow seat (Canyon, Pocket Canyon), between the yoke and the stern seat (Prospecteur 16 and 17, Dagger Legend, Old Town Appalachian), a kneeling thwart behind the yoke (Swift Dumoine), both (Starburst) or none (Prospecteur 15). Pack spaces move to fit.',
  ] },
  { version: '0.76.0', date: '2026-12-24', notes: [
    'Boat plan drawings for nine hulls: Esquif Canyon, Pocket Canyon and Prospecteur 15, 16 and 17, Dagger Legend 16, Old Town Appalachian, Swift Dumoine and Evergreen Starburst. Each is drawn at its real length and width with the same outfitting as the Canyon (float bags laced to D-rings, knee pads, thigh straps, seats, thwart, yoke, deck plates, painters and grab loops), and the pack spaces are fitted to each hull.',
    'Add a boat: choose the hull for the drawing and see it, with its size and what the shape is based on. It is picked for you from the fleet boat or the make and model you type.',
    'Each boat card and the Boats list show the hull name and its length and width.',
    'Boat catalogue: sizes added for the Old Town Appalachian, Swift Dumoine and Mad River Legend 16, and the Dagger Legend 16 added.',
  ] },
  { version: '0.75.0', date: '2026-12-24', notes: [
    'Less space between page titles and their section tabs.',
    'Gear: Boats is the first tab. The two Boats cards are now one card at the top, and it lists who is paddling each boat.',
    'Leaders can edit or remove a tent right from the Shared gear list. A removed "own tent" is not added back automatically.',
    'The "Remind by email" pills on Group decisions are centred properly.',
    'Links to the Ideas & bugs board (menu, home page footer, the "See the board" button after sending) show only for trip leaders, editors and the app owner. Everyone still has the floating button to send ideas and bugs.',
  ] },
  { version: '0.74.2', date: '2026-12-24', notes: ['Landing page: trip cards sit two across on tablets, including older iPads.'] },
  { version: '0.74.1', date: '2026-12-24', notes: ['Roster: more space above the note about trip leaders and editors.'] },
  {
    version: '0.74',
    date: '2026-12-24',
    notes: [
      'Invites from a trip leader or editor are approved ahead of time: whoever signs in with the invited email address is on the trip straight away, even without the link.',
      'Roster: people with access are matched to their invited entry by email, so they no longer show as "isn\'t on the roster yet".',
    ],
  },
  {
    version: '0.73',
    date: '2026-12-24',
    notes: [
      'Ideas & bugs: a small speech-bubble button in the bottom-right corner of every page sends a bug or an idea, with a picture of the page attached automatically (or your own, pasted or picked).',
      'New Ideas & bugs board (⋮ menu, or the landing page footer): cards by status, a list, "me too" votes, comments, "Works now / Still broken" checks, and for the owner: statuses, Copy for Claude, After a fix, and a daily email.',
      'Fixed: on phones, pop-ups with their own buttons (Save, Delete...) hid those buttons.',
    ],
  },
  {
    version: '0.72',
    date: '2026-12-24',
    notes: ['My profile: if a trip still has your phone, address, emergency contact, photo or boats and your profile doesn\'t, a "Bring back your details?" card offers to restore them. Only empty answers are filled in.'],
  },
  {
    version: '0.71',
    date: '2026-12-24',
    notes: ['A photo you upload to your profile is used everywhere (top bar, roster, comments, landing page, every trip) instead of your Google photo.'],
  },
  {
    version: '0.70.2',
    date: '2026-12-24',
    notes: ['Pre-trip: the Prep to-do list is at the top.', 'Menu: empty slots say "+ Add breakfast", "+ Add lunch", "+ Add dinner" and so on.'],
  },
  {
    version: '0.70.1',
    date: '2026-12-24',
    notes: [
      'Gear: one row of tabs (Shared gear list, Personal gear, Borrow / lend, Boats) instead of two.',
      'Home tasks widget: just an "+ Add a task" button until tapped; then type and tap Add or press Enter.',
    ],
  },
  {
    version: '0.70',
    date: '2026-12-24',
    notes: [
      'Landing page: "Backcountry canoe" above the title, full month names on trip cards, and "Last updated" with the date beside the version (What\'s new removed).',
      'Trip home: equal space above and below the trip photo.',
      'Fixed: saving a record could tuck a copy of itself inside, so some records kept growing.',
    ],
  },
  {
    version: '0.69',
    date: '2026-12-24',
    notes: [
      'Boats moved from Trip details to Gear.',
      'Your photo in the top bar opens your profile; switching to another paddler is gone. The ⋮ menu no longer has Critical info, and My profile opens the profile itself.',
      'Fixed: signing in on a new device or a newly installed app could replace your full profile with just your name, email and photo.',
    ],
  },
  {
    version: '0.68',
    date: '2026-12-24',
    notes: [
      'Trip set-up no longer asks for the launch time, a meeting place or a meal on the way home: those are set in the Trip itinerary.',
      'Pre-trip: removed the Additional prep and Stops on the way cards. Children and dogs and the skills review have Comments bars.',
      'Post-trip: removed the Take-out and Shuttle cards.',
    ],
  },
  {
    version: '0.67',
    date: '2026-12-24',
    notes: [
      'Links in comments and discussions: web addresses become clickable, and pasting a web address over selected words turns those words into a link.',
      'Discussions also have a link button: select words, tap it and type the address.',
    ],
  },
  {
    version: '0.66.2',
    date: '2026-12-24',
    notes: ['Trip itinerary: removed the "Open Pre-trip" and similar links from items.'],
  },
  {
    version: '0.66.1',
    date: '2026-12-24',
    notes: ['Trip itinerary: the Planning section is gone, and trip leaders can delete any item from its pop-up ("Delete from the itinerary"). Other paddlers can edit items but not delete them.'],
  },
  {
    version: '0.66',
    date: '2026-12-24',
    notes: [
      'Trip itinerary now has everything from On the river (route summary, the pencil on each day, add or remove days, route comments), and the On the river and My itinerary tabs are gone. Trip plan order: Trip decisions, Pre-trip, Trip itinerary, Post-trip, Discussions.',
      'Trip itinerary has a Whole crew / Just me switch. Just me hides other paddlers\' rides and personal items.',
      'Items you add are for everyone unless you open "For everyone" in the pop-up and pick people.',
      'Discussions: type @ to tag someone; the Rename button is gone (edit the first post to change the title).',
      'Menu: the "Cooking for" line sits in the Menu card, with "Opt out of meals" for skipping breakfast, lunch, dinner, dessert, snacks or all. Recipes and shopping cook for the people eating.',
    ],
  },
  {
    version: '0.65',
    date: '2026-12-24',
    notes: ['One itinerary: "Full itinerary" is now "Trip itinerary", and the separate timeline cards on Pre-trip and Post-trip are gone. Everything they showed is in the Trip itinerary.'],
  },
  {
    version: '0.64',
    date: '2026-12-24',
    notes: ['Discussions: a magnifying glass opens a search box that finds discussions by title, by anything written in them, or by who wrote it.'],
  },
  {
    version: '0.63.1',
    date: '2026-12-24',
    notes: [
      'Discussions: you can edit your own posts (text and photos) and rename discussions you started. Only the person who wrote something can edit it; they and trip leaders can delete it.',
      'Group decisions: email reminders use a paddler\'s Google account email when the roster has none.',
      'Opening a profile (from the Roster or anywhere else) starts at the top of the page.',
    ],
  },
  {
    version: '0.63',
    date: '2026-12-24',
    notes: [
      'Each task on the to-do lists has a comment icon showing how many comments it has (pink dot when some are new). Tapping it opens the conversation under the task.',
      'New Discussions tab under Trip plan: start a discussion with a title, write with bold, italics and underline, and add photos by uploading or pasting them straight into the box. Replies show under the bell like other comments.',
    ],
  },
  {
    version: '0.62',
    date: '2026-12-24',
    notes: [
      'Prep to-do list redesigned: every row has the same layout (tick, task and note, who it is for), name tags show who has done everyone-tasks, and a pencil opens a pop-up to reword, reassign or delete a task.',
      'The Shuttle card has a Comments bar.',
    ],
  },
  {
    version: '0.61.3',
    date: '2026-12-24',
    notes: ['Removed the "Back to automatic" button from timeline items, so edits can\'t be undone by accident.'],
  },
  {
    version: '0.61.2',
    date: '2026-12-24',
    notes: ['The icon picker is in every timeline edit pop-up, including the app\'s own items and days on the river. "Back to automatic" restores the original icon too.'],
  },
  {
    version: '0.61.1',
    date: '2026-12-24',
    notes: ['Timeline icons: a train (guessed from train, Via Rail, Ontario Northland, station) and a hammock for rest days (used on rest days on the river, and guessed from rest day, layover, relax).'],
  },
  {
    version: '0.61',
    date: '2026-12-24',
    notes: [
      'Items you add to the timeline get an icon guessed from what you type (canoes, dinner, gas, groceries, camp and more), with a picker to change it.',
      'Removed the note about automatic items from the timeline edit pop-up.',
    ],
  },
  {
    version: '0.60',
    date: '2026-12-24',
    notes: [
      'Group decisions redesigned: one block per decision with everyone as a name tag (green when answered, pink dashed outline while waiting), and email reminders in one row underneath.',
      'Fields in pop-ups all use the outlined style with the label on the top border, and the first label is no longer cut off.',
      'Editing a boat no longer shows "Other boats available to borrow".',
    ],
  },
  {
    version: '0.59',
    date: '2026-12-24',
    notes: [
      'Map is now Maps. The interactive map sits in an "SRO Maps" card, with details beside it on wide screens.',
      'New "Map images" card: upload photos or scans of your own maps (only ones you have permission to share).',
      'Rapids, campsites and points on the map use the same Comments bar as the rest of the app. Older notes still show above it.',
      'Campsites and Distance planner fold away and start closed.',
      'Costs: "Add a receipt" is inside the Receipts card.',
      'On the river: the Route card is merged into Day by day.',
      'Trip decisions is the first tab in Trip plan.',
      'Adding a boat from a paddler\'s fleet: tap the boat, then Add boat. Make, model, type and outfitting come from the fleet.',
    ],
  },
  {
    version: '0.58.7',
    date: '2026-12-23',
    notes: ['The Roster widget says "Confirmed" instead of "Coming".', 'The browser tab icon is now the round app logo.'],
  },
  {
    version: '0.58.6',
    date: '2026-12-23',
    notes: ['Fixed: on phones your profile photo in the top bar showed as an empty circle (an old rule hid it on small screens).'],
  },
  {
    version: '0.58.5',
    date: '2026-12-23',
    notes: ['App icon: the whole round logo now shows, on a white background, instead of being cropped.'],
  },
  {
    version: '0.58.4',
    date: '2026-12-23',
    notes: ['New app icon for the installed app: the pink P over the waves.'],
  },
  {
    version: '0.58.3',
    date: '2026-12-23',
    notes: ['Roster on phones: answers are labelled ("Confirmed for the trip", "Important details") and an empty "None" is left out. The main tab bar no longer lets the page show through behind it.'],
  },
  {
    version: '0.58.2',
    date: '2026-12-23',
    notes: ['Fixed: someone invited by email showed up twice on the roster after joining (their real entry and an email-only one). Joining now uses the invited entry, and any leftover email-only entry is folded in automatically. Leaders can also remove a pending email-only invite from the roster.'],
  },
  {
    version: '0.58.1',
    date: '2026-12-23',
    notes: ['Trip Home: the Group to do list title is on one line with the count and "All tasks" underneath; less space between the trip title and the days-to-go row, and under the paddlers. On narrow phones the sync status shows just its dot.'],
  },
  {
    version: '0.58.0',
    date: '2026-12-23',
    notes: [
      'Start page: an "Install the app" button at the top. Chrome, Edge and Android install straight away; on iPhone and iPad it shows the Add to Home Screen steps. It hides once the planner is installed.',
      'Shopping list: a note explains the list comes from the menu plan, so ingredients are changed there; items added by hand now have a pencil to edit them as well as the ✕ to remove them.',
    ],
  },
  {
    version: '0.57.2',
    date: '2026-12-23',
    notes: ['Shopping list: "Add something else" is now a button that opens a pop-up with the item, quantity and type.'],
  },
  {
    version: '0.57.1',
    date: '2026-12-23',
    notes: ['Trip Home: more space around the trip title.'],
  },
  {
    version: '0.57.0',
    date: '2026-12-23',
    notes: [
      'The Route planner is merged into On the river. A Route card shows the totals and adds or removes days; each day in the timeline has a pencil that opens everything for that day: title, rest day, start, end, distance, picking from the river map, time off the river and the plans.',
      'Old links to the Route planner open On the river. Everything is saved in the same place as before, so existing route plans carry over.',
    ],
  },
  {
    version: '0.56.1',
    date: '2026-12-23',
    notes: ['Fixed: tab rows on phones sprang back to the current tab, so the arrows and swiping couldn\'t reach the hidden tabs.'],
  },
  {
    version: '0.56.0',
    date: '2026-12-23',
    notes: ['On phones, any tab row with more tabs off-screen fades at that edge and shows a round arrow (it nudges twice to catch the eye). Tap it to slide the row. The current tab is scrolled into view when a page opens.'],
  },
  {
    version: '0.55.2',
    date: '2026-12-23',
    notes: ['A little more space under each page title.'],
  },
  {
    version: '0.55.1',
    date: '2026-12-23',
    notes: ['Trip Home: even less blur on the photo behind the header.'],
  },
  {
    version: '0.55.0',
    date: '2026-12-23',
    notes: ['Every sub-menu now uses the same tab style as the trip sub-tabs: Menu and Gear sections, the Welcome question steps, the paddler survey sections, and Vehicles and trailers in the profile.'],
  },
  {
    version: '0.54.0',
    date: '2026-12-23',
    notes: ['Invitations are now emailed by the app itself (from the Sheet\'s script) instead of opening your mail app. A trip leader\'s invitation lets the person straight in; anyone else\'s asks a leader to approve. "Send it from my own email instead" is still there. Needs the updated Apps Script.'],
  },
  {
    version: '0.53.0',
    date: '2026-12-23',
    notes: ['Trip Home: black-and-white icons on the widget titles, and less blur on the photo behind the header.'],
  },
  {
    version: '0.52.0',
    date: '2026-12-23',
    notes: [
      'Trip Home: a "Trip dashboard" heading above the widgets; on wide screens a soft, blurred copy of the trip photo fills the header; dates use full month names and the year.',
      'Pre-trip: one Children and dogs card with a tick box each. Their tasks only exist while the box is ticked, and they go only to the person bringing the child or dog (or whoever ticked it), not the whole group.',
    ],
  },
  {
    version: '0.51.0',
    date: '2026-12-23',
    notes: [
      'Titles and tabs in sentence case (Roster, Tents, Boats, Trip details, Route planner, On the river…).',
      'The current sub-tab is drawn as a real tab, outlined in pink and open to the page below.',
      'Pre-trip: the timeline comes before the Shuttle card, and "Pre-trip plan" is now "Transportation". Card headings are the same size on Pre-trip and Post-trip.',
      'Route planner: type each day\'s start, end and distance first; rivers with a map in the app can also pick places from it.',
      'On the river is just the day-by-day timeline: the Route notes, the advanced route card and the task card are gone.',
      'Safety on the river moved to Trip details › Trip info. It shows the plan as text, with a "Create safety plan" button and then a pencil, and it is the only place those answers are asked.',
      'Post-trip: Gear to return has its own card, and Settle up links to Costs. The green box around travel days in the route planner is gone. Bigger trip name on Trip Home.',
    ],
  },
  {
    version: '0.50.0',
    date: '2026-12-23',
    notes: [
      'Launch time is only asked in Trip set-up. Safety on the River and the route planner show it, and the timeline always uses it.',
      'Trip set-up says you can answer in the form or later with the pencils on the Pre-Trip page, with the same result.',
    ],
  },
  {
    version: '0.49.0',
    date: '2026-12-23',
    notes: [
      'Tablets: trip cards two across on the start page; on Trip Home, Roster, Weather, Water levels and Fire danger sit two across, with Recent updates at the bottom. Sliding the sub-menu no longer moves the whole bar.',
      'Roster: one card with each person\'s role (Trip leader, Editor or Member), "N paddlers" under the title, an Invite button that opens a pop-up, and no comments. Leaders change roles with the pencil. Leaders and access and Invitations cards are gone.',
      'New Editor role: full editing rights in the planner without being a trip leader. Needs the updated Apps Script.',
      'My details: your photo and name beside the page title; the second "My details" heading is gone.',
      'Header menu dots are white. Shuttle card: notes show as text, and the pencil opens notes, cost and who paid in a pop-up.',
    ],
  },
  {
    version: '0.48.0',
    date: '2026-12-23',
    notes: ['My trips: each trip\'s photo (and river) now comes with your trip list, so the cards show it on a device where you haven\'t opened that trip yet. Needs the updated Apps Script.'],
  },
  {
    version: '0.47.0',
    date: '2026-12-23',
    notes: ['Paddler survey: 13 questions, plus an optional note at the end that no longer holds back "complete".'],
  },
  {
    version: '0.46.0',
    date: '2026-12-22',
    notes: [
      'Sub-section menus (and the Menu and Gear sections) are now tabs with the current one in pink.',
      'Menu: the shopping list counts only meals that show in the menu; "On the road" has a pencil instead of "Change".',
      'Trip Home: the Crew widget is now Roster, and the Weather and Water levels widgets are back (they also stay on Trip info).',
      'Trip info: no second, empty Water levels card; the live card has a pencil and shows the good levels.',
      'Safety on the River: tidier bottom of the card. "Info resources" is now "Route resources". The app is "Trip planner".',
      'My boats: no boat pictures; a boat that isn\'t listed (e.g. a Dagger Legend) can be typed in fully, keeping the maker. Boats are named with maker and model, like "Tim\'s Evergreen Starburst".',
    ],
  },
  {
    version: '0.45.1',
    date: '2026-12-22',
    notes: ['Start page: on phones the river photo takes up half the screen.'],
  },
  {
    version: '0.45.0',
    date: '2026-12-22',
    notes: ['Menu: snacks look and work like meals: "+ Add snacks", then the list and who\'s bringing them; tap to edit in a pop-up, or the ✕ to clear the day\'s snacks.'],
  },
  {
    version: '0.44.0',
    date: '2026-12-22',
    notes: [
      'Pre-Trip: "Paddlers\' travel" is replaced by Individual travel summaries, one sentence per paddler on getting there and home (each can be rewritten with its pencil). Travel answers live on My details.',
      'Pre-Trip: the plan card edits its drivers with a pencil, and no longer repeats the shuttle or the group route. "Prep to-do list" (with adding and assigning tasks), "Additional prep", a single Dogs card, and "Redo trip set-up form" at the bottom of the set-up card. Shuttle "Type".',
      'Leaders and access: roles change with a pencil.',
      'Menu: delete a meal with its ✕, cells line up at the top, and a typed-in meal can be saved to the recipe database. General Pantry: one pencil beside "Item" edits every name.',
      'Missinaibi: the train is the VIA Rail train in older trips too.',
    ],
  },
  {
    version: '0.43.0',
    date: '2026-12-22',
    notes: [
      'The top bar is now brand blue, with the logo in a white circle.',
      'Start page trip cards: the photo fills the top and the trip name is twice as big.',
      'New trips start with an empty menu.',
      'Shopping list: each item says how many meals it is for, with a ? that shows which meals.',
      'Trip Info: the weather, water level and fire danger cards moved here from Trip Home; Outfitters and services removed; cards pair up with no gaps.',
      'Pre-Trip: a Shuttle card where leaders set the shuttle, its notes and its cost (the cost goes into Costs).',
      'Canoe label lines run to the middle of each label. No more coloured stripes on the left of cards.',
    ],
  },
  {
    version: '0.42.0',
    date: '2026-12-22',
    notes: [
      'Timelines: every item has a pencil (change its wording, date or time, put it back to automatic, or hide it), and items can be dragged up and down within a day.',
      'Full itinerary is now just the whole-trip timeline; My itinerary is the same timeline with only what involves you.',
      'Trip decisions: My decisions and Group decisions side by side (stacked on phones).',
      'Start a trip: a cleaner form with numbered questions and section steps, a "Somewhere else" destination you type in, and an Add a paddler list instead of a head count.',
      'Trip set-up: a new "vehicle shuttle" choice for shuttles that move your vehicles while you paddle. "Time to launch on the river" wording.',
      'Costs: the split (who owes whom) stays hidden until someone taps "Split costs for group" once all the costs are in.',
      'Crew and Skills: Paddler details removed (it lives in each profile). Canoe labels lean evenly left and right. "Set the trip dates" opens Trip Info. Missinaibi train is the VIA train.',
    ],
  },
  {
    version: '0.41.0',
    date: '2026-12-22',
    notes: [
      'Boats added to My Fleet now show up on trips straight away, in the travel questions and in Add a boat (as quick picks).',
      'Boat cards: owner in bold, then the make and model, with the pencil beside it.',
      'Tapping the trip name at the top goes to Trip Home.',
      'Trip set-up: only trip leaders see it, it no longer asks who the planner is, it has a ✕ to close early (answers are kept), and each pencil on the set-up card changes just that one answer in a pop-up. No "use my location" pin on the put-in.',
      'Pre-trip plan: a text field for the shuttle name and details. Roster: "Coming?" is now "Confirmed".',
    ],
  },
  {
    version: '0.40.0',
    date: '2026-12-22',
    notes: [
      'Trip plan rebuilt: the trip set-up is a step-by-step form in a pop-up (with branching for paid and self shuttles, places to stay and meeting up). Its answers fill the pre-trip and going-home timelines and show on Pre-Trip as text with a pencil on each.',
      'The Travel tab is gone: set-up, drivers and passengers, the travel schedule, everyone\'s travel and stops are on Pre-Trip; the ride home and shuttle back are on Post-Trip.',
      'Post-Trip starts with the going-home timeline and ends with the Trip debrief: each paddler adds reflections in a pop-up, and everyone\'s are posted for the crew.',
      'Every time picker now steps in 15 minutes.',
      'Profile: Paddling and Swimming, rescue and first aid go one question at a time with Next; cleaner spacing; profile topics open wider; certificate dates no longer overlap.',
      'New "How was this made?" wording.',
    ],
  },
  {
    version: '0.39.0',
    date: '2026-12-22',
    notes: [
      'Start page: "Split Rock Outdoors" in Lato, and the new line "Collaboratively plan your backcountry canoe trips with your crew."',
      'Trip decisions (with the date vote) moved to Trip plan.',
      'Each boat card shows the owner on the left and the make and model on the right, with a pencil to rename it. The size line is gone.',
    ],
  },
  {
    version: '0.38.0',
    date: '2026-12-22',
    notes: [
      'Weather on Trip Home follows the trip dates: "No details yet" until the forecast reaches the trip, then each trip day as it is forecast, refreshed every few hours through the trip.',
      'A person can own more than one boat: add as many as they are bringing.',
      'Boats and seats: canoes are on white cards again, and "Needs a seat" (everyone without a boat, and whose boat they are in) sits under the Boats card.',
      'Removed the Getting there card from Trip Info (that is in Trip plan) and Add or invite paddlers from Crew and Skills (use the Invitations card).',
    ],
  },
  {
    version: '0.37.0',
    date: '2026-12-22',
    notes: [
      'The browser tab now reads "SRO Trip Planner". New "How was this made?" wording.',
      'Start page: 15% space each side on monitors and three trip cards across.',
      'Trip Home shows Whitewater or Flatwater above the trip name, from the question asked when the trip is set up.',
      'Route Planner moved to Trip plan. The timeline says "Going home".',
      'Costs total is in brand pink, the roster row lines join up, and text fields get more room around them.',
    ],
  },
  {
    version: '0.36.0',
    date: '2026-12-22',
    notes: [
      '"Data syncing…" and "Data synced" now show beside the bell instead of "Live" under the trip name. Pages no longer shift sideways when switching tabs.',
      'Trip Info: the first summary card is gone, and Trip dates shows the total days, days on the water and days travelling.',
      'Crew and Skills: Leaders and access sits under the roster, Group Details is now Emergency details (without the to-do list), and the role rows are gone from Crew safety and skills.',
      'Boats and seats: an intro card, then each boat in its own grey card, a Needs a ride card, the boat list, then repairs. Boat bags are now 20–30 L.',
      'Tents: the list of who still needs a spot sits above Add a tent. Costs: "Trip costs" title with the current total above the per-person split.',
    ],
  },
  {
    version: '0.35.0',
    date: '2026-12-22',
    notes: [
      'Every tab except Home now uses the same content width as Trip Details.',
      'Tents: "Add a tent" opens a form for the tent name, whose it is and how many it sleeps. Tent cards show plain names, with one pencil to edit the whole card.',
      'Boats: "Paddlers without a boat" is now a plain list showing whose boat each person is in.',
    ],
  },
  {
    version: '0.34.0',
    date: '2026-12-22',
    notes: [
      'Start page: "Trip Planner" on one line, half the screen wide on wide monitors, and more side room on phones.',
      'Boat plan: more space between each canoe\'s title and its labels, and between the labels and the canoe. Large spaces suggest Personal dry bag, Large dry bag or 60L Barrel.',
    ],
  },
  {
    version: '0.33.0',
    date: '2026-12-22',
    notes: [
      'Tag people in any comment by typing @ and picking a name. They get an alert under the bell that opens the comment and scrolls right to it.',
      'Boat plan: the canoe drawing is a quarter smaller, labels use regular text, and the numbered list under each canoe is gone on bigger screens (phones keep it). Comments under each canoe have proper room.',
    ],
  },
  {
    version: '0.32.0',
    date: '2026-12-22',
    notes: [
      'New start page: a big title over a river photo, Start and Join buttons, counts of your trips, and bigger trip cards.',
      'Boats: "Add a boat" asks for the owner, make and model, then simple checkboxes for outfitting, inspection and repairs. Paddlers without a boat pick whose boat they are in.',
      'Each boat repair says who will do it, and goes on that person\'s own to-do list and reminder.',
      'Tent cards show a tent icon and the names, with a pencil to change who sleeps where.',
    ],
  },
  {
    version: '0.31.0',
    date: '2026-12-22',
    notes: [
      'Announcements you haven\'t seen yet get a pink NEW pill that pulses three times. It goes away once you leave Trip Home.',
      'Boat plan: bigger boat cards with more space between them, and comments on each boat. Paddler names show as text with a pencil to change them.',
      'Pack spaces: labels sit beside the boat with lines to their space, large spaces next to each other can be merged into one, and boat-bag spaces are blue. Seat ends now tuck under the gunwales.',
      'Removed the old load-out models section.',
      'New browser tab icon (the P), and the start page is as wide as My details.',
    ],
  },
  {
    version: '0.30.0',
    date: '2026-12-22',
    notes: [
      'Boat plan: each canoe shows seven numbered pack spaces: three slim ones for 20 L boat bags and four large ones for 60 L barrels or 70 to 115 L dry bags. Tap a space (or its line in the list below) to say what goes there.',
      'New site and app icon: the pink paddle.',
    ],
  },
  {
    version: '0.29.0',
    date: '2026-12-22',
    notes: [
      'Trip Home and profiles use 80% of a wide screen, with more cards side by side. Each main tab has a page title under the tab bar, and headings are one consistent size scale with larger card titles.',
      'Pills match the other Split Rock apps. Google profile photos show everywhere a person\'s circle appears. The critical-info icon in the top bar is gone, and pages open scrolled to the top.',
      'Trip dates (first and last day on the water, travel days and route) are set on Trip Details › Trip Info, and the route planner, menu and timelines follow them. The Trip basics card on My details is gone.',
      'Itineraries now update themselves as answers change; there is no save button. Timeline links say where they go and don\'t show when you are already there.',
      'Crew: the Paddlers card is now Roster, with Invitations under it. The invite-link card and the Notes tab are gone.',
      'Gear: Shared gear list and Personal gear; every section folds and starts closed; items sit in two columns with their options beside them.',
      'Boats: the boat plan uses the Split Rock Canyon drawing with no paddlers, and solo boats are drawn as a Pocket Canyon at its real size.',
      'Trip decisions: leaders can add Yes, Maybe or No questions, close them, and record someone\'s answer for them after asking in person (marked with *).',
    ],
  },
  {
    version: '0.28.1',
    date: '2026-12-22',
    notes: ['On the first page, each trip card\'s photo now runs right to the top and sides of the card.'],
  },
  {
    version: '0.28.0',
    date: '2026-12-22',
    notes: [
      'Trip Home: a new Crew card, and Customize this page lets each person show, hide and reorder the cards. Each card also minimizes from its header. These choices only affect you.',
      'Announcements no longer have comments.',
      'Itinerary is now Trip plan, with a new Travel tab holding trip set-up, getting there (rides, shuttle, places to stay, meet-up, stops) and getting home (shuttle back, rental boats, rides home).',
      'New My itinerary tab: your own rides there and back, your tent, and a timeline with only what applies to you.',
      'Logistics is gone. Its checklists, Prep notes, children and dogs, and the whitewater skills review are on Pre-Trip. Safety, the on-river checklist and Route notes are on On the River. The debrief, gear returns, settling up and post-trip checklist are on Post-Trip, with a link to the trip report. Costs and Notes are under Trip Details.',
    ],
  },
  {
    version: '0.27.0',
    date: '2026-12-22',
    notes: [
      'Google accounts: everyone signs in with Google. Your name, email and photo start your paddler profile, you fill in the rest, and you can edit it from any device you sign in on. My trips follows you to every device.',
      'Trip leaders: whoever starts a trip leads it, and leaders can make others leaders. Only leaders and approved members can open a trip.',
      'Asking to join: someone opening a trip link asks to join, and every leader gets an email with one-click Approve and Decline buttons (or answers on the Crew page). Approved people get an email and go straight onto the crew list.',
      'Invite links: leaders make links that work for a set time. Anyone who signs in through one joins without waiting for approval. Links can be turned off at any time.',
      'Email summaries: when your profile email is your Google address, it is confirmed without a code.',
    ],
  },
  {
    version: '0.26.0',
    date: '2026-12-21',
    notes: [
      'The planner is moving to planner.splitrockoutdoors.ca. Once the new address is live, the old one shows a Move now button that brings your trips, profile edit keys and unsynced changes with you.',
      'Opening a trip link without a page now lands on the trip Home page.',
      'Comment emails link to the new address.',
    ],
  },
  {
    version: '0.25.2',
    date: '2026-12-20',
    notes: [
      'Trip photos and other pictures stored in Google Drive now load through Google\'s direct image address, which works inside other sites. Older Drive links are converted automatically.',
      'If a trip photo can\'t load, leaders see a prompt to add it again instead of an empty box. Example trips opened earlier now get the example photo too, and it is saved for offline use.',
    ],
  },
  {
    version: '0.25.1',
    date: '2026-12-20',
    notes: ['The example trip now opens with a photo of two canoes and gear on the rocks above a rapid.'],
  },
  {
    version: '0.25.0',
    date: '2026-12-20',
    notes: [
      'Start a trip, join a trip and the example trip are now under a + button in the lower right of the first page.',
      'Pre-Trip opens with a timeline of everything before the put-in, built from the answers on that page, reservations, rides and the shuttle. Anyone can add more events.',
      'On the River is now the same kind of timeline: one entry per day with a simple title and text. The route, campsite and map tools are under Advanced.',
      'Trip Itinerary is now Full itinerary: the whole timeline from planning to getting home, plus travel plans, stays, shuttle, parking and boats.',
      'My roles is now My details.',
    ],
  },
  {
    version: '0.24.0',
    date: '2026-12-20',
    notes: [
      'My Deckplate is now My roles: one card shows your boat and paddle partner, tent mates, ride, meals, group gear, shopping, tasks and costs, each linking to its page.',
      'Menu: type each meal in yourself (name, groceries to buy, notes, cook and planner), or choose one from the recipe database. A new Meal plan by person card lists what each paddler plans, cooks and brings.',
      'Shopping list: each grocery shows which meals it is for, and the list sorts by item, meal, day needed or buyer.',
      'Tap a paddler on the Crew page to see their email, phone, when they were last active on the trip, and a See profile link.',
      'Profile page redesign: a clean header with photo, name and stats, then each section laid out as a card. Only the owner sees the edit pencils.',
      'Trip Home: announcements come first, and the to-do card is now the Group to do list. The floating weather and fire button is gone.',
      'Icons are black and white throughout, sub-tabs look like chips so they read as a level below the main tabs, and headers sit flat, edge to edge on phones.',
    ],
  },
  {
    version: '0.23.1',
    date: '2026-12-20',
    notes: ['The trip header on Trip Home now sits on the page itself, not in a card, so it stands apart from the content below it.'],
  },
  {
    version: '0.23.0',
    date: '2026-12-20',
    notes: [
      'Each trip opens on a new Home page: the trip photo, a countdown, planning progress (meals, group gear, pre-trip tasks, tents and trip info), announcements, a running to-do list, recent updates, weather, fire danger, water level and an at-a-glance list. Every card links to its page.',
      'Announcements: trip leaders post news for the crew, with pictures. Pick pictures, drop them in, or paste them straight into the box. Leaders can pin, edit and delete posts, and everyone can comment.',
      'Trip photo: leaders add a photo to the trip. It shows on the trip Home page and on My trips.',
      'River Details is now Trip Info: the crew fills it in by hand (about the trip, getting there, water levels, hazards, permits, services, maps and emergency services). It reads as a laid-out page with a pencil on each card to edit it.',
      'Saved answers now read as text with a small pencil to edit them, instead of sitting in open boxes.',
      'My trips is one list of trip cards, with a smaller link to Past trips. Day trips are gone, the start buttons and the main tabs have no icons, and the loading screen shows the logo, "SRO Planner" and the waves.',
    ],
  },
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
