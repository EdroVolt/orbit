import test from "node:test";
import { allowAttempt, decide, recordChecks } from "./evidence.mjs";
import assert from "node:assert/strict";
import {
  approved,
  assertCurrent,
  checkHead,
  classifyAskError,
  diffText,
  matchesCard,
  pruneEvidence,
  validateTurn,
} from "./evidence.mjs";

const sha = "a".repeat(40);
test("a hold discards all evidence, prevents retries and publishes only terminal failures", async () => {
  const files = [{ filename: "a.js", patch: "const answer = 42;" }];
  const response = {
    nonce: "challenge-id",
    sha,
    file: "a.js",
    evidence: files[0].patch,
    counterargument:
      "The current patch does not handle partial API failures or ensure successful delivery in all circumstances.",
    resolution:
      "Require terminal check results and verify both results before permitting the branch merge.",
    blockers: [],
    verdict: "HOLD",
  };
  const submit = (verdict) =>
    decide(
      { sha, transcript: "draft" },
      "challenge",
      JSON.stringify({ ...response, verdict }),
      response.nonce,
      files,
    );
  assert.ok(submit("APPROVE").receipt);
  const held = submit("HOLD");
  assert.deepEqual(held, { held: true });
  for (const mode of ["review", "debate", "publish"])
    assert.throws(() => allowAttempt(held, mode));
  const sent = [];
  await recordChecks(async (path, body) => sent.push(body), pr, false);
  assert.equal(sent.length, 2);
  for (const body of sent) {
    assert.equal(body.status, "completed");
    assert.equal(body.conclusion, "failure");
    assert.equal(body.head_sha, sha);
  }
});
const base = "b".repeat(40);
const pr = {
  state: "open",
  number: 42,
  html_url: "https://github.com/EdroVolt/orbit/pull/42",
  head: { sha },
  base: { sha: base, ref: "main", repo: { full_name: "EdroVolt/orbit" } },
};

test("evidence belongs to one open PR, model, head and base", () => {
  assert.equal(checkHead(pr, base), sha);
  assert.throws(() => checkHead({ ...pr, state: "closed" }, base));
  assert.throws(() => checkHead(pr, sha));
  assert.throws(() =>
    checkHead({ ...pr, base: { ...pr.base, ref: "dev" } }, base),
  );
  assert.throws(() =>
    checkHead(
      { ...pr, base: { ...pr.base, repo: { full_name: "other/app" } } },
      base,
    ),
  );
  assert.throws(() => checkHead({ ...pr, head: { sha: "wrong" } }, base));
  const state = { sha, base, number: 42, model: "gemini-4-neon-high" };
  assertCurrent(state, pr);
  for (const change of [
    { sha: base },
    { base: sha },
    { number: 41 },
    { model: "other" },
  ])
    assert.throws(() => assertCurrent({ ...state, ...change }, pr));
});

test("reject missing or partial patches", () => {
  const files = [
    {
      status: "modified",
      filename: "README.md",
      patch: "@@ -1 +1 @@\n-old\n+new",
      changes: 2,
    },
  ];
  assert.match(diffText(files, { changed_files: 1 }), /README/);
  assert.ok(diffText(files, { changed_files: 1 }).includes(files[0].patch));
  assert.match(
    diffText([{ ...files[0], filename: ".env.example" }], { changed_files: 1 }),
    /\.env\.example/,
  );
  for (const change of [
    { filename: "data/session.js" },
    { previous_filename: "local/.env" },
    { filename: ".env.example.local" },
    { filename: "sub/.env.prod" },
    { patch: "+ghp_" + "x".repeat(25), changes: 1 },
  ])
    assert.throws(
      () => diffText([{ ...files[0], ...change }], { changed_files: 1 }),
      /Review stopped/,
    );
  assert.throws(() => diffText(files, { changed_files: 2 }));
  assert.throws(() =>
    diffText([{ ...files[0], changes: 3 }], { changed_files: 1 }),
  );
  assert.throws(() => diffText([{ changes: 0 }], { changed_files: 1 }));
});

test("require a substantive same-conversation debate and affirmative final verdict", () => {
  const id = "12345678-1234-1234-1234-123456789abc";
  const result = {
    conversation_id: id,
    status: "SUCCESS",
    response:
      "COUNTERARGUMENT: a stale head has no evidence. RESOLUTION: the verifier matches all 40 SHA characters.\nVERDICT: APPROVE",
  };
  const files = [
    { filename: "review.mjs", patch: "+const tracked = getTracked();" },
  ];
  const verdict = {
    nonce: id,
    sha,
    file: "review.mjs",
    evidence: "const tracked = getTracked()",
    counterargument: "A risk ".repeat(15),
    resolution: "Resolved ".repeat(12),
    blockers: [],
    verdict: "APPROVE",
  };
  const valid = (changes) =>
    approved(JSON.stringify({ ...verdict, ...changes }), id, sha, files);
  assert.equal(valid({}), true);
  for (const change of [
    { nonce: "wrong" },
    { sha: base },
    { file: "other" },
    { evidence: "absent evidence" },
    { blockers: ["issue"] },
    { verdict: "HOLD" },
    { resolution: "short" },
  ])
    assert.equal(valid(change), false);
  assert.equal(approved(validateTurn(result, id), id, sha, files), false);
  assert.throws(() => validateTurn(result, "different"));
  for (const change of [
    { denied_actions: [{}] },
    { response: "" },
    { status: "FAILED" },
  ])
    assert.throws(() => validateTurn({ ...result, ...change }, id));
  for (const text of [
    "VERDICT: APPROVE",
    result.response + " pending",
    result.response.replace("APPROVE", "HOLD"),
  ])
    assert.equal(approved(text, id, sha, files), false);
});

test("only current open Verification cards with exact PR, head and receipt qualify", () => {
  const card = {
    idList: "verify",
    desc: [pr.html_url, sha, "neon-receipt"].join("\n"),
  };
  const valid = (c) => matchesCard(c, "verify", pr, "receipt");
  assert.equal(valid(card), true);
  assert.equal(
    valid({
      ...card,
      desc: card.desc.replace(pr.html_url, "[PR](" + pr.html_url + ' "title")'),
    }),
    true,
  );
  assert.equal(
    valid({
      ...card,
      desc: card.desc.replace(pr.html_url, "[PR](" + pr.html_url + "0)"),
    }),
    false,
  );
  for (const change of [
    { idList: "todo" },
    { closed: true },
    { dueComplete: true },
    { desc: card.desc.replace("42", "420") },
    { desc: card.desc.replace(sha, base) },
    { desc: card.desc + "-fake" },
    { desc: "[x] reviewed" },
  ])
    assert.equal(valid({ ...card, ...change }), false);
});

test("classifyAskError maps failures without leaking secrets and pruneEvidence removes valid SHAs", () => {
  assert.equal(classifyAskError({ killed: true }), "timeout");
  assert.equal(classifyAskError({ code: "ENOENT" }), "missing-cli");
  assert.equal(classifyAskError({ code: 2 }), "exit-2");
  assert.equal(classifyAskError({ status: 3 }), "exit-3");
  assert.equal(classifyAskError(new SyntaxError("bad")), "invalid-json");
  assert.equal(
    classifyAskError(new Error("Missing or mismatched Neon response")),
    "invalid-response",
  );
  assert.equal(classifyAskError(new Error("secret token")), "unknown");

  assert.throws(() => pruneEvidence("short-sha"), /40-char/);
  const deleted = [];
  assert.equal(
    pruneEvidence(sha, (name) => ({
      deletePassword: () => deleted.push(name),
    })),
    true,
  );
  assert.deepEqual(deleted, ["head-" + sha]);
  assert.equal(
    pruneEvidence(sha, () => ({
      deletePassword: () => {
        throw Error("No matching entry found");
      },
    })),
    false,
  );
  assert.throws(
    () =>
      pruneEvidence(sha, () => ({
        deletePassword: () => {
          throw Error("Access denied");
        },
      })),
    /Credential Manager/,
  );
});
