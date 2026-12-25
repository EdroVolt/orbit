import { useState } from "react";
import { Bell, CalendarDays, Flag, Plus, X, AlarmClock } from "lucide-react";
import { Button } from "../../src/client/components/ui/button.tsx";
import { Input } from "../../src/client/components/ui/input.tsx";
import { NativeSelect } from "../../src/client/components/ui/native-select.tsx";
import { Label } from "../../src/client/components/ui/label.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "../../src/client/components/ui/alert-dialog.tsx";
import {
  day,
  now,
  format,
  shift,
  when,
  removeAnchor,
  type Task,
  type Anchor,
  type Reminder,
} from "./model.ts";
export function Editor({
  task,
  save,
  close,
}: {
  task: Task;
  save: (task: Task) => void;
  close: () => void;
}) {
  const [t, set] = useState(task),
    [pending, ask] = useState<{ key: Anchor; value: string } | null>(null),
    [keep, convert] = useState(false),
    [snooze, choose] = useState<number | null>(null),
    [custom, setCustom] = useState(day + "T12:00");
  function change(key: Anchor, value: string) {
    if (
      t[key].length > 10 &&
      value.length <= 10 &&
      t.alerts.some((a) => a.anchor === key)
    ) {
      convert(false);
      ask({ key, value });
      return;
    }
    const add =
      key === "due" && value.length > 10 && t.due.length <= 10 && value > now;
    set({
      ...t,
      [key]: value,
      alerts: add ? [...t.alerts, { anchor: "due", minutes: 0 }] : t.alerts,
    });
  }
  function edit(index: number, alert?: Reminder) {
    set({
      ...t,
      alerts: t.alerts.flatMap((a, i) =>
        i !== index ? [a] : alert ? [alert] : [],
      ),
    });
  }
  function add(a: Reminder) {
    set({ ...t, alerts: [...t.alerts, a] });
  }
  const times = t.alerts.map((a) => when(t, a));
  const problem = !t.title.trim()
    ? "Give this task a title."
    : times.some((x) => x <= now)
      ? "Choose a future reminder time or remove the alert."
      : new Set(times).size !== times.length
        ? "Two reminders have the same time. Choose another time."
        : "";
  const depend = pending
    ? t.alerts.filter((a) => a.anchor === pending.key)
    : [];
  return (
    <>
      <div className="formbody">
        <Label htmlFor="name">Task</Label>
        <Input
          id="name"
          value={t.title}
          placeholder="What needs doing?"
          onChange={(e) => set({ ...t, title: e.target.value })}
        />
        <div className="projectline">{t.project} · Cairo time</div>
        {(["plan", "due"] as const).map((k) => {
          const label = k === "plan" ? "Planned for" : "Deadline",
            v = t[k],
            timed = v.length > 10;
          return (
            <div className="field57" key={k}>
              <Label htmlFor={k}>
                {k === "plan" ? <CalendarDays /> : <Flag />}
                {label}
              </Label>
              <div className="line57">
                <Input
                  id={k}
                  type="date"
                  value={v.slice(0, 10)}
                  onChange={(e) =>
                    change(
                      k,
                      e.target.value ? e.target.value + v.slice(10) : "",
                    )
                  }
                />
                {timed ? (
                  <Input
                    aria-label={label + " time"}
                    type="time"
                    value={v.slice(11)}
                    onChange={(e) =>
                      change(
                        k,
                        v.slice(0, 10) +
                          (e.target.value ? "T" + e.target.value : ""),
                      )
                    }
                  />
                ) : (
                  v && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        change(k, v + "T" + (k === "due" ? "17:00" : "10:00"))
                      }
                    >
                      Add time
                    </Button>
                  )
                )}
                {v && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={"Remove " + label}
                    onClick={() => change(k, "")}
                  >
                    <X />
                  </Button>
                )}
              </div>
              <div className="wrap57">
                {[
                  [day, "Today"],
                  ["2027-01-07", "Tomorrow"],
                  ["2027-01-07", "Next working day"],
                ].map(([d, l]) => (
                  <Button
                    key={l}
                    variant="secondary"
                    size="sm"
                    onClick={() => change(k, d + v.slice(10))}
                  >
                    {l}
                  </Button>
                ))}
                {timed && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => change(k, v.slice(0, 10))}
                  >
                    Remove time
                  </Button>
                )}
              </div>
              {v && !timed && k === "due" && (
                <small>Due through the end of the day in Cairo.</small>
              )}
            </div>
          );
        })}
        {t.plan && t.due && t.plan.slice(0, 10) > t.due.slice(0, 10) && (
          <p role="status" className="warn57">
            Your plan falls after the deadline.
          </p>
        )}
        <div className="field57">
          <h3>
            <Bell /> Reminders · {times.length}
          </h3>
          {t.alerts.map((a, i) => (
            <div className="alert57" key={i}>
              <div className="line57">
                <NativeSelect
                  aria-label={"Reminder " + (i + 1) + " type"}
                  value={a.anchor}
                  onChange={(e) => {
                    const anchor = e.target.value as Reminder["anchor"];
                    edit(
                      i,
                      anchor === "fixed"
                        ? { anchor, minutes: 0, at: times[i] }
                        : { anchor, minutes: 0 },
                    );
                  }}
                >
                  <option value="fixed">Fixed time</option>
                  <option value="due" disabled={t.due.length <= 10}>
                    Deadline
                  </option>
                  <option value="plan" disabled={t.plan.length <= 10}>
                    Planned start
                  </option>
                </NativeSelect>
                {a.anchor !== "fixed" && (
                  <NativeSelect
                    aria-label={"Reminder " + (i + 1) + " offset"}
                    value={a.minutes}
                    onChange={(e) =>
                      edit(i, {
                        anchor: a.anchor,
                        minutes: Number(e.target.value),
                      })
                    }
                  >
                    {[0, 15, 30, 60, 1440].map((m) => (
                      <option key={m} value={m}>
                        {m === 0
                          ? "At time"
                          : m === 1440
                            ? "1 day before"
                            : m === 60
                              ? "1 hr before"
                              : m + " min before"}
                      </option>
                    ))}
                  </NativeSelect>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={"Remove reminder " + (i + 1)}
                  onClick={() => {
                    choose(null);
                    edit(i);
                  }}
                >
                  <X />
                </Button>
              </div>
              {a.anchor === "fixed" && (
                <Input
                  aria-label={"Fixed reminder " + (i + 1)}
                  type="datetime-local"
                  value={a.at}
                  onChange={(e) =>
                    edit(i, { ...a, at: e.target.value, snooze: undefined })
                  }
                />
              )}
              <div className="line57">
                <small>
                  {a.snooze ? "Snoozed · " : ""}
                  {format(times[i])}
                </small>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-expanded={snooze === i}
                  onClick={() => choose(snooze === i ? null : i)}
                >
                  <AlarmClock /> Snooze
                </Button>
              </div>
              {snooze === i && (
                <div className="wrap57">
                  {[15, 60, 1440].map((m) => (
                    <Button
                      key={m}
                      disabled={!times[i] || shift(times[i], m) <= now}
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        edit(i, { ...a, snooze: shift(times[i], m) });
                        choose(null);
                      }}
                    >
                      {m === 15 ? "+15 min" : m === 60 ? "+1 hour" : "+1 day"}
                    </Button>
                  ))}
                  {[
                    ["2027-01-07T09:00", "Tomorrow at 9"],
                    ["2027-01-07T09:00", "Next working day at 9"],
                  ].map(([date, label]) => (
                    <Button
                      key={label}
                      size="sm"
                      variant="outline"
                      disabled={date <= times[i]}
                      onClick={() => {
                        edit(i, { ...a, snooze: date });
                        choose(null);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                  <Input
                    type="datetime-local"
                    aria-label="Custom snooze"
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={custom <= times[i] || custom <= now}
                    onClick={() => {
                      edit(i, { ...a, snooze: custom });
                      choose(null);
                    }}
                  >
                    Snooze until
                  </Button>
                </div>
              )}
            </div>
          ))}
          <div className="wrap57">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                add({
                  anchor: "fixed",
                  minutes: 0,
                  at: shift(now, 60 * (1 + times.length)),
                })
              }
            >
              <Plus /> Add reminder
            </Button>
            {t.plan.length > 10 &&
              !t.alerts.some((a) => a.anchor === "plan") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => add({ anchor: "plan", minutes: 0 })}
                >
                  At planned time
                </Button>
              )}
            {t.due.length === 10 &&
              t.due + "T09:00" > now &&
              !times.includes(t.due + "T09:00") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    add({ anchor: "fixed", minutes: 0, at: t.due + "T09:00" })
                  }
                >
                  9 am on due date
                </Button>
              )}
          </div>
        </div>
      </div>
      <div className="foot57">
        {problem && (
          <small role="alert" className="warn57">
            {problem}
          </small>
        )}
        <Button variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button
          disabled={!!problem}
          onClick={() => save({ ...t, title: t.title.trim() })}
        >
          Save task
        </Button>
      </div>
      <AlertDialog
        open={!!pending}
        onOpenChange={(v) => {
          if (!v) ask(null);
        }}
      >
        <AlertDialogContent className="confirm57">
          <AlertDialogTitle>
            Remove {pending?.key === "due" ? "deadline" : "planned"}{" "}
            {pending?.value ? "time" : "date"}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {depend.length} dependent{" "}
            {depend.length === 1 ? "reminder" : "reminders"} ·{" "}
            {depend.map((a) => format(when(t, a))).join(", ")}. Independent
            reminders stay unchanged.
          </AlertDialogDescription>
          {[false, true].map((value) => (
            <label key={String(value)}>
              <input
                type="radio"
                name="resolve"
                checked={keep === value}
                onChange={() => convert(value)}
              />
              {value ? "Keep as fixed reminders" : "Remove dependent reminders"}
            </label>
          ))}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={keep && depend.some((a) => when(t, a) <= now)}
              onClick={() => {
                if (pending)
                  set(removeAnchor(t, pending.key, pending.value, keep));
                choose(null);
                ask(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
