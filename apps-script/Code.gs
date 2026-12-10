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
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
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
  var url = type.indexOf('image/') === 0 ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600' : 'https://drive.google.com/uc?export=download&id=' + id;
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
