import Anthropic from "@anthropic-ai/sdk";
import { google } from "googleapis";
import axios from "axios";
import { content_eval_prompt } from "./prompt.js";
import "dotenv/config";

const client = new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY_2});

// ─── Config ───────────────────────────────────────────────────────────────────
const START_ROW = 376;
const SHEET_ID   = process.env.GOOGLE_SHEET_ID_MILESTONE_1;
const SHEET_NAME = "Milestone 1";
const DATA_RANGE = `Milestone 1!A${START_ROW}:E`;
const DELAY_MS   = 12000; // 20s — safe for TPM/RPM with file fetching overhead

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
  const range  = `${SHEET_NAME}!I${rowIndex}:AD${rowIndex}`;

  const m1 = result.milestone_1 || {};
  const m2 = result.milestone_2 || {};
  const m3 = result.milestone_3 || {};
  const cq = result.code_quality || {};
  const bf = result.bonus_features || {};

  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range,
    valueInputOption: "RAW",
    requestBody: {
      values: [[
        // Milestone 1 (I–M)
        m1.github_repo_exists?.marks        ?? 0,
        m1.readme_quality?.marks            ?? 0,
        m1.idea_clarity_feasibility?.marks  ?? 0,
        m1.total                            ?? 0,
        m1.remarks                          ?? "",
        // Milestone 2 (N–S)
        m2.fetch_api_usage?.marks           ?? 0,
        m2.dynamic_rendering?.marks         ?? 0,
        m2.loading_error_handling?.marks    ?? 0,
        m2.responsiveness?.marks            ?? 0,
        m2.total                            ?? 0,
        m2.remarks                          ?? "",
        // Milestone 3 (T–Z)
        m3.search_implemented?.marks        ?? 0,
        m3.filtering_implemented?.marks     ?? 0,
        m3.sorting_implemented?.marks       ?? 0,
        m3.ui_interactions?.marks           ?? 0,
        m3.array_hofs_used?.marks           ?? 0,
        m3.total                            ?? 0,
        m3.remarks                          ?? "",
        // Code Quality (AA–AB)
        cq.marks                            ?? 0,
        cq.remarks                          ?? "",
        // Bonus + Final (AC–AD)
        bf.marks                            ?? 0,
        result.final_marks                  ?? 0,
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
      stars: res.data.stargazers_count || 0,
    };
  } catch {
    return { description: "", website: "", stars: 0 };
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

// Recursively collect all files up to depth 2 (avoid huge monorepos)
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

// ─── Claude LLM ───────────────────────────────────────────────────────────────

async function askClaude(prompt) {
  const response = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
  });

  const text  = response.content[0].text;
  const clean = text.replace(/```json|```/g, "").trim();

  try {
    return JSON.parse(clean);
  } catch {
    console.error("  ✗ JSON parse failed. Raw:\n", text.slice(0, 400));
    return null;
  }
}
//------------------------------_Groq API --------------------------------------

async function askGroq(prompt) {
  try {
    const res = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: GROQ_MODEL,
        max_tokens: 2048,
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

    // Extract JSON from anywhere inside the response (handles markdown wrappers)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("  ✗ Groq: no JSON object found. Raw:\n", text.slice(0, 400));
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

// Only fetch meaningful web project files — skip assets, fonts, lock files
const RELEVANT_EXTENSIONS = [".html", ".js", ".css", ".json", ".ts", ".jsx", ".tsx", ".md"];
const SKIP_FILES = ["package-lock.json", "yarn.lock", ".gitignore", ".eslintrc"];

function isRelevantFile(filePath) {
  const name = filePath.split("/").pop().toLowerCase();
  if (SKIP_FILES.includes(name)) return false;
  return RELEVANT_EXTENSIONS.some(ext => name.endsWith(ext));
}

async function evalRepo(repoUrl) {
  const parsed = parseRepoUrl(repoUrl);
  if (!parsed) return null;
  const { owner, repo } = parsed;

  // 1. Get repo metadata + readme + all files in parallel
  const [aboutData, readmeContent, allFiles] = await Promise.all([
    getRepoMeta(owner, repo),
    getReadme(owner, repo),
    getAllFiles(owner, repo),
  ]);

  // 2. Repo exists check — auto full marks if accessible
  const repoExists = allFiles.length > 0 || !!readmeContent;
  if (!repoExists) {
    console.log(`Repo appears empty or inaccessible`);
    return null;
  }
  console.log(`Repo accessible — ${allFiles.length} files found`);

  // 3. Filter to relevant files only, cap at 12 to manage token budget
  const filesToFetch = allFiles
    .filter(isRelevantFile)
    .slice(0, 12);

  console.log(`  → Fetching ${filesToFetch.length} relevant files: ${filesToFetch.join(", ")}`);

  // 4. Fetch all file contents directly via GitHub API (no Claude identifier step)
  const fileContents = {};
  for (const filePath of filesToFetch) {
    fileContents[filePath] = await fetchFileContent(owner, repo, filePath);
  }

  // 5. Deep evaluation — pass repoExists so prompt can auto-award repo marks
  const evalPrompt = content_eval_prompt(
    fileContents,
    readmeContent,
    allFiles,
    aboutData,
    repoExists   // always true here, passed so prompt knows to give full 3 marks
  );

  return await askClaude(evalPrompt);
  //return await askGroq(evalPrompt);
}

// ─── Main Runner ──────────────────────────────────────────────────────────────

async function run() {

  const auth = new google.auth.GoogleAuth({
    keyFile: "credentials.json",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const rows = await getSheetData(auth);
  console.log(`\nFetched ${rows.length} rows. Starting GitHub evaluation...\n`);

  let evaluated = 0;
  let skipped   = 0;
  let failed    = 0;
  const TOTAL   = rows.length;

  for (let i = 0; i < rows.length; i++) {
    const row         = rows[i];
    const rowIndex    = i + START_ROW;
    const studentName = row[1] || `Row ${rowIndex}`;  
    const repoUrl     = sanitizeUrl(row[4]); 

    if (!repoUrl) {
      console.log(`[${i + 1}/${TOTAL}] SKIP — ${studentName} (no GitHub link)`);
      skipped++;
      continue;
    }

    console.log(`\n[${i + 1}/${TOTAL}] Evaluating: ${studentName}`);
    console.log(`  Repo: ${repoUrl}`);

    try {
      const result = await evalRepo(repoUrl);

      if (!result) {
        console.log(`Could not evaluate — skipping`);
        failed++;
      } else {
        await updateSheetRow(auth, rowIndex, result);
        evaluated++;
        console.log(`Final marks: ${result.final_marks ?? "?"}/75`);
        console.log(`M1: ${result.milestone_1?.total ?? 0}/15 | M2: ${result.milestone_2?.total ?? 0}/20 | M3: ${result.milestone_3?.total ?? 0}/25 | CQ: ${result.code_quality?.marks ?? 0}/15 | Bonus: ${result.bonus_features?.marks ?? 0}/10`);
      }
    } catch (err) {
      console.error(`Error for ${studentName}:`, err.message);
      failed++;
    }

    const LEFT = TOTAL-START_ROW

    if (i < TOTAL - 1) {
      const eta = Math.ceil(((TOTAL - (i + 1)) *GROQ_DELAY_MS) / 60000);
      console.log(`Waiting ${GROQ_DELAY_MS / 1000}s... ETA: ~${eta} min\n`);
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
