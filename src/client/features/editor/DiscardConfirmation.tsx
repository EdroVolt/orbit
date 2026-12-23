import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogFooter,
} from "../../components/ui/alert-dialog.tsx";
export function DiscardConfirmation({
  linked,
  cancel,
  discard,
}: {
  linked: boolean;
  cancel: () => void;
  discard: () => void;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>
          {linked ? "Discard linked task?" : "Discard message edits?"}
        </AlertDialogTitle>
        <AlertDialogDescription>
          Returning to the message will discard your unsaved changes.
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={discard}>
            Discard changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
