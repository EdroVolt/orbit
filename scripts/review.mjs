import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { relative } from "node:path";
import { ESLint } from "eslint";
import { annotation, restrictedPath } from "./review-rules.mjs";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const blocked = tracked.filter(restrictedPath);
const eslint = new ESLint({ ignorePatterns: blocked });
const results = await eslint.lintFiles(["."]);
const findings = blocked.map((file) => ({
  file,
  line: 1,
  message: "Remove private or generated files from the Git index.",
}));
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
