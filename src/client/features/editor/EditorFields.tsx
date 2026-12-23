import { Input } from "../../components/ui/input.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Label } from "../../components/ui/label.tsx";
import { Textarea } from "../../components/ui/textarea.tsx";
import { AccessField } from "./AccessField.tsx";
import { ReminderField } from "./ReminderField.tsx";
import type { OrbitRecord, DraftRecord } from "../../../shared/contracts.ts";
export function EditorFields({
  draft,
  items,
  projects,
  busy,
  panel,
  editing,
  converting,
  onChange,
}: {
  draft: DraftRecord;
  items: OrbitRecord[];
  projects: OrbitRecord[];
  busy: boolean;
  panel: boolean;
  editing: boolean;
  converting: boolean;
  onChange: (next: DraftRecord) => void;
}) {
  const field = <K extends keyof DraftRecord>(
    key: K,
    value: DraftRecord[K],
  ) => {
    onChange({ ...draft, [key]: value });
  };

  return (
    <>
      {" "}
      <Label>
        Title
        <Input
          autoFocus={!panel || editing}
          required
          disabled={busy}
          maxLength={500}
          value={draft.title}
          onChange={(e) => field("title", e.target.value)}
        />
      </Label>
      {draft.kind !== "project" && (
        <Label>
          Project
          <NativeSelect
            disabled={busy}
            value={draft.project || ""}
            onChange={(e) =>
              onChange({
                ...draft,
                project: e.target.value,
                visibility:
                  draft.access && !draft.access.visible && !draft.access.pending
                    ? "private"
                    : draft.visibility,
              })
            }
          >
            <NativeSelectOption value="">No project</NativeSelectOption>
            {projects.map((p) => (
              <NativeSelectOption value={p.id} key={p.id}>
                {p.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
      )}
      {draft.kind !== "message" && !converting && (
        <AccessField
          draft={draft}
          projects={projects}
          items={items}
          busy={busy}
          change={(value) => field("visibility", value)}
        />
      )}
      <Label>
        {draft.kind === "decision" ? "Rationale" : "Notes"}
        <Textarea
          rows={4}
          disabled={busy}
          maxLength={20000}
          value={draft.notes || ""}
          onChange={(e) => field("notes", e.target.value)}
        />
        <span className="char-count">
          {(draft.notes || "").length.toLocaleString()} / 20,000
        </span>
      </Label>
      {draft.kind === "task" && (
        <Label>
          Priority
          <NativeSelect
            disabled={busy}
            value={draft.priority || "Normal"}
            onChange={(e) =>
              field("priority", e.target.value === "High" ? "High" : "Normal")
            }
          >
            <NativeSelectOption>Normal</NativeSelectOption>
            <NativeSelectOption>High</NativeSelectOption>
          </NativeSelect>
        </Label>
      )}
      {draft.kind === "task" && (
        <ReminderField
          busy={busy}
          due={draft.due}
          change={(value) => field("due", value)}
        />
      )}
    </>
  );
}
