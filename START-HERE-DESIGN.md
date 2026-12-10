# Split Rock Trip Planner: design kit

Thanks for helping with the look of the app. This is the full app source (version 0.17.1), so what
you see on your screen is the real thing. You own **appearance and formatting**. The app owner keeps
working on **content** (gear lists, destinations, canoes, recipes, profile questions) at the same time,
so please stay in your lane (below) and you will never step on each other.

## 1. Run it (5 minutes)

1. Install **Node.js 22** or newer from https://nodejs.org.
2. Open a terminal in this folder and run:
   ```bash
   npm install
   npm run dev
   ```
3. Open the address it prints (usually http://localhost:5173). Every time you save a file, the page
   updates instantly.

No accounts or keys are needed. Without them the app runs in **demo mode** and saves everything in
your browser. Create a trip from the home page to see most screens filled in.

The app is **phone first**. Check every change at phone width (browser dev tools, about 390 px wide)
and on desktop (layouts change at about 700, 900 and 1100 px).

Useful extra: `npm run build:single` makes one self-contained HTML file in `dist-single/` that you can
send to someone to open by double-clicking.

## 2. Where the look lives

| What | Where |
|---|---|
| Colours, corner radius, base font | `src/styles.css`, the `:root` block at the very top (`--brand`, `--accent`, `--bg`, `--card`, `--line`, `--r` and so on). Change these first: most of the app follows them. |
| Every other style | `src/styles.css` (about 575 lines, one file, plain CSS). It is split by comment headers: map, menu, gear, costs, profiles, itinerary, Plan a Trip, Branding, Paddler card, tabs, Boats, Tents, Review mode. **Note:** blocks near the bottom marked `v0.16`, `v0.17`, `v0.17.1` override earlier rules, so search the whole file for a class before changing it. Tidying those into their sections is welcome. |
| Fonts | `index.html` loads Lexend and Open Sans from Google Fonts. Open Sans is set in `:root`; Lexend is used for headings, tabs and main buttons (the `Branding` section). |
| Logo and app icons | `public/logo-192.png`, `public/logo-512.png`, `public/icon.svg`, `src/assets/` |
| Phone theme colour (status bar, installed app) | `index.html` (`theme-color`) and `vite.config.ts` (`theme_color`, `background_color`) |
| Map and Leaflet styling | `/* map */` section of `src/styles.css` (Leaflet's own CSS is loaded in `src/main.tsx`) |
| Drawings with colours written in the code | `src/pages/Tents.tsx` (tent diagram), `src/components/BoatSchematic.tsx` and `src/components/BoatLayout.tsx` (boat diagrams), `src/pages/MapPage.tsx` (marker colours). Fine to change the colour values there. |
| Page layout and markup | `src/pages/*.tsx` (one file per screen) and `src/components/*.tsx` (shared pieces; `ui.tsx` has small reusable building blocks). The markup uses plain `className="..."` that map to `styles.css`. |

## 3. Your lane: change freely

- `src/styles.css`
- `index.html` (fonts, meta tags)
- `public/` images and icons, `src/assets/`
- Colour values in the four drawing files listed above
- `theme_color` / `background_color` in `vite.config.ts`

## 4. Shared: change carefully

`src/pages/*.tsx` and `src/components/*.tsx`. You may add or rename `className`s and wrap things in
extra `<div>`s for layout. Please **do not** change wording, labels, the order of questions, or any
logic (anything with `useState`, `onClick`, `if`, `map(...)`). The owner changes those files too, so keep
edits there small and commit them separately with a clear message, e.g. "Gear page: wrap table for
scrolling".

## 5. Leave alone (the owner's content and the app's engine)

- `src/data/` all of it: gear lists (`template.ts`, `gearRules.ts`, `myGear.ts`, `profile.ts`),
  destinations (`destinations/*.json`), canoes, recipes, profile and survey questions
- `src/lib/` (saving, live sync, itinerary maths, maps offline)
- `src/version.ts` (the owner's changelog), `supabase/`, `.github/` (auto-publishing), `package.json`
  dependencies (ask first if you want a new library, e.g. an icon set)

If a design change needs something in these files (a new field, a new icon per gear item), write it down
and send it to the owner instead.

## 6. How we work together

If the project is on GitHub (recommended, the owner will invite you):

1. Clone the repo, then work on your own branch: `git checkout -b design`.
2. Commit small and often. Push your branch whenever you want the owner to see it; it gets its own
   preview link if the repo is connected to Netlify.
3. Once a day, pull in the owner's content changes: `git pull origin main` while on `design`.
   Because you are in different files this almost never conflicts.
4. When a look is ready, open a **Pull Request** from `design` into `main`. When it is merged it goes
   live automatically.

For working side by side in real time, use **VS Code Live Share** (free extension): you start a session,
send the link, and the owner can watch your edits and the running app from a browser without installing
anything.

If there's no GitHub yet: work in this folder and send back the files you changed (usually just
`src/styles.css`, plus any images). Make a note of any `.tsx` file you touched.

## 7. Reference

`README.md` describes every tab. The shared project folder has screenshots of the current screens.
Brand colours from the Split Rock logo: night navy `#0a0f5c`, paddle pink `#ea2088`, river blue `#0b6da3`.
