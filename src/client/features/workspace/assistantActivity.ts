import { ACTIVITY_SOURCES } from "../../../shared/constants.ts";
import type { OrbitRecord, SessionRecord } from "../../../shared/contracts.ts";

function timestamp(value?: string) {
  const t = Date.parse(value ?? "");
  return Number.isFinite(t) ? t : -Infinity;
}

export function assistantActivity(
  items: OrbitRecord[],
  sessions: SessionRecord[],
  project: string,
  assistant: string,
) {
  const agents = ACTIVITY_SOURCES.filter((a) => !assistant || a === assistant);
  const inScope = (item: { project?: string; source?: string }) =>
    (!project || item.project === project) &&
    agents.some((a) => a === item.source);
  const records = items
    .filter(
      (i) =>
        (i.kind === "decision" || i.kind === "update") &&
        !i.archived &&
        inScope(i),
    )
    .sort(
      (a, b) =>
        timestamp(b.updated || b.created) - timestamp(a.updated || a.created),
    );
  const events = sessions
    .filter(inScope)
    .sort((a, b) => timestamp(b.last) - timestamp(a.last));
  return { agents, records, events };
}
