import { AccessBadge } from "../editor/AccessField.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "../../components/ui/toggle-group.tsx";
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
      <ToggleGroup type="single" value={mode} aria-label="Project view">
        {modes.map((k) => (
          <ToggleGroupItem
            value={k}
            type="button"
            key={k}
            onClick={() => setMode(k)}
          >
            {k}
            {k === "Review" && <b> {review.length}</b>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {mode === "Review" ? (
        <Card>
          <CardTitle>Projects without an open task</CardTitle>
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
              <Button
                variant="plain"
                type="button"
                className="min-w-0 flex-1 text-left font-semibold [overflow-wrap:anywhere]"
                onClick={() => go(p.id)}
              >
                {p.title} ↗
              </Button>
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
        </Card>
      ) : mode === "List" ? (
        <Card>{projects.map(row)}</Card>
      ) : mode === "Timeline" ? (
        <Card>
          <CardTitle>Project deadlines</CardTitle>
          {items
            .filter((i) => i.project && i.kind === "task" && i.due && !i.done)
            .sort((a, b) => Date.parse(a.due || "") - Date.parse(b.due || ""))
            .map(row)}
          <p>Only open project tasks with dates appear here.</p>
        </Card>
      ) : (
        <div className="lanes">
          {projects.map((p) => (
            <Card key={p.id}>
              <Button variant="plain" type="button" onClick={() => go(p.id)}>
                <strong>{p.title} ↗</strong>
              </Button>
              <AccessBadge item={p} />
              {items
                .filter(
                  (i) => i.project === p.id && i.kind === "task" && !i.done,
                )
                .map(row)}
            </Card>
          ))}
        </div>
      )}
      {!projects.length && <p>Add your first project to get started.</p>}
    </>
  );
}
