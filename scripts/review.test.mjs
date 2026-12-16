import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "orbit-review-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (key.startsWith("GIT_") || key.startsWith("GITHUB_")) delete env[key];
  const git = (...args) => execFileSync("git", args, { cwd, env });
  const write = (path, text) => writeFileSync(join(cwd, path), text);
  const config = new URL("../eslint.config.mjs", import.meta.url);
  write("eslint.config.mjs", 'export {default} from "' + config.href + '";');
  git("init", "-q");
  return { cwd, env, git, write };
}

test("type checking discovers new TS and TSX roots without scanning private or untracked files", (t) => {
  const { cwd, env, git, write } = fixture(t);
  mkdirSync(join(cwd, "data"));
  write("data/local.ts", "privateName();");
  write("scratch.ts", "scratchName();");
  write("new file.ts", "missingName();");
  write("new view.tsx", "missingView();");
  git("add", "-f", "--", "data/local.ts", "new file.ts", "new view.tsx");
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./typecheck.mjs", import.meta.url))],
    { cwd, env, encoding: "utf8" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missingName/);
  assert.match(result.stderr, /missingView/);
  assert.doesNotMatch(result.stderr, /privateName|scratchName/);
});

test("review uses literal tracked source paths and never lints blocked files", (t) => {
  const { cwd, env, git, write } = fixture(t);
  const review = () =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL("./review.mjs", import.meta.url))],
      { cwd, env, encoding: "utf8" },
    );
  write("local.js", "untrackedError();");
  write("a1.js", "wrongMatch();");
  write("a[1].js", "trackedError();");
  mkdirSync(join(cwd, "nested/data"), { recursive: true });
  write("nested/data/b[2].js", "privateError();");
  git("--literal-pathspecs", "add", "--", "a[1].js", "nested/data/b[2].js");
  write("absent.js", "deletedError();");
  git("add", "absent.js");
  rmSync(join(cwd, "absent.js"));
  write("replaced.js", "original();");
  git("add", "replaced.js");
  rmSync(join(cwd, "replaced.js"));
  mkdirSync(join(cwd, "replaced.js"));
  write("conflict.cjs", "conflictError();");
  const oid = git("hash-object", "-w", "conflict.cjs").toString().trim();
  execFileSync("git", ["update-index", "--index-info"], {
    cwd,
    env,
    input: [1, 2, 3]
      .map((stage) => "100644 " + oid + " " + stage + "\tconflict.cjs\n")
      .join(""),
  });
  const result = review();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /trackedError/);
  assert.match(result.stderr, /Remove private/);
  assert.match(result.stderr, /absent\.js.*stage/i);
  assert.match(result.stderr, /replaced\.js.*regular source path/);
  assert.doesNotMatch(result.stderr, /ENOENT/);
  assert.equal(result.stderr.match(/conflictError/g)?.length, 1);
  assert.doesNotMatch(result.stderr, /untrackedError|wrongMatch|privateError/);
});

test("TypeScript rules understand types, flag unused bindings and retain hook checks", async () => {
  const { ESLint } = await import("eslint");
  const lint = new ESLint();
  const rules = async (filePath, code) =>
    (await lint.lintText(code, { filePath }))[0].messages.map((m) => m.ruleId);
  assert.deepEqual(
    await rules(
      "model.ts",
      "export interface Model { save: (value: string) => void }",
    ),
    [],
  );
  assert.deepEqual(
    await rules(
      "view.tsx",
      "type X = (x: string) => void; export const V = (p: {f:X}) => <button onClick={() => p.f('ok')} />;",
    ),
    [],
  );
  assert.deepEqual(await rules("unused.ts", "const unused: number = 1;"), [
    "@typescript-eslint/no-unused-vars",
  ]);
  assert.ok(
    (
      await rules(
        "view.tsx",
        "import {useState} from 'react'; export function V(x:boolean){if(x) useState(0);return null}",
      )
    ).includes("react-hooks/rules-of-hooks"),
  );
  assert.deepEqual(await rules("public/sw.js", "process.exit();"), [
    "no-undef",
  ]);
});
