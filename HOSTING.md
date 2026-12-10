# Putting the app online

Two free accounts, about 15 minutes. After this, the app is at a web address anyone can open on
a phone or desktop, and everyone on a trip sees the same data live.

## 1. Shared database (Supabase)

1. Sign up at https://supabase.com and click **New project** (any name, e.g. `split-rock`; pick the Canada region).
2. When it's ready, open **SQL Editor**, click **New query**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Project Settings > API** and copy two values: the **Project URL** and the **anon public** key.
   (The anon key is designed to be public; it is safe in the app.)

## 2. Website (GitHub Pages)

1. Sign up at https://github.com and create a new repository, e.g. `split-rock-trip-planner` (public, empty).
2. Tell Claude the repository name. Claude pushes the code to it.
3. In the repository: **Settings > Pages > Source: GitHub Actions**.
4. **Settings > Secrets and variables > Actions > New repository secret**: add `SUPABASE_URL` and
   `SUPABASE_ANON_KEY` with the two values from step 1.3.
5. **Actions** tab > **Deploy to GitHub Pages** > **Run workflow**. A few minutes later the app is live at
   `https://<your-github-name>.github.io/split-rock-trip-planner/`.

Every later change Claude pushes goes live automatically.

## Alternative: Netlify (no GitHub needed)

1. Run `npm run build` (or ask Claude for the built `dist` folder).
2. Put the Supabase URL and key into `dist/config.js`.
3. Drag the `dist` folder onto https://app.netlify.com/drop.

## Linking from splitrockoutdoors.ca

Add a link or button to the app's address on the website. You can also point a subdomain such as
`trips.splitrockoutdoors.ca` at GitHub Pages or Netlify (both have a "custom domain" setting).
