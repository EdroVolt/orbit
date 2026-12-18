import { INBOX_LANES } from "../../../shared/constants.ts";
import { useState } from "react";
import { Archive, Inbox, Undo2 } from "lucide-react";
import { category, lane, categories } from "../../../shared/brief.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
import { when } from "./when.ts";

export function Mailbox({
  items,
  edit,
  save,
  filter: controlled,
  onFilter,
  onPurge,
}: {
  items: OrbitRecord[];
  edit: (item: DraftRecord) => void;
  save: (next: OrbitRecord) => void;
  filter?: string;
  onFilter?: (next: string) => void;
  onPurge?: (
    mode: "archive-fyi" | "purge-archived",
    olderThanDays?: number,
  ) => Promise<boolean | void> | void;
}) {
  const [localFilter, setLocalFilter] = useState(controlled || "Inbox");
  const [source, setSource] = useState("All sources");
  const [term, setTerm] = useState("");
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);
  const filter = onFilter ? controlled || "Inbox" : localFilter;
  const setFilter = onFilter ?? setLocalFilter;
  const all = items.filter((x) => x.kind === "message");
  const rows = all.filter(
    (x) =>
      (source === "All sources" || x.source === source) &&
      (x.title + " " + (x.notes || ""))
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const matches = (x: OrbitRecord, k: string) =>
    k === "Inbox" ? !x.archived : lane(x) === k;
  const visible = rows
    .filter((x) => matches(x, filter))
    .sort((a, b) => Date.parse(b.created || "") - Date.parse(a.created || ""));
  const sources = [
    "All sources",
    ...new Set(all.map((x) => x.source).filter((s): s is string => !!s)),
  ];
  return (
    <section className="mail">
      <div className="filters">
        <input
          type="search"
          value={term}
          aria-label="Search inbox"
          placeholder="Search subject or sender"
          onChange={(e) => setTerm(e.target.value)}
        />
        <select
          aria-label="Filter by source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          {sources.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {["Inbox", ...INBOX_LANES].map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              setConfirmPurge(false);
              setFilter(k);
            }}
          >
            {k} <b>{rows.filter((x) => matches(x, k)).length}</b>
          </button>
        ))}
      </div>
      {onPurge && (
        <div className="mail-bulk">
          <button
            type="button"
            disabled={purging}
            onClick={async () => {
              if (purging) return;
              setPurging(true);
              try {
                await onPurge("archive-fyi");
              } finally {
                setPurging(false);
              }
            }}
          >
            Archive all FYI
          </button>
          {confirmPurge ? (
            <>
              <button
                type="button"
                className="danger"
                disabled={purging}
                onClick={async () => {
                  if (purging) return;
                  setPurging(true);
                  try {
                    await onPurge("purge-archived", 30);
                  } finally {
                    setConfirmPurge(false);
                    setPurging(false);
                  }
                }}
              >
                {purging ? "Purging…" : "Confirm purge (>30d)"}
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={() => setConfirmPurge(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={purging}
              onClick={() => setConfirmPurge(true)}
            >
              Purge archived (&gt;30d)
            </button>
          )}
        </div>
      )}
      {visible.map((m) => (
        <div className="row" key={m.id}>
          <button type="button" className="label" onClick={() => edit(m)}>
            <small>
              {m.source} · {when(m.created)} · imported
            </small>
            <strong>{m.title}</strong>
            <small>{m.notes}</small>
          </button>
          <select
            aria-label={"Category for " + m.title}
            value={m.triage || "Automatic"}
            onChange={(e) =>
              save({
                ...m,
                triage: e.target.value as OrbitRecord["triage"],
              })
            }
          >
            <option value="Automatic">
              {category({ ...m, triage: "Automatic" })} · auto
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            title={m.archived ? "Restore" : "Archive"}
            aria-label={m.archived ? "Restore" : "Archive"}
            onClick={() => save({ ...m, archived: !m.archived })}
          >
            {m.archived ? <Undo2 /> : <Archive />}
          </button>
        </div>
      ))}
      {!visible.length && (
        <div className="empty">
          <Inbox />
          No messages in this view.
        </div>
      )}
      <p>
        Automatic labels use subject keywords. Archiving only changes Orbit.
      </p>
    </section>
  );
}
