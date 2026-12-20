import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Card } from "../../components/ui/card.tsx";
import { useState } from "react";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import { author, historyResults } from "./history.ts";

export function HistoryList({ kind }: { kind: "decision" | "update" }) {
  const { ofKind, projects, card } = useWorkspace();
  const records = ofKind(kind);
  const [query, setQuery] = useState("");
  const [project, setProject] = useState<string | null>(null);
  const [source, setSource] = useState("");
  const heading = kind === "decision" ? "Decisions" : "Updates";
  const sources = new Set(records.map(author));
  if (source) sources.add(source);
  const matches = historyResults(records, query, project, source);
  const active = !!query.trim() || project !== null || !!source;
  const control = "min-w-0 w-full rounded-xl border p-3 bg-transparent";
  return (
    <>
      <h1>{heading}</h1>
      <Card aria-label={"Filter " + heading.toLowerCase()}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            type="search"
            className={control + " sm:col-span-2"}
            aria-label="Search titles and notes"
            placeholder="Search titles and notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <NativeSelect
            className={control}
            aria-label="Filter by project"
            value={project === null ? "" : "p" + project}
            onChange={(e) =>
              setProject(e.target.value ? e.target.value.slice(1) : null)
            }
          >
            <NativeSelectOption value="">All projects</NativeSelectOption>
            <NativeSelectOption value="p">No project</NativeSelectOption>
            {project && !projects.some((p) => p.id === project) && (
              <NativeSelectOption value={"p" + project}>
                Unavailable project
              </NativeSelectOption>
            )}
            {projects.map((p) => (
              <NativeSelectOption key={p.id} value={"p" + p.id}>
                {p.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            className={control}
            aria-label="Filter by source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <NativeSelectOption value="">All sources</NativeSelectOption>
            {[...sources].sort().map((s) => (
              <NativeSelectOption key={s} value={s}>
                {s}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span role="status">
            {matches.length} of {records.length} {heading.toLowerCase()}
          </span>
          <Button
            variant="plain"
            type="button"
            className="p-2 font-semibold disabled:opacity-50"
            disabled={!active}
            onClick={() => {
              setQuery("");
              setSource("");
              setProject(null);
            }}
          >
            Clear filters
          </Button>
        </div>
      </Card>
      {card(
        heading,
        matches,
        active ? "No matches. Try clearing the filters." : "Nothing here yet.",
        kind,
      )}
    </>
  );
}
