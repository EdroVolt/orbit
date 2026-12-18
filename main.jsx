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
  ChevronRight,
  Menu,
} from "lucide-react";
import { Button } from "./button";
import { Digest, Mailbox, Sessions } from "./Workspace";
import { briefing } from "./brief.mjs";
import { commitOptimisticPatch, createRefreshQueue, initials } from "./ui";
import {
  apiFetch as api,
  formatDate as date,
  KIND_LABELS as kinds,
  KIND_NAMES as names,
} from "./client/api";
import { EditorModal } from "./client/EditorModal";
import { SettingsView } from "./client/SettingsView";
import { ConnectionsView } from "./client/ConnectionsView";
import "@fontsource-variable/inter";
import "./style.css";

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

const WORKSPACE_PAGES = [
  "Today",
  "Tasks",
  "Inbox",
  "Projects",
  "Decisions",
  "Updates",
  "Assistants",
  "Insights",
];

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
  const [palette, showPalette] = useState(false);
  const [plan, setPlan] = useState(null);
  const [feeds, setFeeds] = useState({});
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(route);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [profileName, setProfileName] = useState(() => {
    try {
      return localStorage.orbitName || "";
    } catch {
      return "";
    }
  });
  const [dark, setDark] = useState(() => {
    try {
      if (localStorage.theme) return localStorage.theme === "dark";
    } catch {
      /* Use the system preference when storage is blocked. */
    }
    return matchMedia("(prefers-color-scheme:dark)").matches;
  });
  const [err, setErr] = useState("");
  const [syncErr, setSyncErr] = useState("");
  const [status, setStatus] = useState({});
  const [accounts, setAccounts] = useState({});
  const [sessions, setSessions] = useState([]);
  const [mailView, setMailView] = useState("Inbox");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [testTime, setTestTime] = useState("");
  const [syncing, setSyncing] = useState(false);

  const toastTimer = useRef(null);
  const syncInFlight = useRef(false);
  const refreshQueue = useRef(null);

  const openDraft = useCallback((item) => {
    setErr("");
    setDraft(item);
  }, []);
  const closeDraft = useCallback(() => {
    setErr("");
    setDraft(null);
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
    if (!mobileMenu) return;
    const onKey = (e) => {
      if (e.key === "Escape") setMobileMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenu]);

  const fetchWorkspace = useCallback(async () => {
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
      setItems(await api("items"));
    } finally {
      setLoading(false);
    }
    await Promise.all(
      [
        ["plan", setPlan],
        ["features", setFeatures],
        ["watch", setFeeds],
        ["status", setStatus],
        ["accounts", setAccounts],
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

  const load = useCallback(
    (options) => {
      if (!refreshQueue.current)
        refreshQueue.current = createRefreshQueue(fetchWorkspace);
      return refreshQueue.current(options);
    },
    [fetchWorkspace],
  );
  const loadFresh = useCallback(() => load({ fresh: true }), [load]);

  const run = useCallback(async (fn) => {
    try {
      setErr("");
      await fn();
      return true;
    } catch (e) {
      setErr(e.message);
      return false;
    }
  }, []);

  useEffect(() => {
    const navigate = () => {
      setPage(route());
      setQuery("");
      setDraft(null);
      setMobileMenu(false);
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
    const refreshIfVisible = () => {
      if (!document.hidden)
        load().catch(() => setSyncErr("Server unavailable"));
    };
    window.addEventListener("popstate", navigate);
    window.addEventListener("keydown", shortcut);
    document.addEventListener("visibilitychange", refreshIfVisible);
    load().catch(() => setSyncErr("Server unavailable"));
    const timer = setInterval(refreshIfVisible, 15000);
    navigator.serviceWorker?.ready.then(async (r) =>
      setPushEnabled(!!(await r.pushManager?.getSubscription())),
    );
    return () => {
      clearInterval(timer);
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("keydown", shortcut);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  const ofKind = (k) => items.filter((i) => i.kind === k);
  const projects = ofKind("project");
  const current = projects.find((i) => i.id === page);
  const tasks = ofKind("task").sort(
    (a, b) => (Date.parse(a.due) || Infinity) - (Date.parse(b.due) || Infinity),
  );
  const brief = briefing(items, sessions);
  const { open, messages, recent } = brief;
  const today = page === "Today" && !query;
  const kind = Object.keys(kinds).find((k) => kinds[k] === page);

  const go = (p) => {
    const target = Object.hasOwn(icons, p) ? p : "Projects";
    if (location.hash !== "#" + target.toLowerCase())
      history.pushState(null, "", "#" + target.toLowerCase());
    window.scrollTo(0, 0);
    setMailView("Inbox");
    setPage(p);
    setQuery("");
    setMobileMenu(false);
    setErr("");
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
      await api(
        "items" + (i.id ? "/" + encodeURIComponent(i.id) : ""),
        i.id ? "PATCH" : "POST",
        i,
      );
      closeDraft();
      await loadFresh();
    });

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.theme = next ? "dark" : "light";
    } catch {
      setErr("Theme will only apply until reload");
    }
  };

  const syncNow = () => {
    if (syncInFlight.current) return;
    syncInFlight.current = true;
    return run(async () => {
      setSyncing(true);
      try {
        setStatus(await api("sync", "POST", {}));
        await loadFresh();
      } finally {
        syncInFlight.current = false;
        setSyncing(false);
      }
    });
  };

  const optimisticPatch = (item, patch, undoLabel) =>
    run(async () => {
      const { revertPatch } = await commitOptimisticPatch({
        item,
        patch,
        apply: setItems,
        mutate: (body) =>
          api("items/" + encodeURIComponent(item.id), "PATCH", body),
        refresh: loadFresh,
        onRefreshError: () => setSyncErr("Saved. Refresh pending."),
      });
      if (undoLabel) {
        showToast(undoLabel, () => {
          setToast(null);
          run(async () => {
            await commitOptimisticPatch({
              item: { ...item, ...patch },
              patch: revertPatch,
              apply: setItems,
              mutate: (body) =>
                api("items/" + encodeURIComponent(item.id), "PATCH", body),
              refresh: loadFresh,
              onRefreshError: () => setSyncErr("Reverted. Refresh pending."),
            });
          });
        });
      }
    });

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
        await loadFresh();
      } finally {
        setQuickBusy(false);
      }
    });
  };

  const toggleReminder = () =>
    run(async () => {
      if (!window.PushManager || !window.Notification)
        throw Error(
          "Install Orbit on your home screen and use HTTPS to enable push.",
        );
      if (
        !pushEnabled &&
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error("Allow notifications in your browser settings.");
      const r = await navigator.serviceWorker.ready;
      const s = await r.pushManager.getSubscription();
      if (pushEnabled) {
        if (s) {
          await api("push", "DELETE", { endpoint: s.endpoint });
          await s.unsubscribe();
        }
        setPushEnabled(false);
        setTestTime("");
      } else {
        const sub =
          s ||
          (await r.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: (await api("push")).key,
          }));
        await api("push", "POST", sub);
        setPushEnabled(true);
      }
    });

  function row(i) {
    const Icon = icons[kinds[i.kind]];
    const p = projects.find((x) => x.id === i.project);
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
    const Icon = icons[p];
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

  const quickAddForm = (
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
  );

  const alertMessage = [err, syncErr].filter(Boolean).join(" · ");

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
      {mobileMenu && (
        <div className="shade" onClick={() => setMobileMenu(false)} />
      )}
      <aside className={mobileMenu ? "show" : ""}>
        <b>
          <Orbit /> Orbit
        </b>
        <small>Workspace</small>
        {WORKSPACE_PAGES.map(nav)}
        <small>
          My projects{" "}
          <button
            aria-label="Add project"
            onClick={() => {
              setMobileMenu(false);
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
          <button
            className="hamb"
            aria-label="Menu"
            onClick={() => setMobileMenu(true)}
          >
            <Menu />
          </button>
          <label>
            <Search />
            <input
              type="search"
              aria-label="Search workspace"
              placeholder="Search (Ctrl+K for commands)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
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
          {alertMessage && !draft && <p role="alert">{alertMessage}</p>}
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
              {quickAddForm}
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
              <h1>{query ? "Search results" : current?.title || page}</h1>
              {query ? (
                <>
                  {features.ai && (
                    <Related
                      key={query}
                      api={api}
                      items={items}
                      query={query}
                      edit={openDraft}
                    />
                  )}{" "}
                  {card("Workspace", search(items, query), "No matches")}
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
                      if (!prev) return save(next);
                      const archivedChanged =
                        Boolean(prev.archived) !== Boolean(next.archived);
                      return optimisticPatch(
                        prev,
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
                        ofKind(k).filter((i) => i.project === page),
                        "Nothing here yet.",
                        k,
                      )}
                    </div>
                  ))}
                </>
              ) : page === "Settings" ? (
                <SettingsView
                  profileName={profileName}
                  pushEnabled={pushEnabled}
                  testTime={testTime}
                  onSaveProfile={(name) => {
                    let stored = true;
                    try {
                      if (name) localStorage.orbitName = name;
                      else localStorage.removeItem("orbitName");
                    } catch {
                      stored = false;
                      setErr("Profile name will only apply until reload");
                    }
                    setProfileName(name);
                    if (stored) showToast("Display name updated");
                  }}
                  onToggleReminder={toggleReminder}
                  onScheduleTest={() =>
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
                      await loadFresh();
                    })
                  }
                  recovery={<Recovery />}
                  controls={
                    <Controls
                      plan={plan}
                      mutate={async (path, method, body) => {
                        try {
                          await api(path, method, body);
                          setErr("");
                          await loadFresh().catch(() =>
                            setErr("Saved. Refresh pending."),
                          );
                          return true;
                        } catch (e) {
                          setErr(e.message);
                          return false;
                        }
                      }}
                    />
                  }
                />
              ) : page === "Connections" ? (
                <ConnectionsView
                  accounts={accounts}
                  features={features}
                  status={status}
                  items={items}
                  plan={plan}
                  busy={syncing}
                  hash={location.hash}
                  onSyncNow={syncNow}
                  onToggleCalendar={() =>
                    run(async () => {
                      const res = await api("connect/google", "POST", {
                        calendar: !features.calendar,
                      });
                      const url = res?.url;
                      if (typeof url !== "string" || !/^https:\/\//i.test(url))
                        throw Error("Invalid authorization URL");
                      location.assign(url);
                    })
                  }
                  onConnectProvider={(id) =>
                    run(async () => {
                      const res = await api("connect/" + id, "POST", {});
                      const url = res?.url;
                      if (typeof url !== "string" || !/^https:\/\//i.test(url))
                        throw Error("Invalid authorization URL");
                      location.assign(url);
                    })
                  }
                  onOpenSettings={() => go("Settings")}
                />
              ) : (
                <>
                  {kind === "task" && quickAddForm}
                  {card(
                    page,
                    kind === "task" ? open : ofKind(kind),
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
      <EditorModal
        draft={draft}
        items={items}
        projects={projects}
        alertMessage={alertMessage}
        onChange={setDraft}
        onClose={closeDraft}
        onSave={save}
        onDelete={(id) =>
          run(async () => {
            await api("items/" + encodeURIComponent(id), "DELETE", {});
            if (page === id) go("Projects");
            closeDraft();
            await loadFresh();
          })
        }
      />
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
