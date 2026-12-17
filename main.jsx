import { useState, useEffect, useCallback, useRef } from "react";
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
import { ChartColumn, SlidersHorizontal } from "lucide-react";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";
import { Digest, Mailbox, Sessions } from "./Workspace";
import { briefing } from "./brief.mjs";
import { applyOptimisticItem, initials, reminderPreset } from "./ui";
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
  Settings: SlidersHorizontal,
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
    [loading, setLoading] = useState(true),
    [page, P] = useState(route),
    [q, Q] = useState(""),
    [draft, D] = useState(null),
    [confirmDelete, setConfirmDelete] = useState(false),
    [deleting, setDeleting] = useState(false),
    [quickTitle, setQuickTitle] = useState(""),
    [quickBusy, setQuickBusy] = useState(false),
    [toast, setToast] = useState(null),
    [profileName, setProfileName] = useState(() => {
      try {
        return localStorage.orbitName || "";
      } catch {
        return "";
      }
    }),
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
  const toastTimer = useRef(null);
  const syncInFlight = useRef(false);
  const openDraft = useCallback((item) => {
    setConfirmDelete(false);
    E("");
    D(item);
  }, []);
  const closeDraft = useCallback(() => {
    setConfirmDelete(false);
    E("");
    D(null);
  }, []);
  const showToast = useCallback((message, undo) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#13141d" : "#f7f8fc");
  }, [dark]);
  useEffect(() => {
    if (!mobile) return;
    const onKey = (e) => {
      if (e.key === "Escape") M(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobile]);
  const load = useCallback(async () => {
    let issue = "";
    try {
      for (const key of Object.keys(localStorage).filter((k) =>
        k.startsWith("orbit.capture."),
      )) {
        const id = key.slice("orbit.capture.".length);
        const title = localStorage.getItem(key);
        if (localStorage.getItem("orbit.rejected." + id)) {
          issue = "A draft needs recovery in Settings.";
          continue;
        }
        if (title)
          try {
            if ((await api("capture", "POST", { id, title })).id === id)
              localStorage.removeItem(key);
          } catch (e) {
            if ([400, 413, 422].includes(e.status)) {
              localStorage.setItem("orbit.rejected." + id, "yes");
              issue = "A draft needs recovery in Settings.";
            } else if (!issue) issue = "Offline task pending. Will retry.";
          }
      }
    } catch {
      issue = "Device storage unavailable";
    }
    try {
      set(await api("items"));
    } finally {
      setLoading(false);
    }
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
        !document.querySelector(
          "[role=dialog]:not([data-palette]),dialog[open]",
        )
      ) {
        e.preventDefault();
        const input = document.querySelector("[data-palette] input");
        if (input) {
          input.focus();
          input.select();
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
    openDraft({
      kind: k,
      title: "",
      notes: "",
      project: current?.id || "",
      due: "",
    });
  const save = (i) =>
    run(async () => {
      await api("items" + (i.id ? "/" + i.id : ""), i.id ? "PATCH" : "POST", i);
      closeDraft();
      await load();
    });
  const toggleTheme = () => {
    try {
      localStorage.theme = dark ? "light" : "dark";
    } catch {
      E("Theme will only apply until reload");
    }
    T(!dark);
  };
  const syncNow = () => {
    if (syncInFlight.current) return;
    syncInFlight.current = true;
    return run(async () => {
      W(true);
      try {
        S(await api("sync", "POST", {}));
        await load();
      } finally {
        syncInFlight.current = false;
        W(false);
      }
    });
  };
  const optimisticPatch = (item, patch, undoLabel) => {
    const revertPatch = Object.fromEntries(
      Object.keys(patch).map((key) => [
        key,
        item[key] !== undefined
          ? item[key]
          : key === "triage"
            ? "Automatic"
            : false,
      ]),
    );
    set((curr) => applyOptimisticItem(curr, item.id, patch).next);
    return run(async () => {
      try {
        await api("items/" + item.id, "PATCH", patch);
        if (undoLabel) {
          showToast(undoLabel, () => {
            setToast(null);
            set((curr) => applyOptimisticItem(curr, item.id, revertPatch).next);
            run(async () => {
              try {
                await api("items/" + item.id, "PATCH", revertPatch);
                await load();
              } catch (undoErr) {
                set((curr) => applyOptimisticItem(curr, item.id, patch).next);
                throw undoErr;
              }
            });
          });
        }
        await load();
      } catch (error) {
        set((curr) => applyOptimisticItem(curr, item.id, revertPatch).next);
        throw error;
      }
    });
  };
  const quickCapture = (e) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || quickBusy) return;
    setQuickBusy(true);
    run(async () => {
      try {
        await api("items", "POST", {
          kind: "task",
          title,
          notes: "",
          project: current?.id || "",
          due: "",
        });
        setQuickTitle((curr) => (curr.trim() === title ? "" : curr));
        showToast("Task added");
        await load();
      } finally {
        setQuickBusy(false);
      }
    });
  };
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
            onClick={() =>
              optimisticPatch(
                i,
                { done: !i.done },
                i.done ? "Task reopened" : "Task completed",
              )
            }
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
          onClick={() => (i.kind === "project" ? go(i.id) : openDraft(i))}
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
        <button aria-label="Edit" onClick={() => openDraft(i)}>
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
      <Palette
        open={palette}
        pages={Object.keys(icons)}
        projects={projects}
        items={items}
        go={go}
        add={add}
        edit={openDraft}
        toggleTheme={toggleTheme}
        syncNow={syncNow}
        close={() => showPalette(false)}
      />
      {mobile && <div className="shade" onClick={() => M(false)} />}
      <aside className={mobile ? "show" : ""}>
        <b>
          <Orbit /> Orbit
        </b>
        <small>Workspace</small>
        {Object.keys(icons).slice(0, -2).map(nav)}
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
          {nav("Settings")}
          <div>
            <span>{initials(profileName)}</span>{" "}
            {profileName.trim() || "Personal workspace"}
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
              placeholder="Search (Ctrl+K for commands)"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
          <button aria-label="Toggle theme" onClick={toggleTheme}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            aria-label="Reminders and settings"
            onClick={() => go("Settings")}
          >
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
          {loading ? (
            <div aria-busy="true" aria-label="Loading workspace">
              <div className="skeleton" style={{ height: 140 }} />
              <div className="skeleton" style={{ height: 96 }} />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : today ? (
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
                    {profileName.trim()
                      ? ", " + profileName.trim().split(/\s+/)[0]
                      : ""}
                  </h1>
                  <p>
                    {open.length} open tasks &nbsp; · &nbsp; {messages.length}{" "}
                    inbox items
                  </p>
                </div>
              </div>
              <form className="quick-add" onSubmit={quickCapture}>
                <Plus />
                <input
                  aria-label="Quick capture task"
                  placeholder="Quick-add a task and press Enter…"
                  maxLength={500}
                  disabled={quickBusy}
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={quickBusy || !quickTitle.trim()}
                >
                  {quickBusy ? "Adding…" : "Add"}
                </Button>
              </form>
              <Digest
                brief={brief}
                go={go}
                edit={openDraft}
                review={() => {
                  go("Inbox");
                  setMailView("Action");
                }}
              />
              <Agenda
                brief={brief}
                edit={openDraft}
                features={features}
                api={api}
                items={items}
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
                      edit={openDraft}
                    />
                  )}{" "}
                  {card("Workspace", search(items, q), "No matches")}
                </>
              ) : page === "Insights" ? (
                <Insights
                  items={items}
                  sessions={sessions}
                  feeds={feeds}
                  edit={openDraft}
                />
              ) : page === "Projects" ? (
                <Views items={items} go={go} row={row} />
              ) : page === "Inbox" ? (
                <>
                  <Suggestions items={items} edit={openDraft} />
                  <Mailbox
                    items={items}
                    save={(next) => {
                      const prev = items.find((x) => x.id === next.id);
                      const archivedChanged =
                        prev && prev.archived !== next.archived;
                      return optimisticPatch(
                        prev || next,
                        { archived: next.archived, triage: next.triage },
                        archivedChanged
                          ? next.archived
                            ? "Message archived"
                            : "Message restored"
                          : "",
                      );
                    }}
                    edit={openDraft}
                    filter={mailView}
                    onFilter={setMailView}
                  />
                </>
              ) : page === "Assistants" ? (
                <>
                  <Suggestions items={items} edit={openDraft} />
                  <Sessions
                    sessions={sessions}
                    items={items}
                    projects={projects}
                    edit={openDraft}
                  />
                </>
              ) : current ? (
                <>
                  <p>{current.notes}</p>
                  <Button onClick={() => add("update")}>Write handoff</Button>
                  <Button variant="outline" onClick={() => openDraft(current)}>
                    Edit project
                  </Button>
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
              ) : page === "Settings" ? (
                <>
                  <Recovery />
                  <section className="planner">
                    <h2>Workspace profile</h2>
                    <p>
                      Stored only in this browser to personalize your greeting
                      and sidebar label.
                    </p>
                    <form
                      key={profileName}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = e.currentTarget.elements
                          .namedItem("displayName")
                          .value.trim();
                        try {
                          if (name) localStorage.orbitName = name;
                          else localStorage.removeItem("orbitName");
                        } catch {
                          E("Profile name will only apply until reload");
                        }
                        setProfileName(name);
                        showToast("Display name updated");
                      }}
                    >
                      <input
                        name="displayName"
                        aria-label="Display name"
                        placeholder="Personal workspace"
                        maxLength={60}
                        defaultValue={profileName}
                      />
                      <Button type="submit">Save name</Button>
                    </form>
                  </section>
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
                </>
              ) : page === "Connections" ? (
                <>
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
                      <Plug />
                      <h2>Read-only feeds</h2>
                      <button disabled={busy} onClick={syncNow}>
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
                  <button className="connect" onClick={() => go("Settings")}>
                    <SlidersHorizontal /> Reminders, quiet hours & routines{" "}
                    <ChevronRight />
                  </button>
                </>
              ) : (
                <>
                  {kind === "task" && (
                    <form className="quick-add" onSubmit={quickCapture}>
                      <Plus />
                      <input
                        aria-label="Quick capture task"
                        placeholder="Quick-add a task and press Enter…"
                        maxLength={500}
                        disabled={quickBusy}
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={quickBusy || !quickTitle.trim()}
                      >
                        {quickBusy ? "Adding…" : "Add"}
                      </Button>
                    </form>
                  )}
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
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undo && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={toast.undo}
            >
              Undo
            </Button>
          )}
        </div>
      )}
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open) closeDraft();
        }}
      >
        <DialogContent>
          {draft && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save(draft);
              }}
            >
              <DialogHeader>
                <div>
                  <DialogTitle>
                    {draft.id ? "Edit" : "New"} {names[draft.kind]}
                  </DialogTitle>
                  <DialogDescription>
                    Changes save directly to your local Orbit workspace.
                  </DialogDescription>
                </div>
                <DialogClose asChild>
                  <button type="button" aria-label="Close">
                    <X />
                  </button>
                </DialogClose>
              </DialogHeader>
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
                  maxLength={20000}
                  value={draft.notes}
                  onChange={(e) => field("notes", e.target.value)}
                />
                <span className="char-count">
                  {(draft.notes || "").length.toLocaleString()} / 20,000
                </span>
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
                items.some(
                  (x) => x.id === draft.id && x.kind === "message",
                ) && (
                  <p>
                    Saving replaces this message with a task visible to
                    connected assistants. Remove private details first.
                  </p>
                )}
              {draft.kind === "task" && (
                <div className="field-block">
                  <label htmlFor="orbit-remind-at">Remind me</label>
                  <div
                    className="presets"
                    role="group"
                    aria-label="Reminder presets"
                  >
                    {[
                      ["hour", "+1h"],
                      ["today", "Today 5pm"],
                      ["tomorrow", "Tomorrow 9am"],
                      ["monday", "Next Mon"],
                      ["clear", "Clear"],
                    ].map(([preset, label]) => (
                      <button
                        type="button"
                        key={preset}
                        onClick={() => field("due", reminderPreset(preset))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <input
                    id="orbit-remind-at"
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
                </div>
              )}
              {draft.url && (
                <a href={draft.url} target="_blank" rel="noreferrer">
                  Open original ↗
                </a>
              )}
              <div className="editor-actions">
                {draft.id &&
                  (confirmDelete ? (
                    <>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={deleting}
                        onClick={() => {
                          if (deleting) return;
                          setDeleting(true);
                          run(async () => {
                            try {
                              await api("items/" + draft.id, "DELETE", {});
                              if (page === draft.id) go("Projects");
                              closeDraft();
                              await load();
                            } finally {
                              setDeleting(false);
                            }
                          });
                        }}
                      >
                        {deleting ? "Deleting…" : "Confirm delete"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      aria-label="Delete"
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 />
                    </Button>
                  ))}
                {draft.kind === "message" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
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
                  </Button>
                )}
                <span className="spacer" />
                <Button type="submit">Save</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
