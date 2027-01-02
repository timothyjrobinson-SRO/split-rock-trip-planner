/**
 * Split Rock Outdoors Trip Planner: Google Sheet backend.
 *
 * Paste this whole file into Extensions > Apps Script of the planner's Google Sheet,
 * run `setup` once, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Give the web app URL to the app.
 *
 * Storage
 * - Sheet "items": one row per trip item (a meal, a gear tick, a receipt, a profile...).
 *   Columns: trip_id | kind | id | data (JSON) | updated_at | updated_by | deleted | server_at
 * - Items too big for one cell (photos kept inside a profile, attached files) are saved as
 *   a JSON file in Drive; the data cell then holds "drive:<fileId>".
 * - Uploaded photos and files go to the Drive folder "Split Rock Trip Planner files",
 *   one subfolder per trip, shared as "anyone with the link can view".
 *
 * Rules
 * - The newest edit of an item wins (by updated_at), so a late offline upload never
 *   overwrites a newer change from someone else.
 * - server_at is stamped by this script on every accepted write. Phones ask for
 *   "everything changed since <server_at>", so their own clocks don't matter for syncing.
 *
 * Security
 * - A trip's data can only be read or changed by someone who has its id (a long random code
 *   in the trip link). There is no way to list trips.
 * - Paddler profiles ("profiles") hold personal details, so they are never handed out as a set:
 *   a phone asks for the profile ids it already knows, and gets only those. Each profile has a
 *   private edit key that only its owner's devices hold (only a fingerprint of it is kept, in
 *   the "profile_keys" tab). Without the key nobody can change a profile or read its invitations.
 * - Sizes, counts, ids and upload file types are checked, and writes are rate-limited,
 *   so the Sheet and Drive can't be flooded.
 */

var SHEET_NAME = 'items';
var HEADERS = ['trip_id', 'kind', 'id', 'data', 'updated_at', 'updated_by', 'deleted', 'server_at'];
var CELL_LIMIT = 45000; // Sheets allows 50,000 characters per cell; leave headroom.
var FILES_FOLDER = 'Split Rock Trip Planner files';
var OVERFLOW_FOLDER = 'Split Rock Trip Planner large items';
var KEYS_SHEET = 'profile_keys';
var PROFILES = 'profiles';
var NOTIFY_SHEET = 'notify_state';

/** Where the app lives. Email links point here (never at an address taken from a comment). */
var APP_URL = 'https://planner.splitrockoutdoors.ca/';

var MAX_ROWS_PER_PUSH = 200;
var MAX_ITEM_CHARS = 6000000;        // one item, e.g. a profile with a photo or an attached permit
var MAX_PUSH_CHARS = 12000000;       // one request
var MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
var MAX_PROFILE_IDS = 300;
var WRITES_PER_MINUTE = 600;         // across everyone; plenty for a club, stops floods
var ID_RE = /^[A-Za-z0-9:_.-]{1,120}$/;
var TRIP_RE = /^[A-Za-z0-9:_-]{3,80}$/;
var UPLOAD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };

// ---------- One-time setup (run from the editor) ----------
function setup() {
  var sheet = getSheet_();
  getKeysSheet_();
  // Drive access is asked for here, once, so uploads work from the first try.
  getFolder_(FILES_FOLDER);
  getFolder_(OVERFLOW_FOLDER);
  getNotifySheet_();
  tab_(FB_SHEET, FB_HEADERS); // ideas & bugs board (v0.73)
  tab_(BOAT_SHARES, BOAT_SHARE_HEADERS); // co-owned boats (v0.77)
  tab_(ACCOUNTS, ACCOUNT_HEADERS); tab_(SESSIONS, SESSION_HEADERS); tab_(MEMBERS, MEMBER_HEADERS); tab_(INVITES, INVITE_HEADERS); tab_(APPROVALS, APPROVAL_HEADERS);
  // Google sign-in checks tokens with Google: ask for that permission now.
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=x', { muteHttpExceptions: true });
  if (!clientId_()) Logger.log('Google sign-in is off until GOOGLE_CLIENT_ID is filled in near the bottom of this file.');
  // Email summaries: one hourly trigger runs sendDigests (it sends hourly or daily, per person).
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendDigests'; });
  if (!has) ScriptApp.newTrigger('sendDigests').timeBased().everyHours(1).create();
  ensureReminderTrigger_(); // scheduled reminders, every 15 minutes (v0.195)
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
  Logger.log('Ready. Sheet "' + sheet.getName() + '" has ' + Math.max(0, sheet.getLastRow() - 1) + ' items.');
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    // Plain text everywhere, so dates and ids are never reformatted by Sheets.
    sheet.getRange(1, 1, sheet.getMaxRows(), HEADERS.length).setNumberFormat('@');
    sheet.setColumnWidth(4, 420);
  }
  return sheet;
}

function getKeysSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(KEYS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(KEYS_SHEET);
    sheet.getRange(1, 1, 1, 3).setValues([['profile_id', 'key_fingerprint', 'claimed_at']]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, sheet.getMaxRows(), 3).setNumberFormat('@');
  }
  return sheet;
}

function fingerprint_(key) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'srtp-profile:' + key);
  return Utilities.base64EncodeWebSafe(bytes);
}

/** profile id -> fingerprint, for every profile that has been claimed with a key. */
function readKeys_() {
  var sheet = getKeysSheet_();
  var out = {};
  var last = sheet.getLastRow();
  if (last > 1) {
    var v = sheet.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < v.length; i++) out[String(v[i][0])] = String(v[i][1]);
  }
  return out;
}

/** Which of the offered keys really belong to their profiles: { profileId: true }. Claims unclaimed ones. */
function checkKeys_(offered, claim) {
  var keys = readKeys_();
  var ok = {};
  var newClaims = [];
  for (var pid in offered) {
    if (!offered.hasOwnProperty(pid) || !ID_RE.test(pid)) continue;
    var key = String(offered[pid] || '');
    if (key.length < 20 || key.length > 200) continue;
    var fp = fingerprint_(key);
    if (keys[pid]) {
      if (keys[pid] === fp) ok[pid] = true;
    } else if (claim) {
      keys[pid] = fp;
      newClaims.push([pid, fp, new Date().toISOString()]);
      ok[pid] = true;
    }
  }
  if (newClaims.length) {
    var ks = getKeysSheet_();
    ks.getRange(ks.getLastRow() + 1, 1, newClaims.length, 3).setNumberFormat('@').setValues(newClaims);
  }
  return { ok: ok, claimed: keys };
}

function parseOwn_(text) {
  // "pid:key,pid:key" (from a GET) or { pid: key } (from a POST)
  if (!text) return {};
  if (typeof text === 'object') return text;
  var out = {};
  String(text).split(',').slice(0, 20).forEach(function (pair) {
    var i = pair.indexOf(':');
    if (i > 0) out[pair.slice(0, i)] = pair.slice(i + 1);
  });
  return out;
}

/** Simple flood guard shared by everyone. */
function rateLimit_(n) {
  var cache = CacheService.getScriptCache();
  var k = 'w' + Math.floor(Date.now() / 60000);
  var used = Number(cache.get(k) || 0) + n;
  if (used > WRITES_PER_MINUTE) throw new Error('Busy, try again in a minute');
  cache.put(k, String(used), 120);
}

function checkTrip_(trip) {
  if (!TRIP_RE.test(trip)) throw new Error('Bad trip id');
}

function getFolder_(name, parent) {
  var it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent ? parent.createFolder(name) : DriveApp.createFolder(name);
}

// ---------- Web app entry points ----------
function doGet(e) {
  ITEMS_ = null;
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'pull') return json_(pull_(String(p.trip || ''), String(p.since || ''), String(p.ids || ''), String(p.own || '')));
    if (p.action === 'unsub') return unsubscribe_(String(p.p || ''), String(p.t || ''));
    if (p.action === 'decide') return decideByLink_(String(p.t || ''));
    if (p.action === 'float') return json_(floatRead_(String(p.t || '')));
    return json_({ ok: true, app: 'Split Rock Trip Planner', now: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  ITEMS_ = null;
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    if (raw.length > MAX_PUSH_CHARS + 100000) throw new Error('Request too large');
    var body = JSON.parse(raw);
    if (body.action === 'push') return json_(push_(String(body.trip || ''), body.rows || [], body.keys || {}, body));
    if (body.action === 'upload') return json_(upload_(body));
    if (body.action === 'pull') return json_(pull_(String(body.trip || ''), String(body.since || ''), String(body.ids || ''), body.own || '', body));
    var acts = { signIn: signIn_, emailStart: emailStart_, emailVerify: emailVerify_, signOut: signOut_, linkProfile: linkProfile_, whoami: whoami_, access: access_, requestJoin: requestJoin_, crew: crew_, decide: decideInApp_, setRole: setRole_, makeInvite: makeInvite_, listInvites: listInvites_, revokeInvite: revokeInvite_, sendInvite: sendInvite_, fbList: fbList_, fbAdd: fbAdd_, fbVote: fbVote_, fbComment: fbComment_, fbImage: fbImage_, fbUpdate: fbUpdate_, fbBulk: fbBulk_, fbDelete: fbDelete_, fbSetDigest: fbSetDigest_, leaveTrip: leaveTrip_, boatShare: boatShare_, boatShares: boatShares_, fileData: fileData_, floatPlan: floatPlan_, library: library_, libraryPhoto: libraryPhoto_, libLink: libLink_ };
    if (acts[body.action]) return json_(acts[body.action](body));
    if (body.action === 'emailStatus') return json_(emailStatus_(body));
    if (body.action === 'emailCode') return json_(emailCode_(body));
    if (body.action === 'emailConfirm') return json_(emailConfirm_(body));
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Pull: everything for a trip changed since a server time ----------
function pull_(trip, since, idsText, ownText, b) {
  if (since && !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(since)) since = '';
  checkTrip_(trip);
  tripGate_(trip, b);
  var isProfiles = trip === PROFILES;
  var wanted = null;   // profiles: ids this phone may read
  var owned = {};      // profiles: ids whose invitations this phone may read
  if (isProfiles) {
    wanted = {};
    idsText.split(',').slice(0, MAX_PROFILE_IDS).forEach(function (id) { if (ID_RE.test(id)) wanted[id] = true; });
    owned = checkKeys_(parseOwn_(ownText), false).ok;
    var acct = account_(b && b.session);
    if (acct && acct.profile_id) { owned[acct.profile_id] = true; wanted[acct.profile_id] = true; }
  }
  var sheet = getSheet_();
  var now = new Date().toISOString();
  var last = sheet.getLastRow();
  var rows = [];
  if (last > 1) {
    var values = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (String(v[0]) !== trip) continue;
      var serverAt = String(v[7]);
      if (since && serverAt <= since) continue;
      var kind = String(v[1]);
      var id = String(v[2]);
      if (isProfiles) {
        if (kind === 'profile') {
          if (!wanted[id]) continue;
        } else if (kind === 'invite') {
          if (!owned[id.slice(id.lastIndexOf(':') + 1)]) continue;
        } else if (kind === 'quizResult') {
          // Safety quiz results (v0.164), written by the SRO quiz app: readable like the profile itself.
          if (!wanted[id]) continue;
        } else continue;
      }
      rows.push({
        kind: kind,
        id: id,
        data: readData_(String(v[3])),
        updated_at: String(v[4]),
        updated_by: String(v[5]),
        deleted: v[6] === true || String(v[6]).toUpperCase() === 'TRUE',
        server_at: serverAt,
      });
    }
  }
  return { ok: true, now: now, rows: rows };
}

// ---------- Push: save a batch of items, newest edit wins ----------
function push_(trip, incoming, offeredKeys, b) {
  checkTrip_(trip);
  tripGate_(trip, b, true);
  var acct = trip === PROFILES ? account_(b && b.session) : null;
  if (!incoming || !incoming.length) return { ok: true, accepted: 0, now: new Date().toISOString() };
  if (incoming.length > MAX_ROWS_PER_PUSH) throw new Error('Too many items in one request');
  rateLimit_(incoming.length);
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sheet = getSheet_();
    var last = sheet.getLastRow();
    var index = {}; // "kind/id" -> { row, updated_at, data }
    if (last > 1) {
      var values = sheet.getRange(2, 1, last - 1, 5).getValues();
      for (var i = 0; i < values.length; i++) {
        if (String(values[i][0]) !== trip) continue;
        index[values[i][1] + '/' + values[i][2]] = { row: i + 2, updated_at: String(values[i][4]), data: String(values[i][3]) };
      }
    }
    var isProfiles = trip === PROFILES;
    var keyCheck = isProfiles ? checkKeys_(offeredKeys, true) : null;
    var now = new Date().toISOString();
    var appends = [];
    var accepted = 0;
    for (var j = 0; j < incoming.length; j++) {
      var r = incoming[j];
      if (!r || !ID_RE.test(String(r.kind || '')) || !ID_RE.test(String(r.id || ''))) continue;
      if (isProfiles) {
        if (r.kind === 'profile') {
          // A claimed profile can only be changed with its owner's key.
          // A signed-in owner may change their own profile from any device.
          if (keyCheck.claimed[r.id] && !keyCheck.ok[r.id] && !(acct && acct.profile_id === r.id)) continue;
        } else if (r.kind !== 'invite') continue;
      }
      var key = r.kind + '/' + r.id;
      var cur = index[key];
      if (cur && cur.updated_at > String(r.updated_at)) continue; // a newer edit is already saved
      if (String(r.updated_at) > new Date(Date.now() + 86400000).toISOString()) continue; // clock far in the future: refuse
      var oldDrive = cur && cur.data.indexOf('drive:') === 0 ? cur.data : '';
      var stamp = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(String(r.updated_at)) ? String(r.updated_at) : now;
      var by = String(r.updated_by || '').slice(0, 120).replace(/^[=+\-@]+/, '');
      var line = [trip, String(r.kind), String(r.id), writeData_(r.data, trip, key), stamp, by, r.deleted ? 'TRUE' : 'FALSE', now];
      if (cur && cur.row === -1) {
        appends[cur.append] = line; // same item twice in one batch: keep the later one
        cur.updated_at = line[4];
        cur.data = line[3];
      } else if (cur) {
        sheet.getRange(cur.row, 1, 1, HEADERS.length).setValues([line]);
        if (oldDrive && oldDrive !== line[3]) trashDrive_(oldDrive);
        cur.updated_at = line[4];
        cur.data = line[3];
      } else {
        index[key] = { row: -1, append: appends.length, updated_at: line[4], data: line[3] };
        appends.push(line);
      }
      accepted++;
    }
    if (appends.length) {
      var start = sheet.getLastRow() + 1;
      sheet.getRange(start, 1, appends.length, HEADERS.length).setNumberFormat('@').setValues(appends);
    }
    return { ok: true, accepted: accepted, now: now };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Big items: kept in Drive instead of the cell ----------
function writeData_(data, trip, key) {
  var text = JSON.stringify(data === undefined ? null : data);
  if (text.length > MAX_ITEM_CHARS) throw new Error('An item is too large');
  if (text.length <= CELL_LIMIT) return text;
  var folder = getFolder_(trip, getFolder_(OVERFLOW_FOLDER));
  var file = folder.createFile(key.replace(/[^\w.-]+/g, '_') + '.json', text, 'application/json');
  return 'drive:' + file.getId();
}

function readData_(cell) {
  if (cell.indexOf('drive:') === 0) {
    try {
      return JSON.parse(DriveApp.getFileById(cell.slice(6)).getBlob().getDataAsString());
    } catch (err) {
      return null;
    }
  }
  if (!cell) return null;
  try {
    return JSON.parse(cell);
  } catch (err) {
    return cell;
  }
}

function trashDrive_(cell) {
  try {
    DriveApp.getFileById(cell.slice(6)).setTrashed(true);
  } catch (err) {}
}

// ---------- Uploads: photos and files to Drive ----------
function upload_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  // v0.137: signed-in people can add photos to their own gear library (kept in a folder per account).
  var acct = null;
  if (trip === PROFILES) {
    if (String(b.folder || '') !== 'gear' || !clientId_()) throw new Error('Not allowed');
    acct = needAccount_(b);
  } else tripGate_(trip, b, true);
  var type = String(b.type || '');
  var ext = UPLOAD_TYPES[type];
  if (!ext) throw new Error('Only photos (JPEG, PNG, WebP, GIF) and PDF files can be uploaded');
  var bytes = Utilities.base64Decode(String(b.base64 || ''));
  if (!bytes.length) throw new Error('Nothing to upload');
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error('Files must be under 15 MB');
  if (!looksLike_(bytes, type)) throw new Error('That file is not really a ' + ext.toUpperCase());
  rateLimit_(5);
  var folderName = String(b.folder || 'files').replace(/[^\w-]+/g, '_').slice(0, 40) || 'files';
  var folder = acct
    ? getFolder_('gear', getFolder_(String(acct.sub).replace(/[^\w-]+/g, '_').slice(0, 40), getFolder_('people', getFolder_(FILES_FOLDER))))
    : getFolder_(folderName, getFolder_(trip.replace(/[^\w-]+/g, '_'), getFolder_(FILES_FOLDER)));
  var base = String(b.name || 'file').replace(/\.[^.]*$/, '').replace(/[^\w-]+/g, '_').slice(0, 60) || 'file';
  var blob = Utilities.newBlob(bytes, type, base + '.' + ext);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var id = file.getId();
  // lh3.googleusercontent.com/d/ID is the address Drive pictures load from inside other sites.
  var url = type.indexOf('image/') === 0 ? 'https://lh3.googleusercontent.com/d/' + id + '=w1600' : 'https://drive.google.com/uc?export=download&id=' + id;
  return { ok: true, id: id, url: url };
}

/**
 * One of the app's own Drive files, as base64 (v0.83), so a phone can keep a copy for use with no
 * signal. Only for people who can open the trip, and only files inside the app's own files folder.
 */
function fileData_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  tripGate_(trip, b, false);
  var id = String(b.id || '');
  if (!/^[\w-]{20,}$/.test(id)) throw new Error('Not a file');
  var file;
  try { file = DriveApp.getFileById(id); } catch (e) { throw new Error('File not found'); }
  if (!inFilesFolder_(file)) throw new Error('Not one of the planner\'s files');
  var blob = file.getBlob();
  var bytes = blob.getBytes();
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error('File too large');
  return { ok: true, type: blob.getContentType(), name: file.getName(), base64: Utilities.base64Encode(bytes) };
}

/** True if the file sits somewhere under "Split Rock Trip Planner files" (up to four folders down). */
function inFilesFolder_(file) {
  var level = file.getParents();
  for (var depth = 0; depth < 5; depth++) {
    var next = [];
    while (level.hasNext()) {
      var f = level.next();
      if (f.getName() === FILES_FOLDER) return true;
      next.push(f);
    }
    if (!next.length) return false;
    level = next[0].getParents();
  }
  return false;
}

/** Checks the first bytes, so nothing else can be hosted under a photo or PDF name. */
function looksLike_(bytes, type) {
  var b = function (i) { return (bytes[i] + 256) % 256; };
  if (type === 'image/jpeg') return b(0) === 0xff && b(1) === 0xd8;
  if (type === 'image/png') return b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47;
  if (type === 'image/gif') return b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46;
  if (type === 'image/webp') return b(0) === 0x52 && b(1) === 0x49 && b(8) === 0x57 && b(9) === 0x45;
  if (type === 'application/pdf') return b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46;
  return false;
}

// =====================================================================
// Email notifications
// - A person turns email on in their profile (Notifications) and confirms their address with a
//   6-digit code. Summaries go only to a confirmed address that still matches the profile.
// - sendDigests runs every hour (trigger made by setup). Each person gets a summary hourly or
//   daily, as they chose, of new comments on trips they're on: either replies to them and cards
//   they've commented on, or every comment.
// - Every email has a one-click unsubscribe link.
// - notify_state tab: profile_id | confirmed_email | last_sent | unsub_token | code_fp | code_expires | codes_day | codes_today | code_sent_at
// =====================================================================
var NOTIFY_HEADERS = ['profile_id', 'confirmed_email', 'last_sent', 'unsub_token', 'code_fp', 'code_expires', 'codes_day', 'codes_today', 'code_sent_at'];
var CODES_PER_DAY = 5;

function getNotifySheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(NOTIFY_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(NOTIFY_SHEET);
    sheet.getRange(1, 1, 1, NOTIFY_HEADERS.length).setValues([NOTIFY_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, sheet.getMaxRows(), NOTIFY_HEADERS.length).setNumberFormat('@');
  }
  return sheet;
}

/** All notify rows: { pid: { row, data: {profile_id, ...} } } */
function readNotify_() {
  var sheet = getNotifySheet_();
  var out = {};
  var last = sheet.getLastRow();
  if (last > 1) {
    var v = sheet.getRange(2, 1, last - 1, NOTIFY_HEADERS.length).getValues();
    for (var i = 0; i < v.length; i++) {
      var d = {};
      for (var j = 0; j < NOTIFY_HEADERS.length; j++) d[NOTIFY_HEADERS[j]] = String(v[i][j]);
      out[d.profile_id] = { row: i + 2, data: d };
    }
  }
  return out;
}

function writeNotify_(pid, part) {
  var sheet = getNotifySheet_();
  var all = readNotify_();
  var cur = all[pid] ? all[pid].data : { profile_id: pid };
  for (var k in part) if (part.hasOwnProperty(k)) cur[k] = part[k] == null ? '' : String(part[k]);
  var line = NOTIFY_HEADERS.map(function (h) { return cur[h] || ''; });
  if (all[pid]) sheet.getRange(all[pid].row, 1, 1, line.length).setValues([line]);
  else sheet.getRange(sheet.getLastRow() + 1, 1, 1, line.length).setNumberFormat('@').setValues([line]);
}

/** The stored profile (from the items tab), or null. */
function readProfile_(pid) {
  var sheet = getSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var v = sheet.getRange(2, 1, last - 1, 4).getValues();
  for (var i = 0; i < v.length; i++) {
    if (String(v[i][0]) === PROFILES && String(v[i][1]) === 'profile' && String(v[i][2]) === pid) return readData_(String(v[i][3]));
  }
  return null;
}

/** The caller must hold the profile's edit key. */
function ownProfile_(b) {
  var pid = String(b.profileId || '');
  if (!ID_RE.test(pid)) throw new Error('Unknown profile');
  var offered = {};
  offered[pid] = String(b.key || '');
  var acct = account_(b.session);
  if (!checkKeys_(offered, false).ok[pid] && !(acct && acct.profile_id === pid)) throw new Error('This device cannot change these settings');
  var prof = readProfile_(pid);
  if (!prof) throw new Error('Your profile has not reached the shared database yet. Try again in a minute.');
  return { pid: pid, prof: prof };
}

var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var cleanEmail_ = function (e) { return String(e || '').trim().toLowerCase(); };
function mask_(email) { var p = email.split('@'); return p[0].slice(0, 2) + '•••@' + p[1]; }

function emailStatus_(b) {
  var o = ownProfile_(b);
  var st = (readNotify_()[o.pid] || { data: {} }).data;
  var email = cleanEmail_(o.prof.email);
  return { ok: true, verified: !!email && st.confirmed_email === email, email: st.confirmed_email || '' };
}

function emailCode_(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var o = ownProfile_(b);
    var email = cleanEmail_(o.prof.email);
    if (!EMAIL_RE.test(email)) throw new Error('Add a valid email under Contact and emergency first');
    // Signed in with Google as this same address: Google already proved it, so no code is needed.
    var acct = account_(b.session);
    if (acct && acct.profile_id === o.pid && acct.email === email) {
      writeNotify_(o.pid, { confirmed_email: email, last_sent: new Date().toISOString(), unsub_token: Utilities.getUuid().replace(/-/g, ''), code_fp: '', code_expires: '' });
      return { ok: true, confirmed: true };
    }
    var st = (readNotify_()[o.pid] || { data: {} }).data;
    var today = new Date().toISOString().slice(0, 10);
    var count = st.codes_day === today ? Number(st.codes_today || 0) : 0;
    if (count >= CODES_PER_DAY) throw new Error('Too many codes today. Try again tomorrow.');
    if (st.code_sent_at && Date.now() - Date.parse(st.code_sent_at) < 60000) throw new Error('A code was just sent. Wait a minute before asking for another.');
    if (MailApp.getRemainingDailyQuota() < 1) throw new Error('The app has reached its email limit for today. Try again tomorrow.');
    var code = String(Math.floor(100000 + Math.random() * 900000));
    MailApp.sendEmail({
      to: email,
      subject: 'Your Split Rock Trip Planner code: ' + code,
      body: 'Your code is ' + code + '.\n\nEnter it in the Trip Planner to get comment summaries by email. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email: nothing is turned on without the code.',
      htmlBody: wrapEmail_('<p style="margin:0 0 12px">Your code is</p><p style="font:600 28px/1.2 monospace;letter-spacing:4px;margin:0 0 16px">' + code + '</p><p style="margin:0;color:#5f5f6e">Enter it in the Trip Planner to get comment summaries by email. It works for 15 minutes. If you did not ask for this, ignore this email: nothing is turned on without the code.</p>', ''),
      name: 'Split Rock Trip Planner',
    });
    writeNotify_(o.pid, { code_fp: fingerprint_('code:' + o.pid + ':' + code), code_expires: new Date(Date.now() + 15 * 60000).toISOString(), codes_day: today, codes_today: count + 1, code_sent_at: new Date().toISOString() });
    return { ok: true, to: mask_(email) };
  } finally {
    lock.releaseLock();
  }
}

function emailConfirm_(b) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var o = ownProfile_(b);
    var st = (readNotify_()[o.pid] || { data: {} }).data;
    var code = String(b.code || '').replace(/\D/g, '');
    if (!st.code_fp || !st.code_expires || Date.parse(st.code_expires) < Date.now()) throw new Error('That code has expired. Ask for a new one.');
    if (fingerprint_('code:' + o.pid + ':' + code) !== st.code_fp) throw new Error('That code doesn\'t match. Check the email and try again.');
    writeNotify_(o.pid, { confirmed_email: cleanEmail_(o.prof.email), last_sent: new Date().toISOString(), unsub_token: Utilities.getUuid().replace(/-/g, ''), code_fp: '', code_expires: '' });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function unsubscribe_(pid, token) {
  var st = readNotify_()[pid];
  var ok = st && token && st.data.unsub_token && st.data.unsub_token === token;
  if (ok) writeNotify_(pid, { confirmed_email: '', unsub_token: '' });
  var msg = ok ? 'You won\'t get any more comment emails from the Split Rock Trip Planner. You can turn them back on in your profile, under Notifications.' : 'This link has already been used or is no longer valid. You can change email settings in your profile, under Notifications.';
  return HtmlService.createHtmlOutput('<div style="font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:0 16px;color:#1c1b1f"><h1 style="font-size:22px">' + (ok ? 'Unsubscribed' : 'Nothing to do') + '</h1><p>' + msg + '</p><p><a href="' + APP_URL + '#/profile" style="color:#d01a79">Open the Trip Planner</a></p></div>').setTitle('Split Rock Trip Planner');
}

function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function wrapEmail_(inner, footer) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;background:#f4f4f8;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;color:#1c1b1f;font-size:15px;line-height:1.5">'
    + '<div style="font-weight:600;color:#d01a79;font-size:12px;letter-spacing:.5px;text-transform:uppercase;margin-bottom:12px">Split Rock Trip Planner</div>'
    + inner + '</div>' + (footer ? '<div style="max-width:560px;margin:12px auto 0;color:#5f5f6e;font-size:12px;line-height:1.5">' + footer + '</div>' : '') + '</div>';
}

// ---------- Scheduled reminders (v0.195) ----------
// A trip leader schedules a reminder in Announcements (kind 'reminder', see src/components/ScheduledReminders.tsx).
// Every 15 minutes this sends the ones that are due: an email to the trip's leaders, and the same message
// posted as an announcement. Sent reminders get sentAt and postId, so nothing goes out twice.
// The 15-minute trigger sets itself up from the hourly email trigger, so setup() needn't be run again.
function ensureReminderTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendReminders'; });
  if (!has) ScriptApp.newTrigger('sendReminders').timeBased().everyMinutes(15).create();
}
function sendReminders() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var sheet = getSheet_();
    var last = sheet.getLastRow();
    if (last < 2) return;
    var v = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    var nowD = new Date(), now = nowD.toISOString();
    var due = [], names = {}, people = {}, taskDue = [], ticked = {};
    for (var i = 0; i < v.length; i++) {
      var trip = String(v[i][0]), kind = String(v[i][1]);
      var deleted = v[i][6] === true || String(v[i][6]).toUpperCase() === 'TRUE';
      if (deleted) continue;
      if (kind === 'meta' && String(v[i][2]) === 'trip') { var m = readData_(String(v[i][3])); names[trip] = (m && m.name) || ''; }
      else if (kind === 'person') { var p = readData_(String(v[i][3])); if (p) (people[trip] = people[trip] || {})[String(v[i][2])] = p; }
      else if (kind === 'reminder') {
        var r = readData_(String(v[i][3]));
        if (r && !r.sentAt && r.at && String(r.at) <= now) due.push({ row: i + 2, trip: trip, id: String(v[i][2]), r: r });
      }
      // v0.203.6: task due dates (the board keeps the task's wording, people and done state here).
      else if (kind === 'taskInfo') {
        var ti = readData_(String(v[i][3]));
        if (ti && ti.due && !ti.dueSent && !ti.done && !ti.archived) taskDue.push({ row: i + 2, trip: trip, id: String(v[i][2]), t: ti });
      }
      else if (kind === 'taskDone') { var td = readData_(String(v[i][3])); if (td && td.done) ticked[trip + '|' + String(v[i][2])] = true; }
    }
    due.forEach(function (d) {
      var r = d.r, trip = d.trip, tripName = names[trip] || 'your trip';
      var title = String(r.title || '').trim(), body = String(r.body || '').trim();
      // The announcement, written the way the app writes one.
      var postId = Utilities.getUuid();
      var post = { title: title ? '⏰ ' + title : '⏰ Reminder', body: body, images: [], author: String(r.by || ''), authorName: String(r.byName || 'Trip leader'), created: now, reminder: d.id };
      // Written as plain text, like every other row, so the times stay text and aren't turned into dates.
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADERS.length).setNumberFormat('@').setValues([[trip, 'post', postId, writeData_(post, trip, 'post/' + postId), now, 'reminder', 'FALSE', now]]);
      // Who hears about it: the trip's leaders, or the person who set it if the trip has none.
      var to = members_(trip).filter(function (m) { return m.role === 'leader' && EMAIL_RE.test(String(m.email || '')); }).map(function (m) { return String(m.email).trim(); });
      var setter = (people[trip] || {})[String(r.by || '')];
      if (!to.length && setter && EMAIL_RE.test(String(setter.email || ''))) to.push(String(setter.email).trim());
      var err = '';
      if (to.length) {
        if (MailApp.getRemainingDailyQuota() < to.length) err = 'the email limit for today was reached; it is posted as an announcement';
        else {
          var link = APP_URL + '#/trip/' + encodeURIComponent(trip) + '/discussions?t=announcements&p=' + encodeURIComponent(postId);
          var html = '<p style="margin:0 0 6px;color:#EA2088;font-weight:600">⏰ Reminder for ' + esc_(tripName) + '</p>'
            + (title ? '<p style="font-size:18px;margin:0 0 10px"><strong>' + esc_(title) + '</strong></p>' : '')
            + '<p style="margin:0 0 16px;white-space:pre-wrap">' + esc_(body) + '</p>'
            + '<p style="margin:0 0 16px"><a href="' + link + '" style="display:inline-block;background:#0F1253;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Open the trip</a></p>'
            + '<p style="margin:0;color:#5f5f6e;font-size:13px">Scheduled by ' + esc_(r.byName || 'a trip leader') + '. It is also posted on the trip as an announcement.</p>';
          try {
            MailApp.sendEmail({ to: to.join(','), subject: 'Reminder: ' + (title || body.split('\n')[0]).slice(0, 80) + ' (' + tripName + ')', htmlBody: wrapEmail_(html, 'You get this because you are a leader of this trip on the Split Rock Trip Planner.'), name: 'Split Rock Trip Planner' });
          } catch (e) { err = String(e && e.message || e).slice(0, 200); }
        }
      }
      r.sentAt = now; r.postId = postId; if (err) r.error = err; else delete r.error;
      sheet.getRange(d.row, 4, 1, 5).setNumberFormat('@').setValues([[writeData_(r, trip, 'reminder/' + d.id), now, 'reminder', 'FALSE', now]]);
    });
    sendTaskDue_(sheet, taskDue, names, people, ticked, now);
  } finally {
    lock.releaseLock();
  }
}

/**
 * v0.203.6: the day before a task is due, email the people still on it (a group task: the trip's
 * leaders). Each task is emailed once per due date; changing the due date in the app clears the mark.
 */
function sendTaskDue_(sheet, list, names, people, ticked, now) {
  if (!list.length) return;
  var tz = Session.getScriptTimeZone() || 'America/Toronto';
  var tomorrow = Utilities.formatDate(new Date(Date.now() + 86400000), tz, 'yyyy-MM-dd');
  list.forEach(function (d) {
    var t = d.t, trip = d.trip;
    if (String(t.due) > tomorrow) return;
    var ppl = people[trip] || {}, mem = members_(trip), to = [];
    var emailOf = function (pid) {
      var p = ppl[pid];
      if (!p) return '';
      if (EMAIL_RE.test(String(p.email || ''))) return String(p.email).trim();
      var m = mem.filter(function (x) { return p.profileId && x.profile_id === p.profileId && x.role !== 'removed'; })[0];
      return m && EMAIL_RE.test(String(m.email || '')) ? String(m.email).trim() : '';
    };
    if (t.who === 'group') to = mem.filter(function (m) { return m.role === 'leader' && EMAIL_RE.test(String(m.email || '')); }).map(function (m) { return String(m.email).trim(); });
    else (Array.isArray(t.who) ? t.who : []).forEach(function (pid) { if (!ticked[trip + '|' + d.id + '|' + pid]) { var e = emailOf(String(pid)); if (e && to.indexOf(e) < 0) to.push(e); } });
    var err = '';
    if (to.length && String(t.due) >= Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')) {
      if (MailApp.getRemainingDailyQuota() < to.length) err = 'the email limit for today was reached';
      else {
        var tripName = names[trip] || 'your trip';
        var when = String(t.due) === tomorrow ? 'tomorrow' : 'today';
        var link = APP_URL + '#/trip/' + encodeURIComponent(trip) + '/todo';
        var html = '<p style="margin:0 0 6px;color:#EA2088;font-weight:600">Due ' + when + ' on ' + esc_(tripName) + '</p>'
          + '<p style="font-size:18px;margin:0 0 16px"><strong>' + esc_(String(t.text || 'A task')) + '</strong></p>'
          + '<p style="margin:0 0 16px"><a href="' + link + '" style="display:inline-block;background:#0F1253;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Open the to do list</a></p>';
        try {
          MailApp.sendEmail({ to: to.join(','), subject: 'Due ' + when + ': ' + String(t.text || 'a task').slice(0, 80) + ' (' + tripName + ')', htmlBody: wrapEmail_(html, 'You get this because this task on the Split Rock Trip Planner is yours and has a due date.'), name: 'Split Rock Trip Planner' });
        } catch (e) { err = String(e && e.message || e).slice(0, 200); }
      }
    }
    t.dueSent = now; if (err) t.dueError = err; else delete t.dueError;
    sheet.getRange(d.row, 4, 1, 5).setNumberFormat('@').setValues([[writeData_(t, trip, 'taskInfo/' + d.id), now, 'reminder', 'FALSE', now]]);
  });
}

/** Runs every hour from the trigger. Safe to run by hand from the editor to test. */
function sendDigests() {
  try { ensureReminderTrigger_(); } catch (e) { /* the reminders trigger is set up next time */ }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var notify = readNotify_();
    var pids = Object.keys(notify).filter(function (k) { return notify[k].data.confirmed_email; });
    if (!pids.length) return;
    var sheet = getSheet_();
    var last = sheet.getLastRow();
    if (last < 2) return;
    var v = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    var trips = {};      // trip -> { name, people: {personId: profileId}, comments: [] }
    var profileCells = {};
    var T = function (id) { return trips[id] || (trips[id] = { name: '', people: {}, comments: [] }); };
    for (var i = 0; i < v.length; i++) {
      var trip = String(v[i][0]), kind = String(v[i][1]), id = String(v[i][2]);
      var deleted = v[i][6] === true || String(v[i][6]).toUpperCase() === 'TRUE';
      if (trip === PROFILES) { if (kind === 'profile') profileCells[id] = String(v[i][3]); continue; }
      if (deleted || trip.indexOf('river:') === 0 || trip === 'library' || trip === 'defaults') continue;
      if (kind === 'meta' && id === 'trip') { var m = readData_(String(v[i][3])); T(trip).name = (m && m.name) || ''; }
      else if (kind === 'person') { var pr = readData_(String(v[i][3])); if (pr && pr.profileId) T(trip).people[id] = String(pr.profileId); }
      else if (kind === 'comment') { var c = readData_(String(v[i][3])); if (c && !c.deleted) { c.id = id; c.server_at = String(v[i][7]); T(trip).comments.push(c); } }
    }
    var now = new Date();
    var unsubBase = ScriptApp.getService().getUrl();
    pids.forEach(function (pid) {
      if (MailApp.getRemainingDailyQuota() < 1) return;
      var st = notify[pid].data;
      var prof = profileCells[pid] ? readData_(profileCells[pid]) : null;
      var set = prof && prof.notify;
      if (!set || (set.email !== 'hourly' && set.email !== 'daily')) return;
      if (cleanEmail_(prof.email) !== st.confirmed_email) return; // email changed since it was confirmed
      var since = st.last_sent || now.toISOString();
      if (set.email === 'daily' && now - Date.parse(since) < 23.5 * 3600000) return;
      var sections = [];
      Object.keys(trips).forEach(function (tid) {
        var t = trips[tid];
        var mine = Object.keys(t.people).filter(function (per) { return t.people[per] === pid; });
        if (!mine.length) return;
        var isMine = function (a) { return mine.indexOf(String(a)) > -1; };
        var myThreads = {};
        var byId = {};
        t.comments.forEach(function (c) { byId[c.id] = c; if (isMine(c.author)) myThreads[c.thread] = true; });
        var fresh = t.comments.filter(function (c) {
          if (c.server_at <= since || isMine(c.author)) return false;
          if (set.events === 'all') return true;
          return myThreads[c.thread] || (c.parentId && byId[c.parentId] && isMine(byId[c.parentId].author));
        });
        if (fresh.length) sections.push({ id: tid, name: t.name || 'Your trip', items: fresh });
      });
      if (sections.length) {
        var count = sections.reduce(function (k, s) { return k + s.items.length; }, 0);
        var html = '<h1 style="font-size:20px;margin:0 0 16px">' + count + ' new comment' + (count === 1 ? '' : 's') + '</h1>';
        var text = count + ' new comment' + (count === 1 ? '' : 's') + '\n\n';
        sections.forEach(function (s) {
          html += '<h2 style="font-size:16px;margin:20px 0 8px">' + esc_(s.name) + '</h2>';
          text += s.name + '\n';
          s.items.forEach(function (c) {
            var page = /^#\/trip\/[A-Za-z0-9_-]+(\/[a-z-]+)?$/.test(String(c.link)) ? String(c.link) : '#/trip/' + s.id;
            var url = APP_URL + page + '?thread=' + encodeURIComponent(String(c.thread || ''));
            var snippet = String(c.text || '').slice(0, 400);
            html += '<div style="border-left:3px solid #EA2088;padding:4px 0 4px 12px;margin:0 0 12px"><div style="font-size:13px;color:#5f5f6e"><strong style="color:#1c1b1f">' + esc_(c.authorName) + '</strong> on ' + esc_(c.label) + (c.parentId ? ' (reply)' : '') + '</div><div style="white-space:pre-wrap;margin:4px 0">' + esc_(snippet) + '</div><a href="' + esc_(url) + '" style="color:#d01a79;font-size:13px">Open and reply</a></div>';
            text += '- ' + c.authorName + ' on ' + c.label + ': ' + snippet + '\n  ' + url + '\n';
          });
          text += '\n';
        });
        var unsub = unsubBase + '?action=unsub&p=' + encodeURIComponent(pid) + '&t=' + encodeURIComponent(st.unsub_token);
        var footer = 'You get these because you turned on ' + (set.email === 'hourly' ? 'hourly' : 'daily') + ' comment emails in your Split Rock paddler profile. <a href="' + esc_(APP_URL + '#/profile') + '" style="color:#5f5f6e">Change settings</a> · <a href="' + esc_(unsub) + '" style="color:#5f5f6e">Unsubscribe</a>';
        MailApp.sendEmail({
          to: st.confirmed_email,
          subject: count + ' new comment' + (count === 1 ? '' : 's') + ' on ' + (sections.length === 1 ? sections[0].name : sections.length + ' trips'),
          body: text + 'Change settings: ' + APP_URL + '#/profile\nUnsubscribe: ' + unsub,
          htmlBody: wrapEmail_(html, footer),
          name: 'Split Rock Trip Planner',
        });
      }
      writeNotify_(pid, { last_sent: now.toISOString() });
    });
  } finally {
    lock.releaseLock();
  }
}

// =====================================================================
// Google accounts, trip leaders and join requests (v0.27)
//
// Sign-in
// - The app signs people in with "Sign in with Google" and sends the Google ID token here.
//   This script asks Google to check it (tokeninfo), confirms it was made for this planner's
//   client ID, and then hands the device a session code (only a fingerprint is stored).
// - accounts tab: one row per Google account, with the paddler profile it owns.
// - A signed-in owner can change their profile from any device, without the old edit key.
//
// Trips
// - members tab: who is on each trip: leader, member, pending (asked to join) or declined.
// - A trip with at least one leader is "managed": only its leaders and members can read or
//   change it. Trips made before v0.27 stay open until their planner signs in and opens them.
// - Whoever creates a trip is its first leader. Leaders can make other members leaders.
// - Asking to join emails every leader a one-click Approve / Decline link. Leaders can also
//   approve inside the app. Invite links made by a leader approve whoever uses them.
// =====================================================================

/** Paste the OAuth client ID from Google Cloud here, or set the script property GOOGLE_CLIENT_ID. */
var GOOGLE_CLIENT_ID = '346690665760-i4nij7u8dn8tjvegkcj1l9sbseu09rjs.apps.googleusercontent.com';
var ACCOUNTS = 'accounts';
var SESSIONS = 'sessions';
var MEMBERS = 'members';
var INVITES = 'trip_invites';
var APPROVALS = 'approvals';
var ACCOUNT_HEADERS = ['sub', 'email', 'name', 'given_name', 'family_name', 'picture', 'profile_id', 'created', 'last_seen'];
var SESSION_HEADERS = ['fingerprint', 'sub', 'created', 'expires'];
var MEMBER_HEADERS = ['trip_id', 'sub', 'email', 'name', 'role', 'profile_id', 'requested_at', 'decided_by', 'decided_at', 'note'];
var INVITE_HEADERS = ['trip_id', 'fingerprint', 'created_by', 'created_at', 'expires', 'uses', 'revoked'];
var APPROVAL_HEADERS = ['fingerprint', 'trip_id', 'sub', 'leader_sub', 'decision', 'expires', 'used'];
var SESSION_DAYS = 180;

function clientId_() {
  return PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID') || GOOGLE_CLIENT_ID;
}

// ---------- Small table helpers ----------
function tab_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setNumberFormat('@');
  }
  return sheet;
}
function rows_(name, headers) {
  var sheet = tab_(name, headers);
  var last = sheet.getLastRow();
  var out = [];
  if (last > 1) {
    var v = sheet.getRange(2, 1, last - 1, headers.length).getValues();
    for (var i = 0; i < v.length; i++) {
      var o = { _row: i + 2 };
      for (var j = 0; j < headers.length; j++) o[headers[j]] = String(v[i][j]);
      out.push(o);
    }
  }
  return out;
}
function put_(name, headers, obj) {
  var sheet = tab_(name, headers);
  var line = headers.map(function (h) { return obj[h] == null ? '' : String(obj[h]).replace(/^[=+\-@]+/, ''); });
  if (obj._row) sheet.getRange(obj._row, 1, 1, headers.length).setValues([line]);
  else { var r = sheet.getLastRow() + 1; sheet.getRange(r, 1, 1, headers.length).setNumberFormat('@').setValues([line]); obj._row = r; }
  return obj;
}
function hash_(s, salt) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, (salt || 'srtp') + ':' + s)).replace(/=+$/, '');
}
function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function firstName_(n) { return String(n || '').split(' ')[0]; }

// ---------- Google sign-in ----------
function verifyGoogle_(credential) {
  var cid = clientId_();
  if (!cid) throw new Error('Google sign-in is not set up yet (no client ID in Code.gs)');
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(credential || '')), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Google could not confirm this sign-in');
  var c = JSON.parse(res.getContentText());
  if (c.aud !== cid) throw new Error('This sign-in was made for a different app');
  if (c.iss !== 'accounts.google.com' && c.iss !== 'https://accounts.google.com') throw new Error('Unexpected sign-in issuer');
  if (Number(c.exp) * 1000 < Date.now()) throw new Error('This sign-in has expired. Try again.');
  if (String(c.email_verified) !== 'true') throw new Error('Your Google email address is not verified');
  return c;
}

function findAccount_(sub) {
  var all = rows_(ACCOUNTS, ACCOUNT_HEADERS);
  for (var i = 0; i < all.length; i++) if (all[i].sub === sub) return all[i];
  return null;
}
function accountOut_(a) {
  return { email: a.email, name: a.name, givenName: a.given_name, familyName: a.family_name, picture: a.picture, profileId: a.profile_id, via: String(a.sub).indexOf('email:') === 0 ? 'email' : 'google' };
}

function signIn_(b) {
  rateLimit_(2);
  var c = verifyGoogle_(b.credential);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var now = new Date().toISOString();
    // v0.205: someone who first made an account with their email and later uses Google with the
    // same address keeps that account (its trips, roles and profile).
    var a = findAccount_(c.sub) || findAccount_('email:' + String(c.email || '').toLowerCase()) || { sub: c.sub, created: now };
    a.email = String(c.email || '').toLowerCase();
    a.name = c.name || a.name || a.email;
    a.given_name = c.given_name || '';
    a.family_name = c.family_name || '';
    a.picture = c.picture || '';
    a.last_seen = now;
    // Link the paddler profile this device already owns (proved by its edit key).
    var pid = String(b.profileId || '');
    if (!a.profile_id && pid && ID_RE.test(pid)) {
      var offered = {}; offered[pid] = String(b.profileKey || '');
      if (checkKeys_(offered, true).ok[pid] && !profileTaken_(pid, c.sub)) a.profile_id = pid;
    }
    put_(ACCOUNTS, ACCOUNT_HEADERS, a);
    var token = newToken_();
    put_(SESSIONS, SESSION_HEADERS, { fingerprint: hash_(token, 'session'), sub: a.sub, created: now, expires: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString() });
    return { ok: true, session: token, account: accountOut_(a) };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Email sign-in (v0.205) ----------
// For people without a Google account (or who'd rather not use it): they type their email, get a
// 6-digit code by email, and type it in. The account works exactly like a Google one (trips, roles,
// invites, profile); its id is "email:" plus the address. If a Google account already uses that
// address, the code signs in to that account instead, so nobody ends up with two.
// Codes last 15 minutes, allow 5 tries, and at most 5 are sent to one address a day.
var EMAIL_CODES_PER_DAY = 5;

function emailStart_(b) {
  rateLimit_(2);
  var email = cleanEmail_(b.email);
  if (!EMAIL_RE.test(email)) throw new Error('Enter a valid email address');
  var cache = CacheService.getScriptCache();
  var key = 'EC' + hash_(email, 'emailsignin').slice(0, 40);
  var day = 'ED' + key + new Date().toISOString().slice(0, 10);
  var sent = Number(cache.get(day) || 0);
  if (sent >= EMAIL_CODES_PER_DAY) throw new Error('Too many codes for this address today. Try again tomorrow.');
  if (cache.get('EM' + key)) throw new Error('A code was just sent. Wait a minute before asking for another.');
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('The planner has reached its email limit for today. Try again tomorrow, or sign in with Google.');
  var code = String(Math.floor(100000 + Math.random() * 900000));
  MailApp.sendEmail({
    to: email,
    subject: 'Your Split Rock Trip Planner sign-in code: ' + code,
    body: 'Your sign-in code is ' + code + '.\n\nType it in the Trip Planner to sign in. It works for 15 minutes.\n\nIf you did not ask for this, ignore this email: nobody can sign in without the code.',
    htmlBody: wrapEmail_('<p style="margin:0 0 12px">Your sign-in code is</p><p style="font:600 28px/1.2 monospace;letter-spacing:4px;margin:0 0 16px">' + code + '</p><p style="margin:0;color:#5f5f6e">Type it in the Trip Planner to sign in. It works for 15 minutes. If you did not ask for this, ignore this email: nobody can sign in without the code.</p>', ''),
    name: 'Split Rock Trip Planner',
  });
  cache.put(key, JSON.stringify({ fp: hash_(email + ':' + code, 'emailcode'), tries: 0 }), 900);
  cache.put('EM' + key, '1', 60);
  cache.put(day, String(sent + 1), 86400);
  return { ok: true };
}

function emailVerify_(b) {
  rateLimit_(2);
  var email = cleanEmail_(b.email);
  var code = String(b.code || '').replace(/\D/g, '');
  if (!EMAIL_RE.test(email) || code.length !== 6) throw new Error('Enter the 6-digit code from the email');
  var cache = CacheService.getScriptCache();
  var key = 'EC' + hash_(email, 'emailsignin').slice(0, 40);
  var st = JSON.parse(cache.get(key) || 'null');
  if (!st) throw new Error('That code has expired. Ask for a new one.');
  if (st.fp !== hash_(email + ':' + code, 'emailcode')) {
    st.tries = (st.tries || 0) + 1;
    if (st.tries >= 5) { cache.remove(key); throw new Error('Too many wrong tries. Ask for a new code.'); }
    cache.put(key, JSON.stringify(st), 900);
    throw new Error('That code isn\'t right. Check the email and try again.');
  }
  cache.remove(key);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var now = new Date().toISOString();
    var all = rows_(ACCOUNTS, ACCOUNT_HEADERS);
    // A Google account with this address first (the same person), then an email account.
    var a = all.filter(function (x) { return x.email === email && x.sub.indexOf('email:') !== 0; })[0]
      || findAccount_('email:' + email)
      || { sub: 'email:' + email, created: now, email: email, picture: '' };
    if (!a.name) {
      var nm = String(b.name || '').replace(/[<>]/g, '').trim().slice(0, 80);
      a.name = nm || email.split('@')[0];
      a.given_name = a.given_name || a.name.split(' ')[0];
      a.family_name = a.family_name || a.name.split(' ').slice(1).join(' ');
    }
    a.last_seen = now;
    var pid = String(b.profileId || '');
    if (!a.profile_id && pid && ID_RE.test(pid)) {
      var offered = {}; offered[pid] = String(b.profileKey || '');
      if (checkKeys_(offered, true).ok[pid] && !profileTaken_(pid, a.sub)) a.profile_id = pid;
    }
    put_(ACCOUNTS, ACCOUNT_HEADERS, a);
    // (Comment-summary emails: emailCode_ already skips the code when the account's email matches.)
    var token = newToken_();
    put_(SESSIONS, SESSION_HEADERS, { fingerprint: hash_(token, 'session'), sub: a.sub, created: now, expires: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString() });
    return { ok: true, session: token, account: accountOut_(a) };
  } finally {
    lock.releaseLock();
  }
}

function profileTaken_(pid, sub) {
  return rows_(ACCOUNTS, ACCOUNT_HEADERS).some(function (x) { return x.profile_id === pid && x.sub !== sub; });
}

/** The signed-in account behind a session code, or null. Cached for a few minutes. */
function account_(token) {
  token = String(token || '');
  if (token.length < 40 || token.length > 100) return null;
  var fp = hash_(token, 'session');
  var cache = CacheService.getScriptCache();
  var hit = cache.get('S' + fp);
  if (hit === '-') return null;
  var sub = hit;
  if (!sub) {
    var s = rows_(SESSIONS, SESSION_HEADERS).filter(function (x) { return x.fingerprint === fp; })[0];
    sub = s && s.expires > new Date().toISOString() ? s.sub : '';
    cache.put('S' + fp, sub || '-', 600);
    if (!sub) return null;
  }
  var acct = findAccount_(sub);
  // v0.124: note when each person last used the app (at most once every 30 minutes), for Crew activity.
  if (acct && !cache.get('L' + sub)) {
    cache.put('L' + sub, '1', 1800);
    try { acct.last_seen = new Date().toISOString(); put_(ACCOUNTS, ACCOUNT_HEADERS, acct); } catch (e) { /* busy: next time */ }
  }
  return acct;
}
function needAccount_(b) {
  var a = account_(b.session);
  if (!a) throw new Error('ACCESS:signin');
  return a;
}

function signOut_(b) {
  var fp = hash_(String(b.session || ''), 'session');
  rows_(SESSIONS, SESSION_HEADERS).forEach(function (s) { if (s.fingerprint === fp) { s.expires = new Date(0).toISOString(); put_(SESSIONS, SESSION_HEADERS, s); } });
  CacheService.getScriptCache().put('S' + fp, '-', 600);
  return { ok: true };
}

/** After making a profile while signed in: tie it to the account. */
function linkProfile_(b) {
  var a = needAccount_(b);
  var pid = String(b.profileId || '');
  if (!ID_RE.test(pid)) throw new Error('Unknown profile');
  if (a.profile_id && a.profile_id !== pid) return { ok: true, account: accountOut_(a) };
  var offered = {}; offered[pid] = String(b.profileKey || '');
  if (!checkKeys_(offered, true).ok[pid] || profileTaken_(pid, a.sub)) throw new Error('This profile belongs to someone else');
  a.profile_id = pid;
  put_(ACCOUNTS, ACCOUNT_HEADERS, a);
  return { ok: true, account: accountOut_(a) };
}

function whoami_(b) {
  var a = needAccount_(b);
  return { ok: true, account: accountOut_(a), trips: myTrips_(a) };
}

// ---------- Members ----------
function members_(trip) {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('M' + trip);
  if (hit) return JSON.parse(hit);
  var list = rows_(MEMBERS, MEMBER_HEADERS).filter(function (m) { return m.trip_id === trip; });
  try { cache.put('M' + trip, JSON.stringify(list), 600); } catch (e) {}
  return list;
}
function forgetMembers_(trip) { CacheService.getScriptCache().remove('M' + trip); }
function managed_(list) { return list.some(function (m) { return m.role === 'leader'; }); }
function memberOf_(list, sub) { return list.filter(function (m) { return m.sub === sub; })[0] || null; }
function midOf_(sub) { return hash_(sub, 'member').slice(0, 16); }

/**
 * Throws unless the caller may read (and, with `write`, change) this trip. Open (pre-v0.27) trips
 * allow anyone. Observers (v0.79) can read but never change anything.
 */
/** The app owner (v0.104): the only account that may change the app's default lists (store "defaults"). */
var APP_OWNER = 'timothyjrobinson@gmail.com';
function tripGate_(trip, b, write) {
  if (trip === PROFILES) return null;
  if (trip === 'defaults') {
    if (!write) return null;
    var o = account_(b && b.session);
    if (!o || String(o.email || '').trim().toLowerCase() !== APP_OWNER) throw new Error('Only the app owner can change the default lists');
    return o;
  }
  var list = members_(trip);
  if (!managed_(list)) return null;
  var a = account_(b && b.session);
  if (!a) throw new Error('ACCESS:signin');
  var m = memberOf_(list, a.sub);
  if (m && m.role === 'observer') { if (write) throw new Error('View only: observers cannot change the trip'); return a; }
  if (!m || (m.role !== 'leader' && m.role !== 'editor' && m.role !== 'member')) throw new Error('ACCESS:' + (m ? m.role : 'none'));
  return a;
}
function needLeader_(trip, a) {
  checkTrip_(trip);
  var m = memberOf_(members_(trip), a.sub);
  if (!m || m.role !== 'leader') throw new Error('Only trip leaders can do that');
  return m;
}

function addMember_(trip, a, role, decidedBy, note) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var all = rows_(MEMBERS, MEMBER_HEADERS);
    var m = all.filter(function (x) { return x.trip_id === trip && x.sub === a.sub; })[0] || { trip_id: trip, sub: a.sub, requested_at: new Date().toISOString() };
    m.email = a.email; m.name = a.name; m.profile_id = a.profile_id || m.profile_id || '';
    m.role = role;
    if (role === 'pending') { m.requested_at = new Date().toISOString(); m.decided_by = ''; m.decided_at = ''; m.note = String(note || '').slice(0, 500); }
    else { m.decided_by = decidedBy || ''; m.decided_at = new Date().toISOString(); }
    put_(MEMBERS, MEMBER_HEADERS, m);
    forgetMembers_(trip);
    return m;
  } finally {
    lock.releaseLock();
  }
}

/** The trip's name and planner, read from its meta item. */
var ITEMS_ = null; // one read of the items tab per request
function tripMeta_(trip) {
  if (!ITEMS_) { var sh = getSheet_(); var lr = sh.getLastRow(); ITEMS_ = lr < 2 ? [] : sh.getRange(2, 1, lr - 1, 4).getValues(); }
  var v = ITEMS_;
  var meta = null, people = {};
  for (var i = 0; i < v.length; i++) {
    if (String(v[i][0]) !== trip) continue;
    if (String(v[i][1]) === 'meta' && String(v[i][2]) === 'trip') meta = readData_(String(v[i][3]));
    if (String(v[i][1]) === 'person') { var p = readData_(String(v[i][3])); if (p) people[String(v[i][2])] = p; }
  }
  meta = meta || {};
  var planner = meta.plannerId ? people[meta.plannerId] : null;
  // The trip's front-page photo, so "My trips" shows it on a device that hasn't opened the trip yet (v0.48).
  // A web address only: a photo kept inside the trip data (taken offline) is too big to send with the list.
  var cover = String(meta.cover || '');
  if (!/^https?:\/\//.test(cover)) cover = '';
  return { name: meta.name || '', startDate: meta.startDate || '', plannerProfile: planner ? planner.profileId || '' : '', hasPlanner: !!planner, exists: !!meta.name,
    cover: cover, riverId: meta.riverId || '', customRiver: meta.customRiver || '' };
}

/**
 * How the signed-in caller stands with a trip. Also: makes the creator of a brand-new trip its
 * leader, lets an older open trip's planner take it over, and approves invite-link arrivals.
 */
function access_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = needAccount_(b);
  var list = members_(trip);
  var me = memberOf_(list, a.sub);
  if (!managed_(list)) {
    var tm = tripMeta_(trip);
    var claim = b.create === true && !tm.exists
      || tm.exists && (!tm.hasPlanner || !tm.plannerProfile || tm.plannerProfile === a.profile_id);
    if (claim) { me = addMember_(trip, a, 'leader', 'started the trip'); list = members_(trip); }
    else return accessOut_(trip, list, me, 'open');
  }
  // Approved ahead of time by an emailed invitation (v0.74).
  if (!me || me.role === 'pending' || me.role === 'declined') {
    var em = String(a.email || '').trim().toLowerCase();
    var pre = em && rows_(MEMBERS, MEMBER_HEADERS).filter(function (x) { return x.trip_id === trip && x.sub === 'invite:' + em && x.role === 'invited'; })[0];
    if (pre) {
      me = addMember_(trip, a, 'member', 'invited by ' + (pre.decided_by || 'a leader'));
      pre.role = 'invite-used'; put_(MEMBERS, MEMBER_HEADERS, pre);
      list = members_(trip);
    }
  }
  if ((!me || me.role === 'pending' || me.role === 'declined' || me.role === 'removed' || me.role === 'left') && b.invite) {
    var inv = findInvite_(trip, String(b.invite));
    if (inv) {
      me = addMember_(trip, a, 'member', 'invite link');
      inv.uses = String(Number(inv.uses || 0) + 1);
      put_(INVITES, INVITE_HEADERS, inv);
      list = members_(trip);
    }
  }
  return accessOut_(trip, list, me, me ? me.role : 'none');
}
function accessOut_(trip, list, me, role) {
  var tm = tripMeta_(trip);
  var leaders = list.filter(function (m) { return m.role === 'leader'; }).map(function (m) { return firstName_(m.name); });
  return { ok: true, access: role, tripName: tm.name, startDate: tm.startDate, leaders: leaders, requestedAt: me && me.role === 'pending' ? me.requested_at : '' };
}

function findInvite_(trip, token) {
  var fp = hash_(token, 'invite');
  var now = new Date().toISOString();
  return rows_(INVITES, INVITE_HEADERS).filter(function (x) { return x.trip_id === trip && x.fingerprint === fp && x.revoked !== 'TRUE' && x.expires > now; })[0] || null;
}

// ---------- Asking to join ----------
function requestJoin_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = needAccount_(b);
  var list = members_(trip);
  if (!managed_(list)) throw new Error('This trip has no leaders yet');
  var me = memberOf_(list, a.sub);
  if (me && (me.role === 'leader' || me.role === 'editor' || me.role === 'member')) return accessOut_(trip, list, me, me.role);
  // At most one request email every 6 hours per person per trip.
  if (me && me.role === 'pending' && Date.now() - Date.parse(me.requested_at) < 6 * 3600000) return accessOut_(trip, list, me, 'pending');
  rateLimit_(5);
  me = addMember_(trip, a, 'pending', '', b.note);
  var tm = tripMeta_(trip);
  var leaders = members_(trip).filter(function (m) { return m.role === 'leader'; });
  var service = ScriptApp.getService().getUrl();
  leaders.forEach(function (l) {
    if (!EMAIL_RE.test(l.email) || MailApp.getRemainingDailyQuota() < 5) return;
    var links = {};
    ['approve', 'decline'].forEach(function (d) {
      var t = newToken_();
      put_(APPROVALS, APPROVAL_HEADERS, { fingerprint: hash_(t, 'approve'), trip_id: trip, sub: a.sub, leader_sub: l.sub, decision: d, expires: new Date(Date.now() + 14 * 86400000).toISOString(), used: '' });
      links[d] = service + '?action=decide&t=' + t;
    });
    var who = esc_(a.name) + ' (' + esc_(a.email) + ')';
    var html = '<p style="font-size:18px;margin:0 0 8px"><strong>' + who + '</strong> wants to join <strong>' + esc_(tm.name || 'your trip') + '</strong>.</p>'
      + (me.note ? '<p style="margin:0 0 16px;padding:12px;background:#f4f4f8;border-radius:8px">' + esc_(me.note) + '</p>' : '')
      + '<p style="margin:16px 0"><a href="' + links.approve + '" style="display:inline-block;background:#EA2088;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Approve</a>'
      + '&nbsp;&nbsp;<a href="' + links.decline + '" style="display:inline-block;color:#5f5f6e;padding:12px 16px">Decline</a></p>'
      + '<p style="margin:0;color:#5f5f6e;font-size:13px">Any trip leader can answer. You can also answer from the trip\'s Crew page: <a href="' + APP_URL + '#/trip/' + encodeURIComponent(trip) + '/roster">open the Crew page</a>.</p>';
    MailApp.sendEmail({ to: l.email, subject: a.name + ' wants to join ' + (tm.name || 'your trip'), htmlBody: wrapEmail_(html, 'You get this because you are a leader of this trip on the Split Rock Trip Planner.'), name: 'Split Rock Trip Planner' });
  });
  return accessOut_(trip, members_(trip), me, 'pending');
}

/** Email button: Approve / Decline without opening the app. */
function decideByLink_(token) {
  var fp = hash_(String(token || ''), 'approve');
  var ap = rows_(APPROVALS, APPROVAL_HEADERS).filter(function (x) { return x.fingerprint === fp; })[0];
  var page = function (title, text, trip) {
    var body = '<h2 style="margin:0 0 8px">' + esc_(title) + '</h2><p>' + esc_(text) + '</p>'
      + (trip ? '<p><a href="' + APP_URL + '#/trip/' + encodeURIComponent(trip) + '/roster" style="display:inline-block;background:#EA2088;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Open the Crew page</a></p>' : '');
    return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1">' + wrapEmail_(body)).setTitle(title);
  };
  if (!ap || ap.expires < new Date().toISOString()) return page('This link has expired', 'Open the trip\'s Crew page to answer the request.', ap && ap.trip_id);
  var list = members_(ap.trip_id);
  var leader = memberOf_(list, ap.leader_sub);
  var who = memberOf_(list, ap.sub);
  if (!leader || leader.role !== 'leader') return page('You are no longer a leader of this trip', 'Another leader can answer the request.', '');
  if (!who) return page('Request not found', 'The person may have withdrawn their request.', ap.trip_id);
  if (who.role === 'member' || who.role === 'editor' || who.role === 'leader') return page(firstName_(who.name) + ' is already on the trip', 'Another leader approved the request.', ap.trip_id);
  if (ap.used) return page('Already answered', 'This request was already answered.', ap.trip_id);
  decide_(ap.trip_id, leader, who, ap.decision === 'approve');
  // Every leader's links for this request stop working once it is answered.
  rows_(APPROVALS, APPROVAL_HEADERS).forEach(function (x) { if (x.trip_id === ap.trip_id && x.sub === ap.sub && !x.used) { x.used = new Date().toISOString(); put_(APPROVALS, APPROVAL_HEADERS, x); } });
  return ap.decision === 'approve'
    ? page(firstName_(who.name) + ' is on the trip', 'They have been emailed a link to the trip.', ap.trip_id)
    : page('Request declined', firstName_(who.name) + ' was not added to the trip.', ap.trip_id);
}

function decide_(trip, leader, who, approve) {
  var acct = findAccount_(who.sub) || who;
  addMember_(trip, { sub: who.sub, email: who.email, name: who.name, profile_id: acct.profile_id || who.profile_id }, approve ? 'member' : 'declined', leader.name);
  if (approve && EMAIL_RE.test(who.email) && MailApp.getRemainingDailyQuota() > 2) {
    var tm = tripMeta_(trip);
    var html = '<p style="font-size:18px;margin:0 0 8px">You\'re on <strong>' + esc_(tm.name || 'the trip') + '</strong>.</p><p>' + esc_(firstName_(leader.name)) + ' approved your request.</p>'
      + '<p><a href="' + APP_URL + '#/trip/' + encodeURIComponent(trip) + '/home" style="display:inline-block;background:#EA2088;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Open the trip</a></p>';
    MailApp.sendEmail({ to: who.email, subject: 'You\'re on ' + (tm.name || 'the trip'), htmlBody: wrapEmail_(html), name: 'Split Rock Trip Planner' });
  }
}

// ---------- Leaders' tools ----------
function crew_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = tripGate_(trip, b) || account_(b.session);
  var list = members_(trip);
  var leader = a && memberOf_(list, a.sub) && memberOf_(list, a.sub).role === 'leader';
  return {
    ok: true,
    managed: managed_(list),
    me: a ? midOf_(a.sub) : '',
    // (Emailed invitations not yet used are on the roster already, as invited paddlers.)
    members: list.filter(function (m) { return String(m.role).indexOf('invite') !== 0 && (leader || m.role === 'leader' || m.role === 'editor' || m.role === 'member'); }).map(function (m) {
      var acc = findAccount_(m.sub);
      return { mid: midOf_(m.sub), name: m.name, email: leader ? m.email : '', role: m.role, profileId: (acc || m).profile_id || m.profile_id, requestedAt: m.requested_at, note: leader ? m.note : '', decidedBy: m.decided_by, lastSeen: leader && acc ? acc.last_seen : '' };
    }),
  };
}

function bySub_(list, mid) { return list.filter(function (m) { return midOf_(m.sub) === mid; })[0] || null; }

function decideInApp_(b) {
  var trip = String(b.trip || '');
  var a = needAccount_(b);
  var leader = needLeader_(trip, a);
  var who = bySub_(members_(trip), String(b.mid || ''));
  if (!who) throw new Error('Request not found');
  decide_(trip, leader, who, !!b.approve);
  rows_(APPROVALS, APPROVAL_HEADERS).forEach(function (x) { if (x.trip_id === trip && x.sub === who.sub && !x.used) { x.used = new Date().toISOString(); put_(APPROVALS, APPROVAL_HEADERS, x); } });
  return crew_(b);
}

function setRole_(b) {
  var trip = String(b.trip || '');
  var a = needAccount_(b);
  var leader = needLeader_(trip, a);
  var list = members_(trip);
  var who = bySub_(list, String(b.mid || ''));
  var role = String(b.role || '');
  // 'editor' (v0.49): full editing rights in the planner, without being a trip leader.
  if (!who || ['leader', 'editor', 'member', 'observer', 'removed'].indexOf(role) < 0) throw new Error('Not allowed');
  var leaders = list.filter(function (m) { return m.role === 'leader'; });
  if (who.role === 'leader' && role !== 'leader' && leaders.length < 2) throw new Error('A trip needs at least one leader. Make someone else a leader first.');
  addMember_(trip, { sub: who.sub, email: who.email, name: who.name, profile_id: who.profile_id }, role, leader.name);
  return crew_(b);
}

function makeInvite_(b) {
  var trip = String(b.trip || '');
  var a = needAccount_(b);
  needLeader_(trip, a);
  rateLimit_(2);
  var days = Math.max(1, Math.min(90, Number(b.days) || 14));
  var t = newToken_();
  var expires = new Date(Date.now() + days * 86400000).toISOString();
  put_(INVITES, INVITE_HEADERS, { trip_id: trip, fingerprint: hash_(t, 'invite'), created_by: a.name, created_at: new Date().toISOString(), expires: expires, uses: '0', revoked: '' });
  return { ok: true, token: t, expires: expires, invites: invitesOut_(trip) };
}
/**
 * Email an invitation from the app (v0.54). Anyone on the trip can invite; a leader's invitation
 * carries a link that lets the person straight in, anyone else's asks a leader to approve.
 * Limited to 25 invitations per trip per day so the app can't be used to send spam.
 */
function sendInvite_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = needAccount_(b);
  var list = members_(trip);
  var me = memberOf_(list, a.sub);
  if (managed_(list) && (!me || ['leader', 'editor', 'member'].indexOf(me.role) < 0)) throw new Error('Only people on this trip can invite others');
  var to = String(b.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(to) || to.length > 200) throw new Error('That email address doesn\'t look right');
  if (MailApp.getRemainingDailyQuota() < 3) throw new Error('The app has reached its email limit for today. Try again tomorrow.');
  var cache = CacheService.getScriptCache();
  var k = 'inv' + hash_(trip, 'invday').slice(0, 16) + new Date().toISOString().slice(0, 10);
  var sent = Number(cache.get(k) || 0);
  if (sent >= 25) throw new Error('This trip has sent 25 invitations today. Try again tomorrow.');
  rateLimit_(2);
  var tm = tripMeta_(trip);
  var link = APP_URL + '#/trip/' + encodeURIComponent(trip) + '/home';
  // Invited by a leader or editor (v0.74): the email address is approved ahead of time, so whoever signs in
  // with it is on the trip straight away, link or no link.
  var direct = me && (me.role === 'leader' || me.role === 'editor');
  if (direct) {
    var key = 'invite:' + to;
    var pre = rows_(MEMBERS, MEMBER_HEADERS).filter(function (x) { return x.trip_id === trip && x.sub === key; })[0];
    if (!pre || pre.role !== 'invited') put_(MEMBERS, MEMBER_HEADERS, Object.assign(pre || { trip_id: trip, sub: key, requested_at: new Date().toISOString() },
      { email: to, name: '', role: 'invited', decided_by: a.name || '', decided_at: new Date().toISOString() }));
    var t = newToken_();
    put_(INVITES, INVITE_HEADERS, { trip_id: trip, fingerprint: hash_(t, 'invite'), created_by: a.name, created_at: new Date().toISOString(), expires: new Date(Date.now() + 30 * 86400000).toISOString(), uses: '0', revoked: '' });
    link += '?invite=' + t;
  }
  var from = esc_(a.name || 'A fellow paddler');
  var name = esc_(tm.name || 'a trip');
  var dates = b.dates ? ' (' + esc_(String(b.dates).slice(0, 80)) + ')' : '';
  var html = '<p style="font-size:18px;margin:0 0 8px"><strong>' + from + '</strong> invited you to join <strong>' + name + '</strong>' + dates + '.</p>'
    + '<p style="margin:0 0 16px">The crew plans the trip together on the Split Rock Outdoors Trip planner: travel, boats, tents, meals and gear.</p>'
    + '<p style="margin:16px 0"><a href="' + link + '" style="display:inline-block;background:#EA2088;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600">Join the trip</a></p>'
    + '<p style="margin:0;color:#5f5f6e;font-size:13px">' + (direct ? 'Sign in with Google and you\'re on the trip. The link works for 30 days.' : 'Sign in with Google and ask to join. A trip leader approves it.') + ' If you have a paddler profile already, your details are added for you; if not, you\'ll be asked to make one.</p>';
  var mail = { to: to, subject: (a.name || 'A fellow paddler') + ' invited you to ' + (tm.name || 'a trip'), htmlBody: wrapEmail_(html, 'You get this because ' + (a.name || 'someone') + ' invited you to a trip on the Split Rock Trip Planner.'), name: 'Split Rock Trip Planner' };
  if (EMAIL_RE.test(a.email || '')) mail.replyTo = a.email;
  MailApp.sendEmail(mail);
  cache.put(k, String(sent + 1), 26 * 3600);
  return { ok: true, direct: !!direct };
}
function invitesOut_(trip) {
  var now = new Date().toISOString();
  return rows_(INVITES, INVITE_HEADERS).filter(function (x) { return x.trip_id === trip && x.revoked !== 'TRUE' && x.expires > now; })
    .map(function (x) { return { id: x.fingerprint.slice(0, 12), createdBy: x.created_by, createdAt: x.created_at, expires: x.expires, uses: Number(x.uses || 0) }; });
}
function listInvites_(b) {
  var trip = String(b.trip || '');
  needLeader_(trip, needAccount_(b));
  return { ok: true, invites: invitesOut_(trip) };
}
function revokeInvite_(b) {
  var trip = String(b.trip || '');
  needLeader_(trip, needAccount_(b));
  rows_(INVITES, INVITE_HEADERS).forEach(function (x) { if (x.trip_id === trip && x.fingerprint.slice(0, 12) === String(b.id || '')) { x.revoked = 'TRUE'; put_(INVITES, INVITE_HEADERS, x); } });
  return { ok: true, invites: invitesOut_(trip) };
}

/** Trips this account is on, for "My trips" on any device. */
function myTrips_(a) {
  return rows_(MEMBERS, MEMBER_HEADERS).filter(function (m) { return m.sub === a.sub && m.role !== 'removed' && m.role !== 'declined' && m.role !== 'left'; })
    .map(function (m) { var tm = tripMeta_(m.trip_id); return { id: m.trip_id, name: tm.name, dates: tm.startDate, role: m.role, cover: tm.cover, riverId: tm.riverId, customRiver: tm.customRiver }; });
}


/* =====================================================================================================
 * Ideas & bugs board (v0.73), ported from the Catch that eddy board.
 *
 * Anyone signed in can send a bug or an idea (with a picture), vote "me too", comment and check fixes.
 * Only the owner of this script (the account that deployed it) can change a card's status, edit or delete
 * it. Cards live in the "Feedback" tab; comments are JSON in their column. Pictures go in a Drive folder
 * "SRO Trip planner · feedback pictures" and stay private: the app fetches them through fbImage.
 * ===================================================================================================== */
var FB_SHEET = 'Feedback';
var FB_HEADERS = ['ID', 'Type', 'Status', 'Title', 'Text', 'Severity', 'Votes', 'From', 'Created', 'Updated',
  'Version', 'Page', 'Where', 'Device', 'Picture', 'Fixed in', 'Duplicate of', 'Comments', 'From email'];
var FB_STATUS = ['new', 'planned', 'maybe', 'info', 'check', 'done', 'rejected', 'dup'];
var FB_SEV = ['', 'breaking', 'annoying', 'small'];
var FB_FOLDER_NAME = 'SRO Trip planner · feedback pictures';

function fbOwner_(a) {
  var me = '';
  try { me = Session.getEffectiveUser().getEmail(); } catch (e) { /* no email scope */ }
  return !!(a && me && String(a.email || '').toLowerCase() === me.toLowerCase());
}
function fbNeedOwner_(b) { var a = needAccount_(b); if (!fbOwner_(a)) throw new Error('Only the app owner can do that'); return a; }

function fbList_(b) {
  var a = needAccount_(b);
  return { ok: true, items: fbRead_().map(function (it) { var o = fbPublic_(it); return o; }), owner: fbOwner_(a), digest: fbDigestOn_(), me: a.name || '' };
}

function fbAdd_(b) {
  var a = needAccount_(b);
  rateLimit_(2);
  var item = b.item || {};
  var type = item.type === 'idea' ? 'idea' : 'bug';
  var text = fbClean_(item.text, 5000, true), title = fbClean_(item.title, 120);
  if (!text && !title) throw new Error('Nothing to send: write something first.');
  var pic = item.img ? fbSavePic_(item.img, type) : '';
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var sh = fbSheet_(), all = fbRead_(), pre = type === 'bug' ? 'B-' : 'I-';
    var n = all.reduce(function (m, it) { return it.id.indexOf(pre) === 0 ? Math.max(m, parseInt(it.id.slice(2), 10) || 0) : m; }, 0) + 1;
    var now = String(Date.now());
    var row = [pre + n, type, 'new', title, text, FB_SEV.indexOf(item.sev) > 0 ? item.sev : '', '', fbName_(a.name), now, now,
      fbClean_(item.ver, 30), fbClean_(item.page, 120), fbClean_(item.where, 200), fbClean_(item.device, 160), pic, '', '', '[]', String(a.email || '')];
    sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    return { ok: true, item: fbPublic_(fbRow_(row)) };
  } finally { lock.releaseLock(); }
}

function fbVote_(b) {
  var a = needAccount_(b), name = fbName_(a.name);
  return { ok: true, item: fbPublic_(fbEdit_(String(b.id), function (it) {
    var v = it.votes.filter(function (x) { return x.toLowerCase() !== name.toLowerCase(); });
    if (v.length === it.votes.length) v.push(name);
    it.votes = v;
  })) };
}

function fbComment_(b) {
  var a = needAccount_(b);
  rateLimit_(1);
  var kind = b.kind === 'works' || b.kind === 'broken' ? b.kind : 'comment';
  var text = fbClean_(b.text, 1000, true);
  if (!text && kind === 'comment') throw new Error('Write a comment first.');
  var owner = fbOwner_(a);
  return { ok: true, item: fbPublic_(fbEdit_(String(b.id), function (it) { it.comments.push({ by: fbName_(a.name), at: Date.now(), text: text, kind: kind, owner: owner }); })) };
}

function fbImage_(b) {
  needAccount_(b);
  var id = String(b.file || '');
  // Only pictures that belong to a card can be fetched.
  if (!id || !fbRead_().some(function (it) { return it.pic === id; })) throw new Error('No such picture');
  var blob = DriveApp.getFileById(id).getBlob();
  return { ok: true, data: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

function fbUpdate_(b) { fbNeedOwner_(b); return { ok: true, item: fbPublic_(fbEdit_(String(b.id), function (it) { fbPatch_(it, b.patch); })) }; }

function fbBulk_(b) {
  fbNeedOwner_(b);
  var want = {}; (b.ids || []).forEach(function (x) { want[String(x).trim().toUpperCase()] = 1; });
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var sh = fbSheet_(), rows = fbRows_(sh), out = [];
    rows.forEach(function (r, i) {
      if (!want[String(r[0]).toUpperCase()]) return;
      var it = fbRow_(r); fbPatch_(it, b.patch); it.updated = Date.now();
      sh.getRange(i + 2, 1, 1, FB_HEADERS.length).setValues([fbToRow_(it)]); out.push(fbPublic_(it));
    });
    return { ok: true, items: out };
  } finally { lock.releaseLock(); }
}

function fbDelete_(b) {
  fbNeedOwner_(b);
  var want = {}; (b.ids || [b.id]).forEach(function (x) { want[String(x).trim()] = 1; });
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sh = fbSheet_(), rows = fbRows_(sh), out = [];
    for (var i = rows.length - 1; i >= 0; i--) if (want[String(rows[i][0])]) {
      if (rows[i][14]) { try { DriveApp.getFileById(rows[i][14]).setTrashed(true); } catch (e) { /* already gone */ } }
      sh.deleteRow(i + 2); out.push(String(rows[i][0]));
    }
    return { ok: true, ids: out };
  } finally { lock.releaseLock(); }
}

function fbSetDigest_(b) {
  fbNeedOwner_(b);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'fbDigest') ScriptApp.deleteTrigger(t); });
  if (b.on) ScriptApp.newTrigger('fbDigest').timeBased().everyDays(1).atHour(7).create();
  return { ok: true, digest: fbDigestOn_() };
}

/** Run by the daily trigger: emails the owner what came in on the board in the last day, if anything. */
function fbDigest() {
  var since = Date.now() - 24 * 3600 * 1000, items = fbRead_();
  var fresh = items.filter(function (it) { return it.created > since; });
  var talk = items.filter(function (it) { return it.created <= since && it.comments.some(function (c) { return c.at > since && !c.owner; }); });
  if (!fresh.length && !talk.length) return;
  var h = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var nb = fresh.filter(function (it) { return it.type === 'bug'; }).length, ni = fresh.length - nb;
  var pl = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
  var parts = []; if (ni) parts.push(pl(ni, 'new idea')); if (nb) parts.push(pl(nb, 'new bug')); if (talk.length) parts.push(pl(talk.length, 'comment thread'));
  var url = APP_URL + '#/feedback';
  var card = function (it, cms) {
    var bug = it.type === 'bug';
    var c = '<div style="border:1px solid #e4e6ee;border-radius:12px;padding:14px 16px;margin:0 0 12px;background:#fff">' +
      '<div style="margin-bottom:6px"><span style="display:inline-block;background:' + (bug ? '#fdecea' : '#fdf0f6') + ';color:' + (bug ? '#c62828' : '#c91a73') + ';border-radius:999px;padding:2px 9px;font-size:11px;font-weight:bold;margin-right:6px">' + (bug ? 'Bug' : 'Idea') + '</span>' +
      '<span style="font-family:Consolas,Menlo,monospace;font-size:12px;color:#8a8fa3">' + h(it.id) + '</span></div>' +
      '<div style="font-weight:bold;font-size:15px;color:#0F1253;margin-bottom:4px">' + h(fbHead_(it)) + '</div>' +
      (it.text && it.text !== it.title ? '<div style="white-space:pre-wrap;margin:0 0 6px">' + h(it.text.slice(0, 600)) + '</div>' : '') +
      '<div style="color:#5d6275;font-size:12px">' + h([it.from && 'From ' + it.from, it.page, it.ver].filter(Boolean).join(' · ')) + '</div>';
    (cms || []).forEach(function (m) { c += '<div style="margin-top:8px;border-top:1px solid #e4e6ee;padding-top:6px"><b>' + h(m.by) + '</b><div style="white-space:pre-wrap">' + h(m.text) + '</div></div>'; });
    return c + '</div>';
  };
  var html = '<div style="background:#f4f5f9;padding:18px 0"><div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#1d1f2b;max-width:600px;margin:0 auto">' +
    '<div style="background:#0F1253;color:#fff;border-radius:12px 12px 0 0;padding:14px 18px"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#f7a8cf">Split Rock Outdoors</div>' +
    '<div style="font-size:19px;font-weight:bold">Trip planner · ideas &amp; bugs</div></div><div style="background:#fff;border:1px solid #e4e6ee;border-top:0;border-radius:0 0 12px 12px;padding:16px 18px">' +
    '<p style="margin:0 0 14px;font-size:15px">New on the board: <b>' + h(parts.join(', ')) + '</b>.</p>';
  fresh.forEach(function (it) { html += card(it); });
  talk.forEach(function (it) { html += card(it, it.comments.filter(function (c) { return c.at > since && !c.owner; })); });
  html += '<p style="margin:18px 0 6px"><a href="' + h(url) + '" style="background:#EA2088;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:bold;display:inline-block">Open the board</a></p>' +
    '<p style="color:#8a8fa3;font-size:12px">You get this once a day, only when there\u2019s something new. To stop it, untick \u201cEmail me new cards once a day\u201d on the board.</p></div></div></div>';
  var text = 'Trip planner ideas & bugs: ' + parts.join(', ') + '\n\n' + fresh.concat(talk).map(function (it) { return it.id + '  ' + fbHead_(it); }).join('\n') + '\n\nOpen the board: ' + url;
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'Trip planner: ' + parts.join(', '), body: text, htmlBody: html, name: 'SRO Trip planner' });
}

function fbSheet_() { return tab_(FB_SHEET, FB_HEADERS); }
function fbRows_(sh) { var n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, FB_HEADERS.length).getValues() : []; }
function fbRead_() { return fbRows_(fbSheet_()).filter(function (r) { return r[0]; }).map(fbRow_); }
function fbRow_(r) {
  var comments = []; try { comments = JSON.parse(r[17] || '[]'); } catch (e) { comments = []; }
  var t = function (v) { return v instanceof Date ? v.getTime() : (Number(v) || 0); };
  return { id: String(r[0]), type: String(r[1]) === 'idea' ? 'idea' : 'bug', status: FB_STATUS.indexOf(String(r[2])) >= 0 ? String(r[2]) : 'new',
    title: String(r[3] || ''), text: String(r[4] || ''), sev: String(r[5] || ''), votes: String(r[6] || '').split('|').filter(String),
    from: String(r[7] || ''), created: t(r[8]), updated: t(r[9]), ver: String(r[10] || ''), page: String(r[11] || ''), where: String(r[12] || ''),
    device: String(r[13] || ''), pic: String(r[14] || ''), fixedIn: String(r[15] || ''), dupOf: String(r[16] || ''), comments: comments, email: String(r[18] || '') };
}
/** What the app sees: everything but the sender's email address. */
function fbPublic_(it) { var o = {}; for (var k in it) if (k !== 'email') o[k] = it[k]; return o; }
function fbToRow_(it) {
  return [it.id, it.type, it.status, it.title, it.text, it.sev, it.votes.join('|'), it.from, String(it.created), String(it.updated || Date.now()),
    it.ver, it.page, it.where, it.device, it.pic, it.fixedIn, it.dupOf, JSON.stringify(it.comments), it.email || ''];
}
function fbEdit_(id, fn) {
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var sh = fbSheet_(), rows = fbRows_(sh);
    for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === id) {
      var it = fbRow_(rows[i]); fn(it); it.updated = Date.now();
      sh.getRange(i + 2, 1, 1, FB_HEADERS.length).setValues([fbToRow_(it)]);
      return it;
    }
    throw new Error('That card is gone (it may have been deleted).');
  } finally { lock.releaseLock(); }
}
function fbPatch_(it, p) {
  p = p || {};
  if (p.status != null && FB_STATUS.indexOf(p.status) >= 0) it.status = p.status;
  if (p.type === 'bug' || p.type === 'idea') it.type = p.type;
  if (p.sev != null && FB_SEV.indexOf(p.sev) >= 0) it.sev = p.sev;
  if (p.title != null) it.title = fbClean_(p.title, 120);
  if (p.text != null) it.text = fbClean_(p.text, 5000, true);
  if (p.fixedIn != null) it.fixedIn = fbClean_(p.fixedIn, 30);
  if (p.dupOf != null) it.dupOf = fbClean_(p.dupOf, 12).toUpperCase();
}
function fbClean_(v, max, multi) {
  var s = String(v == null ? '' : v).replace(/\r/g, '');
  s = multi ? s.replace(/\n{4,}/g, '\n\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}
function fbName_(v) { return fbClean_(v, 40).replace(/[<>|]/g, '') || 'Someone'; }
function fbHead_(it) { return it.title || (it.text.split('\n')[0] || '').slice(0, 90); }
function fbSavePic_(dataUrl, type) {
  var m = /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(String(dataUrl));
  if (!m) return '';
  var bytes = Utilities.base64Decode(m[3]);
  if (bytes.length > 4 * 1024 * 1024) throw new Error('That picture is too big (4 MB at most).');
  var name = 'srtp-' + type + '-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd-HHmmss') + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]);
  return getFolder_(FB_FOLDER_NAME).createFile(Utilities.newBlob(bytes, m[1], name)).getId();
}
function fbDigestOn_() {
  try { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'fbDigest'; }); } catch (e) { return false; }
}


// ---------- Co-owned boats (v0.77) ----------
// A boat in someone's My boats can have co-owners. The shared copy lives here, one row per boat,
// and each owner's app adds it to their own fleet. Only a signed-in owner can change or leave it.
var BOAT_SHARES = 'boat_shares';
/** SRO club boats (v0.79) go in every one of these members' fleets. Add or remove email addresses here. */
var SRO_MEMBERS = ['timothyjrobinson@gmail.com', 'jacobjshelley@gmail.com', 'stefanholvik@gmail.com'];
function isSro_(a) { return SRO_MEMBERS.indexOf(String(a.email || '').trim().toLowerCase()) >= 0; }
/** Every SRO member who has signed in, with their profile, as an owners list. */
function sroOwners_() {
  return rows_(ACCOUNTS, ACCOUNT_HEADERS).filter(function (x) { return x.profile_id && SRO_MEMBERS.indexOf(String(x.email || '').trim().toLowerCase()) >= 0; })
    .map(function (x) { return { pid: x.profile_id, name: x.name }; });
}
var BOAT_SHARE_HEADERS = ['boat_id', 'owners', 'data', 'updated_at', 'updated_by'];

function boatOwners_(list) {
  var out = [], seen = {};
  (Array.isArray(list) ? list : []).slice(0, 8).forEach(function (o) {
    var pid = String(o && o.pid || '');
    if (!ID_RE.test(pid) || seen[pid]) return;
    seen[pid] = true;
    out.push({ pid: pid, name: String(o.name || '').slice(0, 80) });
  });
  return out;
}

/** Save a shared boat, or change its owners. An owner who leaves sends the list without themselves. */
function boatShare_(b) {
  var a = needAccount_(b);
  var me = String(a.profile_id || '');
  if (!ID_RE.test(me)) throw new Error('Finish your profile first');
  var boat = b.boat || {};
  var id = String(boat.id || '');
  if (!ID_RE.test(id)) throw new Error('Unknown boat');
  var club = boat.club === 'SRO' ? 'SRO' : '';
  var owners = boatOwners_(b.owners);
  var text = JSON.stringify(boat);
  if (text.length > 20000) throw new Error('That boat is too big to share');
  var cur = rows_(BOAT_SHARES, BOAT_SHARE_HEADERS).filter(function (r) { return r.boat_id === id; })[0];
  var isOwner = function (list) { return list.some(function (o) { return o.pid === me; }); };
  var curClub = false;
  try { curClub = cur && cur.data ? JSON.parse(cur.data).club === 'SRO' : false; } catch (e) {}
  // Who may change it: an owner, or any SRO member for an SRO boat.
  var allowed = cur ? (isOwner(JSON.parse(cur.owners || '[]')) || (curClub && isSro_(a))) : (club ? isSro_(a) : isOwner(owners));
  if (!allowed) throw new Error(club || curClub ? 'Only SRO members can change SRO boats' : 'Only an owner can change this boat');
  if (club) owners = sroOwners_();
  var shared = club || owners.length > 1;
  var row = cur || {};
  row.boat_id = id;
  row.owners = JSON.stringify(shared ? owners : []);
  row.data = shared ? text : '';
  row.updated_at = new Date().toISOString();
  row.updated_by = firstName_(a.name);
  put_(BOAT_SHARES, BOAT_SHARE_HEADERS, row);
  return { ok: true, at: row.updated_at, owners: owners };
}

/** Every boat the signed-in paddler co-owns. */
function boatShares_(b) {
  var a = needAccount_(b);
  var me = String(a.profile_id || '');
  var out = [];
  rows_(BOAT_SHARES, BOAT_SHARE_HEADERS).forEach(function (r) {
    var owners = [];
    try { owners = JSON.parse(r.owners || '[]'); } catch (e) { owners = []; }
    if (!r.data) return;
    var boat = null;
    try { boat = JSON.parse(r.data); } catch (e) { return; }
    // SRO boats reach every SRO member, including ones who signed in after the boat was shared.
    if (!owners.some(function (o) { return o.pid === me; }) && !(boat.club === 'SRO' && isSro_(a))) return;
    out.push({ boat: boat, owners: owners, at: r.updated_at, by: r.updated_by });
  });
  return { ok: true, shares: out };
}


// ---------- Not going on the trip (v0.79) ----------
/**
 * A paddler who declines the trip either stays on as an observer (can read everything, change
 * nothing, and isn't listed on the crew) or leaves it altogether.
 */
function leaveTrip_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = needAccount_(b);
  var list = members_(trip);
  var me = memberOf_(list, a.sub);
  if (!me) throw new Error('You are not on this trip');
  if (me.role === 'leader' && list.filter(function (m) { return m.role === 'leader'; }).length < 2) throw new Error('You are the only trip leader. Make someone else a leader first, then try again.');
  addMember_(trip, { sub: a.sub, email: a.email, name: a.name, profile_id: a.profile_id }, b.observe ? 'observer' : 'left', 'themselves');
  return { ok: true, access: b.observe ? 'observer' : 'left' };
}


// ---------- Float plan links (v0.127) ----------
// A trip member publishes a read-only copy of the float plan (route, dates, crew names, check-ins,
// when to call for help and who to call). Anyone with the link's long random code can read that
// copy, with no sign-in: it's meant for the people at home. Nothing else about the trip is shown.
// Publishing again replaces the copy and keeps the same link; stopping deletes it.
var FLOAT_PLANS = 'float_plans';
var FLOAT_HEADERS = ['trip_id', 'token', 'data', 'updated_at', 'updated_by'];
var FLOAT_RE = /^[a-f0-9]{64}$/;

function floatPlan_(b) {
  var trip = String(b.trip || '');
  checkTrip_(trip);
  var a = tripGate_(trip, b, true);
  rateLimit_(1);
  var cur = rows_(FLOAT_PLANS, FLOAT_HEADERS).filter(function (r) { return r.trip_id === trip; })[0];
  if (b.stop) {
    if (cur) tab_(FLOAT_PLANS, FLOAT_HEADERS).deleteRow(cur._row);
    return { ok: true, stopped: true };
  }
  var text = JSON.stringify(b.plan || {});
  if (text.length > 40000) throw new Error('The float plan is too long');
  var row = cur || { trip_id: trip, token: newToken_() };
  row.data = text;
  row.updated_at = new Date().toISOString();
  row.updated_by = a ? firstName_(a.name) : '';
  put_(FLOAT_PLANS, FLOAT_HEADERS, row);
  return { ok: true, token: row.token, updated_at: row.updated_at };
}

function floatRead_(token) {
  if (!FLOAT_RE.test(token)) return { ok: true, plan: null };
  var row = rows_(FLOAT_PLANS, FLOAT_HEADERS).filter(function (r) { return r.token === token; })[0];
  if (!row) return { ok: true, plan: null };
  var plan = null;
  try { plan = JSON.parse(row.data); } catch (e) {}
  return { ok: true, plan: plan, updated_at: row.updated_at, updated_by: row.updated_by };
}


// ---------- v0.184: the SRO Gear Lending Library ("borrow"), read only ----------
// The planner reads Bill's library Sheet (this script's owner has view access) and shows a signed-in
// paddler what the library would show them: only if their Google email is a library member, only the
// gear that member may see (All, or Core for Core members and admins), with availability for the trip's
// dates, plus their own bookings. Nothing is written to the library: requests, pick-ups and returns
// stay in the library app. Owners are shown by first name and town only; no phone numbers or emails.
var LIB_SHEET_ID = '11nen_Ap4XjztIZcrZvVu41gPw7admi9a8xdDz9CcYsU';
var LIB_BLOCKING = ['Approved', 'Checked out', 'Return pending'];

function libTab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 6) return [];
  var w = sh.getLastColumn() - 1;
  var head = sh.getRange(5, 2, 1, w).getValues()[0];
  return sh.getRange(6, 2, sh.getLastRow() - 5, w).getValues().map(function (row) {
    var o = {};
    head.forEach(function (h, i) { if (h) o[h] = row[i]; });
    return o;
  }).filter(function (o) { return o.id; });
}
function libDay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Toronto', 'yyyy-MM-dd');
  return String(v || '').slice(0, 10);
}
function libBool_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function libQty_(v, d) { var n = parseInt(v, 10); return isNaN(n) ? d : n; }

/** The library member for this signed-in planner account, or null. */
function libMember_(ss, acct) {
  var email = String(acct.email || '').trim().toLowerCase();
  if (!email) return null;
  var m = libTab_(ss, 'Members').filter(function (x) { return String(x.email || '').trim().toLowerCase() === email; })[0];
  if (!m) return null;
  var st = String(m.status || '');
  var lifted = st === 'Suspended' && m.suspendedUntil && libDay_(m.suspendedUntil) < libDay_(new Date());
  if (st !== 'Active' && !lifted) return { id: m.id, active: false };
  return { id: m.id, active: true, core: ['Admin', 'Core'].indexOf(String(m.role)) >= 0, name: String(m.name || '').split(' ')[0] };
}
function libVisible_(m, g) {
  return !libBool_(g.archived) && (g.ownerId === m.id || g.access === 'All' || (g.access === 'Core' && m.core));
}

function library_(b) {
  var acct = needAccount_(b);
  var ss = SpreadsheetApp.openById(LIB_SHEET_ID);
  var m = libMember_(ss, acct);
  if (!m) return { ok: true, member: false };
  if (!m.active) return { ok: true, member: true, active: false };
  var start = /^\d{4}-\d{2}-\d{2}$/.test(String(b.start || '')) ? String(b.start) : '';
  var end = /^\d{4}-\d{2}-\d{2}$/.test(String(b.end || '')) ? String(b.end) : start;
  var members = {};
  libTab_(ss, 'Members').forEach(function (x) { members[x.id] = { first: String(x.name || '').split(' ')[0], city: String(x.city || '') }; });
  var rs = libTab_(ss, 'Reservations');
  var items = libTab_(ss, 'Inventory').filter(function (g) { return libVisible_(m, g); }).map(function (g) {
    var qty = libQty_(g.quantity, 1);
    var maint = libQty_(g.maintenanceQuantity, g.status === 'Maintenance' ? qty : 0);
    var lendable = g.status === 'Unavailable' ? 0 : Math.max(0, qty - maint);
    var booked = 0;
    if (start) rs.forEach(function (r) {
      if (r.gearId !== g.id || LIB_BLOCKING.indexOf(String(r.status)) < 0) return;
      var rEnd = libDay_(r.extensionStatus === 'Approved' && r.extensionEnd ? r.extensionEnd : r.end);
      if (libDay_(r.start) <= end && rEnd >= start) booked += libQty_(r.quantity, 1);
    });
    var o = members[g.ownerId] || { first: '', city: '' };
    return {
      id: g.id, maker: String(g.manufacturer || ''), product: String(g.product || ''), category: String(g.category || 'Other'),
      size: String(g.size || ''), description: String(g.description || ''), condition: String(g.condition || ''),
      access: String(g.access || ''), components: String(g.components || ''), instructions: String(g.instructions || ''),
      where: String(g.storage || o.city || ''), owner: o.first, mine: g.ownerId === m.id,
      qty: qty, lendable: lendable, free: start ? Math.max(0, lendable - booked) : lendable,
      photo: !!(g.photoId || g.photoId2 || g.photoId3),
      // v0.193: the owner's own items carry everything the gear shed keeps in step with (see libLink_).
      raw: g.ownerId === m.id ? libRaw_(g) : undefined
    };
  });
  // v0.205.3: the trip's library card asks for just the newest few (the Inventory tab lists items in the
  // order they were added), or for the items matching a search. The gear shed link still gets them all.
  var total = items.length;
  var q = String(b.q || '').trim().toLowerCase().slice(0, 60);
  if (q) items = items.filter(function (i) { return (i.maker + ' ' + i.product + ' ' + i.category + ' ' + i.description + ' ' + i.owner + ' ' + i.size).toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
  else if (Number(b.newest) > 0) items = items.slice(-Math.min(50, Number(b.newest))).reverse();
  if (q || Number(b.newest) > 0) items.forEach(function (i) { delete i.raw; });
  var gear = {};
  libTab_(ss, 'Inventory').forEach(function (g) { gear[g.id] = g; });
  var loans = rs.filter(function (r) { return r.borrowerId === m.id && ['Cancelled', 'Declined'].indexOf(String(r.status)) < 0; }).map(function (r) {
    var g = gear[r.gearId] || {};
    var rEnd = libDay_(r.extensionStatus === 'Approved' && r.extensionEnd ? r.extensionEnd : r.end);
    return {
      id: r.id, gearId: r.gearId, item: [g.manufacturer, g.product].filter(String).join(' '), owner: (members[g.ownerId] || {}).first || '',
      start: libDay_(r.start), end: rEnd, status: String(r.status), qty: libQty_(r.quantity, 1)
    };
  }).filter(function (l) { return l.status !== 'Returned' || l.end >= libDay_(new Date(Date.now() - 60 * 86400000)); });
  // v0.206: the library's own categories, for the gear shed picker to choose from when listing an item.
  var categories = libTab_(ss, 'Categories').map(function (c) { return String(c.name || '').trim(); }).filter(String);
  return { ok: true, member: true, active: true, name: m.name, core: m.core, items: items, total: total, loans: loans, categories: categories };
}

// ---------- Gear shed <-> lending library (v0.193) ----------
// A paddler can list items from their planner gear shed in the library, and the two copies stay in step.
// Reading goes through library_ above (this script can view the library Sheet). Writing never touches
// that Sheet: this script asks the library's own script to make the change ('plannerSync' there), so
// the library's rules, photos and checks all apply. The request names the signed-in person's Google
// email; the library only changes items that member owns and that carry the same link. Each request is
// signed with a secret both scripts know (Script Properties: BORROW_SECRET here, PLANNER_SECRET there)
// and the library's address is BORROW_URL (its Apps Script address, ending in /exec).
var LIB_FIELDS = ['manufacturer', 'product', 'category', 'size', 'description', 'condition', 'access', 'replacementCAD',
  'storage', 'components', 'instructions', 'notes', 'quantity'];
function libRaw_(g) {
  var o = { link: String(g.plannerLink || '') };
  LIB_FIELDS.forEach(function (k) { o[k] = g[k] === null || g[k] === undefined ? '' : String(g[k]); });
  o.photoKey = [g.photoId, g.photoId2, g.photoId3].map(function (x) { return String(x || ''); }).join(',');
  return o;
}
function libLink_(b) {
  var acct = needAccount_(b);
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('BORROW_URL'), secret = props.getProperty('BORROW_SECRET');
  if (!url || !secret) throw new Error('The link to the lending library is not set up yet.');
  var op = String(b.op || '');
  if (['create', 'update', 'unlink'].indexOf(op) < 0) throw new Error('Unknown request.');
  var link = String(b.link || '');
  if (!/^[\w-]{4,40}\/[\w-]{1,60}$/.test(link)) throw new Error('Bad link.');
  var fields = {};
  if (op !== 'unlink') {
    var f = b.fields || {};
    LIB_FIELDS.forEach(function (k) { if (f[k] !== undefined && f[k] !== null) fields[k] = String(f[k]).slice(0, 3000); });
  }
  var photos = Array.isArray(b.photos) ? b.photos.slice(0, 3).map(String) : undefined;
  var body = JSON.stringify({
    op: op, email: String(acct.email || '').trim().toLowerCase(), link: link, gearId: String(b.gearId || ''),
    fields: fields, photos: photos
  });
  var ts = String(Date.now());
  var sig = Utilities.base64Encode(Utilities.computeHmacSha256Signature(ts + '.' + body, secret));
  var r = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify({ call: 'plannerSync', args: [{ ts: ts, body: body, sig: sig }] })
  });
  var j;
  try { j = JSON.parse(r.getContentText()); } catch (e) { throw new Error('The lending library did not answer (' + r.getResponseCode() + ').'); }
  if (!j.ok) throw new Error(String(j.error || 'The lending library said no.'));
  return { ok: true, result: j.result };
}

/** A small picture of a library item, if this script can open it (cached for six hours). */
function libraryPhoto_(b) {
  var acct = needAccount_(b);
  var id = String(b.id || '');
  var cache = CacheService.getScriptCache();
  var key = 'LP' + id;
  var hit = b.full ? null : cache.get(key);
  if (hit !== null) return { ok: true, data: hit };
  var ss = SpreadsheetApp.openById(LIB_SHEET_ID);
  var m = libMember_(ss, acct);
  if (!m || !m.active) return { ok: true, data: '' };
  var g = libTab_(ss, 'Inventory').filter(function (x) { return x.id === id; })[0];
  if (!g || !libVisible_(m, g)) return { ok: true, data: '' };
  var data = '';
  // v0.193: the owner can fetch a whole photo (one of three slots) to copy into their gear shed.
  if (b.full && g.ownerId === m.id) {
    var fid = [g.photoId, g.photoId2, g.photoId3][Number(b.slot) || 0];
    if (!fid) return { ok: true, data: '' };
    var fb = DriveApp.getFileById(String(fid)).getBlob();
    return { ok: true, data: 'data:' + fb.getContentType() + ';base64,' + Utilities.base64Encode(fb.getBytes()) };
  }
  [g.photoId, g.photoId2, g.photoId3].some(function (fid) {
    if (!fid) return false;
    try {
      var blob = DriveApp.getFileById(String(fid)).getThumbnail();
      if (blob) data = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    } catch (e) { data = ''; }
    return !!data;
  });
  if (data.length < 95000) cache.put(key, data, 21600);
  return { ok: true, data: data };
}
