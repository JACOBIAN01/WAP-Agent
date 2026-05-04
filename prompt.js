// ─── Prompt: Deep evaluation of repo content ─────────────────────────────────
// repoExists is determined by the caller (GitHub API) — always award full 3 marks if true

export function content_eval_prompt(fileContents, readmeContent, repoFiles, aboutData, repoExists = true) {

  const filesSummary = Object.entries(fileContents)
    .map(([name, content]) => {
      if (!content) return `\n### ${name}\n[FILE NOT ACCESSIBLE]\n`;
      const preview = content.length > 8000 ? content.slice(0, 8000) + "\n...[truncated]" : content;
      return `\n### ${name}\n\`\`\`\n${preview}\n\`\`\``;
    })
    .join("\n");

  return `You are a strict technical evaluator for a web development assignment.

Analyze this GitHub repository in depth and evaluate it against the rubric below.

## Repository Info
- Description: ${aboutData?.description || "N/A"}
- Website: ${aboutData?.website || "N/A"}
- All files in repo: ${JSON.stringify(repoFiles)}

## README Content
${readmeContent || "[No README found]"}

## File Contents (fetched directly via GitHub API)
${filesSummary}

---

## RUBRIC (Total: 75 marks + 10 bonus)

### Milestone 1 — Planning & Setup (15 marks)
1. github_repo_exists (max 3): IMPORTANT — The repo was confirmed accessible by the system. Award FULL 3 marks automatically. Do not reduce this.
2. readme_quality (max 6): Check for — project description (1.5), API mentioned (1.5), features listed (1.5), setup instructions (1.5).
3. idea_clarity_feasibility (max 6): Is the project idea clear, original, and technically feasible?

### Milestone 2 — API Integration (20 marks)
4. fetch_api_usage (max 6): Is fetch() used correctly to call an external API? Is the URL and usage proper?
5. dynamic_rendering (max 6): Is API data dynamically rendered into the DOM? No hardcoded static content.
6. loading_error_handling (max 4): Are loading states shown? Are errors caught and displayed to user?
7. responsiveness (max 4): Is CSS responsive (media queries, flexbox, grid)? Works on mobile?

### Milestone 3 — Core Features (25 marks)
8. search_implemented (max 5): Is real-time or button-triggered search working on fetched data?
9. filtering_implemented (max 5): Can users filter data by category, type, or attribute?
10. sorting_implemented (max 5): Can users sort data (A-Z, rating, date, etc.)?
11. ui_interactions (max 5): Are there meaningful UI interactions — toggles, modals, buttons, tabs?
12. array_hofs_used (max 5): CRITICAL — Are .map(), .filter(), .sort() used instead of for/while loops for data processing? Penalize heavily for plain loops.

### Code Quality (15 marks)
13. code_quality (max 15): Clean variable names, no redundant code, separation of concerns, comments where needed, no console.log spam, proper async/await usage.

### Bonus Features (max 10 marks)
14. bonus_features (max 10): Check for — debouncing (2), pagination/infinite scroll (2), localStorage (2), loading indicators (2), PWA/manifest (2). Award proportionally.

---

## OUTPUT INSTRUCTIONS
- github_repo_exists marks must be exactly 3 (repo was verified accessible).
- final_marks = milestone_1.total + milestone_2.total + milestone_3.total + code_quality.marks + bonus_marks.
- Return ONLY this JSON — no markdown, no explanation outside it:

{
  "milestone_1": {
    "github_repo_exists": { "marks": 3, "max": 3 },
    "readme_quality": { "marks": 0, "max": 6 },
    "idea_clarity_feasibility": { "marks": 0, "max": 6 },
    "total": 0,
    "max": 15,
    "remarks": ""
  },
  "milestone_2": {
    "fetch_api_usage": { "marks": 0, "max": 6 },
    "dynamic_rendering": { "marks": 0, "max": 6 },
    "loading_error_handling": { "marks": 0, "max": 4 },
    "responsiveness": { "marks": 0, "max": 4 },
    "total": 0,
    "max": 20,
    "remarks": ""
  },
  "milestone_3": {
    "search_implemented": { "marks": 0, "max": 5 },
    "filtering_implemented": { "marks": 0, "max": 5 },
    "sorting_implemented": { "marks": 0, "max": 5 },
    "ui_interactions": { "marks": 0, "max": 5 },
    "array_hofs_used": { "marks": 0, "max": 5 },
    "total": 0,
    "max": 25,
    "remarks": ""
  },
  "code_quality": {
    "marks": 0,
    "max": 15,
    "remarks": ""
  },
  "bonus_features": {
    "marks": 0,
    "max": 10,
    "features_found": [],
    "remarks": ""
  },
  "final_marks": 0,
  "overall_remarks": ""
}`;
}