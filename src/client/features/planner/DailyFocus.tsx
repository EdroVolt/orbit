import { defaults, deviceZone } from "../../../shared/time.ts";
import { Button } from "../../components/ui/button.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "../../components/ui/collapsible.tsx";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import {
  activeFocus,
  focusDayAfterChange,
  dailyKey,
  focusLimit,
  localDay,
  readFocus,
} from "./daily.ts";

export function DailyFocus() {
  const { nowTick, plan } = useWorkspace();
  const zone = plan?.time?.zone ?? defaults.zone;
  const day = localDay(nowTick, zone);
  return <FocusList day={day} key={zone + day} />;
}

function FocusList({ day }: { day: string }) {
  const { plan, brief, row, projects, go, add, tasks } = useWorkspace();
  const zone = plan?.time?.zone ?? defaults.zone;
  const [state, setState] = useState(() => {
    const read = () => localStorage.getItem(dailyKey);
    const current = readFocus(day, read);
    try {
      const old = JSON.parse(read() || "null");
      if (old && old.zone !== zone) {
        return focusDayAfterChange(old, zone, Date.now(), deviceZone()) === day
          ? readFocus(old.day, read)
          : { ids: [], temporary: false };
      }
    } catch {
      /* readFocus already handles unavailable storage. */
    }
    return current;
  });
  useEffect(() => {
    try {
      const old = JSON.parse(localStorage.getItem(dailyKey) || "null");
      if (
        plan?.time &&
        old &&
        old.zone !== zone &&
        focusDayAfterChange(old, zone, Date.now(), deviceZone()) === day
      ) {
        localStorage.setItem(dailyKey, JSON.stringify({ ...old, day, zone }));
      }
    } catch {
      /* keep existing selections in memory */
    }
  }, [plan?.time, day, zone]);
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (e.key === dailyKey || e.key === null)
        setState(readFocus(day, () => localStorage.getItem(dailyKey)));
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [day]);
  const pendingFocus = useRef<string | null>(null);
  const picker = useRef<HTMLSelectElement>(null);
  const selected = activeFocus(state.ids, brief.open);
  const ids = selected.map((t) => t.id);
  const available = brief.open.filter(
    (t) => !t.archived && !ids.includes(t.id),
  );
  const [showCompleted, setShowCompleted] = useState(false);
  const completed = tasks.filter((t) => t.done);
  const names = new Map(projects.map((p) => [p.id, p.title]));
  function save(next: string[], changed: string) {
    if (localDay(Date.now(), zone) !== day) return;
    pendingFocus.current = changed;
    try {
      localStorage.setItem(dailyKey, JSON.stringify({ day, zone, ids: next }));
      setState({ ids: next, temporary: false });
    } catch {
      setState({ ids: next, temporary: true });
    }
  }
  function restoreFocus(id: string) {
    return (node: HTMLButtonElement | null) => {
      if (node && pendingFocus.current === id) {
        pendingFocus.current = null;
        node.focus();
      }
    };
  }
  useEffect(() => {
    if (pendingFocus.current) {
      pendingFocus.current = null;
      picker.current?.focus();
    }
  }, [state]);
  return (
    <>
      <Card className="focus-list" aria-label="Daily focus">
        <CardHeader>
          <CardTitle>Daily focus</CardTitle>
          <span role="status">
            {ids.length} of {focusLimit}
          </span>
        </CardHeader>
        <p className="text-sm">
          {state.temporary
            ? "Storage unavailable. Picks may disappear when you leave this page."
            : "On this device until midnight in " +
              zone +
              ". Deadlines stay unchanged."}
        </p>
        {selected.map((t) => (
          <div key={t.id} className="flex items-center">
            <div className="min-w-0 flex-1">{row(t)}</div>
            <Button
              variant="plain"
              type="button"
              className="focus-action"
              ref={restoreFocus(t.id)}
              aria-label={"Unfocus: " + t.title}
              onClick={() =>
                save(
                  ids.filter((id) => id !== t.id),
                  t.id,
                )
              }
            >
              Unfocus
            </Button>
          </div>
        ))}
        {ids.length < focusLimit &&
          (available.length ? (
            <NativeSelect
              ref={picker}
              className="w-full min-w-0 rounded-xl border p-3"
              aria-label="Add an open task to daily focus"
              value=""
              onChange={(e) => {
                if (e.target.value)
                  save([...ids, e.target.value], e.target.value);
              }}
            >
              <NativeSelectOption value="" disabled>
                Choose an open task…
              </NativeSelectOption>
              {available.map((t) => (
                <NativeSelectOption key={t.id} value={t.id}>
                  {[t.title, names.get(t.project ?? "")]
                    .filter(Boolean)
                    .join(" · ")}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            !ids.length && <p>Add a task to start planning your day.</p>
          ))}
      </Card>
      <Card className="focus-list" aria-label="Up next">
        <CardHeader>
          <CardTitle>Up next</CardTitle>
          <Button variant="plain" type="button" onClick={() => go("Tasks")}>
            View all
          </Button>
        </CardHeader>
        {available.slice(0, 6).map((t) => (
          <div key={t.id} className="flex items-center">
            <div className="min-w-0 flex-1">{row(t)}</div>
            {ids.length < focusLimit && (
              <Button
                variant="plain"
                type="button"
                className="focus-action"
                ref={restoreFocus(t.id)}
                aria-label={"Focus: " + t.title}
                onClick={() => save([...ids, t.id], t.id)}
              >
                Focus
              </Button>
            )}
          </div>
        ))}
        {!available.length && (
          <div className="empty">
            <p>
              {ids.length
                ? "All open tasks are in focus."
                : "Your task list is clear."}
            </p>
            <Button variant="plain" type="button" onClick={() => add("task")}>
              + New task
            </Button>
          </div>
        )}
      </Card>
      <Collapsible
        className="completed"
        open={showCompleted}
        onOpenChange={setShowCompleted}
      >
        <CollapsibleTrigger>Completed ({completed.length})</CollapsibleTrigger>
        <CollapsibleContent>
          {showCompleted && completed.map(row)}
          <Button variant="plain" type="button" onClick={() => go("Tasks")}>
            View all tasks
          </Button>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
}
