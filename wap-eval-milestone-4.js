import "dotenv/config";
import { google } from "googleapis";

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
// ----------------------------------------Google Auth------------
const auth = new google.auth.GoogleAuth({
  keyFile: "credentials.json",
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
//----------------------------------------Get Sheet Data------------
async function getSheetData(auth) {
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: "Form responses 1!A297:H",
  });
  return res.data.values || [];
}

// ----------------------------------------Check URL-------------
async function ValidateURL(url) {
  // Normalize: add https:// if no protocol present
  if (url && !url.startsWith("http://") && !url.startsWith("https://")) {
    url = "https://" + url;
  }

  try {
    const res = await fetch(url, { method: "HEAD" });

    if (res.status === 200) {
      return {
        marks: 15,
        status: res.status,
        statusText: res.statusText,
        ok: res.ok,
      };
    } else {
      console.log(`Live Link Not Available / Not Working (${res.status})`);
      return {
        marks: 0,
        status: res.status,
        statusText: res.statusText,
        ok: res.ok,
      };
    }
  } catch (err) {
    console.log("[FAILED]", err.message);
    return {
      marks: 0,
      status: "ERROR",
      statusText: err.message,
      ok: false,
    };
  }
}
//---------------------------Update Sheet---------------------------------------------
async function updateSheet(auth, rowIndex, EvalObject) {
  const sheets = google.sheets({ version: "v4", auth });
  const FinalMarks = EvalObject.marks;
  const Remarks = [
    `• Name - ${EvalObject.name}`,
    `• URL - ${EvalObject.url}`,
    `• Status - ${EvalObject.status}`,
    `• StatusText - ${EvalObject.statusText}`,
  ].join("\n");
  try {
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `Form responses 1!I${rowIndex}:J${rowIndex}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [[FinalMarks || 0, Remarks || "NA"]],
      },
    });
  } catch (err) {
    console.log("[UpdateSheetError - UpdateSheet Method] - ", err);
  }
}

//---------------------------Run---------------------------------------------
async function run() {
  const START_ROW = 297;

  const rows = await getSheetData(auth);
  for (const [index, row] of rows.entries()) {
    await delay(500);

    const name = row[1];
    let url = row[6];
    const evalRow = index + START_ROW;

    if (!url || url.includes("@")) {
      console.log(`Skipping ${name} — no valid URL: ${url}`);
      continue;
    }

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      url = "https://" + url;
    }

    console.log(`Evaluating - ${name} - ${url}`);
    const UrlRes = await ValidateURL(url);

    const EvalObject = {
      name,
      url,
      marks: UrlRes.marks,
      status: UrlRes.status,
      statusText: UrlRes.statusText,
      ok: UrlRes.ok,
    };

    try {
      await updateSheet(auth, evalRow, EvalObject);
    } catch (err) {
      console.log("[UpdateSheetError - Run Method] - ", err);
    }
  }
}
// run();
