import type { DecisionPreview } from "../../../shared/contracts.ts";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "../../components/ui/alert-dialog.tsx";

export type Confirmation = {
  path: string;
  body: unknown;
  title: string;
  details: string;
  label: string;
  preview?: DecisionPreview;
};

export function ReviewConfirmation({
  confirm,
  close,
  submit,
}: {
  confirm: Confirmation;
  close: () => void;
  submit: () => void;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
        <AlertDialogDescription className="[overflow-wrap:anywhere]">
          {confirm.details}
        </AlertDialogDescription>
        {confirm.preview && (
          <div className="max-h-[40dvh] overflow-auto whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
            <strong>{confirm.preview.task.title}</strong>
            <p>{confirm.preview.task.notes || "No notes"}</p>
            <p>
              {confirm.preview.task.source} {confirm.preview.task.due}
            </p>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={submit}>
            {confirm.label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
