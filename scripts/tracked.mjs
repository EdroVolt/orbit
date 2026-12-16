import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
export const tracked = execFileSync(
  "git",
  ["ls-files", "--deduplicate", "-z"],
  {
    encoding: "utf8",
  },
)
  .split("\0")
  .filter(Boolean);

export function sourceProblem(filePath) {
  // Check each parent before accessing children so a link cannot redirect reads.
  let prefix = "";
  for (const part of filePath.split("/")) {
    prefix = prefix ? prefix + "/" + part : part;
    const stat = lstatSync(prefix, { throwIfNoEntry: false });
    if (!stat) return "Tracked file missing. Restore it or stage its deletion.";
    if (prefix === filePath ? !stat.isFile() : !stat.isDirectory())
      return "Expected a regular source path without symbolic links.";
  }
}
