import { useState } from "react";
import { Temporal } from "@js-temporal/polyfill";
import {
  orderedExceptions,
  resolveDay,
  type Exception,
} from "../../../shared/exceptions.ts";
import type { Schedule } from "../../../shared/schedule.ts";
import { Button } from "../../components/ui/button.tsx";
export function Preview({
  item,
  schedule,
  others,
}: {
  item: Exception;
  schedule: Schedule;
  others: Exception[];
}) {
  const start = Temporal.PlainDate.from(item.start);
  const count = start.until(item.end).days + 1;
  const items = orderedExceptions([...others, item]);
  const [page, setPage] = useState(0);
  const offset = Math.min(page, Math.floor((count - 1) / 7)) * 7;
  return (
    <div className="rounded-lg border p-3 text-sm">
      <strong>
        {count > 7
          ? "Preview " +
            (offset + 1) +
            "–" +
            Math.min(offset + 7, count) +
            " of " +
            count +
            " days"
          : "Preview"}
      </strong>
      {Array.from({ length: Math.min(count - offset, 7) }, (_, i) => {
        const date = start.add({ days: i + offset });
        const { working, periods, source } = resolveDay(date, schedule, items);
        return (
          <div className="break-words" key={i}>
            {date.toString()} · {source} ·{" "}
            {working
              ? periods.map((p) => p.start + "–" + p.end).join(", ") ||
                "Hours unset"
              : "Day off"}
          </div>
        );
      })}
      {count > 7 && <small>Through {item.end} inclusive</small>}
      {count > 7 && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!offset}
            onClick={() => setPage(offset / 7 - 1)}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={offset + 7 >= count}
            onClick={() => setPage(offset / 7 + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
