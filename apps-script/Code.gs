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
var APP_URL = 'https://timothyjrobinson-sro.github.io/split-rock-trip-planner/';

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
  // Email summaries: one hourly trigger runs sendDigests (it sends hourly or daily, per person).
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendDigests'; });
  if (!has) ScriptApp.newTrigger('sendDigests').timeBased().everyHours(1).create();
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
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'pull') return json_(pull_(String(p.trip || ''), String(p.since || ''), String(p.ids || ''), String(p.own || '')));
    if (p.action === 'unsub') return unsubscribe_(String(p.p || ''), String(p.t || ''));
    return json_({ ok: true, app: 'Split Rock Trip Planner', now: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    if (raw.length > MAX_PUSH_CHARS + 100000) throw new Error('Request too large');
    var body = JSON.parse(raw);
    if (body.action === 'push') return json_(push_(String(body.trip || ''), body.rows || [], body.keys || {}));
    if (body.action === 'upload') return json_(upload_(body));
    if (body.action === 'pull') return json_(pull_(String(body.trip || ''), String(body.since || ''), String(body.ids || ''), body.own || ''));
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
function pull_(trip, since, idsText, ownText) {
  if (since && !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(since)) since = '';
  checkTrip_(trip);
  var isProfiles = trip === PROFILES;
  var wanted = null;   // profiles: ids this phone may read
  var owned = {};      // profiles: ids whose invitations this phone may read
  if (isProfiles) {
    wanted = {};
    idsText.split(',').slice(0, MAX_PROFILE_IDS).forEach(function (id) { if (ID_RE.test(id)) wanted[id] = true; });
    owned = checkKeys_(parseOwn_(ownText), false).ok;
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
function push_(trip, incoming, offeredKeys) {
  checkTrip_(trip);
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
          if (keyCheck.claimed[r.id] && !keyCheck.ok[r.id]) continue;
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
  if (trip === PROFILES) throw new Error('Not allowed');
  var type = String(b.type || '');
  var ext = UPLOAD_TYPES[type];
  if (!ext) throw new Error('Only photos (JPEG, PNG, WebP, GIF) and PDF files can be uploaded');
  var bytes = Utilities.base64Decode(String(b.base64 || ''));
  if (!bytes.length) throw new Error('Nothing to upload');
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error('Files must be under 15 MB');
  if (!looksLike_(bytes, type)) throw new Error('That file is not really a ' + ext.toUpperCase());
  rateLimit_(5);
  var folderName = String(b.folder || 'files').replace(/[^\w-]+/g, '_').slice(0, 40) || 'files';
  var folder = getFolder_(folderName, getFolder_(trip.replace(/[^\w-]+/g, '_'), getFolder_(FILES_FOLDER)));
  var base = String(b.name || 'file').replace(/\.[^.]*$/, '').replace(/[^\w-]+/g, '_').slice(0, 60) || 'file';
  var blob = Utilities.newBlob(bytes, type, base + '.' + ext);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var id = file.getId();
  // lh3.googleusercontent.com/d/ID is the address Drive pictures load from inside other sites.
  var url = type.indexOf('image/') === 0 ? 'https://lh3.googleusercontent.com/d/' + id + '=w1600' : 'https://drive.google.com/uc?export=download&id=' + id;
  return { ok: true, id: id, url: url };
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
  if (!checkKeys_(offered, false).ok[pid]) throw new Error('This device cannot change these settings');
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

/** Runs every hour from the trigger. Safe to run by hand from the editor to test. */
function sendDigests() {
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
      if (deleted || trip.indexOf('river:') === 0 || trip === 'library') continue;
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
