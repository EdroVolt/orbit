import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Navigate,
} from "@tanstack/react-router";
import { RootLayout } from "./app/RootLayout.tsx";
import { AssistantsPage } from "./routes/AssistantsPage.tsx";
import { ConnectionsPage } from "./routes/ConnectionsPage.tsx";
import { DecisionsPage } from "./routes/DecisionsPage.tsx";
import { InboxPage } from "./routes/InboxPage.tsx";
import { InsightsPage } from "./routes/InsightsPage.tsx";
import { ProjectDetailPage } from "./routes/ProjectDetailPage.tsx";
import { ProjectsPage } from "./routes/ProjectsPage.tsx";
import { SettingsPage } from "./routes/SettingsPage.tsx";
import { TasksPage } from "./routes/TasksPage.tsx";
import { TodayPage } from "./routes/TodayPage.tsx";
import { UpdatesPage } from "./routes/UpdatesPage.tsx";
import { resolveLegacyHash } from "./lib/ui.ts";

export function normalizeLegacyHash(): void {
  const mapped = resolveLegacyHash(window.location.hash);
  if (!mapped) return;
  const query = mapped.oauth
    ? "?oauth=" + encodeURIComponent(mapped.oauth)
    : "";
  window.history.replaceState(null, "", "#" + mapped.path + query);
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <Navigate to="/" replace />,
});

const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  validateSearch: (search: Record<string, unknown>): { view?: "schedule" } => ({
    view: search.view === "schedule" ? "schedule" : undefined,
  }),
  component: TodayPage,
});

const tasksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tasks",
  component: TasksPage,
});

const VALID_INBOX_FILTERS = new Set(["Action", "Waiting", "FYI", "Archived"]);

const inboxRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/inbox",
  validateSearch: (search: Record<string, unknown>) => ({
    filter:
      typeof search.filter === "string" &&
      VALID_INBOX_FILTERS.has(search.filter)
        ? search.filter
        : undefined,
  }),
  component: InboxPage,
});

const projectsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects",
  component: ProjectsPage,
});

const projectDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects/$projectId",
  component: ProjectDetailPage,
});

const decisionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/decisions",
  component: DecisionsPage,
});

const updatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/updates",
  component: UpdatesPage,
});

const assistantsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/assistants",
  component: AssistantsPage,
});

const insightsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/insights",
  component: InsightsPage,
});

const connectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/connections",
  validateSearch: (search: Record<string, unknown>) => ({
    oauth: typeof search.oauth === "string" ? search.oauth : undefined,
  }),
  component: ConnectionsPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  todayRoute,
  tasksRoute,
  inboxRoute,
  projectsRoute,
  projectDetailRoute,
  decisionsRoute,
  updatesRoute,
  assistantsRoute,
  insightsRoute,
  connectionsRoute,
  settingsRoute,
]);

export function createOrbitRouter() {
  normalizeLegacyHash();
  const history = createHashHistory();
  return createRouter({
    routeTree,
    history,
    defaultNotFoundComponent: () => <Navigate to="/" replace />,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createOrbitRouter>;
  }
}
