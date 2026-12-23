import { PrivacyReview } from "./PrivacyReview.tsx";
import { useQueryClient } from "@tanstack/react-query";
import { orbitKeys } from "../../api/queries.ts";
import { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { apiFetch, KIND_NAMES } from "../../api/client.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Input } from "../../components/ui/input.tsx";
import { Label } from "../../components/ui/label.tsx";

function VisibilityPreview() {
  const { items, openDraft } = useWorkspace();
  const client = useQueryClient();
  const [work, setWork] = useState<OrbitRecord[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [attempt, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setWork(null);
    setError("");
    apiFetch<OrbitRecord[]>("work", "GET", undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setWork(result);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason?.status === 503
              ? "Assistant access is paused for privacy review."
              : "Could not verify access. Please try again.",
          );
      });
    return () => controller.abort();
  }, [items, attempt]);
  const owner = new Map(items.map((item) => [item.id, item]));
  const titles = new Map(work?.map((item) => [item.id, item.title]));
  const results = work?.filter((item) =>
    [
      item.title,
      item.kind,
      item.notes,
      item.project && titles.get(item.project),
    ].some((value) =>
      value?.toLowerCase().includes(search.trim().toLowerCase()),
    ),
  );
  return (
    <div className="grid min-w-0 gap-3">
      <Label>
        Search assistant-visible work
        <Input
          type="search"
          placeholder="Title, notes or project"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-sm">
          {error ||
            (results
              ? results.length
                ? `${results.length} of ${work?.length} visible records`
                : "No visible matches."
              : "Checking access…")}
        </span>
        <Button
          variant="outline"
          type="button"
          size="sm"
          onClick={() => {
            void client.invalidateQueries({ queryKey: orbitKeys.items });
            refresh((n) => n + 1);
          }}
        >
          Refresh
        </Button>
      </div>
      {!!results?.length && (
        <ul className="max-h-72 overflow-auto">
          {results.map((item) => {
            const original = owner.get(item.id);
            return (
              <li key={item.id} className="border-t border-[var(--line)] py-2">
                <Button
                  type="button"
                  variant="plain"
                  className="grid h-auto w-full justify-start gap-1 whitespace-normal text-left [overflow-wrap:anywhere]"
                  disabled={!original}
                  onClick={() => original && openDraft(original)}
                >
                  <span>{item.title}</span>
                  <span className="text-xs capitalize text-muted-foreground">
                    {KIND_NAMES[item.kind]}{" "}
                    {item.project &&
                      titles.has(item.project) &&
                      " · " + titles.get(item.project)}
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AssistantPrivacy() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="planner">
      <CardTitle className="flex items-center gap-2">
        <ShieldCheck size={18} aria-hidden />
        Privacy &amp; assistants
      </CardTitle>
      <p>
        New projects and standalone work allow assistant access by default.
        Linked work follows its project unless you make it private. Inbox
        messages stay private.
      </p>
      <PrivacyReview />
      <p>
        Preview what Orbit’s assistant tools can read and edit. This check runs
        locally and sends nothing to assistants.
      </p>
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Close access preview" : "Preview assistant access"}
      </Button>
      {open && <VisibilityPreview />}
    </Card>
  );
}
