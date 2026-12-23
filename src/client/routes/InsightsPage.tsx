import { WeeklyReview } from "../features/planner/WeeklyReview.tsx";
import { Insights } from "../features/planner/Insights.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function InsightsPage() {
  const { items, sessions, feeds, openDraft } = useWorkspace();
  return (
    <>
      <h1>Insights</h1>
      <WeeklyReview />
      <Insights
        items={items}
        sessions={sessions}
        feeds={feeds}
        edit={openDraft}
      />
    </>
  );
}
