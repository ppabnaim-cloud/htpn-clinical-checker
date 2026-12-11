/**
 * Wound Vision → Google Sheet
 *
 * Deploy this as a web app bound to the case-log sheet, then paste the /exec URL into the app's
 * "Send straight to a Google Sheet" box. The URL is the capability: anyone holding it can append
 * rows to this sheet, so treat it like a password and do not commit it anywhere.
 *
 * Setup, about three minutes:
 *   1. Open the sheet → Extensions → Apps Script.
 *   2. Replace everything in Code.gs with this file.
 *   3. Deploy → New deployment → type "Web app".
 *        Execute as:      Me
 *        Who has access:  Anyone
 *      "Anyone" means anyone with the URL; the sheet itself stays private.
 *   4. Authorise when prompted, then copy the URL ending in /exec.
 *
 * Paste the /exec URL, NOT the spreadsheet's own docs.google.com address. A web page cannot
 * write into a Sheet directly; that needs a Google sign-in, which is the thing this script
 * exists to avoid. Sharing the sheet does not change that.
 *
 * Re-deploy after changing this file: Deploy > Manage deployments > pencil > New version.
 * Changes are NOT live until you do.
 *
 * THIS VERSION ALSO TAKES USAGE LINES, on a separate tab named "usage", one row per device,
 * updated in place. If you want them, the deployment must be updated: an older deployment does
 * not recognise a usage line and would write its column names into the case-log sheet's header
 * instead. The app refuses to send to an older deployment for that reason — it asks the script
 * what it is first — so the worst an un-updated sheet costs you is the usage figures, never the
 * case log. Sending cases works the same on both versions.
 *
 * The script's logic is checked by docs/sheet-sync-check.mjs, which runs this file against a
 * fake Sheet. That tests the arithmetic only: authorisation, deployment and quota can only be
 * proved against the real thing.
 *
 * If your administrator has disabled Apps Script or web-app deployment, step 3 will refuse. That
 * is a Workspace policy, not a fault in this script, and the app's "Copy for Sheets" button
 * remains the way to get the data across.
 */

// The sheet this writes to. Leave as is to use the sheet the script is bound to.
var SHEET_ID = '1JxWPsLTrpN18zOXgjg5HIFxIP-F2CsJmJKHvLPJrTAc';

function doPost(e) {
  var lock = LockService.getScriptLock();          // two clinicians can save at the same moment
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.kind === 'usage') return writeUsage(body);
    var sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
    var rows  = body.rows || [];

    /* Headers are written if the sheet is empty, and EXTENDED if the app has grown a column
       since the sheet was made. Without this, a new field is silently dropped: the row is
       written under the old headers and the new value has nowhere to go, which is invisible
       until someone analyses the data months later and finds a column of blanks. Existing
       columns are never moved or renamed, so anything already in the sheet stays put. */
    var lastCol = sheet.getLastColumn();
    var headers = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
    var wanted  = body.columns || [];
    var added   = [];
    wanted.forEach(function (c) {
      if (c && headers.indexOf(c) === -1) { headers.push(c); added.push(c); }
    });
    if (added.length || !lastCol) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
      lastCol = headers.length;
    }

    // Existing ids, so that sending the same cases twice adds nothing the second time.
    var lastRow = sheet.getLastRow();
    var seen = {};
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 1).getValues().forEach(function (r) { seen[String(r[0])] = true; });
    }

    var out = [];
    rows.forEach(function (r) {
      if (!r.id || seen[String(r.id)]) return;
      seen[String(r.id)] = true;
      out.push(headers.map(function (h) { return r[h] === undefined ? '' : r[h]; }));
    });

    if (out.length) sheet.getRange(lastRow + 1, 1, out.length, lastCol).setValues(out);

    return ContentService
      .createTextOutput(JSON.stringify({ added: out.length, received: rows.length, newColumns: added }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Usage lines, on their own tab.
 *
 * NOT in the case-log sheet. A usage line is not a case: it has no patient, no image and no
 * grade, and a sheet holding both would make every count of "rows" ambiguous. It goes to a tab
 * named "usage", created on first use.
 *
 * One row per device, UPDATED in place rather than appended. The question these lines answer is
 * "how many of the team use the app, and how much" — and a sheet that gained a row every time
 * someone opened the app would answer it only after someone deduplicated it by hand. The device
 * id is the same random D-XXXXXX already written into every case the device records; it names a
 * browser, not a person, and the app says so on the card these numbers come from.
 *
 * Nothing clinical travels on this route: no patient data, no image, no file name, no grade.
 */
function writeUsage(body) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheetByName('usage') || ss.insertSheet('usage');
  var row = body.row || {};
  if (!row.device) {
    return ContentService.createTextOutput(JSON.stringify({ usage: true, error: 'no device id' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  /* Same header handling as the case log: columns are extended, never moved or renamed, so a
     counter added to the app later does not land silently under an old heading. */
  var lastCol  = sheet.getLastColumn();
  var headers  = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var wanted   = body.columns || [];
  var added    = [];
  wanted.forEach(function (c) { if (c && headers.indexOf(c) === -1) { headers.push(c); added.push(c); } });
  if (added.length || !lastCol) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    lastCol = headers.length;
  }

  var devCol = headers.indexOf('device');
  if (devCol < 0) {
    return ContentService.createTextOutput(JSON.stringify({ usage: true, error: 'no device column' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var lastRow = sheet.getLastRow();
  var at = 0;
  if (lastRow > 1) {
    var col = sheet.getRange(2, devCol + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < col.length; i++) {
      if (String(col[i][0]) === String(row.device)) { at = i + 2; break; }
    }
  }
  var values = headers.map(function (h) { return row[h] === undefined ? '' : row[h]; });
  var updated = at > 0;
  sheet.getRange(updated ? at : lastRow + 1, 1, 1, lastCol).setValues([values]);

  return ContentService
    .createTextOutput(JSON.stringify({ usage: true, device: row.device,
                                       updated: updated, added: updated ? 0 : 1,
                                       newColumns: added }))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Lets you confirm the deployment is alive by opening the URL in a browser. */
function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, usage: true,
        note: 'Wound Vision sheet endpoint is live. POST cases as {columns, rows}, or a usage line as {kind:"usage", columns, row}.' }))
    .setMimeType(ContentService.MimeType.JSON);
}
