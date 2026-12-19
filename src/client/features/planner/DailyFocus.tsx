import { useEffect, useState } from "react";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import {
  activeFocus,
  dailyKey,
  focusLimit,
  localDay,
  readFocus,
} from "./daily.ts";

export function DailyFocus() {
  const { nowTick } = useWorkspace();
  const day = localDay(nowTick);
  return <FocusList day={day} key={day} />;
}

function FocusList({ day }: { day: string }) {
  const { brief, row, projects } = useWorkspace();
  const [state, setState] = useState(() =>
    readFocus(day, () => localStorage.getItem(dailyKey)),
  );
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (e.key === dailyKey || e.key === null)
        setState(readFocus(day, () => localStorage.getItem(dailyKey)));
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [day]);
  const selected = activeFocus(state.ids, brief.open);
  const ids = selected.map((t) => t.id);
  const available = brief.open.filter(
    (t) => !t.archived && !ids.includes(t.id),
  );
  const names = new Map(projects.map((p) => [p.id, p.title]));
  function save(next: string[]) {
    if (localDay(Date.now()) !== day) return;
    try {
      localStorage.setItem(dailyKey, JSON.stringify({ day, ids: next }));
      setState({ ids: next, temporary: false });
    } catch {
      setState({ ids: next, temporary: true });
    }
  }
  return (
    <section aria-label="Daily focus">
      <header>
        <h2>Daily focus</h2>
        <span role="status">
          {ids.length} of {focusLimit}
        </span>
      </header>
      <p className="text-sm mb-3">
        {state.temporary
          ? "Storage unavailable. Picks may disappear when you leave this page."
          : "On this device until midnight. Deadlines stay unchanged."}
      </p>
      {selected.map((t) => (
        <div key={t.id} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{row(t)}</div>
          <button
            type="button"
            className="text-sm p-2"
            aria-label={"Remove from focus: " + t.title}
            onClick={() => save(ids.filter((id) => id !== t.id))}
          >
            Remove
          </button>
        </div>
      ))}
      {ids.length < focusLimit &&
        (available.length ? (
          <select
            className="w-full min-w-0 rounded-xl border p-3 bg-transparent"
            aria-label="Add an open task to daily focus"
            value=""
            onChange={(e) => {
              if (e.target.value) save([...ids, e.target.value]);
            }}
          >
            <option value="" disabled>
              Choose an open task…
            </option>
            {available.map((t) => (
              <option key={t.id} value={t.id}>
                {[t.title, names.get(t.project ?? "")]
                  .filter(Boolean)
                  .join(" · ")}
              </option>
            ))}
          </select>
        ) : (
          !ids.length && <p>Add a task to start planning your day.</p>
        ))}
    </section>
  );
}
