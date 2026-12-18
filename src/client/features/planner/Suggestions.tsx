import { blocked } from "../../../shared/focus.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";

export function Suggestions({
  items,
  edit,
}: {
  items: OrbitRecord[];
  edit: (item: DraftRecord) => void;
}) {
  const rows = items.filter(blocked).slice(0, 5);
  return rows.length ? (
    <section>
      <h2>Possible blockers</h2>
      {rows.map((i) => (
        <div key={i.id} className="row">
          <button type="button" className="label" onClick={() => edit(i)}>
            {i.title}
          </button>
          {i.kind === "update" && (
            <button
              type="button"
              onClick={() =>
                edit({
                  kind: "task",
                  title: ("Follow up · " + i.title).slice(0, 500),
                  project: i.project,
                  notes: "",
                  due: "",
                })
              }
            >
              Draft task
            </button>
          )}
        </div>
      ))}
    </section>
  ) : null;
}
