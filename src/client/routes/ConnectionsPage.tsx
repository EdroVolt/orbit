import { useSearch } from "@tanstack/react-router";
import { ConnectionsView } from "../features/connections/ConnectionsView.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function ConnectionsPage() {
  const {
    accounts,
    features,
    status,
    items,
    plan,
    syncing,
    syncNow,
    onToggleCalendar,
    onConnectProvider,
    go,
  } = useWorkspace();
  const searchParams = useSearch({ strict: false }) as { oauth?: string };
  return (
    <>
      <h1>Connections</h1>
      <ConnectionsView
        accounts={accounts}
        features={features}
        status={status}
        items={items}
        plan={plan}
        busy={syncing}
        oauthNotice={searchParams.oauth}
        onSyncNow={syncNow}
        onToggleCalendar={onToggleCalendar}
        onConnectProvider={onConnectProvider}
        onOpenSettings={() => go("Settings")}
      />
    </>
  );
}
