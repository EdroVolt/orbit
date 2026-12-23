import { formatInstant, defaults } from "../../../shared/time.ts";
import { AccessBadge } from "../editor/AccessField.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { useCallback } from "react";
import { ArrowUpRight, ChevronRight, Clock3, Orbit, Plus } from "lucide-react";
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
  plan,
  go,
  nowTick,
  openDraft,
  optimisticPatch,
  projects,
  add,
}: Pick<
  WorkspaceContextValue,
  | "plan"
  | "go"
  | "nowTick"
  | "openDraft"
  | "optimisticPatch"
  | "projects"
  | "add"
>) {
  const row = useCallback(
    (i: OrbitRecord) => {
      const Icon = ICONS[KIND_LABELS[i.kind] as WorkspacePage] || Orbit;
      const p = projects.find((x) => x.id === i.project);
      return (
        <div className="row" key={i.id}>
          {i.kind === "task" ? (
            <Checkbox
              checked={!!i.done}
              aria-label={i.done ? "Reopen" : "Complete"}
              onCheckedChange={() =>
                void optimisticPatch(
                  i,
                  { done: !i.done },
                  i.done ? "Task reopened" : "Task completed",
                )
              }
            />
          ) : (
            <span className={"badge " + i.kind}>
              <Icon />
            </span>
          )}
          <Button
            variant="plain"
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
                    ? formatInstant(i.due, plan?.time ?? defaults)
                    : "No reminder"
                  : formatDate(i.updated, {
                      timeZone: plan?.time?.zone ?? defaults.zone,
                      day: "numeric",
                      month: "short",
                    }),
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </small>
            {(i.kind === "project" ||
              (i.access && (i.access.paused || !i.access.visible))) && (
              <AccessBadge item={i} />
            )}
          </Button>
          {i.due && !i.done && (
            <Clock3 className={Date.parse(i.due) < nowTick ? "late" : ""} />
          )}
          <Button
            variant="plain"
            type="button"
            aria-label="Edit"
            onClick={() => openDraft(i)}
          >
            {i.kind === "project" ? "Edit" : <ChevronRight />}
          </Button>
        </div>
      );
    },
    [plan, go, nowTick, openDraft, optimisticPatch, projects],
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
        <Card>
          <CardHeader>
            <Icon />
            <CardTitle>{name}</CardTitle>
            {link ? (
              <Button variant="plain" type="button" onClick={() => go(link)}>
                View all <ArrowUpRight />
              </Button>
            ) : (
              k && (
                <Button variant="plain" type="button" onClick={() => add(k)}>
                  <Plus /> Add
                </Button>
              )
            )}
          </CardHeader>
          {list.length ? (
            list.map(row)
          ) : (
            <div className="empty">
              <Icon />
              <p>{empty}</p>
              {k && (
                <Button variant="plain" type="button" onClick={() => add(k)}>
                  + New {KIND_NAMES[k]}
                </Button>
              )}
            </div>
          )}
        </Card>
      );
    },
    [add, go, row],
  );

  return { row, card };
}
