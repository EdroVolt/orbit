import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { briefing } from "../../shared/brief.ts";
import { KIND_LABELS, type DraftRecord, type ItemKind } from "../api/client.ts";
import {
  useDeleteItemMutation,
  useInboxPurgeMutation,
  useOptimisticPatchMutation,
  useSaveItemMutation,
  useSyncNowMutation,
  useWorkspaceData,
} from "../api/queries.ts";
import { activePageForPath, PAGE_PATHS } from "../lib/ui.ts";
import { isWorkspacePage } from "./navigation.ts";

export function useWorkspaceState() {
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

  return {
    workspace,
    saveMutation,
    deleteMutation,
    patchMutation,
    syncMutation,
    purgeMutation,
    palette,
    showPalette,
    query,
    setQuery,
    draft,
    setDraft,
    quickTitle,
    setQuickTitle,
    quickBusy,
    setQuickBusy,
    toast,
    setToast,
    profileName,
    setProfileName,
    dark,
    setDark,
    err,
    setErr,
    mobileMenu,
    setMobileMenu,
    pushEnabled,
    setPushEnabled,
    testTime,
    setTestTime,
    nowTick,
    syncInFlight,
    page,
    openDraft,
    closeDraft,
    showToast,
    run,
    ofKind,
    projects,
    currentProject,
    tasks,
    brief,
    activeKind,
    go,
  };
}
export type WorkspaceState = ReturnType<typeof useWorkspaceState>;
