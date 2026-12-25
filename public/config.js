// Shared data settings. Paste the Google Sheet's Apps Script web app URL below
// (Deploy > Manage deployments > Web app URL, ending in /exec). Leave blank for demo mode,
// where everything stays in each person's own browser.
// googleClientId: the OAuth client ID from Google Cloud (APIs & Services > Credentials), so people
// sign in with their Google accounts. Leave blank to run without sign-in.
// cartoKey: the free CARTO basemaps key (carto.com/basemaps/apikey) for the SRO-coloured map.
// Without it the map shows satellite photos only.
window.SRTP_CONFIG = {
  googleClientId: '346690665760-i4nij7u8dn8tjvegkcj1l9sbseu09rjs.apps.googleusercontent.com',
  sheetUrl: 'https://script.google.com/macros/s/AKfycbynmsEt8MaPZBNDvsQuzekwaaNg3_ReHaIYuC6kuQjlQ6W43pqIpvHNzL5Y0Z-t1m8/exec',
  cartoKey: '',
};
