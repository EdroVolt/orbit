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
  const metrics: ReadonlyArray<readonly [number, string]> = [
    [done.length, "Tasks finished"],
    [decisions.length, "Decisions"],
    [delayed.length, "Overdue now"],
  ];
  return (
    <>
      <section className="planner">
        <h2>Last seven days</h2>
        <div className="metrics">
          {metrics.map(([n, k]) => (
            <div key={k}>
              <b>{n}</b>
              {k}
            </div>
          ))}
        </div>
        <p>
          {counts.map(([agent, n]) => agent + " · " + n).join("  /  ") ||
            "No assistant sessions this week"}
        </p>
        {[...delayed, ...done].slice(0, 10).map((i) => (
          <button
            type="button"
            className="row"
            key={i.id}
            onClick={() => edit(i)}
          >
            {i.done ? "✓" : "Overdue ·"} {i.title}
          </button>
        ))}
      </section>
      {!Object.keys(feeds).length && (
        <section>
          <p>
            GitHub and Trello feeds are optional. See README.md to connect them.
          </p>
        </section>
      )}
      {Object.entries(feeds).map(([name, f]) => (
        <section key={name}>
          <h2>{name}</h2>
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
        </section>
      ))}
    </>
  );
}
