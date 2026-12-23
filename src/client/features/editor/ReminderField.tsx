import { presetZone } from "../../../shared/travel.ts";
import { workSuggestion } from "../../../shared/exceptions.ts";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import { useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogFooter,
} from "../../components/ui/alert-dialog.tsx";
import { reminderPreset } from "../../lib/ui.ts";
import { reminderOptions } from "./details.ts";
import {
  defaults,
  displayZone,
  zoned,
  localChoices,
  formatInstant,
} from "../../../shared/time.ts";
import { useWorkspace } from "../../app/WorkspaceContext.ts";

export function ReminderField({
  due,
  busy,
  change,
}: {
  due?: string;
  busy: boolean;
  change: (value: string) => void;
}) {
  const { plan, nowTick } = useWorkspace();
  const time = plan?.time ?? defaults;
  const zone = displayZone(time);
  const clock = presetZone(plan?.travel, nowTick, time.zone);
  const [choice, choose] = useState<{
    zone: string;
    value: string;
    result: ReturnType<typeof localChoices>;
  } | null>(null);
  const [error, fail] = useState("");
  const stamp = Date.parse(due || "");
  function select(value: string, inputZone = zone) {
    fail("");
    if (!value) {
      change("");
      return;
    }
    try {
      const result = localChoices(value, inputZone);
      if (result.gap || result.options.length > 1)
        choose({ zone: inputZone, value, result });
      else change(new Date(result.options[0].epochMilliseconds).toISOString());
    } catch {
      fail("Choose a valid local date and time.");
    }
  }
  return (
    <div className="field-block">
      <Label htmlFor="orbit-remind-at">Remind me · {zone}</Label>
      <div className="presets" role="group" aria-label="Reminder presets">
        {reminderOptions(new Date(nowTick), clock).map(([preset, label]) => (
          <Button
            variant="plain"
            type="button"
            key={preset}
            disabled={busy}
            onClick={() => {
              const now = new Date();
              const current = presetZone(plan?.travel, +now, time.zone);
              if (preset === "today" && zoned(+now, current).hour >= 17) {
                fail("Choose a future time.");
                return;
              }
              fail("");
              change(reminderPreset(preset, now, current));
            }}
          >
            {label}
          </Button>
        ))}
        {plan?.schedule &&
          plan.exceptions &&
          [false, true].map((nextWeek) => (
            <Button
              key={String(nextWeek)}
              variant="plain"
              type="button"
              disabled={busy}
              onClick={() => {
                if (!plan.schedule || !plan.exceptions) return;
                const value = workSuggestion(
                  Date.now(),
                  time,
                  plan.schedule,
                  plan.exceptions.items,
                  nextWeek,
                );
                if (!value) {
                  fail(
                    nextWeek
                      ? "No working days next week."
                      : "No working days in the next 366 days.",
                  );
                  return;
                }
                select(value, time.zone);
              }}
            >
              {nextWeek ? "Next week" : "Next working day"}
            </Button>
          ))}
      </div>
      {clock !== time.zone ? (
        <small>
          Day presets follow {clock}. Next working day and Next week follow{" "}
          {time.zone}.
        </small>
      ) : (
        zone !== time.zone && <small>Day presets follow {time.zone}.</small>
      )}
      <Input
        id="orbit-remind-at"
        type="datetime-local"
        disabled={busy}
        value={
          Number.isFinite(stamp)
            ? zoned(stamp, zone)
                .toPlainDateTime()
                .toString({ smallestUnit: "minute" })
            : ""
        }
        onChange={(e) => select(e.target.value)}
      />
      {due && <small>{formatInstant(due, time)}</small>}
      {error && <p role="alert">{error}</p>}
      {choice && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) choose(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogTitle>
              {choice.result.gap
                ? "This time is skipped"
                : "This time occurs twice"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {choice.value.replace("T", " ")} in {choice.zone} falls at a clock
              change.{" "}
              {choice.result.gap
                ? "Use the adjusted time or cancel to choose another."
                : "Choose which occurrence to use."}
            </AlertDialogDescription>
            {choice.result.options.map((option) => (
              <Button
                type="button"
                key={option.offset}
                onClick={() => {
                  change(new Date(option.epochMilliseconds).toISOString());
                  choose(null);
                }}
              >
                {option
                  .toPlainDateTime()
                  .toString({ smallestUnit: "minute" })
                  .replace("T", " ")}{" "}
                · UTC{option.offset}
              </Button>
            ))}
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
