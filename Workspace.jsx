import { useState } from "react";
import {
  Sunrise,
  CheckCheck,
  Archive,
  Inbox,
  Radio,
  Clock3,
  ArrowUpRight,
  ChevronRight,
  Undo2,
  Star,
} from "lucide-react";
import { category, lane, categories } from "./brief.mjs";
const when = (t) =>
  new Date(t).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export function Digest({ brief, go, edit, review }) {
  const { open, late, dueToday, actions, completed, changes, sessions } = brief;
  const focus = open[0];
  const stats = [
    [Clock3, "Overdue", late, "warm"],
    [Sunrise, "Due today", dueToday, "purple"],
    [Inbox, "Needs action", actions, "blue"],
    [CheckCheck, "Done today", completed, "green"],
  ];
  const [view, choose] = useState("");
  const selected = stats.find((x) => x[1] === view);
  return (
    <section className="digest">
      <header>
        <Sunrise />
        <h2>Daily briefing</h2>
        <button onClick={() => go("Assistants")}>
          {sessions.length} {sessions.length === 1 ? "session" : "sessions"}{" "}
          today <ArrowUpRight />
        </button>
      </header>
      <div className="stats">
        {stats.map(([Icon, label, rows, color]) => (
          <button
            key={label}
            className={color}
            aria-expanded={view === label}
            onClick={() => choose(view === label ? "" : label)}
          >
            <Icon />
            <b>{rows.length}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      {selected ? (
        <div className="peek">
          {selected[2].length ? (
            selected[2].map((i) => (
              <button key={i.id} onClick={() => edit(i)}>
                {i.title}
                <ChevronRight />
              </button>
            ))
          ) : (
            <p>Nothing in this group today.</p>
          )}
        </div>
      ) : (
        <div className="focusline">
          {focus ? (
            <button onClick={() => edit(focus)}>
              <Star />
              <span>
                <strong>
                  {late.length
                    ? "Overdue"
                    : dueToday.length
                      ? "Due today"
                      : focus.priority === "High"
                        ? "High priority"
                        : "Start here"}
                </strong>{" "}
                {focus.title}
              </span>
              <ChevronRight />
            </button>
          ) : (
            <span>You’re caught up on tasks.</span>
          )}
          {actions.length > 0 && (
            <button onClick={review}>
              <Inbox />
              <span>
                Review {actions.length}{" "}
                {actions.length === 1 ? "message" : "messages"} flagged for
                action
              </span>
              <ChevronRight />
            </button>
          )}
          {changes.length > 0 && (
            <button onClick={() => edit(changes[0])}>
              <Radio />
              <span>
                <strong>Latest · {changes[0].source}</strong> {changes[0].title}
              </span>
              <ChevronRight />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
export function Mailbox({ items, edit, save, filter: controlled, onFilter }) {
  const [localFilter, setLocalFilter] = useState(controlled || "Inbox"),
    [source, S] = useState("All sources"),
    [term, Q] = useState("");
  const filter = onFilter ? controlled : localFilter;
  const F = onFilter ?? setLocalFilter;
  const all = items.filter((x) => x.kind === "message");
  const rows = all.filter(
    (x) =>
      (source === "All sources" || x.source === source) &&
      (x.title + " " + x.notes)
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const matches = (x, k) => (k === "Inbox" ? !x.archived : lane(x) === k);
  const visible = rows
    .filter((x) => matches(x, filter))
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  return (
    <section className="mail">
      <div className="filters">
        <input
          type="search"
          value={term}
          aria-label="Search inbox"
          placeholder="Search subject or sender"
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Filter by source"
          value={source}
          onChange={(e) => S(e.target.value)}
        >
          {["All sources", ...new Set(all.map((x) => x.source))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {["Inbox", ...categories, "Archived"].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => F(k)}>
            {k} <b>{rows.filter((x) => matches(x, k)).length}</b>
          </button>
        ))}
      </div>
      {visible.map((m) => (
        <div className="row" key={m.id}>
          <button className="label" onClick={() => edit(m)}>
            <small>
              {m.source} · {when(m.created)} · imported
            </small>
            <strong>{m.title}</strong>
            <small>{m.notes}</small>
          </button>
          <select
            aria-label={"Category for " + m.title}
            value={m.triage || "Automatic"}
            onChange={(e) => save({ ...m, triage: e.target.value })}
          >
            <option value="Automatic">
              {category({ ...m, triage: "Automatic" })} · auto
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            title={m.archived ? "Restore" : "Archive"}
            aria-label={m.archived ? "Restore" : "Archive"}
            onClick={() => save({ ...m, archived: !m.archived })}
          >
            {m.archived ? <Undo2 /> : <Archive />}
          </button>
        </div>
      ))}
      {!visible.length && (
        <div className="empty">
          <Inbox />
          No messages in this view.
        </div>
      )}
      <p>
        Automatic labels use subject keywords. Archiving only changes Orbit.
      </p>
    </section>
  );
}
export function Sessions({ sessions, items, projects, edit }) {
  const [scope, setScope] = useState("All projects");
  const agents = ["Codex", "Claude Code", "Antigravity"];
  const inScope = (s) => scope === "All projects" || s.project === scope;
  const records = items.filter(
    (i) =>
      inScope(i) &&
      ["update", "decision"].includes(i.kind) &&
      agents.includes(i.source),
  );
  const events = sessions.filter(inScope);
  return (
    <>
      <section>
        <header>
          <Radio />
          <h2>Assistant activity</h2>
          <select
            className="scope"
            aria-label="Filter projects"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option>All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </header>
        {agents.map((a) => {
          const last = events.find((x) => x.source === a),
            update = records.find((x) => x.source === a);
          return (
            <div key={a} className="row assistant-row">
              <span className="badge update">
                <Radio />
              </span>
              <div className="label">
                <strong>{a}</strong>
                <small>
                  {last
                    ? (last.phase === "Stop"
                        ? "Last reply"
                        : "Session started") +
                      " · " +
                      when(last.last)
                    : "No session events yet"}
                </small>
              </div>
              <span>
                {events.filter((x) => x.source === a).length}{" "}
                {events.filter((x) => x.source === a).length === 1
                  ? "session"
                  : "sessions"}
              </span>
              {update && (
                <button onClick={() => edit(update)}>
                  Latest note <ArrowUpRight />
                </button>
              )}
            </div>
          );
        })}
        <p>
          Project hooks record session timing only. Use orbit_record for a
          decision or handoff. See MCP.md to enable another folder.
        </p>
      </section>
      <section>
        <header>
          <Clock3 />
          <h2>Recent sessions</h2>
        </header>
        {events.map((s) => (
          <div className="row" key={s.session}>
            <div className="label">
              <strong>
                {s.source} · {projects.find((p) => p.id === s.project)?.title}
              </strong>
              <small>First seen {when(s.first)}</small>
            </div>
            <span>
              {s.phase === "Stop" ? "Reply finished" : "Started"} ·{" "}
              {when(s.last)}
            </span>
          </div>
        ))}
        {!events.length && (
          <p>
            Start a new assistant session in a configured project to see its
            activity.
          </p>
        )}
      </section>
      <section>
        <header>
          <Radio />
          <h2>Handoffs and decisions</h2>
        </header>
        {records.map((i) => (
          <button className="row handoff" key={i.id} onClick={() => edit(i)}>
            <span className="label">
              <strong>{i.title}</strong>
              <small>
                {i.source} · {when(i.updated)}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!records.length && <p>No handoffs yet.</p>}
      </section>
    </>
  );
}
