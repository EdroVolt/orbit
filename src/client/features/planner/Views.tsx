import { useState, type ReactNode } from "react";
import { type OrbitRecord } from "../../lib/ui.ts";
import { withoutNextTask } from "./projectReview.ts";
import { Button } from "../../components/ui/button.tsx";

const modes = ["List", "Board", "Timeline", "Review"] as const;

export function Views({
  items,
  go,
  row,
  newTask,
}: {
  items: OrbitRecord[];
  go: (target: string) => void;
  row: (item: OrbitRecord) => ReactNode;
  newTask: (projectId: string) => void;
}) {
  const [mode, setMode] = useState<(typeof modes)[number]>("List");
  const projects = items.filter((i) => i.kind === "project");
  const review = withoutNextTask(items);
  return (
    <>
      <div className="tabs">
        {modes.map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={k === mode}
            onClick={() => setMode(k)}
          >
            {k}
            {k === "Review" && <b> {review.length}</b>}
          </button>
        ))}
      </div>
      {mode === "Review" ? (
        <section>
          <h2>Projects without an open task</h2>
          {review.length ? (
            <p>Choose a next step for each project.</p>
          ) : (
            projects.length > 0 && <p>No active projects need a next task.</p>
          )}
          {review.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center gap-3 border-t py-3"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left font-semibold [overflow-wrap:anywhere]"
                onClick={() => go(p.id)}
              >
                {p.title} ↗
              </button>
              <Button
                type="button"
                variant="outline"
                aria-label={"Add task for " + p.title}
                onClick={() => newTask(p.id)}
              >
                Add task
              </Button>
            </div>
          ))}
        </section>
      ) : mode === "List" ? (
        <section>{projects.map(row)}</section>
      ) : mode === "Timeline" ? (
        <section>
          <h2>Project deadlines</h2>
          {items
            .filter((i) => i.project && i.kind === "task" && i.due && !i.done)
            .sort((a, b) => Date.parse(a.due || "") - Date.parse(b.due || ""))
            .map(row)}
          <p>Only open project tasks with dates appear here.</p>
        </section>
      ) : (
        <div className="lanes">
          {projects.map((p) => (
            <section key={p.id}>
              <button type="button" onClick={() => go(p.id)}>
                <strong>{p.title} ↗</strong>
              </button>
              {items
                .filter(
                  (i) => i.project === p.id && i.kind === "task" && !i.done,
                )
                .map(row)}
            </section>
          ))}
        </div>
      )}
      {!projects.length && <p>Add your first project to get started.</p>}
    </>
  );
}
