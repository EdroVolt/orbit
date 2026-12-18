import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/button.tsx";
import type { PlanState } from "../../api/client.ts";

export function Controls({
  plan,
  mutate,
}: {
  plan: PlanState | null;
  mutate: (
    path: string,
    method: "POST" | "DELETE",
    body: unknown,
  ) => Promise<boolean>;
}) {
  const [posting, setPosting] = useState(false);
  if (!plan) return null;
  const submit = (path: string) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (posting) return;
    setPosting(true);
    try {
      if (await mutate(path, "POST", Object.fromEntries(new FormData(form))))
        form.reset();
    } finally {
      setPosting(false);
    }
  };
  return (
    <section className="planner">
      <h2>Recurring tasks</h2>
      <p>
        Created at the selected time on the host PC. Missed runs catch up the
        same day.
      </p>
      <form onSubmit={submit("rules")}>
        <input
          required
          pattern=".*\S.*"
          maxLength={200}
          name="title"
          aria-label="Recurring task"
          title="Enter a task name with at least one non-space character."
          placeholder="Plan the day"
        />
        <select name="days" aria-label="Repeat">
          <option>Weekdays</option>
          <option>Daily</option>
          <option>Monday</option>
        </select>
        <input
          name="time"
          aria-label="At"
          type="time"
          required
          defaultValue="09:00"
        />
        <Button type="submit" disabled={posting}>
          Add routine
        </Button>
      </form>
      {plan.rules.map((r, index) => (
        <div className="row" key={r.id}>
          <div className="label">
            <strong>{r.title}</strong>
            <small>
              {r.days} · {r.time}
            </small>
          </div>
          <button
            aria-label={[
              "Stop routine",
              r.title,
              r.days,
              r.time,
              index + 1,
            ].join(", ")}
            type="button"
            onClick={() =>
              mutate("rules/" + encodeURIComponent(r.id), "DELETE", {})
            }
          >
            Stop routine
          </button>
        </div>
      ))}
      <h2>Quiet hours</h2>
      <p>Use equal times to turn off. Alerts over an hour old expire.</p>
      <form key={plan.hours.start + plan.hours.end} onSubmit={submit("quiet")}>
        {(["start", "end"] as const).map((k) => (
          <label key={k}>
            {k}{" "}
            <input type="time" required name={k} defaultValue={plan.hours[k]} />
          </label>
        ))}
        <Button type="submit" disabled={posting}>
          Save hours
        </Button>
      </form>
      <h2>Latest local snapshot</h2>
      <p>{plan.backup} · Recovery steps in README.md</p>
      {plan.retentionError && (
        <p role="alert">
          Older snapshots could not be removed. Check disk space and file
          permissions.
        </p>
      )}
    </section>
  );
}
