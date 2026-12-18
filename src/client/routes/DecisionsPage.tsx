import { useWorkspace } from "../app/WorkspaceContext.ts";

export function DecisionsPage() {
  const { ofKind, card } = useWorkspace();
  return (
    <>
      <h1>Decisions</h1>
      {card("Decisions", ofKind("decision"), "Nothing here yet.", "decision")}
    </>
  );
}
