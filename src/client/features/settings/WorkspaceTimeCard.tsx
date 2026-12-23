import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch, type PlanState } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import { deviceZone, zoned, type WorkspaceTime } from "../../../shared/time.ts";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Label } from "../../components/ui/label.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "../../components/ui/alert-dialog.tsx";

const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")];
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export function WorkspaceTimeCard() {
  const { plan, features, nowTick } = useWorkspace();
  const client = useQueryClient();
  const [draft, edit] = useState<WorkspaceTime | null>(null);
  const [preview, show] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, notify] = useState("");
  const saved = plan?.time;
  const current = draft ?? saved;
  const stale = draft && saved && draft.revision !== saved.revision;
  function change(patch: Partial<WorkspaceTime>) {
    if (!current) return;
    notify("");
    edit({ ...current, ...patch });
  }
  async function save() {
    if (!draft || !saved || stale || pending || features.releaseMaintenance)
      return;
    setPending(true);
    try {
      const time = await apiFetch<WorkspaceTime>("workspace-time", "POST", {
        ...draft,
        confirmZone: preview ? draft.zone : undefined,
      });
      await client.cancelQueries({ queryKey: orbitKeys.plan });
      client.setQueryData<PlanState>(
        orbitKeys.plan,
        (old) => old && { ...old, time },
      );
      edit(null);
      notify("Workspace time saved.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not save settings.",
      );
    } finally {
      setPending(false);
      void client.invalidateQueries({ queryKey: orbitKeys.plan });
    }
  }
  return (
    <Card className="planner">
      <CardTitle>Time &amp; workweek</CardTitle>
      {!saved || !current ? (
        <p role="status">
          Workspace time unavailable. Reconnect to update settings.
        </p>
      ) : (
        <>
          <p>
            Today, Daily Focus and weekly reports follow this calendar on every
            device.
          </p>
          <fieldset
            disabled={pending || features.releaseMaintenance}
            className="grid min-w-0 gap-4 my-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="grid gap-1.5 min-w-0">
                Workspace time zone
                <NativeSelect
                  className="w-full min-w-0"
                  value={current.zone}
                  onChange={(e) => change({ zone: e.target.value })}
                >
                  {(!zones.includes(current.zone)
                    ? [current.zone, ...zones]
                    : zones
                  ).map((zone) => (
                    <NativeSelectOption key={zone} value={zone}>
                      {zone}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
              <Label className="grid gap-1.5 min-w-0">
                Week starts on
                <NativeSelect
                  className="w-full"
                  value={current.weekStart}
                  onChange={(e) =>
                    change({ weekStart: Number(e.target.value) })
                  }
                >
                  {days.map((day, n) => (
                    <NativeSelectOption key={day} value={n}>
                      {day}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Label>
            </div>
            <Label className="grid gap-1.5">
              Time display
              <NativeSelect
                value={current.display}
                onChange={(e) =>
                  change({
                    display:
                      e.target.value === "workspace" ? "workspace" : "device",
                  })
                }
              >
                <NativeSelectOption value="device">
                  Device time ({deviceZone()})
                </NativeSelectOption>
                <NativeSelectOption value="workspace">
                  Workspace time ({current.zone})
                </NativeSelectOption>
              </NativeSelect>
            </Label>
            <Label className="flex items-center gap-2">
              <Checkbox
                disabled={
                  current.display === "workspace" ||
                  pending ||
                  features.releaseMaintenance
                }
                checked={current.secondary}
                onCheckedChange={(checked) =>
                  change({ secondary: checked === true })
                }
              />
              Show workspace time when different
            </Label>
            <small>
              Working days · Sunday–Thursday
              <br />
              Weekly review · Thursday
            </small>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={!draft || !!stale || pending}
                onClick={() =>
                  current.zone !== saved.zone ? show(true) : void save()
                }
              >
                {pending
                  ? "Saving…"
                  : current.zone !== saved.zone
                    ? "Preview change"
                    : "Save changes"}
              </Button>
              {draft && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    edit(null);
                    notify("");
                  }}
                >
                  {stale ? "Load latest settings" : "Discard changes"}
                </Button>
              )}
            </div>
          </fieldset>
          {stale ? (
            <p role="alert">
              Another device changed these settings. Load the latest version
              before editing.
            </p>
          ) : (
            message && <p role="status">{message}</p>
          )}
          {preview && (
            <AlertDialog open onOpenChange={show}>
              <AlertDialogContent>
                <AlertDialogTitle>Change workspace time zone?</AlertDialogTitle>
                <AlertDialogDescription>
                  {saved.zone} is now{" "}
                  {zoned(nowTick, saved.zone)
                    .toPlainDateTime()
                    .toString({ smallestUnit: "minute" })
                    .replace("T", " ")}
                  . In {current.zone} it is{" "}
                  {zoned(nowTick, current.zone)
                    .toPlainDateTime()
                    .toString({ smallestUnit: "minute" })
                    .replace("T", " ")}
                  . Daily Focus, date boundaries and weekly reports will follow
                  the new zone. Existing meetings, reminders, recurring rules
                  and completion times stay unchanged.
                </AlertDialogDescription>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={!!stale || pending || features.releaseMaintenance}
                    onClick={() => void save()}
                  >
                    Confirm change
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </>
      )}
    </Card>
  );
}
