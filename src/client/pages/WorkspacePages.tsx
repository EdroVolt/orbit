import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ChevronRight, Plug } from "lucide-react";
import { apiFetch, formatDate, KIND_LABELS } from "../api/client.ts";
import { Markdown } from "../components/Markdown.tsx";
import { Button } from "../components/ui/button.tsx";
import { ConnectionsView } from "../features/connections/ConnectionsView.tsx";
import {
  Agenda,
  Controls,
  Insights,
  Recovery,
  Suggestions,
  Views,
} from "../features/planner/Planner.tsx";
import { SettingsView } from "../features/settings/SettingsView.tsx";
import { Digest, Mailbox, Sessions } from "../features/workspace/Workspace.tsx";
import { useWorkspace } from "../App.tsx";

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
      <Digest
        brief={brief}
        go={go}
        edit={openDraft}
        review={() => go("Inbox", { filter: "Action" })}
      />
      <Agenda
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

export function TasksPage() {
  const { brief, tasks, quickAddForm, card } = useWorkspace();
  return (
    <>
      <h1>Tasks</h1>
      {quickAddForm}
      {card("Tasks", brief.open, "Nothing here yet.", "task")}
      {card(
        "Completed",
        tasks.filter((i) => i.done),
        "Completed tasks appear here.",
      )}
    </>
  );
}

export function DecisionsPage() {
  const { ofKind, card } = useWorkspace();
  return (
    <>
      <h1>Decisions</h1>
      {card("Decisions", ofKind("decision"), "Nothing here yet.", "decision")}
    </>
  );
}

export function UpdatesPage() {
  const { ofKind, card } = useWorkspace();
  return (
    <>
      <h1>Updates</h1>
      {card("Updates", ofKind("update"), "Nothing here yet.", "update")}
    </>
  );
}

export function ProjectsPage() {
  const { items, go, row } = useWorkspace();
  return (
    <>
      <h1>Projects</h1>
      <Views items={items} go={go} row={row} />
    </>
  );
}

export function ProjectDetailPage() {
  const { projectId } = useParams({ strict: false }) as { projectId?: string };
  const { projects, ofKind, add, openDraft, card } = useWorkspace();
  const current = projects.find((i) => i.id === projectId);
  if (!current) {
    return (
      <>
        <h1>Project not found</h1>
        <p>This project may have been deleted.</p>
      </>
    );
  }
  return (
    <>
      <h1>{current.title}</h1>
      <Markdown text={current.notes} />
      <Button type="button" onClick={() => add("update", current.id)}>
        Write handoff
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => openDraft(current)}
      >
        Edit project
      </Button>
      {(["task", "decision", "update"] as const).map((k) => (
        <div key={k}>
          {card(
            KIND_LABELS[k],
            ofKind(k).filter((i) => i.project === current.id),
            "Nothing here yet.",
            k,
          )}
        </div>
      ))}
    </>
  );
}

export function InboxPage() {
  const { items, openDraft, saveItem, optimisticPatch, onPurgeInbox } =
    useWorkspace();
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false }) as { filter?: string };
  const filter = searchParams.filter || "Inbox";
  return (
    <>
      <h1>Inbox</h1>
      <Suggestions items={items} edit={openDraft} />
      <Mailbox
        items={items}
        onPurge={onPurgeInbox}
        save={(next) => {
          const prev = items.find((x) => x.id === next.id);
          if (!prev) {
            void saveItem(next);
            return;
          }
          const archivedChanged =
            Boolean(prev.archived) !== Boolean(next.archived);
          void optimisticPatch(
            prev,
            { archived: next.archived, triage: next.triage },
            archivedChanged
              ? next.archived
                ? "Message archived"
                : "Message restored"
              : "",
          );
        }}
        edit={openDraft}
        filter={filter}
        onFilter={(next) =>
          void navigate({
            to: "/inbox",
            search: next === "Inbox" ? { filter: undefined } : { filter: next },
            replace: true,
          })
        }
      />
    </>
  );
}

export function AssistantsPage() {
  const { items, sessions, projects, openDraft } = useWorkspace();
  return (
    <>
      <h1>Assistants</h1>
      <Suggestions items={items} edit={openDraft} />
      <Sessions
        sessions={sessions}
        items={items}
        projects={projects}
        edit={openDraft}
      />
    </>
  );
}

export function InsightsPage() {
  const { items, sessions, feeds, openDraft } = useWorkspace();
  return (
    <>
      <h1>Insights</h1>
      <Insights
        items={items}
        sessions={sessions}
        feeds={feeds}
        edit={openDraft}
      />
    </>
  );
}

export function ConnectionsPage() {
  const {
    accounts,
    features,
    status,
    items,
    plan,
    syncing,
    syncNow,
    onToggleCalendar,
    onConnectProvider,
    go,
  } = useWorkspace();
  const searchParams = useSearch({ strict: false }) as { oauth?: string };
  return (
    <>
      <h1>Connections</h1>
      <ConnectionsView
        accounts={accounts}
        features={features}
        status={status}
        items={items}
        plan={plan}
        busy={syncing}
        oauthNotice={searchParams.oauth}
        onSyncNow={syncNow}
        onToggleCalendar={onToggleCalendar}
        onConnectProvider={onConnectProvider}
        onOpenSettings={() => go("Settings")}
      />
    </>
  );
}

export function SettingsPage() {
  const {
    profileName,
    pushEnabled,
    testTime,
    plan,
    onSaveProfile,
    onToggleReminder,
    onScheduleTest,
    onControlsMutate,
  } = useWorkspace();
  return (
    <>
      <h1>Settings</h1>
      <SettingsView
        profileName={profileName}
        pushEnabled={pushEnabled}
        testTime={testTime}
        onSaveProfile={onSaveProfile}
        onToggleReminder={onToggleReminder}
        onScheduleTest={onScheduleTest}
        recovery={<Recovery />}
        controls={<Controls plan={plan} mutate={onControlsMutate} />}
      />
    </>
  );
}
