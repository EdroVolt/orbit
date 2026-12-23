import { Trash2 } from "lucide-react";
import {
  periodIssue,
  weekdays,
  type Schedule,
} from "../../../shared/schedule.ts";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../../components/ui/collapsible.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption as Option,
} from "../../components/ui/native-select.tsx";

type Template = Schedule["templates"][number];
export function Hours({
  day,
  index,
  update,
  copy,
}: {
  day: Template["days"][number];
  index: number;
  update: (value: Template["days"][number]) => void;
  copy?: () => void;
}) {
  const name = weekdays[index];
  const { periods, working } = day;
  const issue = periodIssue(periods);
  const set = (next: typeof periods) => update({ ...day, periods: next });
  return (
    <div className="border-b py-2">
      <div className="flex items-start gap-3">
        <Label className="flex w-32 shrink-0 items-center gap-2 py-1">
          <Checkbox
            checked={working}
            onCheckedChange={(v) => update({ ...day, working: v === true })}
          />
          {name}
        </Label>
        {working || periods.length > 0 ? (
          <Collapsible
            key={String(working)}
            defaultOpen={!working && !!issue}
            className="min-w-0 flex-1 group"
          >
            <CollapsibleTrigger
              aria-label={name + " hours"}
              className="cursor-pointer text-left after:content-['▾'] after:ml-1 text-sm py-1"
            >
              {!working
                ? issue
                  ? "Day off · Fix or remove hours"
                  : "Day off · Saved hours"
                : periods.length
                  ? periods
                      .map((p) => (p.start || "…") + "–" + (p.end || "…"))
                      .join(", ")
                  : "Set hours"}
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="grid gap-3 py-2 max-sm:-ml-35">
                {periods.map((p, i) => (
                  <div
                    key={periods.length + ":" + i}
                    className="flex gap-1 items-end"
                  >
                    {(["start", "end"] as const).map((k) => (
                      <Label key={k} className="grid min-w-0 gap-1">
                        {k === "start" ? "Start" : "End"}
                        <Input
                          className="w-full"
                          aria-label={name + " " + k + " " + (i + 1)}
                          type="time"
                          value={p[k]}
                          onChange={(e) =>
                            set(
                              periods.map((other, j) =>
                                i === j ? { ...p, [k]: e.target.value } : other,
                              ),
                            )
                          }
                        />
                      </Label>
                    ))}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={"Remove " + name + " period " + (i + 1)}
                      onClick={() => set(periods.filter((_, j) => i !== j))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                {working && (
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={periods.length >= 12}
                      onClick={() => set([...periods, { start: "", end: "" }])}
                    >
                      Add period
                    </Button>
                    {copy && periods.length > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!!issue}
                        onClick={copy}
                      >
                        Copy to all working days
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </CollapsibleContent>
          </Collapsible>
        ) : (
          <span className="text-muted-foreground text-sm py-1">Day off</span>
        )}
      </div>
    </div>
  );
}

export function Review({
  review,
  set,
}: {
  review: Schedule["review"];
  set: (r: Schedule["review"]) => void;
}) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="cursor-pointer text-left after:content-['▾'] after:ml-1 text-sm font-medium">
        Weekly review · {weekdays[review.day]}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Label className="flex gap-2 mt-3">
          <Checkbox
            checked={!!review.enabled}
            onCheckedChange={(v) => set({ ...review, enabled: v === true })}
          />
          Weekly review reminders
        </Label>
        <div className="grid gap-3 sm:grid-cols-2 mt-3">
          <Label className="grid gap-1">
            Review day
            <NativeSelect
              value={review.day}
              onChange={(e) => set({ ...review, day: Number(e.target.value) })}
            >
              {weekdays.map((name, i) => (
                <Option key={name} value={i}>
                  {name}
                </Option>
              ))}
            </NativeSelect>
          </Label>
          <Label className="grid gap-1">
            {review.enabled ? "Review time" : "Preferred time (optional)"}
            <Input
              type="time"
              value={review.time ?? ""}
              onChange={(e) => set({ ...review, time: e.target.value || null })}
            />
          </Label>
          <Label className="grid gap-1">
            On a day off
            <NativeSelect
              value={review.off}
              onChange={(e) =>
                set({ ...review, off: e.target.value as typeof review.off })
              }
            >
              <Option value="previous">Previous working day</Option>
              <Option value="next">Next working day</Option>
              <Option value="skip">Skip this week</Option>
              <Option value="keep">Keep original day</Option>
            </NativeSelect>
          </Label>
          <Label className="grid gap-1">
            During vacation
            <NativeSelect
              value={review.vacation}
              onChange={(e) =>
                set({
                  ...review,
                  vacation: e.target.value as typeof review.vacation,
                })
              }
            >
              <Option value="skip">Skip reminder</Option>
              <Option value="return">Remind on return</Option>
            </NativeSelect>
          </Label>
        </div>
        <small>
          {review.enabled
            ? "Workspace time. Manage this week in Insights. Push goes to the most recently registered device."
            : "Choose a time and enable reminders to receive weekly prompts."}
        </small>
      </CollapsibleContent>
    </Collapsible>
  );
}
