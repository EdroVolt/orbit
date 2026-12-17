import { useEffect, useRef, useState } from "react";
import { Button } from "./button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";
import { category } from "./brief.mjs";
import { week, blocked } from "./focus.mjs";
import { paletteActions } from "./ui";
import "./planner.css";
const when = (t) =>
  new Date(t).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
function readDraft(key) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function LinkedRow({ url, children }) {
  let href;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password)
      href = parsed.href;
  } catch {
    /* Render a plain row. */
  }
  return href ? (
    <a className="row" href={href} target="_blank" rel="noreferrer">
      {children} ↗
    </a>
  ) : (
    <div className="row">{children}</div>
  );
}
export function Recovery() {
  const [failure, setFailure] = useState("");
  let keys;
  try {
    keys = Object.keys(localStorage).filter((k) =>
      k.startsWith("orbit.rejected."),
    );
  } catch {
    return (
      <p role="status">
        Storage unavailable. Allow site storage to recover offline drafts.
      </p>
    );
  }
  return keys.map((k) => {
    const id = k.slice("orbit.rejected.".length),
      source = "orbit.capture." + id;
    return (
      <section className="planner" key={k}>
        <h2>Recover offline task</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              localStorage.setItem(
                source,
                e.currentTarget.elements.namedItem("title").value.trim(),
              );
              localStorage.removeItem(k);
              location.reload();
            } catch {
              setFailure(k);
            }
          }}
        >
          <input
            aria-label="Recover task"
            required
            pattern=".*\S.*"
            name="title"
            maxLength={500}
            defaultValue={readDraft(source)}
          />
          <Button>Retry</Button>
          {failure === k && (
            <p role="alert">
              Storage unavailable. Copy the title before leaving.
            </p>
          )}
        </form>
      </section>
    );
  });
}
export function Controls({ plan, mutate }) {
  const [posting, setPosting] = useState(false);
  if (!plan) return null;
  const submit = (path) => async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (posting) return;
    setPosting(true);
    try {
      if (await mutate(path, "POST", Object.fromEntries(new FormData(form))))
        form.reset();
    } finally {
      setPosting(false);
    }
  };
  return (
    <section className="planner">
      <h2>Recurring tasks</h2>
      <p>
        Created at the selected time on the host PC. Missed runs catch up the
        same day.
      </p>
      <form onSubmit={submit("rules")}>
        <input
          required
          maxLength={200}
          name="title"
          aria-label="Recurring task"
          placeholder="Plan the day"
        />
        <select name="days" aria-label="Repeat">
          <option>Weekdays</option>
          <option>Daily</option>
          <option>Monday</option>
        </select>
        <input
          name="time"
          aria-label="At"
          type="time"
          required
          defaultValue="09:00"
        />
        <Button disabled={posting}>Add routine</Button>
      </form>
      {plan.rules.map((r) => (
        <div className="row" key={r.id}>
          <div className="label">
            <strong>{r.title}</strong>
            <small>
              {r.days} · {r.time}
            </small>
          </div>
          <button onClick={() => mutate("rules/" + r.id, "DELETE", {})}>
            Stop routine
          </button>
        </div>
      ))}
      <h2>Quiet hours</h2>
      <p>Use equal times to turn off. Alerts over an hour old expire.</p>
      <form key={plan.hours.start + plan.hours.end} onSubmit={submit("quiet")}>
        {["start", "end"].map((k) => (
          <label key={k}>
            {k}{" "}
            <input type="time" required name={k} defaultValue={plan.hours[k]} />
          </label>
        ))}
        <Button disabled={posting}>Save hours</Button>
      </form>
      <h2>Latest local snapshot</h2>
      <p>{plan.backup} · Recovery steps in README.md</p>
      {plan.retentionError && (
        <p role="alert">
          Older snapshots could not be removed. Check disk space and file
          permissions.
        </p>
      )}
    </section>
  );
}
export function Insights({ items, sessions, feeds, edit }) {
  const { done, decisions, delayed, counts } = week(items, sessions);
  return (
    <>
      <section className="planner">
        <h2>Last seven days</h2>
        <div className="metrics">
          {[
            [done.length, "Tasks finished"],
            [decisions.length, "Decisions"],
            [delayed.length, "Overdue now"],
          ].map(([n, k]) => (
            <div key={k}>
              <b>{n}</b>
              {k}
            </div>
          ))}
        </div>
        <p>
          {counts.map(([agent, n]) => agent + " · " + n).join("  /  ") ||
            "No assistant sessions this week"}
        </p>
        {[...delayed, ...done].slice(0, 10).map((i) => (
          <button className="row" key={i.id} onClick={() => edit(i)}>
            {i.done ? "✓" : "Overdue ·"} {i.title}
          </button>
        ))}
      </section>
      {!Object.keys(feeds).length && (
        <section>
          <p>
            GitHub and Trello feeds are optional. See README.md to connect them.
          </p>
        </section>
      )}
      {Object.entries(feeds).map(([name, f]) => (
        <section key={name}>
          <h2>{name}</h2>
          <p>
            {f.error
              ? f.limited
                ? "Rate limit reached · data may be stale"
                : "Refresh failed · data may be stale"
              : f.limited
                ? "Rate limit reached · partial update"
                : f.partial
                  ? "Partial update"
                  : "Updated"}{" "}
            {f.updated && when(f.updated)}
          </p>
          {f.rows?.map((r, index) => (
            <LinkedRow key={JSON.stringify([r.url, index])} url={r.url}>
              <div className="label">
                <strong>{r.title}</strong>
                <small>{r.detail}</small>
              </div>
            </LinkedRow>
          ))}
          {!f.error && !f.partial && !f.limited && !f.rows?.length && (
            <p>No open items</p>
          )}
        </section>
      ))}
    </>
  );
}
export function Suggestions({ items, edit }) {
  const rows = items.filter(blocked).slice(0, 5);
  return rows.length ? (
    <section>
      <h2>Possible blockers</h2>
      {rows.map((i) => (
        <div key={i.id} className="row">
          <button className="label" onClick={() => edit(i)}>
            {i.title}
          </button>
          {i.kind === "update" && (
            <button
              onClick={() =>
                edit({
                  kind: "task",
                  title: ("Follow up · " + i.title).slice(0, 500),
                  project: i.project,
                  notes: "",
                  due: "",
                })
              }
            >
              Draft task
            </button>
          )}
        </div>
      ))}
    </section>
  ) : null;
}
export function Views({ items, go, row }) {
  const [mode, setMode] = useState("List");
  const projects = items.filter((i) => i.kind === "project");
  return (
    <>
      <div className="tabs">
        {["List", "Board", "Timeline"].map((k) => (
          <button key={k} aria-pressed={k === mode} onClick={() => setMode(k)}>
            {k}
          </button>
        ))}
      </div>
      {mode === "List" ? (
        <section>{projects.map(row)}</section>
      ) : mode === "Timeline" ? (
        <section>
          <h2>Project deadlines</h2>
          {items
            .filter((i) => i.project && i.kind === "task" && i.due && !i.done)
            .sort((a, b) => Date.parse(a.due) - Date.parse(b.due))
            .map(row)}
          <p>Only open project tasks with dates appear here.</p>
        </section>
      ) : (
        <div className="lanes">
          {projects.map((p) => (
            <section key={p.id}>
              <button onClick={() => go(p.id)}>
                <strong>{p.title} ↗</strong>
              </button>
              {items
                .filter(
                  (i) => i.project === p.id && i.kind === "task" && !i.done,
                )
                .map(row)}
            </section>
          ))}
        </div>
      )}
      {!projects.length && <p>Add your first project to get started.</p>}
    </>
  );
}
export function Related({ api, items, query, edit, morning = false }) {
  const [ids, set] = useState(null),
    [state, status] = useState("");
  const pending = useRef(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );
  async function ask() {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    status("Ranking…");
    try {
      const next = await api(
        "related",
        "POST",
        { query: query.slice(0, 500), morning },
        controller.signal,
      );
      if (pending.current !== controller) return;
      set(next);
      status("");
    } catch (e) {
      if (e?.name === "AbortError" || pending.current !== controller) return;
      status("Local model unavailable or busy. Try again.");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }
  const matches = items
    .filter(
      (x) => ids?.includes(x.id) && (!morning || (!x.archived && !x.done)),
    )
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  return (
    <div>
      <Button disabled={state === "Ranking…"} onClick={ask}>
        {morning
          ? "Find follow-ups with local AI"
          : "Find related records with local AI"}
      </Button>
      <p role="status">
        {state || (ids && !matches.length ? "No close matches" : "")}
      </p>
      {matches.map((i) => (
        <button key={i.id} className="row" onClick={() => edit(i)}>
          <div className="label">
            <strong>{i.title}</strong>
            <small>
              {i.source} · {i.notes?.slice(0, 140)}
            </small>
          </div>
        </button>
      ))}
    </div>
  );
}
export function Agenda({ brief, edit, features, api, items }) {
  const [visible, toggle] = useState(() => {
    try {
      return localStorage.agenda !== "hidden";
    } catch {
      return true;
    }
  });
  const meetings = features.meetings;
  const start = (i) =>
    Date.parse(
      i.due || (i.notes?.length === 10 ? i.notes + "T00:00" : i.notes),
    );
  const schedule = [...meetings, ...brief.dueToday].sort(
    (a, b) => start(a) - start(b),
  );
  const waiting = brief.messages.filter((i) => category(i) === "Waiting");
  return (
    <section className="planner">
      <header>
        <h2>Schedule</h2>
        <button
          onClick={() => {
            try {
              localStorage.agenda = visible ? "hidden" : "shown";
            } catch {
              /* Session-only preference. */
            }
            toggle(!visible);
          }}
        >
          {visible ? "Hide schedule" : "Show schedule"}
        </button>
      </header>
      {visible && (
        <>
          <p>
            {features.calendarError
              ? "Calendar unavailable"
              : meetings.length +
                (meetings.length === 1
                  ? " upcoming meeting"
                  : " upcoming meetings")}{" "}
            · {waiting.length} waiting
          </p>
          {features.ai && (
            <Related
              key={brief.open[0]?.title}
              morning
              api={api}
              items={items}
              edit={edit}
              query={
                "Urgent deadlines, requests for review, pending decisions and blockers for " +
                (brief.open[0]?.title || "today")
              }
            />
          )}
          {schedule.slice(0, 6).map((i) =>
            i.kind === "message" && i.source === "Calendar" ? (
              <LinkedRow key={i.id} url={i.url}>
                <small>
                  {i.notes?.length === 10 ? i.notes : when(i.notes)}
                </small>
                {i.title}
              </LinkedRow>
            ) : (
              <button className="row" key={i.id} onClick={() => edit(i)}>
                <small>{when(i.due || i.notes)}</small>
                {i.title}
              </button>
            ),
          )}
        </>
      )}
    </section>
  );
}
export function Palette({
  open,
  pages,
  projects = [],
  items = [],
  go,
  add,
  edit,
  toggleTheme,
  syncNow,
  close,
}) {
  const [term, set] = useState("");
  const [selected, setSelected] = useState(0);
  const listRef = useRef(null);
  const actions = open
    ? paletteActions({
        pages,
        projects,
        items,
        term,
        go,
        add,
        edit,
        toggleTheme,
        syncNow,
      })
    : [];
  const active = actions.length ? Math.min(selected, actions.length - 1) : 0;
  const dismiss = () => {
    set("");
    setSelected(0);
    close();
  };
  const choose = (fn) => {
    dismiss();
    fn();
  };
  useEffect(() => {
    if (!open || !listRef.current) return;
    const node = listRef.current.children[active];
    node?.scrollIntoView?.({ block: "nearest" });
  }, [active, open]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent data-palette="true" className="palette">
        <DialogHeader>
          <div>
            <DialogTitle>Command palette</DialogTitle>
            <DialogDescription>
              Jump to pages, projects, records, or actions.
            </DialogDescription>
          </div>
        </DialogHeader>
        <input
          autoFocus
          role="combobox"
          aria-expanded={open}
          aria-controls="palette-listbox"
          placeholder="Type a page, project, task, or action…"
          aria-label="Command"
          aria-activedescendant={
            actions[active] ? "palette-opt-" + active : undefined
          }
          value={term}
          onChange={(e) => {
            set(e.target.value);
            setSelected(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && actions.length) {
              e.preventDefault();
              setSelected((active + 1) % actions.length);
            } else if (e.key === "ArrowUp" && actions.length) {
              e.preventDefault();
              setSelected((active - 1 + actions.length) % actions.length);
            } else if (e.key === "Enter" && actions.length) {
              e.preventDefault();
              choose(actions[active].run);
            }
          }}
        />
        <div
          id="palette-listbox"
          ref={listRef}
          className="palette-list"
          role="listbox"
          aria-label="Commands"
        >
          {actions.map((cmd, idx) => (
            <button
              id={"palette-opt-" + idx}
              type="button"
              role="option"
              aria-selected={idx === active}
              className={"row palette-item" + (idx === active ? " active" : "")}
              key={cmd.id}
              onMouseEnter={() => setSelected(idx)}
              onClick={() => choose(cmd.run)}
            >
              <span className="label">{cmd.label}</span>
              <span className="palette-group">{cmd.group}</span>
            </button>
          ))}
          {!actions.length && <p className="empty">No matching commands.</p>}
        </div>
        <div className="palette-foot">
          <small>↑↓ navigate · Enter run · Esc close</small>
          <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
