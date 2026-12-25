import * as RadioGroup from "@radix-ui/react-radio-group";
import { Bot, LockKeyhole, ShieldAlert } from "lucide-react";
import type {
  AccessPreview,
  DraftRecord,
  OrbitRecord,
  Visibility,
} from "../../../shared/contracts.ts";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "../../components/ui/alert-dialog.tsx";

export function AccessBadge({ item }: { item: OrbitRecord }) {
  const state = item.access;
  if (!state) return null;
  const Icon = state.pending
    ? ShieldAlert
    : state.paused || !state.visible
      ? LockKeyhole
      : Bot;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon
        aria-hidden
        size={15}
        className={state.visible && !state.paused ? "text-[var(--accent)]" : ""}
      />
      {state.pending
        ? "Private pending review"
        : state.paused
          ? "Assistant access paused"
          : state.visible
            ? "Assistant access"
            : "Private"}
    </span>
  );
}

export function accessChoice(draft: DraftRecord, projects: OrbitRecord[]) {
  const parent =
    draft.kind !== "project" && draft.project
      ? projects.find((p) => p.id === draft.project)
      : undefined;
  const locked =
    !!draft.project && draft.kind !== "project" && !parent?.access?.visible;
  const state = draft.access;
  const mode =
    draft.visibility ??
    ((draft.link && !draft.project) ||
    state?.mode === "private" ||
    (state && !state.visible && !state.pending && !locked)
      ? "private"
      : "inherit");
  const expansion =
    (!!draft.link || (!!state && !state.visible)) &&
    mode === "inherit" &&
    !locked &&
    !state?.pending;
  const privacyChange = {
    mode,
    revision: state?.revision,
    parent: parent?.access?.revision,
  };
  return { locked, mode, expansion, privacyChange };
}

export function AccessField({
  draft,
  projects,
  items,
  busy,
  change,
}: {
  draft: DraftRecord;
  projects: OrbitRecord[];
  items: OrbitRecord[];
  busy: boolean;
  change: (value: Visibility) => void;
}) {
  const { locked, mode, expansion } = accessChoice(draft, projects);
  const project = draft.kind === "project";
  const state = draft.access;
  const count =
    project && draft.id
      ? items.filter(
          (i) =>
            i.project === draft.id &&
            i.access?.mode === "inherit" &&
            !i.access.pending,
        ).length
      : 0;
  const privateOnly = locked || mode === "private" || state?.pending;
  const Icon = state?.pending ? ShieldAlert : privateOnly ? LockKeyhole : Bot;
  return (
    <div className="grid gap-1">
      {project ? (
        <fieldset className="mt-2">
          <legend className="text-sm text-muted-foreground">
            Assistant access
          </legend>
          <RadioGroup.Root
            aria-label="Assistant access"
            value={mode}
            disabled={busy}
            onValueChange={(value) =>
              change(value === "private" ? "private" : "inherit")
            }
            className="mt-2 flex flex-wrap gap-2"
          >
            {(["inherit", "private"] as const).map((option) => {
              const Symbol = option === "private" ? LockKeyhole : Bot;
              return (
                <RadioGroup.Item
                  type="button"
                  value={option}
                  key={option}
                  disabled={
                    option === "inherit" &&
                    state?.mode === "private" &&
                    state.paused
                  }
                  className="inline-flex min-h-10 flex-auto items-center justify-center gap-2 rounded-lg border border-[var(--line)] px-3 text-sm text-muted-foreground data-[state=checked]:border-[var(--accent)] data-[state=checked]:bg-[var(--tint)] data-[state=checked]:text-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <Symbol size={16} aria-hidden />
                  {option === "private" ? "Private" : "Allow assistants"}
                </RadioGroup.Item>
              );
            })}
          </RadioGroup.Root>
        </fieldset>
      ) : (
        <Label>
          <span className="inline-flex items-center gap-2">
            <Icon aria-hidden size={16} />
            Assistant access
          </span>
          <NativeSelect
            disabled={busy || state?.pending}
            value={mode}
            onChange={(e) =>
              change(e.target.value === "private" ? "private" : "inherit")
            }
          >
            <NativeSelectOption
              value="inherit"
              disabled={
                (state?.mode === "private" && locked) ||
                (state?.paused && !state.visible && !locked)
              }
            >
              {draft.project ? "Use project setting" : "Allow assistants"}
            </NativeSelectOption>
            <NativeSelectOption value="private">Private</NativeSelectOption>
          </NativeSelect>
        </Label>
      )}
      <div
        aria-live="polite"
        className="text-xs leading-5 text-muted-foreground"
      >
        {state?.pending
          ? "Private until you review this possible inbox conversion."
          : locked
            ? "This project is private. Assistants cannot access this record."
            : privateOnly
              ? "Only you can access this in Orbit."
              : expansion
                ? "Review what assistants can read and edit before sharing."
                : "Connected assistants can read and edit this work."}
        {project && !!count && (
          <>
            {" "}
            {count} linked {count === 1 ? "record follows" : "records follow"}{" "}
            this setting.
          </>
        )}
        {state?.paused && " Assistant access is paused during privacy review."}
      </div>
    </div>
  );
}

export function ConfirmAccess({
  preview,
  cancel,
  confirm,
}: {
  preview: AccessPreview;
  cancel: () => void;
  confirm: () => void;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>Allow assistant access?</AlertDialogTitle>
        <AlertDialogDescription>
          Connected assistants will be able to read and edit{" "}
          {preview.titles.length === 1
            ? "this record"
            : `these ${preview.titles.length} records`}
          , including their notes. Check for sensitive details first. You cannot
          recall information already shared.
        </AlertDialogDescription>
        <ul className="max-h-[30dvh] list-disc overflow-auto pl-5 text-sm [overflow-wrap:anywhere]">
          {preview.titles.map((title, i) => (
            <li key={i}>{title}</li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction onClick={confirm}>
            Allow access and save
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
