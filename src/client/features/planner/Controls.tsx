import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { activeTrip } from "../../../shared/travel.ts";
import { Input } from "../../components/ui/input.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Label } from "../../components/ui/label.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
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
  const { nowTick } = useWorkspace();
  if (!plan) return null;
  const trip = activeTrip(plan.travel, nowTick);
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
    <Card className="planner">
      <CardTitle>Recurring tasks</CardTitle>
      <p>
        Created at the selected time on the host PC. Missed runs catch up the
        same day.
      </p>
      <form onSubmit={submit("rules")}>
        <Input
          required
          pattern=".*\S.*"
          maxLength={200}
          name="title"
          aria-label="Recurring task"
          title="Enter a task name with at least one non-space character."
          placeholder="Plan the day"
        />
        <NativeSelect name="days" aria-label="Repeat">
          <NativeSelectOption>Weekdays</NativeSelectOption>
          <NativeSelectOption>Daily</NativeSelectOption>
          <NativeSelectOption>Monday</NativeSelectOption>
        </NativeSelect>
        <Input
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
              {trip?.routineIds.includes(r.id) ? " · " + trip.zone : ""}
            </small>
          </div>
          <Button
            variant="plain"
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
          </Button>
        </div>
      ))}
      <CardTitle>Quiet hours</CardTitle>
      {trip?.quiet && <p>Following {trip.zone} during travel.</p>}
      <p>Use equal times to turn off. Alerts over an hour old expire.</p>
      <form key={plan.hours.start + plan.hours.end} onSubmit={submit("quiet")}>
        {(["start", "end"] as const).map((k) => (
          <Label key={k}>
            {k}{" "}
            <Input type="time" required name={k} defaultValue={plan.hours[k]} />
          </Label>
        ))}
        <Button type="submit" disabled={posting}>
          Save hours
        </Button>
      </form>
      <CardTitle>Latest local snapshot</CardTitle>
      <p>{plan.backup} · Recovery steps in README.md</p>
      {plan.retentionError && (
        <p role="alert">
          Older snapshots could not be removed. Check disk space and file
          permissions.
        </p>
      )}
    </Card>
  );
}
