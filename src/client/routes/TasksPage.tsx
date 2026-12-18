import { useWorkspace } from "../app/WorkspaceContext.ts";

export function TasksPage() {
  const { brief, tasks, quickAddForm, card } = useWorkspace();
  return (
    <>
      <h1>Tasks</h1>
      {quickAddForm}
      {card("Tasks", brief.open, "Nothing here yet.", "task")}
      {card(
        "Completed",
        tasks.filter((i) => i.done),
        "Completed tasks appear here.",
      )}
    </>
  );
}
