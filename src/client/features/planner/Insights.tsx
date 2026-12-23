import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { useLayoutEffect, useRef, useState } from "react";
import { week } from "../../../shared/focus.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, FeedMap, SessionRecord } from "../../api/client.ts";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { defaults, formatInstant } from "../../../shared/time.ts";
import { LinkedRow } from "./LinkedRow.tsx";

export function Insights({
  items,
  sessions,
  feeds,
  edit,
}: {
  items: OrbitRecord[];
  sessions: SessionRecord[];
  feeds: FeedMap;
  edit: (item: DraftRecord) => void;
}) {
  const { nowTick, plan } = useWorkspace();
  const time = plan?.time ?? defaults;
  const [rolling, setRolling] = useState(false);
  const { done, decisions, delayed, counts } = week(
    items,
    sessions,
    nowTick,
    rolling ? undefined : time,
  );
  const metrics = [
    {
      label: "Tasks finished",
      records: done,
      date: "completedAt",
      verb: "Finished",
    },
    {
      label: "Decisions",
      records: decisions,
      date: "created",
      verb: "Recorded",
    },
    { label: "Overdue now", records: delayed, date: "due", verb: "Due" },
  ] as const;
  const [selected, select] = useState(() =>
    delayed.length ? 2 : done.length ? 0 : decisions.length ? 1 : 0,
  );
  const [limit, setLimit] = useState(10);
  const current = metrics[selected];
  const nextRow = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (limit > 10) nextRow.current?.focus();
  }, [limit]);
  return (
    <>
      <Card className="planner">
        <CardTitle>Weekly review</CardTitle>
        <p>
          {rolling ? "Last seven days" : "This week"} · {time.zone}. Overdue
          tasks are current.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setRolling(!rolling);
            setLimit(10);
          }}
        >
          {rolling ? "Show this week" : "Show last seven days"}
        </Button>
        <div className="metrics" role="group" aria-label="Review activity">
          {metrics.map(({ label, records }, index) => (
            <Button
              variant="plain"
              type="button"
              key={label}
              aria-pressed={current.label === label}
              onClick={() => {
                select(index);
                setLimit(10);
              }}
            >
              <b>{records.length}</b>
              {label}
            </Button>
          ))}
        </div>
        <p>
          {counts.map(([agent, n]) => agent + " · " + n).join("  /  ") ||
            "No assistant sessions in this period"}
        </p>
        <h3 role="status">
          {current.label} · {Math.min(limit, current.records.length)} of{" "}
          {current.records.length}
        </h3>
        {!current.records.length && <p>No matching records.</p>}
        {current.records.slice(0, limit).map((i, index) => (
          <Button
            variant="plain"
            ref={index === limit - 10 ? nextRow : undefined}
            type="button"
            className="row"
            key={i.id}
            onClick={() => edit(i)}
          >
            <span className="label text-left">
              <strong>{i.title}</strong>
              <small>
                {current.verb} {formatInstant(i[current.date], time)}
              </small>
            </span>
          </Button>
        ))}
        {current.records.length > limit && (
          <Button
            variant="plain"
            type="button"
            className="py-3 font-semibold"
            onClick={() => setLimit((n) => n + 10)}
          >
            Show more
          </Button>
        )}
      </Card>
      {!Object.keys(feeds).length && (
        <Card>
          <p>
            GitHub and Trello feeds are optional. See README.md to connect them.
          </p>
        </Card>
      )}
      {Object.entries(feeds).map(([name, f]) => (
        <Card key={name}>
          <CardTitle>{name}</CardTitle>
          <p>
            {f.error
              ? f.limited
                ? "Rate limit reached · data may be stale"
                : "Refresh failed · data may be stale"
              : f.limited
                ? "Rate limit reached · partial update"
                : f.partial
                  ? "Partial update"
                  : "Updated"}{" "}
            {f.updated && formatInstant(f.updated, time)}
          </p>
          {f.rows?.map((r, index) => (
            <LinkedRow key={JSON.stringify([r.url, index])} url={r.url}>
              <div className="label">
                <strong>{r.title}</strong>
                <small>{r.detail}</small>
              </div>
            </LinkedRow>
          ))}
          {!f.error && !f.partial && !f.limited && !f.rows?.length && (
            <p>No open items</p>
          )}
        </Card>
      ))}
    </>
  );
}
