import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { defaults, formatInstant, dayAt } from "../../../shared/time.ts";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { localDay } from "./daily.ts";
import { nextMeeting } from "./meeting.ts";
import { MeetingPrep } from "./MeetingPrep.tsx";
import { Related } from "./Related.tsx";
import { useState } from "react";
import { category, type BriefingSummary } from "../../../shared/brief.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, FeaturesState } from "../../api/client.ts";
import { scheduleDays, scheduleRange } from "./schedule.ts";
import { LinkedRow } from "./LinkedRow.tsx";

export function Agenda({
  now,
  brief,
  edit,
  features,
  api,
  items,
}: {
  now: number;
  brief: BriefingSummary;
  edit: (item: DraftRecord) => void;
  features: FeaturesState;
  api: <T = unknown>(
    path: string,
    method?: "GET" | "POST" | "PATCH" | "DELETE",
    body?: unknown,
    signal?: AbortSignal,
  ) => Promise<T>;
  items: OrbitRecord[];
}) {
  const [visible, toggle] = useState(() => {
    try {
      return localStorage.agenda !== "hidden";
    } catch {
      return true;
    }
  });
  const [expanded, setExpanded] = useState(false);
  const [rolling, setRolling] = useState(false);
  const time = useWorkspace().plan?.time ?? defaults;
  const range = scheduleRange(now, rolling, time);
  const meetings = features.calendarError ? [] : features.meetings;
  const upcoming = features.calendarError
    ? undefined
    : nextMeeting(
        meetings.filter((m) => Date.parse(m.notes || "") < range.end),
        now,
      );
  const { groups, count, meetingCount } = scheduleDays(
    meetings,
    brief.open,
    expanded,
    range,
  );
  const waiting = brief.messages.filter((i) => category(i) === "Waiting");
  return (
    <Card className="planner schedule">
      <CardHeader>
        <CardTitle>Schedule</CardTitle>
        <Button
          variant="plain"
          aria-expanded={visible}
          type="button"
          onClick={() => {
            try {
              localStorage.agenda = visible ? "hidden" : "shown";
            } catch {
              /* Session-only preference. */
            }
            toggle(!visible);
          }}
        >
          {visible ? "Hide schedule" : "Show schedule"}
        </Button>
      </CardHeader>
      {visible && (
        <>
          <div
            className="week"
            role="group"
            aria-label={rolling ? "Next 7 days" : "Current week"}
          >
            {range.dates.map((date) => (
              <span
                key={+date}
                aria-current={
                  localDay(+date, time.zone) === localDay(now, time.zone)
                    ? "date"
                    : undefined
                }
              >
                {date.toLocaleDateString(undefined, {
                  timeZone: time.zone,
                  weekday: "short",
                })}
                <b>{dayAt(+date, time.zone).day}</b>
              </span>
            ))}
          </div>
          <p>
            {features.calendarError
              ? "Calendar unavailable"
              : meetingCount +
                (meetingCount === 1
                  ? " upcoming meeting"
                  : " upcoming meetings")}{" "}
            · {brief.mailCounts?.Waiting ?? waiting.length} waiting ·{" "}
            <Button
              type="button"
              variant="plain"
              className="text-[var(--accent)] underline-offset-2 hover:underline"
              onClick={() => {
                setRolling(!rolling);
                setExpanded(false);
              }}
            >
              {rolling ? "This week" : "Next 7 days"}
            </Button>
          </p>
          {upcoming && (
            <MeetingPrep
              key={upcoming.id}
              meeting={upcoming}
              items={items}
              edit={edit}
            />
          )}
          {features.ai && (
            <Related
              key={brief.open[0]?.title}
              morning
              api={api}
              items={items}
              edit={edit}
              query={
                "Urgent deadlines, requests for review, pending decisions and blockers for " +
                (brief.open[0]?.title || "today")
              }
            />
          )}
          {[...groups].map(([day, rows]) => (
            <div className="agenda-day" key={day}>
              <h3 className="mt-4 mb-1 font-semibold">
                {new Date(rows[0].start).toLocaleDateString(undefined, {
                  timeZone: time.zone,
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </h3>
              {rows.map(({ item, calendar, allDay, start }) => {
                const rowTime = allDay
                  ? "All day"
                  : formatInstant(start, time, true);
                return calendar ? (
                  <LinkedRow key={"event-" + item.id} url={item.url}>
                    <small>{rowTime}</small>
                    {item.title}
                  </LinkedRow>
                ) : (
                  <Button
                    variant="plain"
                    type="button"
                    className="row"
                    key={"task-" + item.id}
                    onClick={() => edit(item)}
                  >
                    <small>Due {rowTime}</small>
                    {item.title}
                  </Button>
                );
              })}
            </div>
          ))}
          {!count && <p>No meetings or deadlines to show.</p>}
          {count > 6 && (
            <Button
              variant="plain"
              type="button"
              className="py-3 font-semibold"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? "Show fewer entries"
                : "Show all " + count + " entries"}
            </Button>
          )}
          <div className="horizon">
            <svg className="art" viewBox="0 0 400 115" aria-hidden="true">
              <defs>
                <linearGradient id="sky" x2="0" y2="1">
                  <stop stopColor="var(--bg)" />
                  <stop offset="1" stopColor="#98c6be" />
                </linearGradient>
              </defs>
              <path fill="url(#sky)" d="M0 0H400V115H0Z" />
              <circle cx="294" cy="63" r="37" fill="#ffb476" />
              <g
                fill="none"
                stroke="#fff"
                opacity=".85"
                transform="rotate(-17 294 63)"
              >
                <ellipse cx="294" cy="63" rx="116" ry="23" />
                <ellipse cx="294" cy="63" rx="145" ry="36" />
              </g>
              <path
                fill="#6badab"
                d="M0 56L62 75 128 47 214 83 267 70 312 84 400 42V115H0"
              />
              <path fill="#337879" d="M0 87L93 65 200 91 331 73 400 95V115H0" />
              <path fill="#164851" d="M0 72Q154 132 400 70V115H0" />
            </svg>
          </div>
        </>
      )}
    </Card>
  );
}
