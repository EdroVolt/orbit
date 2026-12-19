import { ChevronRight, Plug } from "lucide-react";
import { apiFetch, formatDate } from "../api/client.ts";
import { Agenda } from "../features/planner/Agenda.tsx";
import { DailyFocus } from "../features/planner/DailyFocus.tsx";
import { Digest } from "../features/workspace/Digest.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

function Landscape() {
  return (
    <svg
      className="art"
      viewBox="0 0 780 180"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x2="1" y2=".35">
          <stop stopColor="#28224d" />
          <stop offset=".65" stopColor="#6557bd" />
          <stop offset="1" stopColor="#de9ec7" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff5cf" />
          <stop offset="1" stopColor="#ffa489" />
        </linearGradient>
      </defs>
      <rect width="780" height="180" fill="url(#sky)" />
      {Array.from({ length: 68 }, (_, i) => (
        <circle
          key={i}
          cx={310 + ((i * 71) % 470)}
          cy={(i * i * 17) % 130}
          r={i % 4 === 0 ? 1 : 0.5}
          fill="#fff9"
        />
      ))}
      <circle cx="639" cy="92" r="52" fill="url(#sun)" />
      {[79, 105, 134].map((r) => (
        <circle
          key={r}
          cx="639"
          cy="92"
          r={r}
          fill="none"
          stroke="#ffffff33"
          strokeWidth=".7"
        />
      ))}
      <path
        fill="#8972cf"
        d="M250 180L480 92 523 109 580 85 639 110 735 69 780 83V180"
      />
      <path
        fill="#55469c"
        d="M290 180L452 115 524 131 603 104 663 123 780 76V180"
      />
      <path fill="#393272" d="M320 180L480 137 571 150 705 103 780 128V180" />
      <path fill="#241f50" d="M405 180Q550 165 628 146T780 112V180" />
      <ellipse
        cx="639"
        cy="92"
        rx="201"
        ry="40"
        transform="rotate(-19 639 92)"
        fill="none"
        stroke="#fff8"
        strokeWidth=".8"
      />
      <circle cx="510" cy="165" r="4" fill="white" />
    </svg>
  );
}

export function TodayPage() {
  const {
    nowTick,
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
  const hour = new Date(nowTick).getHours();
  return (
    <>
      <div className="hero">
        <Landscape />
        <div>
          <time>
            {formatDate(nowTick, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </time>
          <h1>
            Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
            {profileName.trim()
              ? ", " + profileName.trim().split(/\s+/)[0]
              : ""}
          </h1>
          <p>
            {brief.open.length} open tasks &nbsp; · &nbsp;{" "}
            {brief.messages.length} inbox items
          </p>
        </div>
      </div>
      {quickAddForm}
      <DailyFocus />
      <Digest
        brief={brief}
        go={go}
        edit={openDraft}
        review={() => go("Inbox", { filter: "Action" })}
      />
      <Agenda
        now={nowTick}
        brief={brief}
        edit={openDraft}
        features={features}
        api={apiFetch}
        items={items}
      />
      <div className="gridview">
        <div>
          {card(
            "Up next",
            brief.open.slice(0, 6),
            "Your task list is clear.",
            "task",
            "Tasks",
          )}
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
          <button
            type="button"
            className="connect"
            onClick={() => go("Connections")}
          >
            <Plug /> Manage connections <ChevronRight />
          </button>
        </div>
      </div>
    </>
  );
}
