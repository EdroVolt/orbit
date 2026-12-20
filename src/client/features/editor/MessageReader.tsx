import { CardTitle } from "../../components/ui/card.tsx";
import type { DraftRecord } from "../../api/client.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
export function MessageReader({
  draft,
  projects,
}: {
  draft: DraftRecord;
  projects: OrbitRecord[];
}) {
  return (
    <div className="message-reading">
      <CardTitle>{draft.title}</CardTitle>
      {draft.project && (
        <small>{projects.find((p) => p.id === draft.project)?.title}</small>
      )}
      <p>{draft.notes || "No additional notes."}</p>
    </div>
  );
}
