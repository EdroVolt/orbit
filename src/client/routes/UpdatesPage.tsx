import { useWorkspace } from "../app/WorkspaceContext.ts";

export function UpdatesPage() {
  const { ofKind, card } = useWorkspace();
  return (
    <>
      <h1>Updates</h1>
      {card("Updates", ofKind("update"), "Nothing here yet.", "update")}
    </>
  );
}
