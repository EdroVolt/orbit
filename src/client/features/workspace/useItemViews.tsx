import { useCallback } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Orbit,
  Plus,
} from "lucide-react";
import {
  formatDate,
  KIND_LABELS,
  KIND_NAMES,
  type ItemKind,
} from "../../api/client.ts";
import { type OrbitRecord, type WorkspacePage } from "../../lib/ui.ts";
import { ICONS, isWorkspacePage } from "../../app/navigation.ts";
import type { WorkspaceContextValue } from "../../app/WorkspaceContext.ts";

export function useItemViews({
  go,
  nowTick,
  openDraft,
  optimisticPatch,
  projects,
  add,
}: Pick<
  WorkspaceContextValue,
  "go" | "nowTick" | "openDraft" | "optimisticPatch" | "projects" | "add"
>) {
  const row = useCallback(
    (i: OrbitRecord) => {
      const Icon = ICONS[KIND_LABELS[i.kind] as WorkspacePage] || Orbit;
      const p = projects.find((x) => x.id === i.project);
      return (
        <div className="row" key={i.id}>
          {i.kind === "task" ? (
            <button
              type="button"
              aria-label={i.done ? "Reopen" : "Complete"}
              onClick={() =>
                void optimisticPatch(
                  i,
                  { done: !i.done },
                  i.done ? "Task reopened" : "Task completed",
                )
              }
            >
              {i.done ? <CheckCircle2 /> : <Circle />}
            </button>
          ) : (
            <span className={"badge " + i.kind}>
              <Icon />
            </span>
          )}
          <button
            type="button"
            className="label"
            onClick={() => (i.kind === "project" ? go(i.id) : openDraft(i))}
          >
            <strong className={i.done ? "line-through opacity-60" : ""}>
              {i.title}
            </strong>
            <small>
              {[
                p?.title,
                i.kind === "task" && i.priority === "High"
                  ? "High priority"
                  : "",
                i.source,
                i.kind === "task"
                  ? i.due
                    ? formatDate(i.due)
                    : "No reminder"
                  : formatDate(i.updated, { day: "numeric", month: "short" }),
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </small>
          </button>
          {i.due && !i.done && (
            <Clock3 className={Date.parse(i.due) < nowTick ? "late" : ""} />
          )}
          <button type="button" aria-label="Edit" onClick={() => openDraft(i)}>
            {i.kind === "project" ? "Edit" : <ChevronRight />}
          </button>
        </div>
      );
    },
    [go, nowTick, openDraft, optimisticPatch, projects],
  );

  const card = useCallback(
    (
      name: string,
      list: OrbitRecord[],
      empty: string,
      k?: ItemKind | null,
      link?: WorkspacePage,
    ) => {
      const targetKey = link || (isWorkspacePage(name) ? name : undefined);
      const Icon = (targetKey && ICONS[targetKey]) || Orbit;
      return (
        <section>
          <header>
            <Icon />
            <h2>{name}</h2>
            {link ? (
              <button type="button" onClick={() => go(link)}>
                View all <ArrowUpRight />
              </button>
            ) : (
              k && (
                <button type="button" onClick={() => add(k)}>
                  <Plus /> Add
                </button>
              )
            )}
          </header>
          {list.length ? (
            list.map(row)
          ) : (
            <div className="empty">
              <Icon />
              <p>{empty}</p>
              {k && (
                <button type="button" onClick={() => add(k)}>
                  + New {KIND_NAMES[k]}
                </button>
              )}
            </div>
          )}
        </section>
      );
    },
    [add, go, row],
  );

  return { row, card };
}
