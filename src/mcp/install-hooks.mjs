// Install project-scoped assistant activity hooks.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const [root, id] = process.argv.slice(2);
if (!root || !existsSync(root) || !/^[0-9a-f-]{36}$/.test(id))
  throw Error("Expected an existing project folder and Orbit project UUID");
const path = fileURLToPath(new URL("./hook.mjs", import.meta.url)).replaceAll(
  "\\",
  "/",
);
if (/["$%`!]/.test(path)) throw Error("Unsupported path characters");
const files = [
  ["Codex", ".codex/hooks.json"],
  ["Claude Code", ".claude/settings.local.json"],
  ["Antigravity", ".agents/hooks.json"],
];
const pending = [];
for (const [agent, file] of files) {
  const target = resolve(root, file);
  const config = existsSync(target)
    ? JSON.parse(readFileSync(target, "utf8").replace(/^\uFEFF/, ""))
    : {};
  const command = 'node "' + path + '" "' + agent + '" ' + id;
  const step = { type: "command", command, timeout: 4 };
  if (agent === "Antigravity") {
    if (
      config["orbit-activity"] &&
      config["orbit-activity"].SessionStart?.[0]?.command !== command
    )
      throw Error("Existing Orbit entry in " + file);
    config["orbit-activity"] = { SessionStart: [step], Stop: [step] };
  } else {
    config.hooks ??= {};
    for (const name of ["SessionStart", "Stop"]) {
      const entries = (config.hooks[name] ??= []);
      if (!entries.some((e) => e.hooks.some((h) => h.command === command)))
        entries.push({ hooks: [step] });
    }
  }
  pending.push([target, config]);
}
for (const [file, config] of pending) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
  console.log("Configured " + file);
}
