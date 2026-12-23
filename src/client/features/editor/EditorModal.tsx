import { InboxLinks } from "./InboxLinks.tsx";
import { linkedDraft } from "./linkedTask.ts";
import { ConfirmAccess } from "./AccessField.tsx";
import { useEditorSave } from "./useEditorSave.ts";
import { EditorFields } from "./EditorFields.tsx";
import { MessageReader } from "./MessageReader.tsx";
import { Sheet, SheetContent } from "../../components/ui/sheet.tsx";
import { AlertDialog } from "../../components/ui/alert-dialog.tsx";

import { DiscardConfirmation } from "./DiscardConfirmation.tsx";
import { detailView, messageChanged } from "./details.ts";
import { EditorHeader } from "./EditorHeader.tsx";
import { DeleteConfirmation } from "./DeleteConfirmation.tsx";
import { useEffect, useState, useRef } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Dialog, DialogContent } from "../../components/ui/dialog.tsx";
import { type OrbitRecord } from "../../lib/ui.ts";
import { type DraftRecord } from "../../api/client.ts";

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
  const [reader, setReader] = useState<DraftRecord | null>(null);
  const editing = !!reader;
  const [discard, setDiscard] = useState(false);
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
  const {
    saving,
    setSaving,
    review,
    setReview,
    localError,
    setLocalError,
    submit,
    confirm,
  } = useEditorSave(draft, projects, onSave);
  useEffect(() => {
    setReview(null);
    setReader(null);
    setDiscard(false);
    setConfirmDelete(false);
    setLocalError("");
  }, [draft?.id, setLocalError, setReview]);

  const busy = deleting || saving;
  const leave = () => {
    setDiscard(false);
    setLocalError("");
    if (draft?.link) {
      const source = items.find((i) => i.id === draft.link?.message);
      if (source) {
        onChange(source);
        return;
      }
    }
    if (reader) {
      onChange(reader);
      setReader(null);
    } else onClose();
  };
  const close = () => {
    if (busy) return;
    if (
      (reader && messageChanged(reader, draft)) ||
      (draft?.link && (draft.title || draft.notes || draft.due))
    ) {
      setDiscard(true);
      return;
    }
    leave();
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
              await submit();
            }}
          >
            <EditorHeader
              panel={panel}
              reading={reading}
              busy={busy}
              draft={draft}
            />
            {displayAlert && <p role="alert">{displayAlert}</p>}
            {(reading || draft.kind === "task") && (
              <InboxLinks
                draft={original ?? draft}
                items={items}
                busy={busy}
                change={onChange}
              />
            )}
            {reading ? (
              <MessageReader draft={draft} projects={projects} />
            ) : (
              <EditorFields
                {...{
                  draft,
                  items,
                  projects,
                  busy,
                  panel,
                  editing,
                }}
                onChange={(next) => {
                  setLocalError("");
                  onChange(next);
                }}
              />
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
                  onClick={() => setReader(draft)}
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
              {reading && original && (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !original.messageRevision}
                  onClick={() => onChange(linkedDraft(original))}
                >
                  {original.linkedTasks?.length
                    ? "Create another task"
                    : "Create linked task"}
                </Button>
              )}
              <span className="spacer" />
              {!reading && (
                <Button type="submit" disabled={busy}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              )}
            </div>
            {review && (
              <ConfirmAccess
                preview={review.preview}
                cancel={() => setReview(null)}
                confirm={() => void confirm()}
              />
            )}
            {discard && (
              <DiscardConfirmation
                linked={!!draft.link}
                cancel={() => setDiscard(false)}
                discard={leave}
              />
            )}
            {draft.id && (
              <AlertDialog
                open={confirmDelete}
                onOpenChange={(open) => {
                  if (!busy) setConfirmDelete(open);
                }}
              >
                <DeleteConfirmation
                  linked={
                    !!draft.originalMessage || !!draft.linkedTasks?.length
                  }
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
