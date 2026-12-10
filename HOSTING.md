# Putting the app online

The app is hosted free on GitHub Pages and shares its data through a Google Sheet.

## Website (GitHub Pages)

Already set up for `timothyjrobinson-SRO/split-rock-trip-planner`: every push to `main` publishes
the app to https://timothyjrobinson-sro.github.io/split-rock-trip-planner/ (Settings > Pages > Source: GitHub Actions).

## Shared data (Google Sheet + Apps Script), once

1. Create a new Google Sheet, e.g. "Split Rock Trip Planner data".
2. Open **Extensions > Apps Script**, delete what is there, and paste in all of `apps-script/Code.gs`. Save.
3. In the function list at the top choose **setup** and click **Run**. Approve the permissions
   (Sheets and Drive). This adds the `items` tab and the Drive folders.
4. Click **Deploy > New deployment**, gear icon > **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. Put that URL in `public/config.js` as `sheetUrl` and push. The app switches from demo mode to shared.

### Updating the script later

Paste the new `Code.gs`, then **Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy**.
This keeps the same URL, so the app needs no change.

## What lives where

| What | Where |
|---|---|
| Trip data (one row per item) | Sheet tab `items` |
| Items too big for one cell (e.g. a profile with a photo) | Drive folder "Split Rock Trip Planner large items" |
| Uploaded photos and files (receipts, campsite photos, permits) | Drive folder "Split Rock Trip Planner files", shared as view-only links |
