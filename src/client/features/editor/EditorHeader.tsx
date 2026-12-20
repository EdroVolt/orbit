import { Button } from "../../components/ui/button.tsx";
import { ArrowLeft, X } from "lucide-react";
import {
  DialogHeader,
  DialogClose,
  DialogTitle,
  DialogDescription,
} from "../../components/ui/dialog.tsx";
import { KIND_NAMES, type DraftRecord } from "../../api/client.ts";
export function EditorHeader({
  panel,
  reading,
  busy,
  draft,
}: {
  panel: boolean;
  reading: boolean;
  busy: boolean;
  draft: DraftRecord;
}) {
  return (
    <DialogHeader>
      {panel && (
        <DialogClose asChild>
          <Button
            variant="plain"
            type="button"
            aria-label="Back"
            disabled={busy}
          >
            <ArrowLeft />
          </Button>
        </DialogClose>
      )}
      <div>
        <DialogTitle>
          {panel
            ? reading
              ? "Message"
              : draft.kind === "task"
                ? draft.link
                  ? "New linked task"
                  : "Task details"
                : "Edit message"
            : (draft.id ? "Edit " : "New ") + KIND_NAMES[draft.kind]}
        </DialogTitle>
        <DialogDescription>
          {reading
            ? draft.source || "Inbox"
            : "Select Save to apply your changes."}
        </DialogDescription>
      </div>
      {!panel && (
        <DialogClose asChild>
          <Button
            variant="plain"
            type="button"
            aria-label="Close"
            disabled={busy}
          >
            <X />
          </Button>
        </DialogClose>
      )}
    </DialogHeader>
  );
}
