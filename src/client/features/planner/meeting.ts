import type { OrbitRecord } from "../../lib/ui.ts";
import { blocked } from "../../../shared/focus.ts";

export function nextMeeting(
  events: (OrbitRecord & { status?: string })[],
  now: number,
) {
  return events
    .filter(
      (e) =>
        e.kind === "message" &&
        e.source === "Calendar" &&
        e.status !== "cancelled" &&
        e.notes?.includes("T") &&
        Date.parse(e.notes) > now,
    )
    .sort((a, b) => Date.parse(a.notes!) - Date.parse(b.notes!))[0];
}

function words(title: string) {
  return (
    title
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
  );
}

export function suggestProject(title: string, projects: OrbitRecord[]) {
  const phrase = " " + words(title).join(" ") + " ";
  const matches = projects
    .map((p) => ({ id: p.id, name: words(p.title).join(" ") }))
    .filter((p) => p.name && phrase.includes(" " + p.name + " "));
  // Prefer a more specific name only when it contains the shorter match.
  const specific = matches.filter(
    (m) =>
      !matches.some(
        (other) =>
          other.name !== m.name &&
          (" " + other.name + " ").includes(" " + m.name + " "),
      ),
  );
  return specific.length === 1 ? specific[0].id : "";
}

export function meetingRecords(items: OrbitRecord[], project: string) {
  const linked = items
    .filter(
      (item) =>
        project &&
        item.project === project &&
        !item.archived &&
        !item.done &&
        (item.kind === "decision" ||
          item.kind === "task" ||
          item.kind === "update"),
    )
    .sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""));
  return {
    blockers: linked.filter(blocked).slice(0, 3),
    tasks: linked.filter((i) => i.kind === "task" && !blocked(i)).slice(0, 3),
    decisions: linked.filter((i) => i.kind === "decision").slice(0, 3),
  };
}
