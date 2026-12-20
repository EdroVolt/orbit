import type { ReminderPreset } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
export function detailView(
  draft: Pick<DraftRecord, "id" | "kind"> | null,
  editing: boolean,
) {
  if (!draft?.id) return "dialog";
  if (draft.kind === "message" && !editing) return "reader";
  return draft.kind === "task" || draft.kind === "message" ? "panel" : "dialog";
}

export const PRESETS: ReadonlyArray<readonly [ReminderPreset, string]> = [
  ["hour", "+1h"],
  ["today", "Today 5pm"],
  ["tomorrow", "Tomorrow 9am"],
  ["monday", "Next Mon"],
  ["clear", "Clear"],
];
