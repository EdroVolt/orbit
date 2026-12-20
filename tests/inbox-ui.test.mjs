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
import {
  flushOfflineCaptures,
  refreshRecoveredItems,
  orbitKeys,
} from "../src/client/api/queries.ts";
const client = (path) =>
  readFileSync(
    new URL("../src/client/" + path + ".tsx", import.meta.url),
    "utf8",
  );

test("recovery waits for a flush that already skipped the draft", async (t) => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = {
    "orbit.capture.a": "old",
    "orbit.rejected.a": "yes",
    "orbit.capture.b": "second",
    getItem(key) {
      return this[key];
    },
    removeItem(key) {
      delete this[key];
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: store,
  });
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, "localStorage", saved);
    else delete globalThis.localStorage;
  });
  const sent = [];
  const gate = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (_url, { body }) => {
    const item = JSON.parse(body);
    sent.push(item);
    if (item.id === "b") await gate.promise;
    return Response.json(item);
  });
  const old = flushOfflineCaptures();
  store["orbit.capture.a"] = "corrected";
  delete store["orbit.rejected.a"];
  let issue;
  const seen = [];
  const next = refreshRecoveredItems(
    {
      async invalidateQueries({ queryKey }) {
        assert.deepEqual(queryKey, orbitKeys.items);
        issue = await flushOfflineCaptures();
      },
    },
    () => seen.push(issue),
  );
  gate.resolve();
  assert.match(await old, /recovery/);
  await next;
  assert.deepEqual(seen, [""]);
  assert.deepEqual(sent, [
    { id: "b", title: "second" },
    { id: "a", title: "corrected" },
  ]);
  assert.equal(store["orbit.capture.a"], undefined);
  const recovery = client("features/planner/Recovery");
  assert.doesNotMatch(recovery, /location\.reload/);
  assert.match(recovery, /refreshRecoveredItems\(client, refresh\)/);
});

test("a second rejection restores recovery even when cached data is unchanged", async () => {
  const drafts = new Set();
  const rendered = [];
  const refresh = () => rendered.push([...drafts]);
  const pending = Promise.withResolvers();
  const retry = refreshRecoveredItems(
    {
      async invalidateQueries() {
        await pending.promise;
        drafts.add("corrected");
      },
    },
    refresh,
  );
  assert.deepEqual(rendered, []);
  pending.resolve();
  await retry;
  assert.deepEqual(rendered, [["corrected"]]);
  await assert.rejects(
    refreshRecoveredItems(
      {
        async invalidateQueries() {
          throw Error("offline");
        },
      },
      refresh,
    ),
    /offline/,
  );
  assert.deepEqual(rendered, [["corrected"], ["corrected"]]);
});
test("palette guards composition before navigation and keeps status outside the listbox", () => {
  const palette = client("app/Palette");
  assert.match(
    palette,
    /<CommandInput[\s\S]*?onKeyDown=[\s\S]*?isComposing[\s\S]*?keyCode === 229[\s\S]*?event\.stopPropagation\(\)/,
  );
  assert.match(
    palette,
    /<CommandList[\s\S]*?<\/CommandList>\s*<p role="status"/,
  );
});
