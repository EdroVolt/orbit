import { Outlet } from "@tanstack/react-router";
import { Bell, Menu, Moon, Orbit, Plus, Search, Sun } from "lucide-react";
import { search } from "../../shared/focus.ts";
import { apiFetch, KIND_NAMES } from "../api/client.ts";
import { Button } from "../components/ui/button.tsx";
import { EditorModal } from "../features/editor/EditorModal.tsx";
import { initials, type WorkspacePage } from "../lib/ui.ts";
import { Palette } from "./Palette.tsx";
import { Related } from "../features/planner/Related.tsx";
import { ICONS, WORKSPACE_PAGES } from "./navigation.ts";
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
    setDraft,
    quickTitle,
    setQuickTitle,
    quickBusy,
    toast,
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
      <button
        type="button"
        key={p}
        aria-current={page === p ? "page" : undefined}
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
              aria-current={page === p.id ? "page" : undefined}
              className={page === p.id ? "active" : ""}
              onClick={() => go(p.id)}
            >
              <i
                style={{
                  background: ["#368782", "#41bfaa", "#eea052"][i % 3],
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
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <kbd>Ctrl K</kbd>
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
              <span>New {KIND_NAMES[activeKind || "task"]}</span>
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
