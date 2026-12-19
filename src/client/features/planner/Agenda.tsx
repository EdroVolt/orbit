import { nextMeeting } from "./meeting.ts";
import { MeetingPrep } from "./MeetingPrep.tsx";
import { Related } from "./Related.tsx";
import { useState } from "react";
import { category, type BriefingSummary } from "../../../shared/brief.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, FeaturesState } from "../../api/client.ts";
import { when } from "./when.ts";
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
  const meetings = features.meetings;
  const upcoming = features.calendarError
    ? undefined
    : nextMeeting(meetings, now);
  const start = (i: OrbitRecord) =>
    Date.parse(
      i.due || (i.notes?.length === 10 ? i.notes + "T00:00" : i.notes || ""),
    );
  const schedule = [...meetings, ...brief.dueToday].sort(
    (a, b) => start(a) - start(b),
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
              : meetings.length +
                (meetings.length === 1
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
          {schedule.slice(0, 6).map((i) =>
            i.kind === "message" && i.source === "Calendar" ? (
              <LinkedRow key={i.id} url={i.url}>
                <small>
                  {i.notes?.length === 10 ? i.notes : when(i.notes)}
                </small>
                {i.title}
              </LinkedRow>
            ) : (
              <button
                type="button"
                className="row"
                key={i.id}
                onClick={() => edit(i)}
              >
                <small>{when(i.due || i.notes)}</small>
                {i.title}
              </button>
            ),
          )}
        </>
      )}
    </section>
  );
}
