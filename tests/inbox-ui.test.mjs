import test from "node:test";
import assert from "node:assert/strict";
import { mailboxRows } from "../src/client/lib/ui.ts";

test("inbox search includes source and respects the selected source", () => {
  const messages = [
    { kind: "message", source: "Mail", title: "One" },
    { kind: "message", source: "Chat", title: "Two", notes: "mail" },
    { kind: "message", title: "Three" },
    { kind: "task", source: "Mail", title: "Four" },
  ];
  assert.deepEqual(
    mailboxRows(messages, "", " mAiL ").rows,
    messages.slice(0, 2),
  );
  assert.deepEqual(mailboxRows(messages, "Mail", "one").rows, [messages[0]]);
  assert.deepEqual(mailboxRows(messages, "Chat", "One").rows, []);
  const after = mailboxRows(messages.slice(1), "Mail", "");
  assert.equal(after.source, "");
  assert.deepEqual(after.sources, ["Chat"]);
  assert.deepEqual(after.rows, messages.slice(1, 3));
  assert.deepEqual(mailboxRows([], "Chat", "").rows, []);
});

import { readFileSync } from "node:fs";
const client = (path) =>
  readFileSync(
    new URL("../src/client/" + path + ".tsx", import.meta.url),
    "utf8",
  );

test("recovery refreshes only workspace items without navigating away", () => {
  const recovery = client("features/planner/Recovery");
  assert.doesNotMatch(recovery, /location\.reload/);
  assert.match(recovery, /invalidateQueries\(\{\s*queryKey: orbitKeys\.items/);
});

test("palette guards composition before navigation and keeps status outside the listbox", () => {
  const palette = client("app/Palette");
  assert.match(
    palette,
    /isComposing[\s\S]*?return;[\s\S]*?ArrowDown[\s\S]*?Enter/,
  );
  assert.match(
    palette,
    /role="listbox"[\s\S]*?<\/div>\s*\{!actions.length && \(\s*<p role="status"/,
  );
});
