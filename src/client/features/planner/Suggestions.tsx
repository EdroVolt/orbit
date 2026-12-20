import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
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
    <Card>
      <CardTitle>Possible blockers</CardTitle>
      {rows.map((i) => (
        <div key={i.id} className="row">
          <Button
            variant="plain"
            type="button"
            className="label"
            onClick={() => edit(i)}
          >
            {i.title}
          </Button>
          {i.kind === "update" && (
            <Button
              variant="plain"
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
            </Button>
          )}
        </div>
      ))}
    </Card>
  ) : null;
}
