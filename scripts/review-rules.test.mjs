import test from "node:test";
import assert from "node:assert/strict";
import { annotation, restrictedPath } from "./review-rules.mjs";

test("review blocks tracked private files but permits examples and sources", () => {
  for (const name of [
    "data/orbit.db",
    "client_secret_demo.json",
    "tmp/.env.local",
    "folder\\.env",
    ".agents/hooks.json",
    "backup.sqlite3",
    "test.pem",
    "dist/bundle.js",
  ])
    assert.equal(restrictedPath(name), true, name);
  for (const name of [
    ".env.example",
    "hook.mjs",
    "public/sw.js",
    "scripts/review-rules.test.mjs",
  ])
    assert.equal(restrictedPath(name), false, name);
});

test("review annotations escape workflow command characters", () => {
  assert.equal(
    annotation("a,b:c", 4, "50%\r\n::notice::x"),
    "::error file=a%2Cb%3Ac,line=4::50%25%0D%0A::notice::x",
  );
});
