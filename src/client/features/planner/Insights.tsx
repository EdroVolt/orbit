import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { useLayoutEffect, useRef, useState } from "react";
import { week } from "../../../shared/focus.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, FeedMap, SessionRecord } from "../../api/client.ts";
import { when } from "./when.ts";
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
  const { done, decisions, delayed, counts } = week(items, sessions);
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
          Completions and decisions from the last seven days, plus all tasks
          currently overdue.
        </p>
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
            "No assistant sessions this week"}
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
                {current.verb} {when(i[current.date])}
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
            {f.updated && when(f.updated)}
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
