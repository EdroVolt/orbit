import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../../api/client.ts";
import { orbitKeys } from "../../api/queries.ts";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import type {
  DecisionPreview,
  ReviewEntry,
  ReviewState,
} from "../../../shared/contracts.ts";
import { Button } from "../../components/ui/button.tsx";
import { Checkbox } from "../../components/ui/checkbox.tsx";
import { Label } from "../../components/ui/label.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import {
  ReviewConfirmation,
  type Confirmation,
} from "./ReviewConfirmation.tsx";
const route = "privacy/review";
const key = ({ id, revision }: ReviewEntry) => ({ id, revision });
export function PrivacyReview() {
  const { items, openDraft } = useWorkspace();
  const client = useQueryClient();
  const review = useQuery({
    queryKey: [...orbitKeys.items, "privacy-review"],
    queryFn: ({ signal }) =>
      apiFetch<ReviewState>(route, "GET", undefined, signal),
  });
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("Pending");
  const [selected, setSelected] = useState<string[]>([]);
  const [backup, setBackup] = useState("");
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const state = review.data;
  if (review.isError)
    return (
      <div role="alert">
        Privacy review unavailable.{" "}
        <Button onClick={() => void review.refetch()}>Retry</Button>
      </div>
    );
  if (!state) return <p role="status">Checking privacy review…</p>;
  const { ready, entries, revision } = state;
  if (ready && !entries.length) return null;
  const pending = entries.filter((e) => !e.reviewed);
  const strong = pending.filter((e) => e.evidence === "strong").length;
  const filters = {
    Pending: pending,
    Protected: entries.filter((e) => !e.visible),
    Reviewed: entries.filter((e) => e.reviewed),
    All: entries,
  };
  const rows = filters[filter as keyof typeof filters];
  const chosen = rows.filter(
    (e) => !e.reviewed && selected.includes(e.revision),
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  async function request(path: string, body: unknown, preview = false) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiFetch<DecisionPreview>(
        route + "/" + path,
        "POST",
        body,
      );
      if (!preview) {
        setSelected([]);
        setBackup("");
        await client.invalidateQueries({ queryKey: orbitKeys.items });
        setNotice(
          path === "apply"
            ? "Protection applied. Assistant access resumed."
            : "Review saved.",
        );
      }
      return response;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save this review.");
      await client.invalidateQueries({ queryKey: orbitKeys.items });
    } finally {
      setBusy(false);
    }
  }
  async function decide(row: ReviewEntry, decision: "inherit" | "unrelated") {
    const body = { target: key(row), decision };
    const preview = await request("preview", body, true);
    if (!preview) return;
    setConfirm({
      path: "decide",
      body: { ...body, confirmation: preview.confirmation },
      title:
        decision === "inherit"
          ? "Use the usual access setting?"
          : "Mark as unrelated?",
      details: preview.visible
        ? "Assistants can read and edit this task, including the notes below. Previously shared information cannot be recalled."
        : "This task will remain hidden under its existing privacy settings.",
      label:
        preview.visible && !row.visible
          ? "Allow access and save"
          : "Save decision",
      preview,
    });
  }
  function protect(list: ReviewEntry[]) {
    setConfirm({
      path: "decide",
      body: { decision: "private", targets: list.map(key) },
      title: "Keep private?",
      details:
        list.length === 1
          ? list[0].title
          : `Only you will have access to these ${list.length} tasks in Orbit.`,
      label: "Keep private",
    });
  }
  const close = () => {
    setOpen(false);
    setBackup("");
    setSelected([]);
    setNotice("");
  };
  return (
    <section
      className="grid min-w-0 gap-3 rounded-xl border border-[var(--line)] p-3 text-sm"
      aria-label="Historical privacy review"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>
          {ready
            ? `Inbox privacy review · ${pending.length} pending`
            : "Assistant access paused"}
        </strong>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {open ? "Review later" : ready ? "Review tasks" : "Preview migration"}
        </Button>
      </div>
      {!ready && (
        <p>
          Check older tasks before resuming assistant access and handoffs. This
          review runs locally.
        </p>
      )}
      {error && <div role="alert">{error}</div>}
      {notice && <span role="status">{notice}</span>}
      {open && (
        <>
          <div>
            Strong matches ({strong}){" "}
            {ready ? "stay private until reviewed" : "will be protected"}.
            Possible matches ({pending.length - strong}) keep their current
            access. Completed and archived tasks are included.
          </div>
          {ready && (
            <Label>
              Show tasks
              <NativeSelect
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setSelected([]);
                }}
              >
                {Object.entries(filters).map(([name, list]) => (
                  <NativeSelectOption key={name} value={name}>
                    {name} ({list.length})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Label>
          )}
          {!!chosen.length && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => protect(chosen)}
            >
              Keep {chosen.length} selected private
            </Button>
          )}
          <ul className="max-h-[50dvh] overflow-auto">
            {(ready ? rows : entries).map((row) => {
              const item = byId.get(row.id);
              return (
                <li
                  key={row.id}
                  className="grid gap-2 border-t border-[var(--line)] py-3 [overflow-wrap:anywhere]"
                >
                  <div className="flex items-start gap-2">
                    {ready && !row.reviewed && (
                      <Checkbox
                        aria-label={"Select " + row.title}
                        checked={selected.includes(row.revision)}
                        disabled={
                          busy ||
                          (!selected.includes(row.revision) &&
                            chosen.length >= 100)
                        }
                        onCheckedChange={(checked) =>
                          setSelected((prev) =>
                            checked === true
                              ? [...prev, row.revision]
                              : prev.filter((r) => r !== row.revision),
                          )
                        }
                      />
                    )}
                    <strong>{row.title}</strong>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {row.reason} ·{" "}
                    {row.visible
                      ? ready
                        ? "Assistant access"
                        : "Visible after approval"
                      : "Private"}
                    {item?.done ? " · Completed" : ""}
                    {item?.archived ? " · Archived" : ""}
                    {row.reviewed
                      ? " · " +
                        (row.decision === "unrelated"
                          ? "Marked unrelated"
                          : row.decision === "private"
                            ? "Kept private"
                            : row.decision === "inherit"
                              ? "Default selected"
                              : "Reviewed")
                      : ""}
                  </span>
                  {ready && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!item || busy}
                        onClick={() => item && openDraft(item)}
                      >
                        Edit task
                      </Button>
                      {!row.reviewed && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => protect([row])}
                          >
                            Keep private
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void decide(row, "inherit")}
                          >
                            {item?.project
                              ? "Use project setting"
                              : "Use default access"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void decide(row, "unrelated")}
                          >
                            Mark unrelated
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!(ready ? rows : entries).length && <span>No matching tasks.</span>}
          {!ready && revision && (
            <>
              <Label className="flex items-start gap-2">
                <Checkbox
                  checked={backup === revision}
                  onCheckedChange={(checked) =>
                    setBackup(checked === true ? revision : "")
                  }
                />
                I verified a backup and checked for newer privacy restrictions.
              </Label>
              <Button
                disabled={busy || backup !== revision}
                onClick={() =>
                  setConfirm({
                    path: "apply",
                    body: { revision, backupVerified: true },
                    title: "Apply protections and resume?",
                    details: `Strong matches (${strong}) stay private until reviewed. Other eligible work becomes available to connected assistants. Task contents and dates stay unchanged.`,
                    label: "Apply and resume",
                  })
                }
              >
                Apply protections
              </Button>
            </>
          )}
        </>
      )}
      {confirm && (
        <ReviewConfirmation
          confirm={confirm}
          close={() => setConfirm(null)}
          submit={() => void request(confirm.path, confirm.body)}
        />
      )}
    </section>
  );
}
