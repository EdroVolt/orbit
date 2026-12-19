import { nextMeeting } from "./meeting.ts";
import { MeetingPrep } from "./MeetingPrep.tsx";
import { Related } from "./Related.tsx";
import { useState } from "react";
import { category, type BriefingSummary } from "../../../shared/brief.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, FeaturesState } from "../../api/client.ts";
import { scheduleDays } from "./schedule.ts";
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
  const meetings = features.calendarError ? [] : features.meetings;
  const upcoming = features.calendarError
    ? undefined
    : nextMeeting(meetings, now);
  const { groups, count, meetingCount } = scheduleDays(
    meetings,
    brief.dueToday,
    expanded,
  );
  const waiting = brief.messages.filter((i) => category(i) === "Waiting");
  return (
    <section className="planner">
      <header>
        <h2>Schedule</h2>
        <button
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
        </button>
      </header>
      {visible && (
        <>
          <p>
            {features.calendarError
              ? "Calendar unavailable"
              : meetingCount +
                (meetingCount === 1
                  ? " upcoming meeting"
                  : " upcoming meetings")}{" "}
            · {waiting.length} waiting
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
            <div key={day}>
              <h3 className="mt-4 mb-1 font-semibold">
                {new Date(rows[0].start).toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </h3>
              {rows.map(({ item, calendar, allDay, start }) => {
                const time = allDay
                  ? "All day"
                  : new Date(start).toLocaleTimeString(undefined, {
                      timeStyle: "short",
                    });
                return calendar ? (
                  <LinkedRow key={"event-" + item.id} url={item.url}>
                    <small>{time}</small>
                    {item.title}
                  </LinkedRow>
                ) : (
                  <button
                    type="button"
                    className="row"
                    key={"task-" + item.id}
                    onClick={() => edit(item)}
                  >
                    <small>Due {time}</small>
                    {item.title}
                  </button>
                );
              })}
            </div>
          ))}
          {!count && <p>No meetings or deadlines to show.</p>}
          {count > 6 && (
            <button
              type="button"
              className="py-3 font-semibold"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? "Show fewer entries"
                : "Show all " + count + " entries"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
