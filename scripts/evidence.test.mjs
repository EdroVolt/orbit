import test from "node:test";
import assert from "node:assert/strict";
import {
  approved,
  assertCurrent,
  checkHead,
  diffText,
  matchesCard,
  validateTurn,
} from "./evidence.mjs";

const sha = "a".repeat(40);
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
  assert.equal(approved(validateTurn(result, id)), true);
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
    assert.equal(approved(text), false);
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
