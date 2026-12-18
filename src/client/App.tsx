import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Bell,
  ChartColumn,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Folder,
  Inbox,
  LayoutDashboard,
  Menu,
  Moon,
  Orbit,
  Plug,
  Plus,
  Radio,
  Scale,
  Search,
  SlidersHorizontal,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { briefing, type BriefingSummary } from "../shared/brief.mjs";
import { search } from "../shared/focus.mjs";
import {
  apiFetch,
  formatDate,
  KIND_LABELS,
  KIND_NAMES,
  type AccountMap,
  type DraftRecord,
  type FeaturesState,
  type FeedMap,
  type ItemKind,
  type PlanState,
  type SessionRecord,
} from "./api/client.ts";
import {
  useDeleteItemMutation,
  useInboxPurgeMutation,
  useOptimisticPatchMutation,
  useSaveItemMutation,
  useSyncNowMutation,
  useWorkspaceData,
} from "./api/queries.ts";
import { Button } from "./components/ui/button.tsx";
import { EditorModal } from "./features/editor/EditorModal.tsx";
import { Palette, Related } from "./features/planner/Planner.tsx";
import {
  activePageForPath,
  buildRevertPatch,
  initials,
  PAGE_PATHS,
  type OrbitRecord,
  type WorkspacePage,
} from "./lib/ui.ts";

const ICONS: Record<WorkspacePage, LucideIcon> = {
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

const WORKSPACE_PAGES: readonly WorkspacePage[] = [
  "Today",
  "Tasks",
  "Inbox",
  "Projects",
  "Decisions",
  "Updates",
  "Assistants",
  "Insights",
];

function isWorkspacePage(value: string): value is WorkspacePage {
  return Object.hasOwn(ICONS, value);
}

interface WorkspaceContextValue {
  nowTick: number;
  items: OrbitRecord[];
  projects: OrbitRecord[];
  tasks: OrbitRecord[];
  brief: BriefingSummary;
  features: FeaturesState;
  plan: PlanState | null;
  feeds: FeedMap;
  status: Record<string, string>;
  accounts: AccountMap;
  sessions: SessionRecord[];
  profileName: string;
  pushEnabled: boolean;
  testTime: string;
  syncing: boolean;
  quickAddForm: ReactNode;
  ofKind: (kind: ItemKind) => OrbitRecord[];
  go: (target: string, searchParams?: Record<string, string>) => void;
  add: (kind?: ItemKind, projectId?: string) => void;
  openDraft: (item: DraftRecord) => void;
  saveItem: (item: DraftRecord) => Promise<boolean>;
  optimisticPatch: (
    item: OrbitRecord,
    patch: Partial<OrbitRecord>,
    undoLabel?: string,
  ) => Promise<boolean>;
  syncNow: () => void;
  onSaveProfile: (name: string) => void;
  onToggleReminder: () => Promise<boolean>;
  onScheduleTest: () => Promise<boolean>;
  onControlsMutate: (
    path: string,
    method: "POST" | "DELETE",
    body: unknown,
  ) => Promise<boolean>;
  onToggleCalendar: () => Promise<boolean>;
  onConnectProvider: (providerId: "google" | "microsoft") => Promise<boolean>;
  onPurgeInbox: (
    mode: "archive-fyi" | "purge-archived",
    olderThanDays?: number,
  ) => Promise<boolean>;
  row: (item: OrbitRecord) => ReactNode;
  card: (
    name: string,
    list: OrbitRecord[],
    empty: string,
    kind?: ItemKind | null,
    link?: WorkspacePage,
  ) => ReactNode;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw Error("WorkspaceContext missing");
  return ctx;
}

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const workspace = useWorkspaceData();
  const saveMutation = useSaveItemMutation();
  const deleteMutation = useDeleteItemMutation();
  const patchMutation = useOptimisticPatchMutation();
  const syncMutation = useSyncNowMutation();
  const purgeMutation = useInboxPurgeMutation();

  const [palette, showPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<DraftRecord | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickBusy, setQuickBusy] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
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
  const [mobileMenu, setMobileMenu] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [testTime, setTestTime] = useState("");
  const [nowTick, setNowTick] = useState(() => Date.now());

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlight = useRef(false);
  const page = activePageForPath(location.pathname);

  useEffect(() => {
    window.scrollTo(0, 0);
    setQuery("");
    setDraft(null);
    setMobileMenu(false);
    setErr("");
  }, [location.pathname]);

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setNowTick(Date.now());
    };
    const timer = window.setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const openDraft = useCallback((item: DraftRecord) => {
    setErr("");
    setDraft(item);
  }, []);
  const closeDraft = useCallback(() => {
    setErr("");
    setDraft(null);
  }, []);
  const showToast = useCallback((message: string, undo?: () => void) => {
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenu]);

  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector(
          "[role=dialog]:not([data-palette]),dialog[open]",
        )
      ) {
        e.preventDefault();
        const input = document.querySelector(
          "[data-palette] input",
        ) as HTMLInputElement | null;
        if (input) {
          input.focus();
          input.select();
        } else {
          showPalette(true);
        }
      }
    };
    window.addEventListener("keydown", shortcut);
    navigator.serviceWorker?.ready
      .then(async (r) =>
        setPushEnabled(!!(await r.pushManager?.getSubscription())),
      )
      .catch(() => {
        /* Ignore service worker inspection errors in restricted contexts. */
      });
    return () => {
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<void>): Promise<boolean> => {
    try {
      setErr("");
      await fn();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed");
      return false;
    }
  }, []);

  const ofKind = useCallback(
    (k: ItemKind) => workspace.items.filter((i) => i.kind === k),
    [workspace.items],
  );
  const projects = ofKind("project");
  const currentProject = projects.find((i) => i.id === page);
  const tasks = ofKind("task").sort(
    (a, b) =>
      (Date.parse(a.due || "") || Infinity) -
      (Date.parse(b.due || "") || Infinity),
  );
  const brief = briefing(
    workspace.items,
    workspace.sessions,
    new Date(nowTick),
  );
  const activeKind = (Object.keys(KIND_LABELS) as ItemKind[]).find(
    (k) => KIND_LABELS[k] === page,
  );

  const go = useCallback(
    (target: string, searchParams?: Record<string, string>) => {
      const to = isWorkspacePage(target)
        ? PAGE_PATHS[target]
        : "/projects/" + encodeURIComponent(target);
      window.scrollTo(0, 0);
      setQuery("");
      setDraft(null);
      setMobileMenu(false);
      setErr("");
      void navigate({
        to: to as never,
        search: (searchParams ?? {}) as never,
      });
    },
    [navigate],
  );

  const add = useCallback(
    (k: ItemKind = "task", projectId?: string) =>
      openDraft({
        kind: k,
        title: "",
        notes: "",
        project: projectId ?? currentProject?.id ?? "",
        due: "",
      }),
    [currentProject?.id, openDraft],
  );

  const saveItem = useCallback(
    (i: DraftRecord) =>
      run(async () => {
        await saveMutation.mutateAsync(i);
        closeDraft();
      }),
    [closeDraft, run, saveMutation],
  );

  const toggleTheme = useCallback(() => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.theme = next ? "dark" : "light";
    } catch {
      setErr("Theme will only apply until reload");
    }
  }, [dark]);

  const syncNow = useCallback(() => {
    if (syncInFlight.current || syncMutation.isPending) return;
    syncInFlight.current = true;
    void run(async () => {
      try {
        await syncMutation.mutateAsync();
      } finally {
        syncInFlight.current = false;
      }
    });
  }, [run, syncMutation]);

  const optimisticPatch = useCallback(
    (item: OrbitRecord, patch: Partial<OrbitRecord>, undoLabel?: string) =>
      run(async () => {
        const revertPatch = buildRevertPatch(item, patch);
        await patchMutation.mutateAsync({ id: item.id, patch });
        if (undoLabel) {
          showToast(undoLabel, () => {
            setToast(null);
            void run(async () => {
              await patchMutation.mutateAsync({
                id: item.id,
                patch: revertPatch,
              });
            });
          });
        }
      }),
    [patchMutation, run, showToast],
  );

  const quickCapture = (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || quickBusy) return;
    setQuickBusy(true);
    void run(async () => {
      try {
        await saveMutation.mutateAsync({
          kind: "task",
          title,
          notes: "",
          project: currentProject?.id || "",
          due: "",
        });
        setQuickTitle((curr) => (curr.trim() === title ? "" : curr));
        showToast("Task added");
      } finally {
        setQuickBusy(false);
      }
    });
  };

  const toggleReminder = useCallback(
    () =>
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
            await apiFetch("push", "DELETE", { endpoint: s.endpoint });
            await s.unsubscribe();
          }
          setPushEnabled(false);
          setTestTime("");
        } else {
          const keyRes = await apiFetch<{ key: string }>("push");
          const sub =
            s ||
            (await r.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: keyRes.key,
            }));
          await apiFetch("push", "POST", sub);
          setPushEnabled(true);
        }
      }),
    [pushEnabled, run],
  );

  const onSaveProfile = useCallback(
    (name: string) => {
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
    },
    [showToast],
  );

  const onScheduleTest = useCallback(
    () =>
      run(async () => {
        const due = new Date(Date.now() + 120000);
        await saveMutation.mutateAsync({
          kind: "task",
          title: "Verify Orbit notification delivery",
          notes: "Complete this test task after receiving the notification.",
          due: due.toISOString(),
        });
        setTestTime(due.toLocaleTimeString());
      }),
    [run, saveMutation],
  );

  const onControlsMutate = useCallback(
    async (
      path: string,
      method: "POST" | "DELETE",
      body: unknown,
    ): Promise<boolean> => {
      try {
        await apiFetch(path, method, body);
        setErr("");
        await workspace.invalidateAll();
        return true;
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Request failed");
        return false;
      }
    },
    [workspace],
  );

  const onToggleCalendar = useCallback(
    () =>
      run(async () => {
        const res = await apiFetch<{ url?: string }>("connect/google", "POST", {
          calendar: !workspace.features.calendar,
        });
        const url = res?.url;
        if (typeof url !== "string" || !/^https:\/\//i.test(url))
          throw Error("Invalid authorization URL");
        window.location.assign(url);
      }),
    [run, workspace.features.calendar],
  );

  const onConnectProvider = useCallback(
    (id: "google" | "microsoft") =>
      run(async () => {
        const res = await apiFetch<{ url?: string }>(
          "connect/" + id,
          "POST",
          {},
        );
        const url = res?.url;
        if (typeof url !== "string" || !/^https:\/\//i.test(url))
          throw Error("Invalid authorization URL");
        window.location.assign(url);
      }),
    [run],
  );

  const onPurgeInbox = useCallback(
    (mode: "archive-fyi" | "purge-archived", olderThanDays = 30) =>
      run(async () => {
        const res = await purgeMutation.mutateAsync({ mode, olderThanDays });
        if (mode === "archive-fyi") {
          const count = res?.updated ?? 0;
          showToast(
            count
              ? `Archived ${count} FYI ${count === 1 ? "message" : "messages"}`
              : "No FYI messages to archive",
          );
        } else {
          const count = res?.deleted ?? 0;
          showToast(
            count
              ? `Purged ${count} archived ${count === 1 ? "message" : "messages"}`
              : `No archived messages older than ${olderThanDays} days`,
          );
        }
      }),
    [purgeMutation, run, showToast],
  );

  const row = useCallback(
    (i: OrbitRecord) => {
      const Icon = ICONS[KIND_LABELS[i.kind] as WorkspacePage] || Orbit;
      const p = projects.find((x) => x.id === i.project);
      return (
        <div className="row" key={i.id}>
          {i.kind === "task" ? (
            <button
              type="button"
              aria-label={i.done ? "Reopen" : "Complete"}
              onClick={() =>
                void optimisticPatch(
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
            type="button"
            className="label"
            onClick={() => (i.kind === "project" ? go(i.id) : openDraft(i))}
          >
            <strong className={i.done ? "line-through opacity-60" : ""}>
              {i.title}
            </strong>
            <small>
              {[
                p?.title,
                i.kind === "task" && i.priority === "High"
                  ? "High priority"
                  : "",
                i.source,
                i.kind === "task"
                  ? i.due
                    ? formatDate(i.due)
                    : "No reminder"
                  : formatDate(i.updated, { day: "numeric", month: "short" }),
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </small>
          </button>
          {i.due && !i.done && (
            <Clock3 className={Date.parse(i.due) < nowTick ? "late" : ""} />
          )}
          <button type="button" aria-label="Edit" onClick={() => openDraft(i)}>
            {i.kind === "project" ? "Edit" : <ChevronRight />}
          </button>
        </div>
      );
    },
    [go, nowTick, openDraft, optimisticPatch, projects],
  );

  const card = useCallback(
    (
      name: string,
      list: OrbitRecord[],
      empty: string,
      k?: ItemKind | null,
      link?: WorkspacePage,
    ) => {
      const targetKey = link || (isWorkspacePage(name) ? name : undefined);
      const Icon = (targetKey && ICONS[targetKey]) || Orbit;
      return (
        <section>
          <header>
            <Icon />
            <h2>{name}</h2>
            {link ? (
              <button type="button" onClick={() => go(link)}>
                View all <ArrowUpRight />
              </button>
            ) : (
              k && (
                <button type="button" onClick={() => add(k)}>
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
              {k && (
                <button type="button" onClick={() => add(k)}>
                  + New {KIND_NAMES[k]}
                </button>
              )}
            </div>
          )}
        </section>
      );
    },
    [add, go, row],
  );

  const nav = (p: WorkspacePage) => {
    const Icon = ICONS[p];
    return (
      <button
        type="button"
        key={p}
        className={page === p ? "active" : ""}
        onClick={() => go(p)}
      >
        <Icon />
        {p}
        {p === "Inbox" && !!brief.messages.length && (
          <em>{brief.messages.length}</em>
        )}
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

  const alertMessage = [err, workspace.syncIssue].filter(Boolean).join(" · ");

  const contextValue: WorkspaceContextValue = {
    nowTick,
    items: workspace.items,
    projects,
    tasks,
    brief,
    features: workspace.features,
    plan: workspace.plan,
    feeds: workspace.feeds,
    status: workspace.status,
    accounts: workspace.accounts,
    sessions: workspace.sessions,
    profileName,
    pushEnabled,
    testTime,
    syncing: syncMutation.isPending,
    quickAddForm,
    ofKind,
    go,
    add,
    openDraft,
    saveItem,
    optimisticPatch,
    syncNow,
    onSaveProfile,
    onToggleReminder: toggleReminder,
    onScheduleTest,
    onControlsMutate,
    onToggleCalendar,
    onConnectProvider,
    onPurgeInbox,
    row,
    card,
  };

  return (
    <WorkspaceContext.Provider value={contextValue}>
      <div className={"app " + (dark ? "dark" : "")}>
        <Palette
          open={palette}
          pages={Object.keys(ICONS)}
          projects={projects}
          items={workspace.items}
          go={go}
          add={(k) => add(k)}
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
              type="button"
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
              type="button"
              key={p.id}
              className={page === p.id ? "active" : ""}
              onClick={() => go(p.id)}
            >
              <i
                style={{
                  background: ["#9175ff", "#41bfaa", "#eea052"][i % 3],
                }}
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
              type="button"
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
            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              type="button"
              aria-label="Reminders and settings"
              onClick={() => go("Settings")}
            >
              <Bell />
            </button>
            <Button type="button" onClick={() => add(activeKind || "task")}>
              <Plus />
              New {KIND_NAMES[activeKind || "task"]}
            </Button>
          </nav>
          <article>
            {alertMessage && !draft && <p role="alert">{alertMessage}</p>}
            {workspace.loading ? (
              <div aria-busy="true" aria-label="Loading workspace">
                <div className="skeleton" style={{ height: 140 }} />
                <div className="skeleton" style={{ height: 96 }} />
                <div className="skeleton" />
                <div className="skeleton" />
              </div>
            ) : query ? (
              <>
                <h1>Search results</h1>
                {workspace.features.ai && (
                  <Related
                    key={query}
                    api={apiFetch}
                    items={workspace.items}
                    query={query}
                    edit={openDraft}
                  />
                )}
                {card(
                  "Workspace",
                  search(workspace.items, query),
                  "No matches",
                )}
              </>
            ) : (
              <Outlet />
            )}
          </article>
        </main>
        <div
          className="bottom-tabs"
          role="navigation"
          aria-label="Quick access"
        >
          {(["Today", "Tasks", "Inbox", "Assistants"] as const).map(nav)}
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
          items={workspace.items}
          projects={projects}
          alertMessage={alertMessage}
          onChange={setDraft}
          onClose={closeDraft}
          onSave={saveItem}
          onDelete={(id) =>
            run(async () => {
              await deleteMutation.mutateAsync(id);
              if (page === id) go("Projects");
              closeDraft();
            })
          }
        />
      </div>
    </WorkspaceContext.Provider>
  );
}
