import { useState } from "react";
import { ChevronDown, NotebookTabs, ArrowUpRight } from "lucide-react";
import type { OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
import { meetingRecords, suggestProject } from "./meeting.ts";
import { when } from "./when.ts";

export function MeetingPrep({
  meeting,
  items,
  edit,
}: {
  meeting: OrbitRecord;
  items: OrbitRecord[];
  edit: (item: DraftRecord) => void;
}) {
  const [choice, choose] = useState<string | null>(null);
  const projects = items.filter(
    (i) => i.kind === "project" && !i.archived && !i.done,
  );
  const selected = choice ?? suggestProject(meeting.title, projects);
  const project = projects.find((p) => p.id === selected);
  const { blockers, tasks, decisions } = meetingRecords(
    items,
    project?.id ?? "",
  );
  const groups = [
    ["Possible blockers", blockers],
    ["Open tasks", tasks],
    ["Decisions", decisions],
  ] as const;
  return (
    <details className="meeting-prep">
      <summary>
        <NotebookTabs size={20} aria-hidden="true" />
        <span>
          <small>Prepare for next meeting · {when(meeting.notes)}</small>
          <strong>{meeting.title}</strong>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="prep-body">
        {projects.length ? (
          <label>
            Project
            <select
              value={project?.id ?? ""}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose a project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>Create a project to see work related to this meeting.</p>
        )}
        {projects.length > 0 && (
          <small>
            {!project
              ? "Select a project to see its recent work."
              : choice === null
                ? "Suggested from the meeting title. Change it for this view."
                : "Showing your selection for this view."}
          </small>
        )}
        {project && !groups.some(([, rows]) => rows.length > 0) && (
          <p>No open tasks, decisions or blockers for this project.</p>
        )}
        {groups.map(
          ([label, rows]) =>
            rows.length > 0 && (
              <div key={label}>
                <h3>{label}</h3>
                {rows.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="row"
                    onClick={() => edit(item)}
                  >
                    <span className="label">
                      <strong>{item.title}</strong>
                      <small>
                        {item.kind} · {item.source || "Orbit"}
                      </small>
                    </span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                ))}
              </div>
            ),
        )}
      </div>
    </details>
  );
}
