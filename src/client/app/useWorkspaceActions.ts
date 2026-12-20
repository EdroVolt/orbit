import { useCallback, type FormEvent } from "react";
import { apiFetch, type DraftRecord, type ItemKind } from "../api/client.ts";
import { buildRevertPatch, type OrbitRecord } from "../lib/ui.ts";
import type { WorkspaceState } from "./useWorkspaceState.ts";

export function useWorkspaceActions({
  workspace,
  saveMutation,
  patchMutation,
  syncMutation,
  purgeMutation,
  quickTitle,
  setQuickTitle,
  quickBusy,
  setQuickBusy,
  setProfileName,
  dark,
  setDark,
  setErr,
  pushEnabled,
  setPushEnabled,
  setTestTime,
  syncInFlight,
  openDraft,
  closeDraft,
  showToast,
  run,
  currentProject,
}: WorkspaceState) {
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
  }, [dark, setDark, setErr]);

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
  }, [run, syncMutation, syncInFlight]);

  const optimisticPatch = useCallback(
    (item: OrbitRecord, patch: Partial<OrbitRecord>, undoLabel?: string) =>
      run(async () => {
        const revertPatch = buildRevertPatch(item, patch);
        await patchMutation.mutateAsync({ id: item.id, patch });
        if (undoLabel) {
          showToast(
            undoLabel,
            () => {
              void run(async () => {
                await patchMutation.mutateAsync({
                  id: item.id,
                  patch: revertPatch,
                });
              });
            },
            item.id,
          );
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
    [pushEnabled, run, setPushEnabled, setTestTime],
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
    [showToast, setProfileName, setErr],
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
    [run, saveMutation, setTestTime],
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
    [workspace, setErr],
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

  return {
    add,
    saveItem,
    toggleTheme,
    syncNow,
    optimisticPatch,
    quickCapture,
    toggleReminder,
    onSaveProfile,
    onScheduleTest,
    onControlsMutate,
    onToggleCalendar,
    onConnectProvider,
    onPurgeInbox,
  };
}
