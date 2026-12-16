export interface GoogleSheetTabPayload {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null)[][];
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || "{}");
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheets = payload.sheets || [];

    sheets.forEach(function(tab) {
      var sheet = ss.getSheetByName(tab.name) || ss.insertSheet(tab.name);
      sheet.clearContents();

      var headers = tab.headers || [];
      var rows = tab.rows || [];
      var values = headers.length ? [headers].concat(rows) : rows;

      if (values.length > 0 && values[0].length > 0) {
        sheet.getRange(1, 1, values.length, values[0].length).setValues(values);
        if (headers.length > 0) {
          var headerRange = sheet.getRange(1, 1, 1, headers.length);
          headerRange.setFontWeight("bold");
          headerRange.setBackground("#0A1D37");
          headerRange.setFontColor("#FFFFFF");
          sheet.setFrozenRows(1);
        }
        sheet.autoResizeColumns(1, values[0].length);
      }
    });

    var meta = ss.getSheetByName("Last Sync") || ss.insertSheet("Last Sync");
    meta.clearContents();
    meta.getRange(1, 1, 2, 2).setValues([
      ["CRM System", payload.app || "TRUZON SOLAR CRM"],
      ["Last Synced At", payload.synced_at || new Date().toISOString()]
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, count: sheets.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

export function isValidGoogleScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "script.google.com" || parsed.hostname === "script.googleusercontent.com")
    );
  } catch {
    return false;
  }
}

export async function syncCrmToGoogleSheets(
  webhookUrl: string,
  sheets: GoogleSheetTabPayload[]
): Promise<{ error: string | null }> {
  const cleanUrl = webhookUrl.trim();
  if (!cleanUrl || !isValidGoogleScriptUrl(cleanUrl)) {
    return {
      error: "Please enter a valid https://script.google.com/... Web App URL in Company Settings.",
    };
  }

  try {
    // Use text/plain + no-cors so Google Apps Script Web App accepts cross-origin browser POST without preflight issues
    await fetch(cleanUrl, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        app: "TRUZON SOLAR CRM",
        synced_at: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        sheets,
      }),
    });
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Failed to reach Google Apps Script Web App URL.",
    };
  }
}
