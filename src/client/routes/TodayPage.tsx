import { ReviewNotice } from "../features/planner/WeeklyReview.tsx";
import { TravelNotice } from "../features/settings/TravelCard.tsx";
import { defaults, zoned } from "../../shared/time.ts";
import { Button } from "../components/ui/button.tsx";
import { useSearch } from "@tanstack/react-router";
import { ChevronRight, Plug } from "lucide-react";
import { apiFetch, formatDate } from "../api/client.ts";
import { Agenda } from "../features/planner/Agenda.tsx";
import { DailyFocus } from "../features/planner/DailyFocus.tsx";
import { Digest } from "../features/workspace/Digest.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function TodayPage() {
  const {
    nowTick,
    plan,
    brief,
    features,
    items,
    projects,
    profileName,
    quickAddForm,
    go,
    openDraft,
    card,
  } = useWorkspace();

  const schedule = useSearch({ from: "/" }).view === "schedule";
  const zone = plan?.time?.zone ?? defaults.zone;
  const hour = zoned(nowTick, zone).hour;
  return (
    <>
      <div className="day-title">
        <div>
          <span className="greeting">
            Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
            {profileName.trim()
              ? ", " + profileName.trim().split(/\s+/)[0]
              : ""}{" "}
            ·{" "}
          </span>
          <time>
            {formatDate(nowTick, {
              timeZone: zone,
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </time>
          <h1>{schedule ? "Schedule" : "Today"}</h1>
        </div>
        <div className="tabs" role="group" aria-label="Daily views">
          <Button
            variant="plain"
            type="button"
            aria-pressed={!schedule}
            onClick={() => go("Today")}
          >
            Today
          </Button>
          <Button variant="plain" type="button" onClick={() => go("Tasks")}>
            Tasks
          </Button>
          <Button
            variant="plain"
            type="button"
            aria-pressed={schedule}
            onClick={() => go("Today", { view: "schedule" })}
          >
            Schedule
          </Button>
        </div>
      </div>
      <TravelNotice />
      <ReviewNotice />
      <div className={schedule ? "schedule-only" : "day-plan"}>
        <div hidden={schedule}>
          {quickAddForm}
          <DailyFocus />
        </div>
        <Agenda
          now={nowTick}
          brief={brief}
          edit={openDraft}
          features={features}
          api={apiFetch}
          items={items}
        />
      </div>
      <div hidden={schedule}>
        <Digest
          brief={brief}
          go={go}
          edit={openDraft}
          review={() => go("Inbox", { filter: "Action" })}
        />
        <div className="gridview">
          <div>
            {card(
              "Recent activity",
              brief.recent.slice(0, 4),
              "Capture a decision or an assistant update.",
              "decision",
            )}
          </div>
          <div>
            {card(
              "Projects",
              projects.slice(0, 4),
              "Group tasks and decisions by project.",
              "project",
              "Projects",
            )}
            {card(
              "Inbox",
              brief.messages.slice(0, 4),
              "No messages to review.",
              null,
              "Inbox",
            )}
            <Button
              variant="plain"
              type="button"
              className="connect"
              onClick={() => go("Connections")}
            >
              <Plug /> Manage connections <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
