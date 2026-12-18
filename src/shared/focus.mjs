// Shared workspace search, blocker detection, and weekly metrics.
const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const skip = new Set(
  words(
    "what when which why where who how did do i we on in of the for is are was to my a about",
  ),
);
export function search(items, query, now = new Date()) {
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
        projects.get(i.project),
        i.kind + "s",
        i.kind === "decision" ? "decide decided" : "",
        i.kind === "message" ? "email mail inbox" : "",
        i.done ? "completed done" : i.kind === "task" ? "open" : "",
        !i.done && Date.parse(i.due) < +now ? "overdue late" : "",
      ].join(" "),
    ),
  }));
  const matches = (tokens, w) =>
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
export const blocked = (i) =>
  !i.archived &&
  !i.done &&
  ["task", "update"].includes(i.kind) &&
  /\b(blocked|blocker|waiting for|needs input)\b/i.test(
    i.title + " " + i.notes,
  );
export function week(items, sessions, now = Date.now()) {
  const recent = (t) =>
    Date.parse(t) >= now - 7 * 86400000 && Date.parse(t) <= now;
  const counts = new Map();
  for (const s of sessions.filter((x) => recent(x.last)))
    counts.set(s.source, (counts.get(s.source) || 0) + 1);
  return {
    counts: [...counts],
    done: items.filter((i) => i.done && recent(i.completedAt)),
    delayed: items.filter(
      (i) =>
        !i.archived && !i.done && i.kind === "task" && Date.parse(i.due) < now,
    ),
    decisions: items.filter((i) => i.kind === "decision" && recent(i.created)),
  };
}
