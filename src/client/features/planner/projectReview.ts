import type { OrbitRecord } from "../../lib/ui.ts";

export function withoutNextTask(items: OrbitRecord[]) {
  const assigned = new Set<string>();
  for (const item of items) {
    if (item.kind === "task" && item.project && !item.archived && !item.done)
      assigned.add(item.project);
  }
  return items.filter(
    (item) =>
      item.kind === "project" &&
      !item.archived &&
      !item.done &&
      !assigned.has(item.id),
  );
}
