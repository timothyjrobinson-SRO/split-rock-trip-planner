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
 */

var SHEET_NAME = 'items';
var HEADERS = ['trip_id', 'kind', 'id', 'data', 'updated_at', 'updated_by', 'deleted', 'server_at'];
var CELL_LIMIT = 45000; // Sheets allows 50,000 characters per cell; leave headroom.
var FILES_FOLDER = 'Split Rock Trip Planner files';
var OVERFLOW_FOLDER = 'Split Rock Trip Planner large items';

// ---------- One-time setup (run from the editor) ----------
function setup() {
  var sheet = getSheet_();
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

function getFolder_(name, parent) {
  var it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent ? parent.createFolder(name) : DriveApp.createFolder(name);
}

// ---------- Web app entry points ----------
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'pull') return json_(pull_(String(p.trip || ''), String(p.since || '')));
    return json_({ ok: true, app: 'Split Rock Trip Planner', now: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'push') return json_(push_(String(body.trip || ''), body.rows || []));
    if (body.action === 'upload') return json_(upload_(body));
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Pull: everything for a trip changed since a server time ----------
function pull_(trip, since) {
  if (!trip) throw new Error('No trip');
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
      rows.push({
        kind: String(v[1]),
        id: String(v[2]),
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
function push_(trip, incoming) {
  if (!trip) throw new Error('No trip');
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
    var now = new Date().toISOString();
    var appends = [];
    var accepted = 0;
    for (var j = 0; j < incoming.length; j++) {
      var r = incoming[j];
      if (!r || !r.kind || !r.id) continue;
      var key = r.kind + '/' + r.id;
      var cur = index[key];
      if (cur && cur.updated_at > String(r.updated_at)) continue; // a newer edit is already saved
      var oldDrive = cur && cur.data.indexOf('drive:') === 0 ? cur.data : '';
      var line = [trip, String(r.kind), String(r.id), writeData_(r.data, trip, key), String(r.updated_at || now), String(r.updated_by || ''), r.deleted ? 'TRUE' : 'FALSE', now];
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
  if (!b.trip || !b.base64) throw new Error('Nothing to upload');
  var folder = getFolder_(String(b.folder || 'files'), getFolder_(String(b.trip), getFolder_(FILES_FOLDER)));
  var type = String(b.type || 'application/octet-stream');
  var name = String(b.name || 'file').replace(/[^\w.-]+/g, '_');
  var blob = Utilities.newBlob(Utilities.base64Decode(String(b.base64)), type, name);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var id = file.getId();
  var url = type.indexOf('image/') === 0 ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600' : 'https://drive.google.com/uc?export=download&id=' + id;
  return { ok: true, id: id, url: url };
}
