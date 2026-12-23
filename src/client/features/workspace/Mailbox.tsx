import { Button } from "../../components/ui/button.tsx";
import { Input } from "../../components/ui/input.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "../../components/ui/native-select.tsx";
import { Card } from "../../components/ui/card.tsx";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "../../components/ui/toggle-group.tsx";
import { INBOX_LANES } from "../../../shared/constants.ts";
import { useState } from "react";
import { Archive, Inbox, Undo2 } from "lucide-react";
import { category, lane, categories } from "../../../shared/brief.ts";
import { mailboxRows, type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
import { formatDate } from "../../api/client.ts";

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
  const [selected, setSource] = useState("");
  const [term, setTerm] = useState("");
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [purging, setPurging] = useState(false);
  const filter = onFilter ? controlled || "Inbox" : localFilter;
  const setFilter = onFilter ?? setLocalFilter;
  const { rows, sources, source } = mailboxRows(items, selected, term);
  if (source !== selected) setSource(source);
  const matches = (x: OrbitRecord, k: string) =>
    k === "Inbox" ? !x.archived : lane(x) === k;
  const visible = rows
    .filter((x) => matches(x, filter))
    .sort((a, b) => Date.parse(b.created || "") - Date.parse(a.created || ""));

  return (
    <Card className="mail">
      <div className="filters">
        <Input
          type="search"
          value={term}
          aria-label="Search inbox"
          placeholder="Search subject or sender"
          onChange={(e) => setTerm(e.target.value)}
        />
        <NativeSelect
          aria-label="Filter by source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <NativeSelectOption value="">All sources</NativeSelectOption>
          {sources.map((k) => (
            <NativeSelectOption key={k} value={k}>
              {k}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <ToggleGroup type="single" value={filter} aria-label="Inbox category">
        {["Inbox", ...INBOX_LANES].map((k) => (
          <ToggleGroupItem
            value={k}
            type="button"
            key={k}
            onClick={() => {
              setConfirmPurge(false);
              setFilter(k);
            }}
          >
            {k} <b>{rows.filter((x) => matches(x, k)).length}</b>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {onPurge && (
        <div className="mail-bulk">
          <Button
            variant="plain"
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
          </Button>
          {confirmPurge ? (
            <>
              <span>
                Deleting archived messages removes their private links. Tasks
                are kept.
              </span>
              <Button
                variant="plain"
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
              </Button>
              <Button
                variant="plain"
                type="button"
                disabled={purging}
                onClick={() => setConfirmPurge(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              variant="plain"
              type="button"
              disabled={purging}
              onClick={() => setConfirmPurge(true)}
            >
              Purge archived (&gt;30d)
            </Button>
          )}
        </div>
      )}
      {visible.map((m) => (
        <div className="row" key={m.id}>
          <Button
            variant="plain"
            type="button"
            className="label"
            onClick={() => edit(m)}
          >
            <small>
              {m.source} · {formatDate(m.created)} · imported
            </small>
            <strong>{m.title}</strong>
            <small>{m.notes}</small>
          </Button>
          <NativeSelect
            aria-label={"Category for " + m.title}
            value={m.triage || "Automatic"}
            onChange={(e) =>
              save({
                ...m,
                triage: e.target.value as OrbitRecord["triage"],
              })
            }
          >
            <NativeSelectOption value="Automatic">
              {category({ ...m, triage: "Automatic" })} · auto
            </NativeSelectOption>
            {categories.map((c) => (
              <NativeSelectOption key={c}>{c}</NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            variant="plain"
            type="button"
            title={m.archived ? "Restore" : "Archive"}
            aria-label={m.archived ? "Restore" : "Archive"}
            onClick={() => save({ ...m, archived: !m.archived })}
          >
            {m.archived ? <Undo2 /> : <Archive />}
          </Button>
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
    </Card>
  );
}
