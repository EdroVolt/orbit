import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detailView,
  messageChanged,
  reminderOptions,
} from "../src/client/features/editor/details.ts";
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

test("message edits require confirmation only while changed", () => {
  const message = { kind: "message", id: "m", title: "Original" };
  assert.equal(
    messageChanged(message, { ...message, notes: "", project: "" }),
    false,
  );
  assert.equal(messageChanged(message, null), true);
  for (const change of [
    { kind: "task" },
    { title: "Changed" },
    { notes: "unsaved" },
    { project: "p" },
  ])
    assert.equal(messageChanged(message, { ...message, ...change }), true);
});
test("reminder labels switch at the local 5pm boundary", () => {
  assert.deepEqual(reminderOptions(new Date(2026, 11, 31, 16, 59))[1], [
    "today",
    "Today 5pm",
  ]);
  assert.deepEqual(reminderOptions(new Date(2026, 11, 31, 17))[1], [
    "twoHours",
    "+2h",
  ]);
});
