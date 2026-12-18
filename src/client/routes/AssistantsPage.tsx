import { Suggestions } from "../features/planner/Suggestions.tsx";
import { Sessions } from "../features/workspace/Sessions.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function AssistantsPage() {
  const { items, sessions, projects, openDraft } = useWorkspace();
  return (
    <>
      <h1>Assistants</h1>
      <Suggestions items={items} edit={openDraft} />
      <Sessions
        sessions={sessions}
        items={items}
        projects={projects}
        edit={openDraft}
      />
    </>
  );
}
