import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import type { WeeklyRow } from "../../../shared/weekly.ts";
import { localChoices, zoned } from "../../../shared/time.ts";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";

export function ReviewNotice() {
  const { plan, nowTick, go } = useWorkspace();
  if (
    !plan?.schedule?.review.enabled ||
    !plan.weekly?.some(
      (r) => !r.completed && r.due !== null && r.due <= nowTick,
    )
  )
    return null;
  return (
    <Card className="planner mb-4">
      <CardTitle>Weekly review</CardTitle>
      <p>Your review is ready in Insights.</p>
      <Button variant="outline" onClick={() => go("Insights")}>
        Open weekly review
      </Button>
    </Card>
  );
}
export function WeeklyReview() {
  const { plan } = useWorkspace();
  if (!plan?.schedule?.review.enabled) return null;
  if (!plan.weekly?.length)
    return (
      <p role="alert">
        Weekly reviews are paused. Check schedule exceptions and review history
        before recovering from a verified snapshot.
      </p>
    );
  return plan.weekly.map((row) => <ReviewItem key={row.week} row={row} />);
}
function ReviewItem({ row }: { row: WeeklyRow }) {
  const { features, nowTick, pushEnabled } = useWorkspace();
  const client = useQueryClient();
  const [value, set] = useState<string | null>(null);
  const [error, fail] = useState("");
  const [busy, pending] = useState(false);
  const [base, remember] = useState(row);
  const stale =
    value !== null &&
    (base.revision !== row.revision ||
      base.due !== row.due ||
      base.zone !== row.zone);
  const local = (ms: number) =>
    zoned(ms, row.zone).toPlainDateTime().toString({ smallestUnit: "minute" });
  function choices() {
    try {
      return value ? localChoices(value, row.zone) : null;
    } catch {
      return null;
    }
  }
  const options = choices();
  async function save(postpone: string | null, offset?: string) {
    if (busy || stale || features.releaseMaintenance) return;
    pending(true);
    fail("");
    try {
      await apiFetch("weekly-review", "POST", {
        week: row.week,
        revision: row.revision,
        expectedDue: row.due,
        zone: row.zone,
        postpone,
        offset,
      });
      set(null);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not update your review.");
    } finally {
      await client.invalidateQueries({ queryKey: orbitKeys.plan });
      pending(false);
    }
  }
  return (
    <Card className="planner mb-4">
      <CardTitle>
        Weekly review · {row.current ? "This week" : row.week}
      </CardTitle>
      <p>
        {row.week} – {row.end} · {row.zone}
      </p>
      {row.completed ? (
        <p role="status">Reviewed. Weekly totals continue through {row.end}.</p>
      ) : (
        <>
          <p>
            {row.reason}
            {row.due !== null && " · " + local(row.due).replace("T", " ")}
          </p>
          {!pushEnabled && (
            <small>
              Push is off on this device. You can still review in Orbit.
            </small>
          )}
          <fieldset
            className="grid min-w-0 gap-3 mt-3"
            disabled={busy || features.releaseMaintenance}
          >
            {value === null ? (
              <div className="flex gap-2 flex-wrap">
                <Button onClick={() => save(null)}>Mark reviewed</Button>
                {row.due !== null && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      remember(row);
                      fail("");
                      set(local(Math.max(nowTick, row.due ?? 0) + 3600000));
                    }}
                  >
                    Postpone
                  </Button>
                )}
              </div>
            ) : (
              <>
                <Label className="grid gap-1 min-w-0">
                  Remind me later · {row.zone}
                  <Input
                    type="datetime-local"
                    value={value}
                    onChange={(e) => {
                      fail("");
                      set(e.target.value.slice(0, 16));
                    }}
                  />
                </Label>
                {stale ? (
                  <p role="alert">
                    This review changed. Cancel to see the latest.
                  </p>
                ) : options?.gap ? (
                  <p role="alert">
                    This time is skipped. Choose a different time.
                  </p>
                ) : !options ||
                  options.options.every(
                    (o) =>
                      o.epochMilliseconds <= Math.max(nowTick, row.due ?? 0),
                  ) ? (
                  <p role="alert">
                    Choose a time later than now and the current reminder.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {options &&
                    !options.gap &&
                    options.options.map((o) => (
                      <Button
                        key={o.offset}
                        disabled={
                          stale ||
                          o.epochMilliseconds <= Math.max(nowTick, row.due ?? 0)
                        }
                        onClick={() => save(value, o.offset)}
                      >
                        Save postponement
                        {options.options.length > 1 ? " · UTC" + o.offset : ""}
                      </Button>
                    ))}
                  <Button
                    variant="outline"
                    onClick={() => {
                      set(null);
                      fail("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </fieldset>
        </>
      )}
    </Card>
  );
}
