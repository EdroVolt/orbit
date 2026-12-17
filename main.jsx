import { useState, useEffect, useCallback } from "react";
import {
  Agenda,
  Related,
  Controls,
  Recovery,
  Insights,
  Palette,
  Suggestions,
  Views,
} from "./Planner";
import { search } from "./focus.mjs";
import { ChartColumn } from "lucide-react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  Inbox,
  Folder,
  CheckCircle2,
  Circle,
  Plus,
  Search,
  Orbit,
  Radio,
  ArrowUpRight,
  Scale,
  LayoutDashboard,
  Clock3,
  Plug,
  Bell,
  Trash2,
  X,
  RefreshCw,
  ChevronRight,
  Menu,
} from "lucide-react";
import { Button } from "./button";
import { Digest, Mailbox, Sessions } from "./Workspace";
import { briefing } from "./brief.mjs";
import "@fontsource-variable/inter";
import "./style.css";
const kinds = {
  task: "Tasks",
  project: "Projects",
  decision: "Decisions",
  update: "Updates",
  message: "Inbox",
};
const icons = {
  Today: LayoutDashboard,
  Tasks: CheckCircle2,
  Inbox,
  Projects: Folder,
  Decisions: Scale,
  Updates: Radio,
  Assistants: Orbit,
  Insights: ChartColumn,
  Connections: Plug,
};
const names = {
  task: "task",
  project: "project",
  decision: "decision",
  update: "update",
  message: "message",
};
const date = (v, options) =>
  new Date(v).toLocaleString(
    "en-US",
    options || {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    },
  );
async function api(path, method = "GET", body, signal) {
  const r = await fetch("/api/" + path, {
    method,
    signal,
    ...(method !== "GET" && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!r.ok)
    throw Object.assign(Error((await r.text()).slice(0, 100)), {
      status: r.status,
    });
  return r.json();
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
function Landscape() {
  return (
    <svg
      className="art"
      viewBox="0 0 780 180"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="1" y2=".35">
          <stop stopColor="#28224d" />
          <stop offset=".65" stopColor="#6557bd" />
          <stop offset="1" stopColor="#de9ec7" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff5cf" />
          <stop offset="1" stopColor="#ffa489" />
        </linearGradient>
      </defs>
      <rect width="780" height="180" fill="url(#sky)" />
      {Array.from({ length: 68 }, (_, i) => (
        <circle
          key={i}
          cx={310 + ((i * 71) % 470)}
          cy={(i * i * 17) % 130}
          r={i % 4 === 0 ? 1 : 0.5}
          fill="#fff9"
        />
      ))}
      <circle cx="639" cy="92" r="52" fill="url(#sun)" />
      {[79, 105, 134].map((r) => (
        <circle
          key={r}
          cx="639"
          cy="92"
          r={r}
          fill="none"
          stroke="#ffffff33"
          strokeWidth=".7"
        />
      ))}
      <path
        fill="#8972cf"
        d="M250 180L480 92 523 109 580 85 639 110 735 69 780 83V180"
      />
      <path
        fill="#55469c"
        d="M290 180L452 115 524 131 603 104 663 123 780 76V180"
      />
      <path fill="#393272" d="M320 180L480 137 571 150 705 103 780 128V180" />
      <path fill="#241f50" d="M405 180Q550 165 628 146T780 112V180" />
      <ellipse
        cx="639"
        cy="92"
        rx="201"
        ry="40"
        transform="rotate(-19 639 92)"
        fill="none"
        stroke="#fff8"
        strokeWidth=".8"
      />
      <circle cx="510" cy="165" r="4" fill="white" />
    </svg>
  );
}
function route() {
  const path = location.hash.slice(1).toLowerCase();
  return (
    Object.keys(icons).find((k) => k.toLowerCase() === path) ||
    (["cancelled", "connected", "failed", "credential-error"].includes(path)
      ? "Connections"
      : "Today")
  );
}
function App() {
  const [features, setFeatures] = useState({ meetings: [] });
  const [palette, showPalette] = useState(false),
    [plan, setPlan] = useState(null),
    [feeds, setFeeds] = useState({});
  const [items, set] = useState([]),
    [page, P] = useState(route),
    [q, Q] = useState(""),
    [draft, D] = useState(null),
    [dark, T] = useState(() => {
      try {
        if (localStorage.theme) return localStorage.theme === "dark";
      } catch {
        /* Use the system preference when storage is blocked. */
      }
      return matchMedia("(prefers-color-scheme:dark)").matches;
    }),
    [err, E] = useState(""),
    [syncErr, setSyncErr] = useState(""),
    [status, S] = useState({}),
    [accounts, A] = useState({}),
    [sessions, setSessions] = useState([]),
    [mailView, setMailView] = useState("Inbox"),
    [mobile, M] = useState(false),
    [push, B] = useState(false),
    [testTime, setTestTime] = useState(""),
    [busy, W] = useState(false);
  const load = useCallback(async () => {
    let issue = "";
    try {
      for (const key of Object.keys(localStorage).filter((k) =>
        k.startsWith("orbit.capture."),
      )) {
        const id = key.slice("orbit.capture.".length);
        const title = localStorage.getItem(key);
        if (localStorage.getItem("orbit.rejected." + id)) {
          issue = "A draft needs recovery in Connections.";
          continue;
        }
        if (title)
          try {
            if ((await api("capture", "POST", { id, title })).id === id)
              localStorage.removeItem(key);
          } catch (e) {
            if ([400, 413, 422].includes(e.status)) {
              localStorage.setItem("orbit.rejected." + id, "yes");
              issue = "A draft needs recovery in Connections.";
            } else if (!issue) issue = "Offline task pending. Will retry.";
          }
      }
    } catch {
      issue = "Device storage unavailable";
    }
    set(await api("items"));
    await Promise.all(
      [
        ["plan", setPlan],
        ["features", setFeatures],
        ["watch", setFeeds],
        ["status", S],
        ["accounts", A],
        ["activity", setSessions],
      ].map(async ([path, store]) => {
        try {
          store(await api(path));
        } catch {
          if (!issue) issue = "Could not refresh " + path;
        }
      }),
    );
    setSyncErr(issue);
  }, []);
  const run = useCallback(async (fn) => {
    try {
      E("");
      await fn();
    } catch (e) {
      E(e.message);
    }
  }, []);
  useEffect(() => {
    const navigate = () => {
      P(route());
      Q("");
      D(null);
      M(false);
      setMailView("Inbox");
    };
    const shortcut = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("[role=dialog],dialog[open]:not(.palette)")
      ) {
        e.preventDefault();
        const field = document.querySelector("dialog.palette[open] input");
        if (field) {
          field.focus();
          field.select();
        } else showPalette(true);
      }
    };
    window.addEventListener("popstate", navigate);
    window.addEventListener("keydown", shortcut);
    load().catch(() => setSyncErr("Server unavailable"));
    const i = setInterval(
      () => load().catch(() => setSyncErr("Server unavailable")),
      15000,
    );
    navigator.serviceWorker?.ready.then(async (r) =>
      B(!!(await r.pushManager?.getSubscription())),
    );
    return () => {
      clearInterval(i);
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("keydown", shortcut);
    };
  }, [load]);
  const of = (k) => items.filter((i) => i.kind === k),
    projects = of("project"),
    current = projects.find((i) => i.id === page),
    tasks = of("task").sort(
      (a, b) =>
        (Date.parse(a.due) || Infinity) - (Date.parse(b.due) || Infinity),
    ),
    brief = briefing(items, sessions),
    { open, messages, recent } = brief,
    today = page === "Today" && !q,
    kind = Object.keys(kinds).find((k) => kinds[k] === page);
  const go = (p) => {
    const target = Object.hasOwn(icons, p) ? p : "Projects";
    if (location.hash !== "#" + target.toLowerCase())
      history.pushState(null, "", "#" + target.toLowerCase());
    window.scrollTo(0, 0);
    setMailView("Inbox");
    P(p);
    Q("");
    M(false);
    E("");
  };
  const add = (k = "task") =>
    D({ kind: k, title: "", notes: "", project: current?.id || "", due: "" });
  const save = (i) =>
    run(async () => {
      await api("items" + (i.id ? "/" + i.id : ""), i.id ? "PATCH" : "POST", i);
      D(null);
      await load();
    });
  const reminder = () =>
    run(async () => {
      if (!window.PushManager || !window.Notification)
        throw Error(
          "Install Orbit on your home screen and use HTTPS to enable push.",
        );
      if (!push && (await Notification.requestPermission()) !== "granted")
        throw Error("Allow notifications in your browser settings.");
      const r = await navigator.serviceWorker.ready,
        s = await r.pushManager.getSubscription();
      if (push && s) {
        await api("push", "DELETE", { endpoint: s.endpoint });
        await s.unsubscribe();
        B(false);
      } else {
        const sub =
          s ||
          (await r.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: (await api("push")).key,
          }));
        await api("push", "POST", sub);
        B(true);
      }
    });
  function row(i) {
    const Icon = icons[kinds[i.kind]],
      p = projects.find((x) => x.id === i.project);
    return (
      <div className="row" key={i.id}>
        {i.kind === "task" ? (
          <button
            aria-label={i.done ? "Reopen" : "Complete"}
            onClick={() => save({ ...i, done: !i.done })}
          >
            {i.done ? <CheckCircle2 /> : <Circle />}
          </button>
        ) : (
          <span className={"badge " + i.kind}>
            <Icon />
          </span>
        )}
        <button
          className="label"
          onClick={() => (i.kind === "project" ? go(i.id) : D(i))}
        >
          <strong className={i.done ? "line-through opacity-60" : ""}>
            {i.title}
          </strong>
          <small>
            {[
              p?.title,
              i.kind === "task" && i.priority === "High" ? "High priority" : "",
              i.source,
              i.kind === "task"
                ? i.due
                  ? date(i.due)
                  : "No reminder"
                : date(i.updated, { day: "numeric", month: "short" }),
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </small>
        </button>
        {i.due && !i.done && (
          <Clock3 className={Date.parse(i.due) < Date.now() ? "late" : ""} />
        )}
        <button aria-label="Edit" onClick={() => D(i)}>
          {i.kind === "project" ? "Edit" : <ChevronRight />}
        </button>
      </div>
    );
  }
  function card(name, list, empty, k, link) {
    const Icon = icons[link || name] || Orbit;
    return (
      <section>
        <header>
          <Icon />
          <h2>{name}</h2>
          {link ? (
            <button onClick={() => go(link)}>
              View all <ArrowUpRight />
            </button>
          ) : (
            k && (
              <button onClick={() => add(k)}>
                <Plus /> Add
              </button>
            )
          )}
        </header>
        {list.length ? (
          list.map(row)
        ) : (
          <div className="empty">
            <Icon />
            <p>{empty}</p>
            {k && <button onClick={() => add(k)}>+ New {names[k]}</button>}
          </div>
        )}
      </section>
    );
  }
  const nav = (p) => {
    let Icon = icons[p];
    return (
      <button
        key={p}
        className={page === p ? "active" : ""}
        onClick={() => go(p)}
      >
        <Icon />
        {p}
        {p === "Inbox" && !!messages.length && <em>{messages.length}</em>}
      </button>
    );
  };
  const field = (key, v) => D({ ...draft, [key]: v });
  return (
    <div className={"app " + (dark ? "dark" : "")}>
      {palette && (
        <Palette
          pages={Object.keys(icons)}
          go={go}
          add={add}
          close={() => showPalette(false)}
        />
      )}
      {mobile && <div className="shade" onClick={() => M(false)} />}
      <aside className={mobile ? "show" : ""}>
        <b>
          <Orbit /> Orbit
        </b>
        <small>Workspace</small>
        {Object.keys(icons).slice(0, -1).map(nav)}
        <small>
          My projects{" "}
          <button
            aria-label="Add project"
            onClick={() => {
              M(false);
              add("project");
            }}
          >
            <Plus />
          </button>
        </small>
        {projects.map((p, i) => (
          <button
            key={p.id}
            className={page === p.id ? "active" : ""}
            onClick={() => go(p.id)}
          >
            <i
              style={{ background: ["#9175ff", "#41bfaa", "#eea052"][i % 3] }}
            />
            {p.title}
          </button>
        ))}
        <footer>
          {nav("Connections")}
          <div>
            <span>AE</span> Ahmed Edreeso
          </div>
        </footer>
      </aside>
      <main>
        <nav>
          <button className="hamb" aria-label="Menu" onClick={() => M(true)}>
            <Menu />
          </button>
          <label>
            <Search />
            <input
              type="search"
              aria-label="Search workspace"
              placeholder="Search"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          <button
            aria-label="Toggle theme"
            onClick={() => {
              try {
                localStorage.theme = dark ? "light" : "dark";
              } catch {
                E("Theme will only apply until reload");
              }
              T(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button aria-label="Reminders" onClick={() => go("Connections")}>
            <Bell />
          </button>
          <Button onClick={() => add(kind || "task")}>
            <Plus />
            New {names[kind || "task"]}
          </Button>
        </nav>
        <article>
          {(err || syncErr) && !draft && (
            <p role="alert">{[err, syncErr].filter(Boolean).join(" · ")}</p>
          )}
          {today ? (
            <>
              <div className="hero">
                <Landscape />
                <div>
                  <time>
                    {date(Date.now(), {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </time>
                  <h1>
                    Good{" "}
                    {new Date().getHours() < 12
                      ? "morning"
                      : new Date().getHours() < 18
                        ? "afternoon"
                        : "evening"}
                    , Ahmed
                  </h1>
                  <p>
                    {open.length} open tasks &nbsp; · &nbsp; {messages.length}{" "}
                    inbox items
                  </p>
                </div>
              </div>
              <Agenda
                brief={brief}
                edit={D}
                features={features}
                api={api}
                items={items}
              />
              <Digest
                brief={brief}
                go={go}
                edit={D}
                review={() => {
                  go("Inbox");
                  setMailView("Action");
                }}
              />
              <div className="gridview">
                <div>
                  {card(
                    "Up next",
                    open.slice(0, 6),
                    "Your task list is clear.",
                    "task",
                    "Tasks",
                  )}
                  {card(
                    "Recent activity",
                    recent.slice(0, 4),
                    "Capture a decision or an assistant update.",
                    "decision",
                  )}
                </div>
                <div>
                  {card(
                    "Projects",
                    projects.slice(0, 4),
                    "Group tasks and decisions by project.",
                    "project",
                    "Projects",
                  )}
                  {card(
                    "Inbox",
                    messages.slice(0, 4),
                    "No messages to review.",
                    null,
                    "Inbox",
                  )}
                  <button className="connect" onClick={() => go("Connections")}>
                    <Plug /> Manage connections <ChevronRight />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <h1>{q ? "Search results" : current?.title || page}</h1>
              {q ? (
                <>
                  {features.ai && (
                    <Related
                      key={q}
                      api={api}
                      items={items}
                      query={q}
                      edit={D}
                    />
                  )}{" "}
                  {card("Workspace", search(items, q), "No matches")}
                </>
              ) : page === "Insights" ? (
                <Insights
                  items={items}
                  sessions={sessions}
                  feeds={feeds}
                  edit={D}
                />
              ) : page === "Projects" ? (
                <Views items={items} go={go} row={row} />
              ) : page === "Inbox" ? (
                <>
                  <Suggestions items={items} edit={D} />
                  <Mailbox
                    items={items}
                    save={save}
                    edit={D}
                    filter={mailView}
                    onFilter={setMailView}
                  />
                </>
              ) : page === "Assistants" ? (
                <>
                  <Suggestions items={items} edit={D} />
                  <Sessions
                    sessions={sessions}
                    items={items}
                    projects={projects}
                    edit={D}
                  />
                </>
              ) : current ? (
                <>
                  <p>{current.notes}</p>
                  <Button onClick={() => add("update")}>Write handoff</Button>
                  <Button onClick={() => D(current)}>Edit project</Button>
                  {["task", "decision", "update"].map((k) => (
                    <div key={k}>
                      {card(
                        kinds[k],
                        of(k).filter((i) => i.project === page),
                        "Nothing here yet.",
                        k,
                      )}
                    </div>
                  ))}
                </>
              ) : page === "Connections" ? (
                <>
                  <Recovery />
                  <Controls
                    plan={plan}
                    mutate={async (path, method, body) => {
                      try {
                        await api(path, method, body);
                        E("");
                        await load().catch(() => E("Saved. Refresh pending."));
                        return true;
                      } catch (e) {
                        E(e.message);
                        return false;
                      }
                    }}
                  />
                  {accounts.google?.ready &&
                    features.calendarDisabled === false && (
                      <section>
                        <h2>Google Calendar</h2>
                        <p>
                          {features.calendar
                            ? "Reconnect with Gmail only to stop reading events in Orbit. Revoke previous grants in your Google account settings."
                            : "Read upcoming events alongside Gmail headers."}
                        </p>
                        <Button
                          onClick={() =>
                            run(async () =>
                              location.assign(
                                (
                                  await api("connect/google", "POST", {
                                    calendar: !features.calendar,
                                  })
                                ).url,
                              ),
                            )
                          }
                        >
                          {features.calendar
                            ? "Switch to Gmail only"
                            : "Connect Gmail + Calendar"}
                        </Button>
                      </section>
                    )}
                  <section>
                    <header>
                      <Bell />
                      <h2>Task reminders</h2>
                      <button onClick={reminder}>
                        {push ? "Disable" : "Enable"}
                      </button>
                    </header>
                    <p>
                      Set a reminder when editing a task. On iPhone, add Orbit
                      to your Home Screen first.
                    </p>
                    {push && (
                      <p>
                        {testTime ? (
                          <span role="status">
                            Close Orbit now. Your test task is due at {testTime}
                            . Allow up to a minute for delivery.
                          </span>
                        ) : (
                          <Button
                            onClick={() =>
                              run(async () => {
                                const due = new Date(Date.now() + 120000);
                                await api("items", "POST", {
                                  kind: "task",
                                  title: "Verify Orbit notification delivery",
                                  notes:
                                    "Complete this test task after receiving the notification.",
                                  due: due.toISOString(),
                                });
                                setTestTime(due.toLocaleTimeString());
                                await load();
                              })
                            }
                          >
                            Test in 2 minutes
                          </Button>
                        )}
                      </p>
                    )}
                  </section>
                  <section>
                    <header>
                      <Plug />
                      <h2>Read-only feeds</h2>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            W(true);
                            try {
                              S(await api("sync", "POST", {}));
                              await load();
                            } finally {
                              W(false);
                            }
                          })
                        }
                      >
                        <RefreshCw />
                        {busy ? "Syncing" : "Sync now"}
                      </button>
                    </header>
                    {location.hash === "#cancelled" && (
                      <p>Sign-in cancelled. You can try again below.</p>
                    )}
                    {location.hash === "#credential-error" && (
                      <p>
                        Orbit could not save your sign-in. Check access to the
                        system credential store and reconnect.
                      </p>
                    )}
                    {location.hash === "#failed" && (
                      <p>
                        Authorization failed. Check your provider settings and
                        try again.
                      </p>
                    )}
                    {Object.entries(status).map(([k, v]) => {
                      const id =
                        k === "Gmail"
                          ? "google"
                          : k === "Outlook"
                            ? "microsoft"
                            : null;
                      const count = items.filter(
                        (i) => i.kind === "message" && i.source === k,
                      ).length;
                      return (
                        <div className="row" key={k}>
                          <div className="label">
                            <strong>{k}</strong>
                            <small>
                              {count > 0 && v === "Not configured"
                                ? count + " imported · automatic sync off"
                                : v}
                              {plan?.health?.[k]?.success &&
                                " · Last success " +
                                  date(plan.health[k].success)}
                            </small>
                          </div>
                          {id && accounts[id]?.ready && (
                            <button
                              onClick={() =>
                                run(async () => {
                                  const { url } = await api(
                                    "connect/" + id,
                                    "POST",
                                    {},
                                  );
                                  location.assign(url);
                                })
                              }
                            >
                              {accounts[id].connected ? "Reconnect" : "Connect"}{" "}
                              {id === "google" ? "Gmail" : "Microsoft"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <p>
                      Connected feeds refresh every 10 minutes while Orbit is
                      running. Microsoft covers Outlook and selected Teams
                      chats. Slack requires an approved workspace app.
                    </p>
                  </section>
                  <section>
                    <header>
                      <Orbit />
                      <h2>AI assistants</h2>
                    </header>
                    <p>
                      Use the Orbit MCP tools in Codex, Claude Code or
                      Antigravity. Try “Record a short decision in Orbit with
                      the trade-off we discussed.” See MCP.md for setup.
                    </p>
                  </section>
                </>
              ) : (
                <>
                  {card(
                    page,
                    kind === "task" ? open : of(kind),
                    "Nothing here yet.",
                    kind,
                  )}
                  {kind === "task" &&
                    card(
                      "Completed",
                      tasks.filter((i) => i.done),
                      "Completed tasks appear here.",
                    )}
                </>
              )}
            </>
          )}
        </article>
      </main>
      <div className="bottom-tabs" role="navigation" aria-label="Quick access">
        {["Today", "Tasks", "Inbox", "Assistants"].map(nav)}
      </div>
      {draft && (
        <div className="shade modal">
          <form
            role="dialog"
            aria-label="Editor"
            onKeyDown={(e) => e.key === "Escape" && D(null)}
            onSubmit={(e) => {
              e.preventDefault();
              save(draft);
            }}
          >
            <header>
              <h2>
                {draft.id ? "Edit" : "New"} {names[draft.kind]}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  D(null);
                  E("");
                }}
              >
                <X />
              </button>
            </header>
            {(err || syncErr) && (
              <p role="alert">{[err, syncErr].filter(Boolean).join(" · ")}</p>
            )}
            <label>
              Title
              <input
                autoFocus
                required
                maxLength={500}
                value={draft.title}
                onChange={(e) => field("title", e.target.value)}
              />
            </label>
            {draft.kind !== "project" && (
              <label>
                Project
                <select
                  value={draft.project}
                  onChange={(e) => field("project", e.target.value)}
                >
                  <option value="">No project</option>
                  {projects.map((i) => (
                    <option value={i.id} key={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {draft.kind === "decision" ? "Rationale" : "Notes"}
              <textarea
                rows="4"
                value={draft.notes}
                onChange={(e) => field("notes", e.target.value)}
              />
            </label>
            {draft.kind === "task" && (
              <label>
                Priority
                <select
                  value={draft.priority || "Normal"}
                  onChange={(e) => field("priority", e.target.value)}
                >
                  <option>Normal</option>
                  <option>High</option>
                </select>
              </label>
            )}
            {draft.kind === "task" &&
              items.some((x) => x.id === draft.id && x.kind === "message") && (
                <p>
                  Saving replaces this message with a task visible to connected
                  assistants. Remove private details first.
                </p>
              )}
            {draft.kind === "task" && (
              <label>
                Remind me
                <input
                  type="datetime-local"
                  value={
                    draft.due
                      ? new Date(
                          Date.parse(draft.due) -
                            new Date(draft.due).getTimezoneOffset() * 60000,
                        )
                          .toISOString()
                          .slice(0, 16)
                      : ""
                  }
                  onChange={(e) =>
                    field(
                      "due",
                      e.target.value
                        ? new Date(e.target.value).toISOString()
                        : "",
                    )
                  }
                />
              </label>
            )}
            {draft.url && (
              <a href={draft.url} target="_blank" rel="noreferrer">
                Open original ↗
              </a>
            )}
            <header>
              {draft.id && (
                <button
                  aria-label="Delete"
                  type="button"
                  onClick={() =>
                    confirm("Delete this record?") &&
                    run(async () => {
                      await api("items/" + draft.id, "DELETE", {});
                      if (page === draft.id) go("Projects");
                      D(null);
                      await load();
                    })
                  }
                >
                  <Trash2 />
                </button>
              )}
              {draft.kind === "message" && (
                <button
                  type="button"
                  onClick={() =>
                    D({
                      ...draft,
                      kind: "task",
                      done: false,
                      archived: false,
                      triage: "Automatic",
                    })
                  }
                >
                  Convert to task
                </button>
              )}
              <Button type="submit">Save</Button>
            </header>
          </form>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
