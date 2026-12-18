import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../src/mcp/install-hooks.mjs", import.meta.url),
);
const projectA = "11111111-1111-4111-8111-111111111111";
const projectB = "22222222-2222-4222-8222-222222222222";

function runInstall(args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
}

test("install-hooks.mjs validates arguments, preserves unrelated hooks and is idempotent", (t) => {
  const root = mkdtempSync(join(tmpdir(), "orbit-hooks-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.notEqual(runInstall([join(root, "missing"), projectA]).status, 0);
  assert.notEqual(runInstall([root, "not-a-uuid"]).status, 0);

  mkdirSync(join(root, ".codex"), { recursive: true });
  writeFileSync(
    join(root, ".codex", "hooks.json"),
    JSON.stringify({
      hooks: {
        SessionStart: [
          { hooks: [{ type: "command", command: "echo keep", timeout: 2 }] },
        ],
      },
    }),
  );

  const first = runInstall([root, projectA]);
  assert.equal(first.status, 0, first.stderr);
  const second = runInstall([root, projectA]);
  assert.equal(second.status, 0, second.stderr);

  const codex = JSON.parse(
    readFileSync(join(root, ".codex", "hooks.json"), "utf8"),
  );
  assert.equal(codex.hooks.SessionStart.length, 2);
  assert.equal(codex.hooks.SessionStart[0].hooks[0].command, "echo keep");
  assert.equal(codex.hooks.Stop.length, 1);

  const claude = JSON.parse(
    readFileSync(join(root, ".claude", "settings.local.json"), "utf8"),
  );
  assert.equal(claude.hooks.SessionStart.length, 1);
  assert.equal(claude.hooks.Stop.length, 1);

  const agy = JSON.parse(
    readFileSync(join(root, ".agents", "hooks.json"), "utf8"),
  );
  assert.match(
    agy["orbit-activity"].SessionStart[0].command,
    new RegExp(projectA),
  );

  const conflict = runInstall([root, projectB]);
  assert.notEqual(conflict.status, 0);
  assert.match(conflict.stderr, /Existing Orbit entry/);
});

test("install-hooks upgrades legacy root hook.mjs entries without duplicates or conflicts", (t) => {
  const root = mkdtempSync(join(tmpdir(), "orbit-hooks-legacy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const legacyHook = fileURLToPath(
    new URL("../hook.mjs", import.meta.url),
  ).replaceAll("\\", "/");
  const rootInstaller = fileURLToPath(
    new URL("../install-hooks.mjs", import.meta.url),
  );
  const newHook = fileURLToPath(
    new URL("../src/mcp/hook.mjs", import.meta.url),
  ).replaceAll("\\", "/");

  mkdirSync(join(root, ".codex"), { recursive: true });
  mkdirSync(join(root, ".claude"), { recursive: true });
  mkdirSync(join(root, ".agents"), { recursive: true });

  const legacyStep = (agent) => ({
    type: "command",
    command: 'node "' + legacyHook + '" "' + agent + '" ' + projectA,
    timeout: 4,
  });
  writeFileSync(
    join(root, ".codex", "hooks.json"),
    JSON.stringify({
      hooks: {
        SessionStart: [{ hooks: [legacyStep("Codex")] }],
        Stop: [{ hooks: [legacyStep("Codex")] }],
      },
    }),
  );
  writeFileSync(
    join(root, ".claude", "settings.local.json"),
    JSON.stringify({
      hooks: {
        SessionStart: [{ hooks: [legacyStep("Claude Code")] }],
        Stop: [{ hooks: [legacyStep("Claude Code")] }],
      },
    }),
  );
  writeFileSync(
    join(root, ".agents", "hooks.json"),
    JSON.stringify({
      "orbit-activity": {
        SessionStart: [legacyStep("Antigravity")],
        Stop: [legacyStep("Antigravity")],
      },
    }),
  );

  const upgraded = spawnSync(
    process.execPath,
    [rootInstaller, root, projectA],
    {
      encoding: "utf8",
    },
  );
  assert.equal(upgraded.status, 0, upgraded.stderr);

  const codex = JSON.parse(
    readFileSync(join(root, ".codex", "hooks.json"), "utf8"),
  );
  assert.equal(codex.hooks.SessionStart.length, 1);
  assert.equal(codex.hooks.Stop.length, 1);
  assert.ok(codex.hooks.SessionStart[0].hooks[0].command.includes(newHook));

  const agy = JSON.parse(
    readFileSync(join(root, ".agents", "hooks.json"), "utf8"),
  );
  assert.ok(agy["orbit-activity"].SessionStart[0].command.includes(newHook));
});
