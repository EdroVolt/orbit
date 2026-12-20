import { ShieldCheck } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { Label } from "../../components/ui/label.tsx";
import type { DraftRecord, OrbitRecord } from "../../../shared/contracts.ts";

export function InboxLinks({
  draft,
  items,
  busy,
  change,
}: {
  draft: DraftRecord;
  items: OrbitRecord[];
  busy: boolean;
  change: (next: DraftRecord) => void;
}) {
  const link = draft.link;
  const source = items.find(
    (i) =>
      i.kind === "message" && i.id === (link?.message || draft.originalMessage),
  );
  const tasks = items.filter(
    (i) => i.kind === "task" && draft.linkedTasks?.includes(i.id),
  );
  if (!link && !source && !tasks.length) return null;
  const saved = items.find((i) => i.id === draft.id);
  const changed =
    !!draft.id &&
    (!saved ||
      draft.visibility !== undefined ||
      (["title", "notes", "priority", "due", "project"] as const).some(
        (key) => draft[key] !== saved[key],
      ));
  return (
    <div className="grid gap-2 rounded-xl bg-[var(--tint)] p-3 text-sm [overflow-wrap:anywhere]">
      <span className="flex items-center gap-2 font-medium">
        <ShieldCheck size={16} aria-hidden />
        {tasks.length ? `Linked tasks (${tasks.length})` : "Private inbox link"}
      </span>
      {link ? (
        <>
          {source ? (
            <>
              <span>
                Only you can open the original. Anything you copy follows the
                task’s access setting.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={busy || !!draft.title}
                onClick={() =>
                  change({ ...draft, title: source.title.slice(0, 500) })
                }
              >
                Copy subject
              </Button>
              {source.archived ? (
                <span>Already archived in Orbit.</span>
              ) : (
                <Label className="!flex items-center gap-2">
                  <Checkbox
                    checked={link.archive}
                    disabled={busy}
                    onCheckedChange={(value) =>
                      change({
                        ...draft,
                        link: { ...link, archive: value === true },
                      })
                    }
                  />
                  Archive message in Orbit
                </Label>
              )}
            </>
          ) : (
            <span role="alert">Original unavailable. Reopen the inbox.</span>
          )}
        </>
      ) : source ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || !!changed}
            onClick={() => change(source)}
          >
            Open inbox message
          </Button>
          {changed && <span>Save or reopen the task to follow this link.</span>}
        </>
      ) : (
        tasks.map((task) => (
          <Button
            key={task.id}
            type="button"
            variant="plain"
            className="h-auto justify-start whitespace-normal text-left"
            disabled={busy}
            onClick={() => change(task)}
          >
            {task.title}
          </Button>
        ))
      )}
    </div>
  );
}
