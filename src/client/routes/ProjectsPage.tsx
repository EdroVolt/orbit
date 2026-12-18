import { Views } from "../features/planner/Views.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function ProjectsPage() {
  const { items, go, row } = useWorkspace();
  return (
    <>
      <h1>Projects</h1>
      <Views items={items} go={go} row={row} />
    </>
  );
}
