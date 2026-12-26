import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { Toaster } from "../components/ui/sonner.tsx";
import { SidebarProvider, SidebarTrigger } from "../components/ui/sidebar.tsx";
import { Skeleton } from "../components/ui/skeleton.tsx";
import { Outlet } from "@tanstack/react-router";
import { Bell, Moon, Plus, Search, Sun } from "lucide-react";
import { search } from "../../shared/focus.ts";
import { apiFetch, KIND_NAMES } from "../api/client.ts";
import { Button } from "../components/ui/button.tsx";
import { EditorModal } from "../features/editor/EditorModal.tsx";
import { type WorkspacePage } from "../lib/ui.ts";
import { Palette } from "./Palette.tsx";
import { Related } from "../features/planner/Related.tsx";
import { AppSidebar } from "./Sidebar.tsx";
import { ICONS } from "./navigation.ts";
import {
  WorkspaceContext,
  type WorkspaceContextValue,
} from "./WorkspaceContext.ts";
import { useWorkspaceState } from "./useWorkspaceState.ts";
import { useWorkspaceActions } from "./useWorkspaceActions.ts";
import { useItemViews } from "../features/workspace/useItemViews.tsx";

export function RootLayout() {
  const state = useWorkspaceState();
  const {
    workspace,
    deleteMutation,
    syncMutation,
    palette,
    showPalette,
    query,
    setQuery,
    draft,
    quickTitle,
    setQuickTitle,
    quickBusy,
    profileName,
    dark,
    err,
    mobileMenu,
    setMobileMenu,
    pushEnabled,
    testTime,
    nowTick,
    page,
    openDraft,
    closeDraft,
    run,
    ofKind,
    projects,
    tasks,
    brief,
    activeKind,
    go,
  } = state;
  const {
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
  } = useWorkspaceActions(state);
  const { row, card } = useItemViews({
    plan: workspace.plan,
    go,
    nowTick,
    openDraft,
    optimisticPatch,
    projects,
    add,
  });
  const nav = (p: WorkspacePage) => {
    const Icon = ICONS[p];
    return (
      <Button
        variant="ghost"
        className="flex-col gap-1 text-xs px-1"
        type="button"
        key={p}
        aria-current={page === p ? "page" : undefined}
        onClick={() => go(p)}
      >
        <Icon />
        {p}
        {p === "Inbox" &&
          !!(brief.mailCounts?.Inbox ?? brief.messages.length) && (
            <em>{brief.mailCounts?.Inbox ?? brief.messages.length}</em>
          )}
      </Button>
    );
  };

  const quickAddForm = (
    <form className="quick-add" onSubmit={quickCapture}>
      <Plus />
      <Input
        aria-label="Quick capture task"
        placeholder="What needs doing?"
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
        {quickBusy ? "Adding…" : "Add task"}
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
      <SidebarProvider
        openMobile={mobileMenu}
        setOpenMobile={setMobileMenu}
        className={"app " + (dark ? "dark" : "")}
      >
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
        <AppSidebar page={page} />
        <main>
          <nav>
            <SidebarTrigger mobileMenu />
            <Label>
              <Search />
              <Input
                type="search"
                aria-label="Search workspace"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>Ctrl K</kbd>
            </Label>
            <Button
              variant="plain"
              type="button"
              aria-label="Toggle theme"
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <Button
              variant="plain"
              type="button"
              aria-label="Reminders and settings"
              onClick={() => go("Settings")}
            >
              <Bell />
            </Button>
            <Button type="button" onClick={() => add(activeKind || "task")}>
              <Plus />
              <span>New {KIND_NAMES[activeKind || "task"]}</span>
            </Button>
          </nav>
          <article>
            {workspace.features.releaseMaintenance ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--tint)] p-3 text-sm"
              >
                <div className="flex-1 min-w-48">
                  <strong>Release maintenance</strong>
                  <p>
                    Only privacy changes are available. Assistants, sync,
                    routines and reminders are paused.
                  </p>
                </div>
                {page !== "Settings" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => go("Settings")}
                  >
                    Review privacy
                  </Button>
                )}
              </div>
            ) : (
              page !== "Settings" &&
              workspace.items.some((item) => item.access?.paused) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--tint)] p-3 text-sm">
                  <span>Assistant access is paused for a privacy review.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => go("Settings")}
                  >
                    Review privacy
                  </Button>
                </div>
              )
            )}
            {alertMessage && !draft && <p role="alert">{alertMessage}</p>}
            {workspace.loading ? (
              <div aria-busy="true" aria-label="Loading workspace">
                <Skeleton style={{ height: 140 }} />
                <Skeleton style={{ height: 96 }} />
                <Skeleton />
                <Skeleton />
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
        <Toaster dark={dark} covered={!!draft || palette || mobileMenu} />
        <EditorModal
          onArchive={async (item) => {
            const ok = await optimisticPatch(
              item,
              { archived: !item.archived },
              item.archived ? "Message restored" : "Message archived",
            );
            if (ok) closeDraft();
          }}
          draft={draft}
          items={workspace.items}
          projects={projects}
          alertMessage={alertMessage}
          onChange={openDraft}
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
      </SidebarProvider>
    </WorkspaceContext.Provider>
  );
}
