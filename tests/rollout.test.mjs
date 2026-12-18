import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { resolve } from "node:path";
import { rollout } from "../scripts/rollout.mjs";

test("rollout builds into dist.next, swaps atomically into dist, and cleans staging", async (t) => {
  const root = fs.mkdtempSync(resolve(os.tmpdir(), "orbit-rollout-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  fs.mkdirSync(resolve(root, "dist"));
  fs.writeFileSync(resolve(root, "dist", "index.html"), "old-build");

  const result = await rollout(root, async ({ build }) => {
    const out = resolve(root, build.outDir);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(resolve(out, "index.html"), "new-build");
  });

  assert.equal(result.ok, true);
  assert.equal(
    fs.readFileSync(resolve(root, "dist", "index.html"), "utf8"),
    "new-build",
  );
  assert.equal(fs.existsSync(resolve(root, "dist.next")), false);
  assert.equal(fs.existsSync(resolve(root, "dist.prev")), false);

  // Failed build preserves existing dist untouched.
  await assert.rejects(
    rollout(root, async ({ build }) => {
      fs.mkdirSync(resolve(root, build.outDir), { recursive: true });
    }),
    /missing dist\.next\/index\.html/,
  );
  assert.equal(
    fs.readFileSync(resolve(root, "dist", "index.html"), "utf8"),
    "new-build",
  );
});
