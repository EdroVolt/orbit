import { test } from "node:test";
import assert from "node:assert/strict";
import { detailView } from "../src/client/features/editor/details.ts";
test("saved messages open for reading and stay in the panel for editing or conversion", () => {
  const message = { kind: "message", id: "m" };
  assert.equal(detailView(message, false), "reader");
  assert.equal(detailView(message, true), "panel");
  assert.equal(detailView({ ...message, kind: "task" }, false), "panel");
});
test("creation and other record editors keep their dialogs", () => {
  for (const kind of ["task", "message", "decision", "project", "update"])
    assert.equal(detailView({ kind }, false), "dialog");
  for (const kind of ["decision", "project", "update"])
    assert.equal(detailView({ kind, id: "x" }, true), "dialog");
});
