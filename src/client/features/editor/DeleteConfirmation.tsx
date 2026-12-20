import {
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../../components/ui/dialog.tsx";
import { Button } from "../../components/ui/button.tsx";
export function DeleteConfirmation({
  id,
  busy,
  deleting,
  setDeleting,
  onDelete,
  cancel,
  displayAlert,
}: {
  id: string;
  busy: boolean;
  deleting: boolean;
  setDeleting: (next: boolean) => void;
  onDelete: (id: string) => Promise<boolean | void> | boolean | void;
  cancel: () => void;
  displayAlert: string;
}) {
  return (
    <DialogContent>
      <DialogTitle>Delete this item?</DialogTitle>
      <DialogDescription>
        This permanently deletes the saved item from Orbit.
      </DialogDescription>
      {displayAlert && <p role="alert">{displayAlert}</p>}
      <div className="editor-actions">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setDeleting(true);
            try {
              const ok = await onDelete(id);
              if (ok !== false) cancel();
            } finally {
              setDeleting(false);
            }
          }}
        >
          {deleting ? "Deleting…" : "Confirm delete"}
        </Button>
        <Button
          type="button"
          autoFocus
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => cancel()}
        >
          Cancel
        </Button>
      </div>
    </DialogContent>
  );
}
