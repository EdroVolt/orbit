import { tracked, sourceProblem } from "./tracked.mjs";
import { appendFileSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { ESLint } from "eslint";
import { annotation, restrictedPath } from "./review-rules.mjs";

const findings = [];
const eslint = new ESLint();
const results = [];
for (const filePath of tracked) {
  if (restrictedPath(filePath)) {
    findings.push({
      file: filePath,
      line: 1,
      message: "Remove private or generated files from the Git index.",
    });
    continue;
  }
  if (!/\.(?:[cm]?js|jsx|tsx?)$/.test(filePath)) continue;
  if (await eslint.isPathIgnored(filePath)) continue;
  const problem = sourceProblem(filePath);
  if (problem) {
    findings.push({ file: filePath, line: 1, message: problem });
    continue;
  }
  // Git names are literal, not ESLint glob or ignore patterns.
  results.push(
    ...(await eslint.lintText(readFileSync(filePath, "utf8"), { filePath })),
  );
}
for (const { filePath, messages } of results) {
  for (const { line, ruleId, message } of messages)
    findings.push({
      file: relative(process.cwd(), filePath),
      line: line || 1,
      message: `${ruleId || "Parse error"} — ${message}`,
    });
}
for (const { file, line, message } of findings) {
  console.error(
    process.env.GITHUB_ACTIONS
      ? annotation(file, line, message)
      : `${file}:${line} ${message}`,
  );
}
const summary = `Reviewed ${results.length} source files and ${tracked.length} tracked paths. ${findings.length} findings.`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    "## Automated code review\n\n" +
      summary +
      "\n\nChecks cover ESLint, React hooks and private file paths. Review behavior and data handling separately.\n",
  );
if (findings.length) process.exitCode = 1;
