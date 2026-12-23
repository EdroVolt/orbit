import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch, type PlanState } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import { deviceZone, dayAt } from "../../../shared/time.ts";
import {
  activeTrip,
  promptKey,
  type TravelState,
  type Trip,
} from "../../../shared/travel.ts";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";

const zones = [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])];
const key = "orbit.travel.dismissed";
function remember(value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}
function dismissed() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function TravelNotice() {
  const { plan, nowTick, go } = useWorkspace();
  const device = deviceZone(),
    home = plan?.time?.zone;
  const pair = home ? promptKey(home, device) : "";
  const trip = activeTrip(plan?.travel, nowTick);
  const [hidden, hide] = useState(dismissed);
  useEffect(() => {
    if (!home) return;
    if (!pair || trip || hidden !== pair) {
      const value = trip ? pair : "";
      remember(value);
      hide(value);
    }
  }, [pair, trip, home, hidden]);
  if (
    !plan?.travel ||
    !home ||
    trip ||
    !pair ||
    hidden === pair ||
    !zones.includes(device)
  )
    return null;
  return (
    <Card className="planner mb-4">
      <CardTitle>Your device uses {device}</CardTitle>
      <p>
        Your workspace stays on {home}. Adjust personal reminders while away?
      </p>
      <div className="flex flex-wrap gap-2 mt-2">
        <Button size="sm" onClick={() => go("Settings")}>
          Review travel mode
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            remember(pair);
            hide(pair);
          }}
        >
          Keep current settings
        </Button>
      </div>
    </Card>
  );
}

type Draft = { revision: number; home: string; trip: Trip; editing: boolean };
export function TravelCard() {
  const { plan, features, nowTick } = useWorkspace();
  const client = useQueryClient();
  const [draft, edit] = useState<Draft | null>(null);
  const [pending, busy] = useState(false);
  const [message, notify] = useState("");
  const state = plan?.travel,
    home = plan?.time?.zone;
  const device = deviceZone();
  if (!home || !plan) return null;
  if (!state)
    return (
      <Card className="planner">
        <CardTitle>Travel mode</CardTitle>
        <p role="alert">
          Travel settings are unavailable. Routines and push notifications are
          paused. Recover from a verified snapshot.
        </p>
      </Card>
    );
  const active = activeTrip(state, nowTick);
  const min = dayAt(nowTick, home).add({ days: 1 }).toString();
  const stale =
    draft &&
    (draft.revision !== state.revision ||
      draft.home !== home ||
      draft.editing !== !!active ||
      draft.trip.routineIds.some(
        (id) => !plan.rules.some((rule) => rule.id === id),
      ));
  const trip = draft?.trip;
  const invalid =
    trip &&
    (!trip.zone ||
      trip.zone === home ||
      (trip.returnDate && trip.returnDate < min));
  function start() {
    if (!plan || !state || !home) return;
    notify("");
    const ids = plan.rules.map((r) => r.id);
    edit({
      revision: state.revision,
      home,
      editing: !!active,
      trip: active
        ? {
            zone: active.zone,
            returnDate: active.returnDate,
            presets: active.presets,
            quiet: active.quiet,
            routineIds: ids.filter((id) => active.routineIds.includes(id)),
          }
        : {
            zone: device !== home && zones.includes(device) ? device : "",
            returnDate: null,
            quiet: true,
            presets: true,
            routineIds: ids,
          },
    });
  }
  function change(patch: Partial<Trip>) {
    if (draft) {
      edit({ ...draft, trip: { ...draft.trip, ...patch } });
      notify("");
    }
  }
  async function save(value: Trip | null) {
    if (!state || !home || stale || pending || features.releaseMaintenance)
      return;
    busy(true);
    try {
      const travel = await apiFetch<TravelState>("travel", "POST", {
        revision: state.revision,
        home,
        trip: value,
        confirmZone: value?.zone,
      });
      await client.cancelQueries({ queryKey: orbitKeys.plan });
      client.setQueryData<PlanState>(
        orbitKeys.plan,
        (old) => old && { ...old, travel },
      );
      remember(promptKey(home, device));
      edit(null);
      notify(value ? "Travel preferences saved." : "Travel mode ended.");
    } catch (e) {
      notify(
        e instanceof Error ? e.message : "Could not save travel settings.",
      );
    } finally {
      busy(false);
      void client.invalidateQueries({ queryKey: orbitKeys.plan });
    }
  }
  return (
    <Card className="planner">
      <CardTitle>Travel mode · {active ? "On" : "Off"}</CardTitle>
      <p>
        Workspace · {home} <br />
        This device · {device}
      </p>
      <fieldset
        className="grid min-w-0 gap-3 mt-3"
        disabled={pending || features.releaseMaintenance}
      >
        {!trip ? (
          <>
            {active && (
              <p>
                Travel time · {active.zone}
                <br />
                {active.returnDate
                  ? "Return on " +
                    active.returnDate +
                    " at midnight in " +
                    active.home
                  : "Until you end travel mode"}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={start}>
                {active ? "Edit travel mode" : "Set up travel mode"}
              </Button>
              {active && (
                <Button variant="outline" onClick={() => save(null)}>
                  End travel mode
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="grid gap-1 min-w-0">
                Travel time zone
                <NativeSelect
                  className="w-full min-w-0"
                  value={trip.zone}
                  onChange={(e) => change({ zone: e.target.value })}
                >
                  <NativeSelectOption value="" disabled>
                    Choose a zone
                  </NativeSelectOption>
                  {zones
                    .filter((z) => z !== home)
                    .map((z) => (
                      <NativeSelectOption key={z} value={z}>
                        {z}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              </Label>
              <Label className="grid gap-1 min-w-0">
                Return date (optional)
                <Input
                  type="date"
                  min={min}
                  value={trip.returnDate ?? ""}
                  onChange={(e) =>
                    change({ returnDate: e.target.value || null })
                  }
                />
              </Label>
            </div>
            <small>
              {trip.returnDate
                ? "Normal settings resume at midnight in " +
                  home +
                  " on " +
                  trip.returnDate +
                  "."
                : "Leave blank to end travel mode manually."}
            </small>
            <strong>Use travel time for</strong>
            <Label className="flex gap-2">
              <Checkbox
                checked={trip.quiet}
                onCheckedChange={(v) => change({ quiet: v === true })}
              />
              Quiet hours
            </Label>
            <Label className="flex gap-2">
              <Checkbox
                checked={trip.presets}
                onCheckedChange={(v) => change({ presets: v === true })}
              />
              New reminder presets
            </Label>
            {plan.rules.length > 0 && <strong>Personal routines</strong>}
            {plan.rules.map((r) => (
              <Label key={r.id} className="flex gap-2 break-words">
                <Checkbox
                  checked={trip.routineIds.includes(r.id)}
                  onCheckedChange={(v) =>
                    change({
                      routineIds:
                        v === true
                          ? [...trip.routineIds, r.id]
                          : trip.routineIds.filter((id) => id !== r.id),
                    })
                  }
                />
                {r.title} · {r.days} · {r.time}
              </Label>
            ))}
            <p>
              Apply these choices on all devices. Existing reminders and
              meetings stay fixed. Working days, Daily Focus and reports stay on{" "}
              {home}.
            </p>
            {stale ? (
              <p role="alert">
                Settings changed. Load the latest before editing.
              </p>
            ) : trip.returnDate && trip.returnDate < min ? (
              <p role="alert">Choose a future return date.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!!invalid || !!stale || pending}
                onClick={() => save(trip)}
              >
                {active ? "Confirm changes" : "Enable travel mode"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  edit(null);
                  notify("");
                }}
              >
                {stale ? "Load latest" : "Cancel"}
              </Button>
            </div>
          </>
        )}
        {!stale && message && <p role="status">{message}</p>}
      </fieldset>
    </Card>
  );
}
