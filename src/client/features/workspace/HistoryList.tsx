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
      <section aria-label={"Filter " + heading.toLowerCase()}>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="search"
            className={control + " sm:col-span-2"}
            aria-label="Search titles and notes"
            placeholder="Search titles and notes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className={control}
            aria-label="Filter by project"
            value={project === null ? "" : "p" + project}
            onChange={(e) =>
              setProject(e.target.value ? e.target.value.slice(1) : null)
            }
          >
            <option value="">All projects</option>
            <option value="p">No project</option>
            {project && !projects.some((p) => p.id === project) && (
              <option value={"p" + project}>Unavailable project</option>
            )}
            {projects.map((p) => (
              <option key={p.id} value={"p" + p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <select
            className={control}
            aria-label="Filter by source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <option value="">All sources</option>
            {[...sources].sort().map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span role="status">
            {matches.length} of {records.length} {heading.toLowerCase()}
          </span>
          <button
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
          </button>
        </div>
      </section>
      {card(
        heading,
        matches,
        active ? "No matches. Try clearing the filters." : "Nothing here yet.",
        kind,
      )}
    </>
  );
}
