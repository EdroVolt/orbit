import {
  ToggleGroup,
  ToggleGroupItem,
} from "../components/ui/toggle-group.tsx";
import { useState } from "react";
import { taskDates } from "../features/planner/taskDates.ts";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function TasksPage() {
  const { brief, plan, tasks, quickAddForm, card, nowTick } = useWorkspace();
  const groups = taskDates(brief, nowTick, plan?.time?.zone);
  type View = keyof typeof groups;
  const [view, select] = useState<View>("All open");
  return (
    <>
      <h1>Tasks</h1>
      {quickAddForm}
      <ToggleGroup
        type="single"
        value={view}
        aria-label="Filter open tasks by deadline"
      >
        {(Object.keys(groups) as View[]).map((name) => (
          <ToggleGroupItem
            value={name}
            type="button"
            key={name}
            onClick={() => select(name)}
          >
            {name} <b>{groups[name].length}</b>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p role="status" className="text-sm my-3">
        {view === "Next 7 days"
          ? "Tomorrow through the following six days."
          : view === "Today"
            ? "Due later today. Earlier deadlines are under Overdue."
            : view === "No date"
              ? "Open tasks without a usable deadline."
              : view === "Overdue"
                ? "Past deadlines, including earlier today."
                : "All open tasks, including future deadlines."}
      </p>
      {card(
        "Tasks",
        groups[view],
        view === "All open"
          ? "Nothing here yet."
          : "No open tasks match this filter.",
        "task",
      )}
      {card(
        "Completed",
        tasks.filter((i) => i.done),
        "Completed tasks appear here.",
      )}
    </>
  );
}
