import { useEffect, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { Button } from "../button.tsx";

interface SettingsViewProps {
  profileName: string;
  pushEnabled: boolean;
  testTime: string;
  onSaveProfile: (name: string) => void;
  onToggleReminder: () => Promise<void> | void;
  onScheduleTest: () => Promise<void> | void;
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
  const [toggling, setToggling] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  useEffect(() => {
    setNameInput(profileName);
  }, [profileName]);

  return (
    <>
      {recovery}
      <section className="planner">
        <h2>Workspace profile</h2>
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
          <input
            name="displayName"
            aria-label="Display name"
            placeholder="Personal workspace"
            maxLength={60}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
          />
          <Button type="submit">Save name</Button>
        </form>
      </section>
      <section>
        <header>
          <Bell />
          <h2>Task reminders</h2>
          <button
            type="button"
            disabled={toggling}
            onClick={async () => {
              if (toggling) return;
              setToggling(true);
              try {
                await onToggleReminder();
              } finally {
                setToggling(false);
              }
            }}
          >
            {toggling ? "Updating…" : pushEnabled ? "Disable" : "Enable"}
          </button>
        </header>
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
                disabled={scheduling}
                onClick={async () => {
                  if (scheduling) return;
                  setScheduling(true);
                  try {
                    await onScheduleTest();
                  } finally {
                    setScheduling(false);
                  }
                }}
              >
                {scheduling ? "Scheduling…" : "Test in 2 minutes"}
              </Button>
            )}
          </p>
        )}
      </section>
      {controls}
    </>
  );
}
