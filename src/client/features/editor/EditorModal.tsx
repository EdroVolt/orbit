import { MessageReader } from "./MessageReader.tsx";
import { Input } from "../../components/ui/input.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Label } from "../../components/ui/label.tsx";
import { Textarea } from "../../components/ui/textarea.tsx";
import { Sheet, SheetContent } from "../../components/ui/sheet.tsx";
import { AlertDialog } from "../../components/ui/alert-dialog.tsx";
import { detailView, PRESETS } from "./details.ts";
import { EditorHeader } from "./EditorHeader.tsx";
import { DeleteConfirmation } from "./DeleteConfirmation.tsx";
import { useEffect, useState, useRef } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Dialog, DialogContent } from "../../components/ui/dialog.tsx";
import { reminderPreset, type OrbitRecord } from "../../lib/ui.ts";
import {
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
  onArchive: (item: OrbitRecord) => Promise<void>;
  onDelete: (id: string) => Promise<boolean | void> | boolean | void;
}

export function EditorModal({
  draft,
  items,
  projects,
  alertMessage,
  onChange,
  onClose,
  onSave,
  onArchive,
  onDelete,
}: EditorModalProps) {
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const view = detailView(draft, editing);
  const panel = view !== "dialog";
  const Surface = panel ? Sheet : Dialog;
  const Content = panel ? SheetContent : DialogContent;
  const reading = view === "reader";
  const original =
    reading && draft
      ? items.find((item) => item.id === draft.id && item.kind === "message")
      : undefined;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setEditing(false);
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
    <Surface
      open={!!draft}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Content
        data-panel={panel || undefined}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) {
            event.preventDefault();
            trigger.current.focus();
          }
          trigger.current = null;
        }}
        onOpenAutoFocus={(event) => {
          if (panel) {
            if (document.activeElement instanceof HTMLElement)
              trigger.current = document.activeElement;
            event.preventDefault();
            (event.currentTarget as HTMLElement)
              .querySelector<HTMLButtonElement>('[aria-label="Back"]')
              ?.focus();
          }
        }}
      >
        {draft && (
          <form
            key={draft.kind}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || reading || confirmDelete) return;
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
            <EditorHeader
              panel={panel}
              reading={reading}
              busy={busy}
              draft={draft}
            />
            {displayAlert && <p role="alert">{displayAlert}</p>}
            {draft.kind === "task" &&
              items.some((x) => x.id === draft.id && x.kind === "message") && (
                <p
                  role="note"
                  className="rounded-xl bg-[var(--tint)] p-3 text-sm"
                >
                  Saving replaces this message with a task visible to connected
                  assistants. Remove private details first.
                </p>
              )}
            {reading ? (
              <MessageReader draft={draft} projects={projects} />
            ) : (
              <>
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
                      onChange={(e) => field("project", e.target.value)}
                    >
                      <NativeSelectOption value="">
                        No project
                      </NativeSelectOption>
                      {projects.map((p) => (
                        <NativeSelectOption value={p.id} key={p.id}>
                          {p.title}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Label>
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
                        field(
                          "priority",
                          e.target.value === "High" ? "High" : "Normal",
                        )
                      }
                    >
                      <NativeSelectOption>Normal</NativeSelectOption>
                      <NativeSelectOption>High</NativeSelectOption>
                    </NativeSelect>
                  </Label>
                )}
                {draft.kind === "task" && (
                  <div className="field-block">
                    <Label htmlFor="orbit-remind-at">Remind me</Label>
                    <div
                      className="presets"
                      role="group"
                      aria-label="Reminder presets"
                    >
                      {PRESETS.map(([preset, label]) => (
                        <Button
                          variant="plain"
                          type="button"
                          key={preset}
                          disabled={busy}
                          onClick={() => field("due", reminderPreset(preset))}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                    <Input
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
              </>
            )}
            {draft.url && /^https:\/\//i.test(draft.url) && (
              <a href={draft.url} target="_blank" rel="noreferrer">
                Open original ↗
              </a>
            )}
            {reading && (
              <div className="message-tools">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditing(true)}
                >
                  Edit
                </Button>
                {original && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onArchive(original);
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {original.archived ? "Restore" : "Archive"}
                  </Button>
                )}
              </div>
            )}
            <div className="editor-actions">
              {draft.id && (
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
              )}
              {draft.kind === "message" && (
                <Button
                  type="button"
                  variant={reading ? "default" : "secondary"}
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
              {!reading && (
                <Button type="submit" disabled={busy}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              )}
            </div>
            {draft.id && (
              <AlertDialog
                open={confirmDelete}
                onOpenChange={(open) => {
                  if (!busy) setConfirmDelete(open);
                }}
              >
                <DeleteConfirmation
                  id={draft.id}
                  busy={busy}
                  deleting={deleting}
                  setDeleting={setDeleting}
                  onDelete={onDelete}
                  cancel={() => setConfirmDelete(false)}
                  displayAlert={displayAlert}
                />
              </AlertDialog>
            )}
          </form>
        )}
      </Content>
    </Surface>
  );
}
