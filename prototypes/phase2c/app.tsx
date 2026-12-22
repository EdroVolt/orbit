import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Bell,
  CalendarDays,
  CheckCheck,
  Crosshair,
  ArrowRight,
  CalendarCheck,
  Clock3,
  ListChecks,
  Moon,
  Sun,
  Plus,
  Search,
  RotateCcw,
  Flag,
  AlarmClock,
  Video,
} from "lucide-react";
import { Button } from "../../src/client/components/ui/button.tsx";
import { Card, CardTitle } from "../../src/client/components/ui/card.tsx";
import { Checkbox } from "../../src/client/components/ui/checkbox.tsx";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "../../src/client/components/ui/sheet.tsx";
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarTrigger,
  SidebarContent,
  SidebarMenuButton,
  SidebarFooter,
  useSidebar,
} from "../../src/client/components/ui/sidebar.tsx";

import { NativeSelect } from "../../src/client/components/ui/native-select.tsx";
import "@fontsource-variable/inter";
import "../../src/client/styles/style.css";
import "../../src/client/styles/today.css";
import "../../src/client/styles/sidebar.css";
import "../../src/client/styles/mobile.css";
import "./preview.css";
import {
  seed,
  format,
  day,
  group,
  overdue,
  unfinished,
  fresh,
  when,
  type Task,
} from "./model.ts";
import { Editor } from "./Editor.tsx";

const meetings = [
  ["11:30", "Studio check-in"],
  ["13:00", "Supplier call"],
];
const filters = [
  "All open",
  "Daily Focus",
  "Planned today",
  "Unfinished plans",
  "Due today",
  "Overdue",
  "Next 7 days",
  "Unplanned",
  "No deadline",
  "Completed",
];
function matches(t: Task, f: string) {
  if (t.done) return f === "Completed";
  return (
    f === "All open" ||
    (f === "Daily Focus" && t.focus) ||
    (f === "Planned today" && t.plan.startsWith(day)) ||
    (f === "Unfinished plans" && unfinished(t)) ||
    (f === "Due today" && !overdue(t) && t.due.startsWith(day)) ||
    (f === "Overdue" && overdue(t)) ||
    (f === "Next 7 days" &&
      t.due.slice(0, 10) > day &&
      t.due.slice(0, 10) <= "2027-01-13") ||
    (f === "Unplanned" && !t.plan) ||
    (f === "No deadline" && !t.due)
  );
}
function Demo() {
  const { setOpenMobile, isMobile, state } = useSidebar(),
    rail = !isMobile && state === "collapsed";
  const [tasks, replace] = useState(seed),
    [undo, remember] = useState<Task[] | null>(null),
    [dark, theme] = useState(false),
    [page, show] = useState("Today"),
    [filter, select] = useState("All open"),
    [query, search] = useState(""),
    [title, type] = useState(""),
    [draft, edit] = useState<Task | null>(null),
    [panel, open] = useState(""),
    [expanded, expand] = useState(false),
    [notice, tell] = useState("");
  const active = tasks.filter((t) => !t.done),
    focus = active.filter((t) => t.focus),
    missed = active.filter((t) => t.missed),
    plans = active.filter(unfinished);
  const go = (p: string, f = "All open") => {
    show(p);
    select(f);
    search("");
    setOpenMobile(false);
    window.scrollTo(0, 0);
  };
  function apply(next: Task[], msg: string) {
    remember(tasks);
    replace(next);
    tell(msg);
  }
  function save(t: Task, msg = "Task saved") {
    apply(
      t.id
        ? tasks.map((x) => (x.id === t.id ? t : x))
        : [...tasks, { ...t, id: Math.max(...tasks.map((x) => x.id)) + 1 }],
      msg,
    );
  }
  function close() {
    edit(null);
    open("");
  }
  function pick(t: Task) {
    if (!t.focus && focus.length >= 3) {
      open("Daily Focus is full");
      return;
    }
    save(
      { ...t, focus: !t.focus },
      t.focus ? "Removed from Focus" : "Added to Focus",
    );
  }
  const heading = (name: string, count: number) => (
    <div className="between57">
      <CardTitle>{name}</CardTitle>
      <small>
        {count}
        {name === "Daily Focus" ? " of 3" : ""}
      </small>
    </div>
  );
  function row(t: Task) {
    return (
      <div key={t.id} className={"task57 " + (t.done ? "done57" : "")}>
        <Checkbox
          checked={!!t.done}
          aria-label={(t.done ? "Reopen " : "Complete ") + t.title}
          onCheckedChange={() =>
            save(
              { ...t, done: !t.done, focus: false, missed: false },
              t.done ? "Task reopened" : "Task completed",
            )
          }
        />
        <button
          className="tasktext57"
          onClick={() => {
            open("");
            edit(t);
          }}
        >
          <strong>{t.title}</strong>
          <span className="meta57">
            <span>{t.project}</span>
            {t.plan && (
              <span>
                <CalendarDays />
                {format(t.plan)}
              </span>
            )}
            {t.due && (
              <span className={overdue(t) ? "warn57" : ""}>
                <Flag />
                {overdue(t) ? "Overdue · " : "Due "}
                {format(t.due)}
              </span>
            )}
            {!!t.alerts.length && (
              <span>
                <Bell />
                {t.alerts.length}
              </span>
            )}
          </span>
        </button>
        {!t.done && (
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={!!t.focus}
            aria-label={(t.focus ? "Unfocus " : "Focus ") + t.title}
            title={t.focus ? "Unfocus" : "Focus"}
            onClick={() => pick(t)}
          >
            <Crosshair />
          </Button>
        )}
      </div>
    );
  }
  function section(name: string) {
    let list = tasks.filter((t) => group(t) === name);
    if (name === "Overdue" || name === "Due today")
      list = list.sort((a, b) => a.due.localeCompare(b.due));
    if (name === "Planned today")
      list = list.sort((a, b) => a.plan.localeCompare(b.plan));
    if (!list.length && name !== "Daily Focus") return null;
    return (
      <Card className="block57" key={name}>
        {heading(name, list.length)}
        {list
          .slice(0, name === "Overdue" && !expanded ? 3 : undefined)
          .map(row)}
        {name === "Overdue" && list.length > 3 && (
          <Button variant="link" onClick={() => expand(!expanded)}>
            {expanded ? "Show fewer" : "Show all overdue"}
          </Button>
        )}
        {name === "Daily Focus" && list.length < 3 && (
          <Button
            variant="plain"
            className="add57"
            onClick={() => open("Choose a focus task")}
          >
            <Plus /> Choose {list.length ? "another " : "a "}focus task
          </Button>
        )}
      </Card>
    );
  }
  const agenda = [
    ...meetings.map(([time, label]) => ({
      time,
      label,
      task: undefined as Task | undefined,
    })),
    ...active.flatMap((t) =>
      (["plan", "due"] as const).flatMap((key) =>
        t[key].startsWith(day)
          ? [
              {
                time: t[key].slice(11) || "All day",
                label: t.title,
                task: t,
                kind: key,
              },
            ]
          : [],
      ),
    ),
  ].sort((a, b) =>
    (a.time === "All day" ? "" : a.time).localeCompare(
      b.time === "All day" ? "" : b.time,
    ),
  );
  const schedule = (
    <Card className="agenda57">
      <div className="between57">
        <CardTitle>Today’s schedule</CardTitle>
        <CalendarDays />
      </div>
      {agenda.map((e, i) => {
        const body = (
          <>
            <time>{e.time}</time>
            <span>
              <strong>{e.label}</strong>
              <small>
                {!e.task ? (
                  <>
                    <Video /> Meeting
                  </>
                ) : "kind" in e && e.kind === "due" ? (
                  <>
                    <Flag /> Deadline
                  </>
                ) : (
                  <>
                    <CalendarCheck /> Planned
                  </>
                )}
              </small>
            </span>
          </>
        );
        return e.task ? (
          <button key={i} className="event57" onClick={() => edit(e.task!)}>
            {body}
          </button>
        ) : (
          <div key={i} className="event57 meeting57">
            {body}
          </div>
        );
      })}
    </Card>
  );
  const visible = tasks.filter(
    (t) =>
      (page === "Today" || page === "Tasks" || t.project === page) &&
      matches(t, filter) &&
      (t.title + " " + t.project).toLowerCase().includes(query.toLowerCase()),
  );
  const item = (name: string, icon: React.ReactNode, count?: number) => (
    <SidebarMenuButton
      key={name}
      tooltip={name}
      isActive={page === name}
      onClick={() => go(name)}
    >
      {icon}
      <span className={rail ? "sr-only" : "side-label"}>{name}</span>
      {!!count && <em>{count}</em>}
    </SidebarMenuButton>
  );
  const capture = () => {
    if (!title.trim()) return;
    save(fresh(title.trim()), "Captured in Tasks");
    type("");
    go("Tasks");
  };
  return (
    <>
      <Sidebar>
        <SidebarHeader>
          <SidebarTrigger />
        </SidebarHeader>
        <SidebarContent>
          {!rail && <div className="side-heading">Workspace</div>}
          {item("Today", <CalendarCheck />)}
          {item("Tasks", <ListChecks />, active.length)}
          {item("Schedule", <CalendarDays />)}
          {item("Reminders", <Bell />, missed.length)}
          {!rail && (
            <div className="side-projects side-heading">My projects</div>
          )}
          {["Operations", "Studio", "Personal"].map((p, i) =>
            item(p, <span className={"project-key tone-" + i}>{p[0]}</span>),
          )}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenuButton
            tooltip="Reset demo"
            isActive={false}
            onClick={() => {
              replace(seed);
              remember(null);
              tell("");
              type("");
              go("Today");
            }}
          >
            <RotateCcw />
            <span className={rail ? "sr-only" : "side-label"}>Reset demo</span>
          </SidebarMenuButton>
          <div className="side-profile">
            <span>AM</span>
            {!rail && (
              <div>
                Alex Morgan<small>Sample workspace</small>
              </div>
            )}
          </div>
        </SidebarFooter>
      </Sidebar>
      <main className="workspace57">
        <nav>
          <SidebarTrigger mobileMenu />
          <label>
            <Search />
            <input
              type="search"
              placeholder="Search tasks"
              aria-label="Search tasks"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                if (e.target.value) {
                  show("Tasks");
                  select("All open");
                }
              }}
            />
          </label>
          <small className="clock57">
            <Clock3 />
            09:30 · Cairo
          </small>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Toggle theme"
            onClick={() => {
              document.documentElement.classList.toggle("dark");
              theme(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Missed reminders"
            className="bell57"
            onClick={() => open("Missed reminders")}
          >
            <Bell />
            {missed.length > 0 && <i />}
          </Button>
        </nav>
        <article>
          <div className="day-title">
            <div>
              <time>Wednesday, January 6, 2027</time>
              <h1>{page}</h1>
            </div>
            <div className="tabs">
              {["Today", "Tasks", "Schedule"].map((p) => (
                <Button
                  key={p}
                  variant="plain"
                  aria-pressed={page === p}
                  onClick={() => go(p)}
                >
                  {p}
                </Button>
              ))}
            </div>
          </div>
          {page === "Today" ? (
            <div className="grid57">
              <div>
                <div className="capture57">
                  <Plus />
                  <input
                    placeholder="Capture a task"
                    aria-label="Capture a task"
                    value={title}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") capture();
                    }}
                  />
                  <Button
                    size="sm"
                    onClick={title.trim() ? capture : () => edit(fresh())}
                  >
                    {title.trim() ? "Add task" : "New task"}
                  </Button>
                </div>
                {section("Daily Focus")}
                <Card className="block57">
                  <CardTitle>Needs attention</CardTitle>
                  {["Overdue", "Unfinished plans", "Missed reminders"].map(
                    (name, i) => {
                      const n = [active.filter(overdue), plans, missed][i]
                        .length;
                      const Icon = [Flag, CalendarDays, AlarmClock][i];
                      return (
                        <button
                          key={name}
                          className="review57"
                          onClick={() => (i ? open(name) : go("Tasks", name))}
                        >
                          <Icon className={i === 0 && n ? "warn57" : ""} />
                          {name}
                          <span>{n}</span>
                          <ArrowRight />
                        </button>
                      );
                    },
                  )}
                </Card>
                {["Overdue", "Planned today", "Due today"].map(section)}
                <Button
                  variant="ghost"
                  className="add57"
                  onClick={() => go("Tasks", "Completed")}
                >
                  <CheckCheck />
                  Completed today ({tasks.length - active.length})
                </Button>
              </div>
              <div>{schedule}</div>
            </div>
          ) : page === "Schedule" ? (
            schedule
          ) : page === "Reminders" ? (
            <>
              <Button
                variant="outline"
                onClick={() => open("Missed reminders")}
              >
                Missed reminders ({missed.length})
              </Button>
              {active
                .flatMap((t) =>
                  t.alerts.map((a) => ({
                    t,
                    time: when(t, a),
                    snoozed: a.snooze,
                  })),
                )
                .sort((a, b) => a.time.localeCompare(b.time))
                .map(({ t, time, snoozed }) => (
                  <button
                    className="review57"
                    key={String(t.id) + time}
                    onClick={() => edit(t)}
                  >
                    <Bell />
                    {t.title}
                    <span>
                      {snoozed ? "Snoozed · " : ""}
                      {format(time)}
                    </span>
                  </button>
                ))}
              {!active.some((t) => t.alerts.length) && (
                <p className="empty">No upcoming reminders.</p>
              )}
            </>
          ) : (
            <>
              <div className="between57">
                <NativeSelect
                  value={filter}
                  aria-label="Task filter"
                  onChange={(e) => select(e.target.value)}
                >
                  {filters.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </NativeSelect>
                <Button
                  onClick={() =>
                    edit({
                      ...fresh(),
                      project: page === "Tasks" ? "Personal" : page,
                    })
                  }
                >
                  <Plus />
                  New task
                </Button>
              </div>
              {visible.map(row)}
              {!visible.length && <p className="empty">No matching tasks.</p>}
            </>
          )}
          <div className="legend57">
            Interactive preview · Sample data only · Clock fixed at 09:30 Cairo
          </div>
        </article>
      </main>
      {notice && !panel && !draft && (
        <div role="status" className="toast57">
          {notice}
          {undo && (
            <Button
              variant="plain"
              onClick={() => {
                replace(undo);
                remember(null);
                tell("");
              }}
            >
              Undo
            </Button>
          )}
          <Button variant="plain" onClick={() => tell("")}>
            Dismiss
          </Button>
        </div>
      )}
      <Sheet
        open={!!draft || !!panel}
        onOpenChange={(v) => {
          if (!v) close();
        }}
      >
        <SheetContent showCloseButton className="detail57">
          <div className="head57">
            <SheetTitle>
              {draft ? (draft.id ? "Task details" : "New task") : panel}
            </SheetTitle>
            <SheetDescription>
              {draft
                ? "Changes apply when you save."
                : panel === "Missed reminders"
                  ? "Quiet hours ended at 09:00. No notifications were sent."
                  : panel === "Unfinished plans"
                    ? "Reschedule a plan without moving its deadline."
                    : "Select up to three priorities. Dates stay unchanged."}
            </SheetDescription>
          </div>
          {draft ? (
            <Editor
              key={draft.id}
              task={draft}
              save={(v) => {
                save(v);
                close();
              }}
              close={close}
            />
          ) : (
            <div className="formbody">
              {panel === "Unfinished plans" ? (
                plans.length ? (
                  plans.map((t) => (
                    <div key={t.id}>
                      {row(t)}
                      <div className="wrap57">
                        {[
                          [day, "Today"],
                          ["2027-01-07", "Tomorrow"],
                          ["2027-01-07", "Next working day"],
                          ["", "Remove plan"],
                        ].map(([date, label]) => (
                          <Button
                            key={label}
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const plan = date ? date + t.plan.slice(10) : "";
                              if (t.alerts.some((a) => a.anchor === "plan")) {
                                edit(t);
                                return;
                              }
                              save({ ...t, plan }, "Plan updated");
                            }}
                          >
                            {label}
                          </Button>
                        ))}
                        <Button variant="ghost" onClick={() => edit(t)}>
                          Choose date
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>All caught up.</p>
                )
              ) : panel === "Missed reminders" ? (
                missed.length ? (
                  missed.map((t) => (
                    <div key={t.id}>
                      {row(t)}
                      <div className="wrap57">
                        <Button
                          disabled={t.alerts.some(
                            (a) => when(t, a) === day + "T10:30",
                          )}
                          onClick={() =>
                            save(
                              {
                                ...t,
                                missed: false,
                                alerts: [
                                  ...t.alerts,
                                  {
                                    anchor: "fixed",
                                    minutes: 0,
                                    at: day + "T10:30",
                                  },
                                ],
                              },
                              "Rescheduled for 10:30",
                            )
                          }
                        >
                          Remind in 1 hour
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() =>
                            save({ ...t, missed: false }, "Dismissed")
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No missed reminders.</p>
                )
              ) : panel === "Daily Focus is full" ? (
                focus.map(row)
              ) : (
                active
                  .filter((t) => !t.focus)
                  .map((t) => (
                    <Button
                      key={t.id}
                      className="review57"
                      variant="plain"
                      onClick={() => {
                        pick(t);
                        close();
                      }}
                    >
                      <Plus />
                      {t.title}
                    </Button>
                  ))
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
function App() {
  const [mobile, toggle] = useState(false);
  return (
    <SidebarProvider className="app" openMobile={mobile} setOpenMobile={toggle}>
      <Demo />
    </SidebarProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
