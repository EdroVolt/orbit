import { Button } from "../../components/ui/button.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { useState } from "react";
import { Radio, Clock3, ArrowUpRight, ChevronRight } from "lucide-react";
import type { OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord, SessionRecord } from "../../api/client.ts";
import { formatDate } from "../../api/client.ts";
import { ACTIVITY_SOURCES } from "../../../shared/constants.ts";
import { assistantActivity } from "./assistantActivity.ts";

export function Sessions({
  sessions,
  items,
  projects,
  edit,
}: {
  sessions: SessionRecord[];
  items: OrbitRecord[];
  projects: OrbitRecord[];
  edit: (item: DraftRecord) => void;
}) {
  const [scope, setScope] = useState("");
  const [assistant, setAssistant] = useState("");
  const { agents, records, events } = assistantActivity(
    items,
    sessions,
    scope,
    assistant,
  );
  const filtered = !!(scope || assistant);
  return (
    <>
      <Card>
        <CardHeader>
          <Radio />
          <CardTitle>Assistant activity</CardTitle>
        </CardHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <NativeSelect
            className="min-w-0 rounded-xl border bg-transparent p-3"
            aria-label="Filter projects"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <NativeSelectOption value="">All projects</NativeSelectOption>
            {scope && !projects.some((p) => p.id === scope) && (
              <NativeSelectOption value={scope}>
                Unavailable project
              </NativeSelectOption>
            )}
            {projects.map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>
                {p.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            className="min-w-0 rounded-xl border bg-transparent p-3"
            aria-label="Filter assistants"
            value={assistant}
            onChange={(e) => setAssistant(e.target.value)}
          >
            <NativeSelectOption value="">All assistants</NativeSelectOption>
            {ACTIVITY_SOURCES.map((a) => (
              <NativeSelectOption key={a} value={a}>
                {a}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 my-3">
          <span role="status">
            {events.length} {events.length === 1 ? "session" : "sessions"} ·{" "}
            Handoffs and decisions ({records.length})
          </span>
          <Button
            variant="plain"
            type="button"
            className="font-semibold p-2 disabled:opacity-50"
            disabled={!filtered}
            onClick={() => {
              setAssistant("");
              setScope("");
            }}
          >
            Clear filters
          </Button>
        </div>
        {agents.map((a) => {
          const last = events.find((x) => x.source === a);
          const update = records.find((x) => x.source === a);
          const sessionCount = events.filter((x) => x.source === a).length;
          return (
            <div key={a} className="row assistant-row">
              <span className="badge update">
                <Radio />
              </span>
              <div className="label">
                <strong>{a}</strong>
                <small>
                  {last
                    ? (last.phase === "Stop"
                        ? "Last reply"
                        : "Session started") +
                      " · " +
                      formatDate(last.last)
                    : "No session events yet"}
                </small>
              </div>
              <span>
                {sessionCount} {sessionCount === 1 ? "session" : "sessions"}
              </span>
              {update && (
                <Button
                  variant="plain"
                  type="button"
                  onClick={() => edit(update)}
                >
                  Latest note <ArrowUpRight />
                </Button>
              )}
            </div>
          );
        })}
        <p>
          Project hooks record session timing only. Use orbit_record for a
          decision or handoff. See docs/MCP.md to enable another folder.
        </p>
      </Card>
      <Card>
        <CardHeader>
          <Clock3 />
          <CardTitle>Recent sessions</CardTitle>
        </CardHeader>
        {events.map((s) => (
          <div className="row" key={s.session}>
            <div className="label">
              <strong>
                {s.source} · {projects.find((p) => p.id === s.project)?.title}
              </strong>
              <small>First seen {formatDate(s.first)}</small>
            </div>
            <span>
              {s.phase === "Stop" ? "Reply finished" : "Started"} ·{" "}
              {formatDate(s.last)}
            </span>
          </div>
        ))}
        {!events.length && (
          <p>
            {filtered
              ? "No sessions match these filters."
              : "Start a new assistant session in a configured project to see its activity."}
          </p>
        )}
      </Card>
      <Card>
        <CardHeader>
          <Radio />
          <CardTitle>Handoffs and decisions</CardTitle>
        </CardHeader>
        {records.map((i) => (
          <Button
            variant="plain"
            type="button"
            className="row handoff"
            key={i.id}
            onClick={() => edit(i)}
          >
            <span className="label">
              <strong>{i.title}</strong>
              <small>
                {i.source} · {formatDate(i.updated || i.created)}
              </small>
            </span>
            <ChevronRight />
          </Button>
        ))}
        {!records.length && (
          <p>
            {filtered
              ? "No handoffs or decisions match these filters."
              : "No handoffs yet."}
          </p>
        )}
      </Card>
    </>
  );
}
