export function group_eval_prompt(fileContents, readmeContent, repoFiles, aboutData, commitStats = [], deployedUrl = null) {

  const filesSummary = Object.entries(fileContents)
    .map(([name, content]) => {
      if (!content) return `### ${name}: [NOT ACCESSIBLE]`;
      return `### ${name}\n${content.length > 3000 ? content.slice(0, 3000) + "...[truncated]" : content}`;
    }).join("\n\n");

  const commitSummary = commitStats.length > 0
    ? commitStats.map(c => `${c.author}: ${c.commits} commits`).join(", ")
    : "No data";

  return `You are a strict evaluator for a group React project. Be concise and fair.

## Project Info
Description: ${aboutData?.description || "N/A"}
Deployed: ${deployedUrl || "Not provided"}
Files: ${repoFiles.join(", ")}
Contributors: ${commitSummary}

## README
${readmeContent?.slice(0, 1000) || "[No README]"}

## Code
${filesSummary}

## RUBRIC

1. Functionality (25): Core features working, pages complete, error/edge cases handled.
2. React Implementation (20): Components/props, hooks/state, reusability, routing/API/async.
3. UI/UX (15): Visual consistency, navigation, mobile responsiveness.
4. Innovation (5): Creative idea, technical complexity, real-world value.
5. Code Quality (5): Folder structure, clean readable code, naming conventions.
6. GitHub Collaboration (15): README quality, commit messages, all members contributed, branches/PRs used.
7. Viva/Demo (10): Set to 10
8. Code Ownership (5): Based on commits — does each member own a clear part of the codebase?

## CONTRIBUTION
From commit data, identify each contributor's focus area and flag any imbalance (one person >70%, someone at 0%).

## OUTPUT — Return ONLY this JSON, no markdown:

{
  "functionality": 0,
  "react_implementation": 0,
  "ui_ux": 0,
  "innovation": 0,
  "code_quality": 0,
  "individual_remarks": "",
  "github_collaboration": 0,
  "viva": 0,
  "code_ownership": 0,
  "team_remarks": "",
  "final_marks": 0,
}

Rules:
- viva always 10
- final_marks = sum of all
- team_remarks: 2-3 sentences on project quality
- individual_remarks: one line per contributor — name, commit%, focus area, flag if imbalanced
`
}