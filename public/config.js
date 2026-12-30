// Shared data settings. Paste the Google Sheet's Apps Script web app URL below
// (Deploy > Manage deployments > Web app URL, ending in /exec). Leave blank for demo mode,
// where everything stays in each person's own browser.
// googleClientId: the OAuth client ID from Google Cloud (APIs & Services > Credentials), so people
// sign in with their Google accounts. Leave blank to run without sign-in.
window.SRTP_CONFIG = {
  googleClientId: '346690665760-i4nij7u8dn8tjvegkcj1l9sbseu09rjs.apps.googleusercontent.com',
  // googleApiKey: only for Google's file picker ("From Google Drive"). Off until the Google sign-in
  // project is published (out of Testing); then put the key back here to show the Drive buttons.
  googleApiKey: '',
  sheetUrl: 'https://script.google.com/macros/s/AKfycbynmsEt8MaPZBNDvsQuzekwaaNg3_ReHaIYuC6kuQjlQ6W43pqIpvHNzL5Y0Z-t1m8/exec',
};
