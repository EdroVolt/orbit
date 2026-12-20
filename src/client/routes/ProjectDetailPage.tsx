import { AccessBadge } from "../features/editor/AccessField.tsx";
import { useParams } from "@tanstack/react-router";
import { KIND_LABELS } from "../api/client.ts";
import { Markdown } from "../components/Markdown.tsx";
import { Button } from "../components/ui/button.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";
import { HandoffPreview } from "../features/planner/HandoffPreview.tsx";

export function ProjectDetailPage() {
  const { projectId } = useParams({ strict: false }) as { projectId?: string };
  const { projects, ofKind, add, openDraft, card } = useWorkspace();
  const current = projects.find((i) => i.id === projectId);
  if (!current) {
    return (
      <>
        <h1>Project not found</h1>
        <p>This project may have been deleted.</p>
      </>
    );
  }
  return (
    <>
      <h1>{current.title}</h1>
      <AccessBadge item={current} />
      <Markdown text={current.notes} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => add("update", current.id)}>
          Write handoff
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => openDraft(current)}
        >
          Edit project
        </Button>
      </div>
      <HandoffPreview key={current.id} project={current} />
      {(["task", "decision", "update"] as const).map((k) => (
        <div className="project-records" key={k}>
          {card(
            KIND_LABELS[k],
            ofKind(k).filter((i) => i.project === current.id),
            "Nothing here yet.",
            k,
          )}
        </div>
      ))}
    </>
  );
}
