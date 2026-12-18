// Shared task briefing and inbox triage classification.
export const categories = ["Action", "Waiting", "FYI"];
export function category(m) {
  if (categories.includes(m.triage)) return m.triage;
  if (/\b(waiting for|awaiting|pending response|on hold)\b/i.test(m.title))
    return "Waiting";
  if (
    /\b(action required|please (review|confirm|reply|sign)|due today|needs? your|review requested|approval required|failed|urgent|deadline|past due|security alert|requires your|payment due)\b|\?\s*$/i.test(
      m.title,
    )
  )
    return "Action";
  return "FYI";
}
export const lane = (m) => (m.archived ? "Archived" : category(m));
export function briefing(items, sessions = [], now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const today = (t) => Date.parse(t) >= +start && Date.parse(t) < +end;
  const byDate = (a, b) => Date.parse(b.updated) - Date.parse(a.updated);
  const tasks = items.filter((x) => x.kind === "task");
  const due = (x) => Date.parse(x.due) || Infinity;
  const overdue = (x) => due(x) < +now;
  const rank = (x) =>
    overdue(x) ? 0 : today(x.due) ? 1 : x.priority === "High" ? 2 : 3;
  const open = tasks
    .filter((x) => !x.done)
    .sort((a, b) => rank(a) - rank(b) || due(a) - due(b) || byDate(a, b));
  const messages = items
    .filter((x) => x.kind === "message" && !x.archived)
    .sort(
      (a, b) =>
        Number(category(b) === "Action") - Number(category(a) === "Action") ||
        Date.parse(b.created) - Date.parse(a.created),
    );
  const recent = items
    .filter((i) => ["decision", "update"].includes(i.kind))
    .sort(byDate);
  return {
    open,
    messages,
    recent,
    late: open.filter(overdue),
    dueToday: open.filter((x) => !overdue(x) && today(x.due)),
    actions: messages.filter((m) => category(m) === "Action"),
    completed: tasks.filter((x) => x.done && today(x.completedAt)),
    changes: recent.filter((x) => today(x.updated)),
    sessions: sessions.filter((x) => today(x.last)),
  };
}
