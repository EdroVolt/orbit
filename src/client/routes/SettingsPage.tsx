import { TravelCard } from "../features/settings/TravelCard.tsx";
import { ExceptionsCard } from "../features/settings/ExceptionsCard.tsx";
import { ScheduleCard } from "../features/settings/ScheduleCard.tsx";
import { WorkspaceTimeCard } from "../features/settings/WorkspaceTimeCard.tsx";
import { AssistantPrivacy } from "../features/settings/AssistantPrivacy.tsx";
import { SettingsView } from "../features/settings/SettingsView.tsx";
import { Controls } from "../features/planner/Controls.tsx";
import { Recovery } from "../features/planner/Recovery.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function SettingsPage() {
  const {
    profileName,
    pushEnabled,
    testTime,
    plan,
    onSaveProfile,
    onToggleReminder,
    onScheduleTest,
    onControlsMutate,
  } = useWorkspace();
  return (
    <>
      <h1>Settings</h1>
      <TravelCard />
      <WorkspaceTimeCard />
      <ScheduleCard />
      <ExceptionsCard />
      <AssistantPrivacy />
      <SettingsView
        profileName={profileName}
        pushEnabled={pushEnabled}
        testTime={testTime}
        onSaveProfile={onSaveProfile}
        onToggleReminder={onToggleReminder}
        onScheduleTest={onScheduleTest}
        recovery={<Recovery />}
        controls={<Controls plan={plan} mutate={onControlsMutate} />}
      />
    </>
  );
}
