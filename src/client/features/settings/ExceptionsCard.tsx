import { useState } from "react";
import { Preview } from "./ExceptionPreview.tsx";
import { useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch, type PlanState } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import { dayAt } from "../../../shared/time.ts";
import {
  exceptionIssue,
  kinds,
  type Exception,
  type Exceptions,
} from "../../../shared/exceptions.ts";

import { Hours } from "./ScheduleFields.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption as Option,
} from "../../components/ui/native-select.tsx";

type Draft = { item: Exception; revision: number; remove?: boolean };
export function ExceptionsCard() {
  const { plan, features, nowTick } = useWorkspace();
  const client = useQueryClient();
  const [draft, edit] = useState<Draft | null>(null);
  const [pending, busy] = useState(false);
  const [message, notify] = useState("");
  const saved = plan?.exceptions,
    schedule = plan?.schedule;
  if (!saved || !schedule || !plan?.time)
    return (
      <Card className="planner">
        <CardTitle>Schedule exceptions</CardTitle>
        {plan?.time && schedule ? (
          <p role="alert">
            Schedule exceptions are unavailable. Recover from a verified
            snapshot before editing exceptions.
          </p>
        ) : (
          <p role="status">Reconnect to manage exceptions.</p>
        )}
      </Card>
    );
  const today = dayAt(nowTick, plan.time.zone).toString();
  const { revision, items } = saved;
  const item = draft?.item;
  const stale = draft && draft.revision !== revision;
  const issue = item && !draft?.remove ? exceptionIssue(item, items) : "";
  const change = (item: Exception) => {
    notify("");
    edit({ item, revision: draft?.revision ?? revision });
  };
  const others = items.filter((x) => x.id !== item?.id);
  function kindChange(kind: Exception["kind"]) {
    if (!item || !schedule) return;
    const { id, name, start, end } = item;
    const base = { id, name, start, end };
    if (kind === "temporary")
      change({ ...base, kind, template: schedule.templates[schedule.active] });
    else if (kind === "override")
      change({
        ...base,
        end: start,
        kind,
        day: { working: true, periods: [] },
      });
    else change({ ...base, kind });
  }
  async function save() {
    if (
      !item ||
      !draft ||
      pending ||
      issue ||
      stale ||
      features.releaseMaintenance
    )
      return;
    busy(true);
    try {
      const exceptions = await apiFetch<Exceptions>(
        "schedule-exception",
        "POST",
        { id: item.id, item: draft.remove ? null : item, revision },
      );
      await client.cancelQueries({ queryKey: orbitKeys.plan });
      client.setQueryData<PlanState>(
        orbitKeys.plan,
        (old) => old && { ...old, exceptions },
      );
      edit(null);
      notify(draft.remove ? "Exception removed." : "Exception saved.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not save exception.");
    } finally {
      busy(false);
      void client.invalidateQueries({ queryKey: orbitKeys.plan });
    }
  }
  return (
    <Card className="planner">
      <CardTitle>Schedule exceptions</CardTitle>
      <p>
        Dates follow {plan.time.zone}. Existing reminders and meetings stay in
        place.
      </p>
      <fieldset
        disabled={pending || features.releaseMaintenance}
        className="grid min-w-0 gap-3 mt-3"
      >
        {!draft && (
          <>
            {!items.length && (
              <small>No holidays or schedule changes yet.</small>
            )}
            {items.map((x) => (
              <div
                key={x.id}
                className="flex flex-wrap gap-2 items-center border-b py-2"
              >
                <div className="flex-1 min-w-36 break-words">
                  <strong>{x.name}</strong> · {kinds[x.kind]}
                  <br />
                  <small>
                    {x.start}
                    {x.end !== x.start ? " – " + x.end : ""} ·{" "}
                    {today > x.end
                      ? "Ended"
                      : today < x.start
                        ? "Upcoming"
                        : "Active"}
                  </small>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={"Edit " + x.name}
                  onClick={() => change(x)}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={"Remove " + x.name}
                  onClick={() => {
                    notify("");
                    edit({ item: x, revision, remove: true });
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              className="justify-self-start"
              variant="outline"
              onClick={() =>
                change({
                  id: crypto.randomUUID(),
                  name: "",
                  start: today,
                  end: today,
                  kind: "holiday",
                })
              }
            >
              Add exception
            </Button>
          </>
        )}

        {draft && item && (
          <>
            {draft.remove ? (
              <p>Remove {item.name} from the schedule?</p>
            ) : (
              <>
                <Label className="grid gap-1">
                  Exception type
                  <NativeSelect
                    value={item.kind}
                    onChange={(e) =>
                      kindChange(e.target.value as Exception["kind"])
                    }
                  >
                    {Object.entries(kinds).map(([value, label]) => (
                      <Option key={value} value={value}>
                        {label}
                      </Option>
                    ))}
                  </NativeSelect>
                </Label>
                <Label className="grid gap-1">
                  Exception name
                  <Input
                    maxLength={80}
                    value={item.name}
                    onChange={(e) => change({ ...item, name: e.target.value })}
                  />
                </Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Label className="grid gap-1 min-w-0">
                    Start date
                    <Input
                      type="date"
                      value={item.start}
                      onChange={(e) =>
                        change({
                          ...item,
                          start: e.target.value,
                          end:
                            item.kind === "override" || item.start === item.end
                              ? e.target.value
                              : item.end,
                        })
                      }
                    />
                  </Label>
                  {item.kind !== "override" && (
                    <Label className="grid gap-1 min-w-0">
                      End date
                      <Input
                        type="date"
                        value={item.end}
                        onChange={(e) =>
                          change({ ...item, end: e.target.value })
                        }
                      />
                    </Label>
                  )}
                </div>
                {item.kind === "temporary" && (
                  <>
                    <Label className="grid gap-1">
                      Working template
                      <NativeSelect
                        value={-1}
                        onChange={(e) =>
                          change({
                            ...item,
                            template:
                              schedule.templates[Number(e.target.value)],
                          })
                        }
                      >
                        <Option disabled value={-1}>
                          Copy of {item.template.name}
                        </Option>
                        {schedule.templates.map((t, i) => (
                          <Option key={i} value={i}>
                            {t.name}
                          </Option>
                        ))}
                      </NativeSelect>
                    </Label>
                    <small>
                      Edit the end date to finish early. Later template edits
                      won’t change this copy.
                    </small>
                  </>
                )}
                {item.kind === "override" && item.start && (
                  <Hours
                    index={new Date(item.start + "T12:00Z").getUTCDay()}
                    day={item.day}
                    update={(day) => change({ ...item, day })}
                  />
                )}
                {issue ? (
                  <p role="alert">{issue}</p>
                ) : (
                  <Preview item={item} schedule={schedule} others={others} />
                )}
              </>
            )}
            {stale && (
              <p role="alert">
                Exceptions changed elsewhere. Discard this draft to see the
                latest.
              </p>
            )}
            <div className="flex gap-2 flex-wrap">
              <Button disabled={!!issue || !!stale || pending} onClick={save}>
                {draft.remove ? "Confirm removal" : "Save exception"}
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
        {message && !stale && <p role="status">{message}</p>}
      </fieldset>
    </Card>
  );
}
