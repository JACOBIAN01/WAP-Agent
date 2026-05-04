import Anthropic from "@anthropic-ai/sdk";
import { google } from "googleapis";
import axios from "axios";
import { group_eval_prompt } from "./prompt-group.js";
import "dotenv/config";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY_2});

// ─── Config ───────────────────────────────────────────────────────────────────

const START_ROW  = 103; 
const SHEET_ID   = process.env.GOOGLE_SHEET_ID_GROUP;
const SHEET_NAME = "Form responses 1"; // change to your actual sheet name
const DATA_RANGE = `${SHEET_NAME}!A${START_ROW}:H`;

// ─── Groq Config ──────────────────────────────────────────────────────────────

const GROQ_MODEL    = "meta-llama/llama-4-scout-17b-16e-instruct";
const GROQ_DELAY_MS = 12000;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRepoUrl(repoUrl) {
  try {
    const clean = repoUrl.trim().replace(/\/$/, "").replace(/\.git$/, "");
    const parts = clean.replace("https://github.com/", "").split("/");
    if (parts.length < 2 || !parts[0] || !parts[1]) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
}

function sanitizeUrl(url) {
  if (!url || typeof url !== "string") return null;
  const t = url.trim();
  return t.startsWith("https://github.com/") ? t : null;
}

// ─── Google Sheets ────────────────────────────────────────────────────────────

async function getSheetData(auth) {
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: DATA_RANGE,
  });
  return res.data.values || [];
}

async function updateSheetRow(auth, rowIndex, result) {
  const sheets = google.sheets({ version: "v4", auth });

  // Output: J to T (cols 10 to 20)
  const range = `${SHEET_NAME}!J${rowIndex}:T${rowIndex}`;

  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range,
    valueInputOption: "RAW",
    requestBody: {
      values: [[
        result.functionality        ?? 0,  // J — Functionality (25)
        result.react_implementation ?? 0,  // K — React Implementation (20)
        result.ui_ux                ?? 0,  // L — UI/UX (15)
        result.innovation           ?? 0,  // M — Innovation (5)
        result.code_quality         ?? 0,  // N — Code Quality (5)
        result.team_remarks         ?? "", // O — Team Remarks
        result.github_collaboration ?? 0,  // P — GitHub Collaboration (15)
        result.viva                 ?? 10, // Q — Viva (10) — manual, default 10
        result.code_ownership       ?? 0,  // R — Code Ownership (5)
        result.individual_remarks   ?? "", // S — Individual Remarks
        result.final_marks          ?? 0,  // T — Final Marks
      ]],
    },
  });
}

// ─── GitHub API ───────────────────────────────────────────────────────────────

const GH_HEADERS = () => ({
  Authorization: `token ${process.env.GITHUB_TOKEN}`,
  Accept: "application/vnd.github.v3+json",
});

async function getRepoMeta(owner, repo) {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}`,
      { headers: GH_HEADERS() }
    );
    return {
      description: res.data.description || "",
      website: res.data.homepage || "",
    };
  } catch {
    return { description: "", website: "" };
  }
}

async function getRepoContents(owner, repo, path = "") {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/contents/${path}`,
      { headers: GH_HEADERS() }
    );
    return res.data;
  } catch {
    return [];
  }
}

async function fetchFileContent(owner, repo, filePath) {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
      { headers: GH_HEADERS() }
    );
    if (res.data.encoding === "base64") {
      return Buffer.from(res.data.content, "base64").toString("utf-8");
    }
    return res.data.content || null;
  } catch {
    return null;
  }
}

async function getReadme(owner, repo) {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/readme`,
      { headers: GH_HEADERS() }
    );
    return Buffer.from(res.data.content, "base64").toString("utf-8");
  } catch {
    return null;
  }
}

async function getCommitStats(owner, repo) {
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/contributors`,
      { headers: GH_HEADERS() }
    );
    return res.data.map(c => ({ author: c.login, commits: c.contributions }));
  } catch {
    return [];
  }
}

async function getAllFiles(owner, repo, path = "", depth = 0) {
  if (depth > 2) return [];
  const contents = await getRepoContents(owner, repo, path);
  if (!Array.isArray(contents)) return [];

  const files = [];
  for (const item of contents) {
    if (item.type === "file") {
      files.push(item.path);
    } else if (item.type === "dir" && depth < 2) {
      const sub = await getAllFiles(owner, repo, item.path, depth + 1);
      files.push(...sub);
    }
  }
  return files;
}

// ─── LLM ─────────────────────────────────────────────────────────────────────

async function askClaude(prompt) {
  const response = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
  });

  const text  = response.content[0].text;
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error("  ✗ Claude: no JSON found. Raw:\n", text.slice(0, 400));
    return null;
  }
  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    console.error("  ✗ Claude JSON parse failed. Raw:\n", text.slice(0, 400));
    return null;
  }
}

async function askGroq(prompt) {
  try {
    const res = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: GROQ_MODEL,
        max_tokens: 1024,
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY_2}`,
          "Content-Type": "application/json",
        },
        timeout: 60000,
      }
    );

    const text = res.data.choices?.[0]?.message?.content || "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("  ✗ Groq: no JSON found. Raw:\n", text.slice(0, 400));
      return null;
    }
    try {
      return JSON.parse(jsonMatch[0]);
    } catch {
      console.error("  ✗ Groq JSON parse failed. Raw:\n", text.slice(0, 400));
      return null;
    }
  } catch (err) {
    console.error("  ✗ Groq error:", err.response?.status ?? err.message);
    return null;
  }
}

// ─── Core Evaluator ───────────────────────────────────────────────────────────

const RELEVANT_EXTENSIONS = [".html", ".js", ".css", ".json", ".ts", ".jsx", ".tsx", ".md"];
const SKIP_FILES = ["package-lock.json", "yarn.lock", ".gitignore", ".eslintrc"];

function isRelevantFile(filePath) {
  const name = filePath.split("/").pop().toLowerCase();
  if (SKIP_FILES.includes(name)) return false;
  return RELEVANT_EXTENSIONS.some(ext => name.endsWith(ext));
}

async function evalRepo(repoUrl, deployedUrl = null) {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;
  const { owner, repo } = parsed;

  const [aboutData, readmeContent, allFiles, commitStats] = await Promise.all([
    getRepoMeta(owner, repo),
    getReadme(owner, repo),
    getAllFiles(owner, repo),
    getCommitStats(owner, repo),
  ]);

  const repoExists = allFiles.length > 0 || !!readmeContent;
  if (!repoExists) {
    console.log(`  Repo appears empty or inaccessible`);
    return null;
  }
  console.log(`  Repo accessible — ${allFiles.length} files | Contributors: ${commitStats.map(c => `${c.author}(${c.commits})`).join(", ")}`);

  const filesToFetch = allFiles.filter(isRelevantFile).slice(0, 12);
  console.log(`  → Fetching ${filesToFetch.length} files: ${filesToFetch.join(", ")}`);

  const fileContents = {};
  for (const filePath of filesToFetch) {
    fileContents[filePath] = await fetchFileContent(owner, repo, filePath);
  }

  const evalPrompt = group_eval_prompt(
    fileContents, readmeContent, allFiles,
    aboutData, commitStats, deployedUrl
  );

  // Try Groq first, fall back to Claude
  let result = await askClaude(evalPrompt);
  if (!result) {
    console.log("  → Claude failed, falling back to Groq...");
    result = await askGroq(evalPrompt);
  }
  return result;
}

// ─── Main Runner ──────────────────────────────────────────────────────────────

async function run() {
  const auth = new google.auth.GoogleAuth({
    keyFile: "credentials.json",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const rows = await getSheetData(auth);
  console.log(`\nFetched ${rows.length} rows. Starting group project evaluation...\n`);

  let evaluated = 0;
  let skipped   = 0;
  let failed    = 0;
  const TOTAL   = rows.length;

  for (let i = 0; i < rows.length; i++) {
    const row         = rows[i];
    const rowIndex    = i + START_ROW;
    const studentName = row[1]?.trim() || `Row ${rowIndex}`; // col B
    const teamName    = row[4]?.trim() || "Unknown Team";    // col E
    const deployedUrl = row[5]?.trim() || null;              // col F
    const repoUrl     = sanitizeUrl(row[6]);                 // col G
    // col H = video link (logged but not passed to prompt — not fetchable)

    if (!repoUrl) {
      console.log(`[${i + 1}/${TOTAL}] SKIP — ${studentName} / ${teamName} (no GitHub link)`);
      skipped++;
      continue;
    }

    console.log(`\n[${i + 1}/${TOTAL}] Evaluating: ${studentName} | Team: ${teamName}`);

    try {
      const result = await evalRepo(repoUrl, deployedUrl);

      if (!result) {
        console.log(`  Could not evaluate — skipping`);
        failed++;
      } else {
        await updateSheetRow(auth, rowIndex, result);
        evaluated++;
        console.log(`  ✓ Final: ${result.final_marks ?? "?"}/90 (excl. viva)`);
        console.log(`  Func:${result.functionality ?? 0} | React:${result.react_implementation ?? 0} | UI:${result.ui_ux ?? 0} | Inn:${result.innovation ?? 0} | CQ:${result.code_quality ?? 0} | GH:${result.github_collaboration ?? 0} | Own:${result.code_ownership ?? 0}`);
      }
    } catch (err) {
      console.error(`  Error for ${studentName}:`, err.message);
      failed++;
    }

    if (i < TOTAL - 1) {
      const eta = Math.ceil(((TOTAL - (i + 1)) * GROQ_DELAY_MS) / 60000);
      console.log(`  Waiting ${GROQ_DELAY_MS / 1000}s... ETA: ~${eta} min\n`);
      await delay(GROQ_DELAY_MS);
    }
  }

  console.log("\n──────────────────────────────────────────");
  console.log(`Evaluated : ${evaluated}`);
  console.log(`Skipped   : ${skipped}`);
  console.log(`Failed    : ${failed}`);
  console.log("──────────────────────────────────────────");
  console.log("All done!");
}

// ─── Entry Point ─────────────────────────────────────────────────────────────

run();