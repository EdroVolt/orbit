import { Button } from "../../components/ui/button.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "../../components/ui/collapsible.tsx";
import { useState } from "react";
import { ChevronDown, NotebookTabs, ArrowUpRight } from "lucide-react";
import type { OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
import { meetingRecords, meetingProjects } from "./meeting.ts";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { defaults, formatInstant } from "../../../shared/time.ts";

export function MeetingPrep({
  meeting,
  items,
  edit,
}: {
  meeting: OrbitRecord;
  items: OrbitRecord[];
  edit: (item: DraftRecord) => void;
}) {
  const time = useWorkspace().plan?.time ?? defaults;
  const [choice, choose] = useState<string | null>(null);
  const {
    suggested,
    project,
    options: projects,
  } = meetingProjects(items, meeting.title, choice);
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
    <Collapsible className="meeting-prep">
      <CollapsibleTrigger>
        <NotebookTabs size={20} aria-hidden="true" />
        <span>
          <small>
            Prepare for next meeting · {formatInstant(meeting.notes, time)}
          </small>
          <strong>{meeting.title}</strong>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="prep-body">
          {projects.length ? (
            <Label>
              Project
              <NativeSelect
                value={project?.id ?? ""}
                onChange={(e) => choose(e.target.value)}
              >
                <NativeSelectOption value="">
                  Choose a project
                </NativeSelectOption>
                {projects.map((p) => (
                  <NativeSelectOption key={p.id} value={p.id}>
                    {p.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Label>
          ) : (
            <p>Create a project to see work related to this meeting.</p>
          )}
          {projects.length > 0 && (
            <small>
              {!project
                ? "Select a project to see its recent work."
                : suggested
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
                    <Button
                      variant="plain"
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
                    </Button>
                  ))}
                </div>
              ),
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
