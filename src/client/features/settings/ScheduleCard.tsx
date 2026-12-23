import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Hours, Review } from "./ScheduleFields.tsx";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch, type PlanState } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import {
  weekdays,
  nextScheduleName,
  copyHours,
  scheduleIssue,
  type Schedule,
} from "../../../shared/schedule.ts";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption as Option,
} from "../../components/ui/native-select.tsx";

type Template = Schedule["templates"][number];
export function ScheduleCard() {
  const { plan, features } = useWorkspace();
  const client = useQueryClient();
  const [draft, edit] = useState<Schedule | null>(null);
  const [pending, busy] = useState(false);
  const [message, notify] = useState("");
  const saved = plan?.schedule;
  const current = draft ?? saved;
  if (!current || !saved)
    return (
      <Card className="planner">
        <CardTitle>Working schedule</CardTitle>
        <p role="status">Schedule unavailable. Reconnect to edit.</p>
      </Card>
    );
  const { active, templates, review } = current;
  const template = templates[active];
  const stale = current.revision !== saved.revision;
  const issue = scheduleIssue(current);
  const change = (patch: Partial<Schedule>) => {
    notify("");
    edit({ ...current, ...patch });
  };
  const update = (patch: Partial<Template>) =>
    change({
      templates: templates.map((t, i) =>
        i === active ? { ...t, ...patch } : t,
      ),
    });
  async function save() {
    if (issue || pending || stale || features.releaseMaintenance || !draft)
      return;
    busy(true);
    try {
      const schedule = await apiFetch<Schedule>(
        "working-schedule",
        "POST",
        draft,
      );
      await client.cancelQueries({ queryKey: orbitKeys.plan });
      client.setQueryData<PlanState>(
        orbitKeys.plan,
        (old) => old && { ...old, schedule },
      );
      edit(null);
      notify("Working schedule saved.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not save schedule.");
    } finally {
      busy(false);
      void client.invalidateQueries({ queryKey: orbitKeys.plan });
    }
  }
  return (
    <Card className="planner">
      <CardTitle>Working schedule</CardTitle>
      <p>
        Times follow {plan?.time?.zone}. Leave hours unset if they vary. Gaps
        between periods are breaks.
      </p>
      <fieldset
        disabled={pending || features.releaseMaintenance}
        className="grid min-w-0 gap-4 mt-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Label className="grid min-w-0 gap-1">
            Active schedule
            <NativeSelect
              value={active}
              onChange={(e) => change({ active: Number(e.target.value) })}
            >
              {templates.map((t, i) => (
                <Option key={i} value={i}>
                  {t.name || "Untitled"}
                </Option>
              ))}
            </NativeSelect>
          </Label>
          <Label className="grid min-w-0 gap-1">
            Schedule name
            <Input
              maxLength={48}
              value={template.name}
              onChange={(e) => update({ name: e.target.value })}
            />
          </Label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={templates.length >= 16}
            onClick={() =>
              change({
                active: templates.length,
                templates: [
                  ...templates,
                  {
                    ...structuredClone(template),
                    name: nextScheduleName(templates),
                  },
                ],
              })
            }
          >
            Duplicate schedule
          </Button>
          {templates.length > 1 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                change({
                  active: 0,
                  templates: templates.filter((_, i) => i !== active),
                })
              }
            >
              Remove schedule
            </Button>
          )}
        </div>
        <div key={active}>
          {weekdays.map((_, offset) => {
            const i = (offset + (plan?.time?.weekStart ?? 0)) % 7;
            return (
              <Hours
                key={i}
                index={i}
                day={template.days[i]}
                update={(value) =>
                  update({
                    days: template.days.map((d, j) => (i === j ? value : d)),
                  })
                }
                copy={() => update({ days: copyHours(template.days, i) })}
              />
            );
          })}
        </div>
        <Review review={review} set={(review) => change({ review })} />
        {issue && <p role="alert">{issue}</p>}
        {stale && (
          <p role="alert">
            Schedule changed elsewhere. Load the latest to discard your draft.
          </p>
        )}
        <div className="flex gap-2 flex-wrap">
          <Button
            disabled={!draft || !!issue || stale || pending}
            onClick={save}
          >
            {pending ? "Saving…" : "Save schedule"}
          </Button>
          {draft && (
            <Button
              variant="outline"
              onClick={() => {
                edit(null);
                notify("");
              }}
            >
              {stale ? "Load latest" : "Cancel"}
            </Button>
          )}
        </div>
        {!stale && message && <p role="status">{message}</p>}
      </fieldset>
    </Card>
  );
}
