# Split Rock Trip Planner

A phone-friendly web app (installable PWA) for planning and running whitewater trips with
[Split Rock Outdoors](https://www.splitrockoutdoors.ca). First river: the Petawawa, Lake Travers to McManus.

## What's in it

| Tab | What it does |
|---|---|
| River | Route options, put-in/take-out, outfitters, gear rental, parking, fees, maps, guidebooks, emergency info, links to the Whitewater Handbook |
| Map | Satellite / topo / street map of the river with every rapid and campsite. Live GPS tracking ("you're at km 17.7, Crooked Chute in 1.2 km") or tap-to-set position for planning. Distance planner. Edit mode: drag markers, add rapids/campsites/points, paste coordinates or a Google Maps link. Comments ("beta") per rapid. Campsite photos by category (campsite, fire pit, thunderbox). Save map tiles for offline use. |
| Levels | Live flow and level from Environment Canada gauge 02KB001, with the WCA low/ideal/high guidance, last 14 days, readings logged by the group, 10-day weather forecast (trip days highlighted) |
| Plan | The Split Rock planning template sections, prep checklist with owners, whitewater skills review checklist |
| Profile | Filled out first, before joining a trip: contact and safety info, whitewater skill level, skills, certifications (rescue, first aid, ORCA / Paddle Canada, instructor) with levels and expiry dates, paddling side, solo/stern/bow preferences, camp roles (planner, cartographer, chef, medic, bard), trip preferences, gear owned, and trip history. Shared as a link or a profile code. |
| Crew | Roster. Add people from their profile link or code (imports their details, ticks their gear, adds the trip to their history). Crew safety summary: who's rescue / first-aid certified, paddling sides, roles. |
| Menu | Pick days and meals per day, choose recipes from the recipe database, assign cooks. Auto shopping list scaled to group size (groceries vs staples) with buyer, bought and packed check-offs. Kitchen gear the menu needs. "Cook on the river" view with full recipes. Add your own recipes. |
| Gear | Communal (boats, camp gear, kitchen) and personal gear. Each person ticks Have / Need to borrow / Can lend. Who-has-what grid for the whole roster. Borrow/lend board matches borrowers with lenders. |
| Costs | Receipts (who paid, who entered it, photo, who it's split between), balances, and the fewest payments to settle up |
| Notes | Shared notes with tags and photos |
| Report | Builds a trip report draft from everything above; edit together, copy, download Markdown, or print to PDF |

## Running it

```bash
npm install
npm run dev        # local development
npm run build      # production build in dist/
```

`dist/` is a static site: host it anywhere (GitHub Pages, Netlify, Cloudflare Pages, or a subfolder of the Split Rock website).

## Sharing between people (Google Sheet)

Without configuration the app runs in **demo mode**: everything is saved in that one browser.
To let the whole crew share the same trip, the app talks to a Google Sheet through an Apps Script
web app (free). Setup steps are in `HOSTING.md`; the script is `apps-script/Code.gs`.

How sync works: every item (a meal, a gear tick, a receipt) is its own row, so people editing different
things never overwrite each other, and the newest edit of an item wins. Everything is cached on the phone,
so the app keeps working with no signal on the river; changes queue up and are sent when signal returns.
While the app is open it checks the Sheet for other people's changes every 20 seconds.
Photos and files go to a Drive folder owned by the Sheet's owner.

Rapids, campsites, comments and campsite photos are stored per **river**, not per trip, so every trip on the
Petawawa sees (and improves) the same map and photo library.

Access is "anyone with the trip link can edit". Add a sign-in before a public launch.

## Known placeholders

- Rapid and campsite positions are approximate (shown with a dashed ring) and the river line is simplified.
  Use Edit map on the satellite layer to drag them into place.
- The cooking manual link points to the Split Rock home page until the manual is released.
- Fees are described, not priced; confirm with Ontario Parks.
- Offline map download caches a modest corridor along the river (respecting tile provider limits).

## Design system

The rules are in `DESIGN-POLICY.md` (based on the SRO Content Hopper). `src/design.css` loads after `src/styles.css` and holds the current look: spacing scale, type scale,
buttons, forms, cards, tabs, and the collapsible sections. Shared layout pieces are in
`src/components/ui.tsx`: `Section` (with `collapsible` and a `summary`), `More` ("More options"
for advanced fields), `Field`, the Split Rock wave `Loader`, and the "How was this made?" `Credit`.
Review mode (click anything to leave a note) is off by default; open the app once with `?review=1`
to turn it on for that browser, `?review=0` to turn it off.
