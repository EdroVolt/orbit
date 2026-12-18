import { useEffect, useState } from "react";
import { Trash2, X } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog.tsx";
import {
  reminderPreset,
  type OrbitRecord,
  type ReminderPreset,
} from "../../lib/ui.ts";
import {
  KIND_NAMES,
  fromDateTimeLocal,
  toDateTimeLocal,
  type DraftRecord,
} from "../../api/client.ts";

export type { DraftRecord };

interface EditorModalProps {
  draft: DraftRecord | null;
  items: OrbitRecord[];
  projects: OrbitRecord[];
  alertMessage: string;
  onChange: (next: DraftRecord) => void;
  onClose: () => void;
  onSave: (draft: DraftRecord) => Promise<boolean | void> | boolean | void;
  onDelete: (id: string) => Promise<boolean | void> | boolean | void;
}

const PRESETS: ReadonlyArray<readonly [ReminderPreset, string]> = [
  ["hour", "+1h"],
  ["today", "Today 5pm"],
  ["tomorrow", "Tomorrow 9am"],
  ["monday", "Next Mon"],
  ["clear", "Clear"],
];

export function EditorModal({
  draft,
  items,
  projects,
  alertMessage,
  onChange,
  onClose,
  onSave,
  onDelete,
}: EditorModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setConfirmDelete(false);
    setLocalError("");
  }, [draft?.id, draft?.kind]);

  const busy = deleting || saving;
  const field = <K extends keyof DraftRecord>(
    key: K,
    value: DraftRecord[K],
  ) => {
    if (localError) setLocalError("");
    if (draft) onChange({ ...draft, [key]: value });
  };
  const close = () => {
    if (busy) return;
    setConfirmDelete(false);
    setLocalError("");
    onClose();
  };

  const displayAlert = [localError, alertMessage].filter(Boolean).join(" · ");

  return (
    <Dialog
      open={!!draft}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        {draft && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!draft.title.trim()) {
                setLocalError("Title cannot be empty.");
                return;
              }
              setSaving(true);
              try {
                const ok = await onSave(draft);
                if (ok !== false) setConfirmDelete(false);
              } finally {
                setSaving(false);
              }
            }}
          >
            <DialogHeader>
              <div>
                <DialogTitle>
                  {draft.id ? "Edit" : "New"} {KIND_NAMES[draft.kind]}
                </DialogTitle>
                <DialogDescription>
                  Changes save directly to your local Orbit workspace.
                </DialogDescription>
              </div>
              <DialogClose asChild>
                <button type="button" aria-label="Close" disabled={busy}>
                  <X />
                </button>
              </DialogClose>
            </DialogHeader>
            {displayAlert && <p role="alert">{displayAlert}</p>}
            <label>
              Title
              <input
                autoFocus
                required
                disabled={busy}
                maxLength={500}
                value={draft.title}
                onChange={(e) => field("title", e.target.value)}
              />
            </label>
            {draft.kind !== "project" && (
              <label>
                Project
                <select
                  disabled={busy}
                  value={draft.project || ""}
                  onChange={(e) => field("project", e.target.value)}
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {draft.kind === "decision" ? "Rationale" : "Notes"}
              <textarea
                rows={4}
                disabled={busy}
                maxLength={20000}
                value={draft.notes || ""}
                onChange={(e) => field("notes", e.target.value)}
              />
              <span className="char-count">
                {(draft.notes || "").length.toLocaleString()} / 20,000
              </span>
            </label>
            {draft.kind === "task" && (
              <label>
                Priority
                <select
                  disabled={busy}
                  value={draft.priority || "Normal"}
                  onChange={(e) =>
                    field(
                      "priority",
                      e.target.value === "High" ? "High" : "Normal",
                    )
                  }
                >
                  <option>Normal</option>
                  <option>High</option>
                </select>
              </label>
            )}
            {draft.kind === "task" &&
              items.some((x) => x.id === draft.id && x.kind === "message") && (
                <p>
                  Saving replaces this message with a task visible to connected
                  assistants. Remove private details first.
                </p>
              )}
            {draft.kind === "task" && (
              <div className="field-block">
                <label htmlFor="orbit-remind-at">Remind me</label>
                <div
                  className="presets"
                  role="group"
                  aria-label="Reminder presets"
                >
                  {PRESETS.map(([preset, label]) => (
                    <button
                      type="button"
                      key={preset}
                      disabled={busy}
                      onClick={() => field("due", reminderPreset(preset))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  id="orbit-remind-at"
                  type="datetime-local"
                  disabled={busy}
                  value={toDateTimeLocal(draft.due)}
                  onChange={(e) =>
                    field("due", fromDateTimeLocal(e.target.value))
                  }
                />
              </div>
            )}
            {draft.url && /^https:\/\//i.test(draft.url) && (
              <a href={draft.url} target="_blank" rel="noreferrer">
                Open original ↗
              </a>
            )}
            <div className="editor-actions">
              {draft.id &&
                (confirmDelete ? (
                  <>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busy}
                      onClick={async () => {
                        if (busy || !draft.id) return;
                        setDeleting(true);
                        try {
                          const ok = await onDelete(draft.id);
                          if (ok !== false) setConfirmDelete(false);
                        } finally {
                          setDeleting(false);
                        }
                      }}
                    >
                      {deleting ? "Deleting…" : "Confirm delete"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    aria-label="Delete"
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 />
                  </Button>
                ))}
              {draft.kind === "message" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setConfirmDelete(false);
                    onChange({
                      ...draft,
                      kind: "task",
                      done: false,
                      archived: false,
                      triage: "Automatic",
                    });
                  }}
                >
                  Convert to task
                </Button>
              )}
              <span className="spacer" />
              <Button type="submit" disabled={busy}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
