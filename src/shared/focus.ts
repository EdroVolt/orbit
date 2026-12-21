import { firstDay, midnight, type WorkspaceTime } from "./time.ts";
// Shared workspace search, blocker detection, and weekly metrics.
import type { OrbitRecord, SessionRecord } from "./contracts.ts";

export interface WeeklySummary {
  counts: Array<[string, number]>;
  done: OrbitRecord[];
  delayed: OrbitRecord[];
  decisions: OrbitRecord[];
}

const words = (text = ""): string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

const skip = new Set(
  words(
    "what when which why where who how did do i we on in of the for is are was to my a about",
  ),
);

export function search(
  items: OrbitRecord[],
  query: string,
  now: Date = new Date(),
): OrbitRecord[] {
  const terms = words(query).filter((w) => w.length > 1 && !skip.has(w));
  const projects = new Map(
    items.filter((x) => x.kind === "project").map((x) => [x.id, x.title]),
  );
  const docs = items.map((i) => ({
    i,
    headline: words(i.title),
    body: words(
      [
        i.title,
        i.source,
        i.notes,
        i.project ? projects.get(i.project) : "",
        i.kind + "s",
        i.kind === "decision" ? "decide decided" : "",
        i.kind === "message" ? "email mail inbox" : "",
        i.done ? "completed done" : i.kind === "task" ? "open" : "",
        !i.done && Date.parse(i.due || "") < +now ? "overdue late" : "",
      ].join(" "),
    ),
  }));
  const matches = (tokens: string[], w: string) =>
    tokens.some(
      (t) => t === w || (!["late", "open"].includes(w) && t.startsWith(w)),
    );
  const weights = terms.map((w) =>
    Math.log(
      1 + docs.length / (1 + docs.filter((x) => matches(x.body, w)).length),
    ),
  );
  return docs
    .map(({ i, body, headline }) => ({
      i,
      score: terms.reduce(
        (n, w, j) =>
          n +
          weights[j] * (matches(headline, w) ? 2 : matches(body, w) ? 1 : 0),
        0,
      ),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.i);
}

export const blocked = (i: OrbitRecord): boolean =>
  !i.archived &&
  !i.done &&
  (i.kind === "task" || i.kind === "update") &&
  /\b(blocked|blocker|waiting for|needs input)\b/i.test(
    `${i.title} ${i.notes || ""}`,
  );

export function week(
  items: OrbitRecord[],
  sessions: SessionRecord[],
  now: number = Date.now(),
  time?: WorkspaceTime,
): WeeklySummary {
  const from = time
    ? midnight(firstDay(now, time), time.zone)
    : now - 7 * 86400000;
  const recent = (t: string | undefined) => {
    const parsed = Date.parse(t || "");
    return parsed >= from && parsed <= now;
  };
  const counts = new Map<string, number>();
  for (const s of sessions.filter((x) => recent(x.last))) {
    counts.set(s.source, (counts.get(s.source) || 0) + 1);
  }
  return {
    counts: [...counts],
    done: items
      .filter(
        (i) =>
          i.kind === "task" && !i.archived && i.done && recent(i.completedAt),
      )
      .sort((a, b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!)),
    delayed: items
      .filter(
        (i) =>
          !i.archived &&
          !i.done &&
          i.kind === "task" &&
          Date.parse(i.due || "") < now,
      )
      .sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!)),
    decisions: items
      .filter((i) => i.kind === "decision" && !i.archived && recent(i.created))
      .sort((a, b) => Date.parse(b.created!) - Date.parse(a.created!)),
  };
}
