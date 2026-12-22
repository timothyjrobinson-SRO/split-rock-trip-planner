# Putting the app online

The app is hosted free on GitHub Pages and shares its data through a Google Sheet.

## Website (GitHub Pages)

Already set up for `timothyjrobinson-SRO/split-rock-trip-planner`: every push to `main` publishes
the app to https://planner.splitrockoutdoors.ca (Settings > Pages > Source: GitHub Actions; Custom domain: planner.splitrockoutdoors.ca, with a CNAME record `planner` → `timothyjrobinson-sro.github.io` at GoDaddy). The old address, https://timothyjrobinson-sro.github.io/split-rock-trip-planner/, redirects there; devices that used it get a "Move now" banner that carries their saved keys over.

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

### Email notifications (after updating to v0.22 or later)

Comment summaries are emailed by the script, from the Google account that owns the Sheet.
After pasting a new `Code.gs`, choose **setup** and **Run** once more: Google asks for two new
permissions (send email as you, and run on a schedule), and setup creates the hourly trigger that
sends the summaries. Then publish a new version (Deploy > Manage deployments > edit > New version).
A free Gmail account can send about 100 emails a day; summaries stop for the day if that runs out.

## What lives where

| What | Where |
|---|---|
| Trip data (one row per item) | Sheet tab `items` |
| Items too big for one cell (e.g. a profile with a photo) | Drive folder "Split Rock Trip Planner large items" |
| Uploaded photos and files (receipts, campsite photos, permits) | Drive folder "Split Rock Trip Planner files", shared as view-only links |
| Comments | Sheet tab `items`, kind `comment` |
| Confirmed emails, last summary sent, unsubscribe tokens | Sheet tab `notify_state` |


## Google sign-in (v0.27)

1. Google Cloud console (console.cloud.google.com), signed in as the Sheet's owner: create a project
   (e.g. "SRO Planner"). APIs & Services > OAuth consent screen: External, app name "SRO Planner",
   support email, then Publish app (only the basic name, email and photo are asked for, so Google
   doesn't need to review it).
2. APIs & Services > Credentials > Create credentials > OAuth client ID > Web application.
   Authorized JavaScript origins: https://planner.splitrockoutdoors.ca (no redirect URIs needed).
   Copy the Client ID (ends in .apps.googleusercontent.com).
3. Put it in Code.gs (GOOGLE_CLIENT_ID near the bottom), run setup, and deploy a new version.
4. Put the same ID in public/config.js as googleClientId.

Tabs it adds: accounts, sessions, members, trip_invites, approvals. Trips made before v0.27 stay open
until their planner signs in and opens them; then they become leader-only.
