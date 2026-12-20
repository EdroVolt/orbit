import { Input } from "../../components/ui/input.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { useEffect, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";

interface SettingsViewProps {
  profileName: string;
  pushEnabled: boolean;
  testTime: string;
  onSaveProfile: (name: string) => void;
  onToggleReminder: () => Promise<boolean | void> | boolean | void;
  onScheduleTest: () => Promise<boolean | void> | boolean | void;
  recovery: ReactNode;
  controls: ReactNode;
}

export function SettingsView({
  profileName,
  pushEnabled,
  testTime,
  onSaveProfile,
  onToggleReminder,
  onScheduleTest,
  recovery,
  controls,
}: SettingsViewProps) {
  const [nameInput, setNameInput] = useState(profileName);
  const [busyAction, setBusyAction] = useState<"toggle" | "schedule" | null>(
    null,
  );
  const reminderBusy = busyAction !== null;

  useEffect(() => {
    setNameInput(profileName);
  }, [profileName]);

  return (
    <>
      {recovery}
      <Card className="planner">
        <CardTitle>Workspace profile</CardTitle>
        <p>
          Stored only in this browser to personalize your greeting and sidebar
          label.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = nameInput.trim();
            setNameInput(trimmed);
            onSaveProfile(trimmed);
          }}
        >
          <Input
            name="displayName"
            aria-label="Display name"
            placeholder="Personal workspace"
            maxLength={60}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <Button type="submit">Save name</Button>
        </form>
      </Card>
      <Card>
        <CardHeader>
          <Bell />
          <CardTitle>Task reminders</CardTitle>
          <Button
            variant="plain"
            type="button"
            disabled={reminderBusy}
            onClick={async () => {
              if (reminderBusy) return;
              setBusyAction("toggle");
              try {
                await onToggleReminder();
              } finally {
                setBusyAction(null);
              }
            }}
          >
            {busyAction === "toggle"
              ? "Updating…"
              : pushEnabled
                ? "Disable"
                : "Enable"}
          </Button>
        </CardHeader>
        <p>
          Set a reminder when editing a task. On iPhone, add Orbit to your Home
          Screen first.
        </p>
        {pushEnabled && (
          <p>
            {testTime ? (
              <span role="status">
                Close Orbit now. Your test task is due at {testTime}. Allow up
                to a minute for delivery.
              </span>
            ) : (
              <Button
                type="button"
                disabled={reminderBusy}
                onClick={async () => {
                  if (reminderBusy) return;
                  setBusyAction("schedule");
                  try {
                    await onScheduleTest();
                  } finally {
                    setBusyAction(null);
                  }
                }}
              >
                {busyAction === "schedule"
                  ? "Scheduling…"
                  : "Test in 2 minutes"}
              </Button>
            )}
          </p>
        )}
      </Card>
      {controls}
    </>
  );
}
