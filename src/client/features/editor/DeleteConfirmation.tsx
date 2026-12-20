import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
} from "../../components/ui/alert-dialog.tsx";
import { Button } from "../../components/ui/button.tsx";
export function DeleteConfirmation({
  linked,
  id,
  busy,
  deleting,
  setDeleting,
  onDelete,
  cancel,
  displayAlert,
}: {
  linked: boolean;
  id: string;
  busy: boolean;
  deleting: boolean;
  setDeleting: (next: boolean) => void;
  onDelete: (id: string) => Promise<boolean | void> | boolean | void;
  cancel: () => void;
  displayAlert: string;
}) {
  return (
    <AlertDialogContent>
      <AlertDialogTitle>Delete this item?</AlertDialogTitle>
      <AlertDialogDescription>
        This permanently deletes the saved item from Orbit.{" "}
        {linked &&
          "The private link will be removed. Linked records will be kept."}
      </AlertDialogDescription>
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
        <AlertDialogCancel disabled={busy} size="sm">
          Cancel
        </AlertDialogCancel>
      </div>
    </AlertDialogContent>
  );
}
