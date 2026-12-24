/**
 * Sends this Google Sheet to Dira Sales. In the sheet: Extensions, Apps Script, paste this in.
 * Project Settings, Script properties: add DIRA_URL (https://YOUR-PROJECT.supabase.co),
 * DIRA_WORKSPACE (your workspace id) and DIRA_SECRET (your HOOK_SECRET).
 * Then run installDailySync once and allow it. Anyone who can edit the script can read those
 * values, so keep edit access to people you trust.
 */
function syncToDira() {
  const p = PropertiesService.getScriptProperties(), ss = SpreadsheetApp.getActive();
  const tabs = ss.getSheets().filter(s => !s.isSheetHidden() && s.getLastRow() > 1)
    .map(s => ({ name: s.getName(), rows: s.getDataRange().getDisplayValues().slice(0, 2001) }));
  const r = UrlFetchApp.fetch(p.getProperty('DIRA_URL') + '/functions/v1/ingest-sheet', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-hook-secret': p.getProperty('DIRA_SECRET') },
    payload: JSON.stringify({ workspace: p.getProperty('DIRA_WORKSPACE'), sheet: { id: ss.getId(), name: ss.getName() }, tabs })
  });
  if (r.getResponseCode() !== 200) throw new Error('Dira said: ' + r.getContentText());
  Logger.log(r.getContentText());
}
function installDailySync() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncToDira').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncToDira').timeBased().everyDays(1).atHour(6).create();
  syncToDira();
}
