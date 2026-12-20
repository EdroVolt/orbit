import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  toDateTimeLocal,
  fromDateTimeLocal,
  type DraftRecord,
} from "../../api/client.ts";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import { reminderPreset } from "../../lib/ui.ts";
import { reminderOptions } from "./details.ts";

export function ReminderField({
  due,
  busy,
  change,
}: {
  due: DraftRecord["due"];
  busy: boolean;
  change: (value: string) => void;
}) {
  const [now, update] = useState(() => new Date());
  useEffect(() => {
    const tick = () => update(new Date());
    const boundary = new Date(now);
    boundary.setHours(now.getHours() < 17 ? 17 : 24, 0, 0, 0);
    const timer = window.setTimeout(tick, Math.max(0, +boundary - Date.now()));
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", tick);
    };
  }, [now]);
  return (
    <div className="field-block">
      <Label htmlFor="orbit-remind-at">Remind me</Label>
      <div className="presets" role="group" aria-label="Reminder presets">
        {reminderOptions(now).map(([preset, label]) => (
          <Button
            variant="plain"
            type="button"
            key={preset}
            disabled={busy}
            onClick={() => {
              const at = new Date();
              if (preset === "today" && at.getHours() >= 17) {
                update(at);
                return;
              }
              change(reminderPreset(preset, at));
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <Input
        id="orbit-remind-at"
        type="datetime-local"
        disabled={busy}
        value={toDateTimeLocal(due)}
        onChange={(e) => change(fromDateTimeLocal(e.target.value))}
      />
    </div>
  );
}
