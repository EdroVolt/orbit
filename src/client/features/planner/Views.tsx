import { useState, type ReactNode } from "react";
import { type OrbitRecord } from "../../lib/ui.ts";

export function Views({
  items,
  go,
  row,
}: {
  items: OrbitRecord[];
  go: (target: string) => void;
  row: (item: OrbitRecord) => ReactNode;
}) {
  const [mode, setMode] = useState<"List" | "Board" | "Timeline">("List");
  const projects = items.filter((i) => i.kind === "project");
  return (
    <>
      <div className="tabs">
        {(["List", "Board", "Timeline"] as const).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={k === mode}
            onClick={() => setMode(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {mode === "List" ? (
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
