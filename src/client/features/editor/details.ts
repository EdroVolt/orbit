import { deviceZone, zoned } from "../../../shared/time.ts";
import type { ReminderPreset } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
export function detailView(
  draft: Pick<DraftRecord, "id" | "kind" | "link"> | null,
  editing: boolean,
) {
  if (draft?.link) return "panel";
  if (!draft?.id) return "dialog";
  if (draft.kind === "message" && !editing) return "reader";
  return draft.kind === "task" || draft.kind === "message" ? "panel" : "dialog";
}

export function reminderOptions(
  now: Date,
  zone = deviceZone(),
): ReadonlyArray<readonly [ReminderPreset, string]> {
  return [
    ["hour", "+1h"],
    zoned(+now, zone).hour < 17 ? ["today", "Today 5pm"] : ["twoHours", "+2h"],
    ["tomorrow", "Tomorrow 9am"],
    ["monday", "Next Mon"],
    ["clear", "Clear"],
  ];
}

export function messageChanged(before: DraftRecord, after: DraftRecord | null) {
  return (
    !after ||
    before.kind !== after.kind ||
    before.title !== after.title ||
    (before.notes ?? "") !== (after.notes ?? "") ||
    (before.project ?? "") !== (after.project ?? "")
  );
}
