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
import { useQuery } from "@tanstack/react-query";
import { orbitKeys } from "../../api/queries.ts";
import { useEffect, useState, useRef } from "react";
import { Archive, Inbox, Undo2 } from "lucide-react";
import { category, categories } from "../../../shared/brief.ts";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";
import { apiFetch, formatDate } from "../../api/client.ts";

export function Mailbox({
  edit,
  save,
  filter: controlled,
  onFilter,
  onPurge,
}: {
  edit: (item: DraftRecord) => void;
  save: (next: OrbitRecord, previous: OrbitRecord) => void;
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
  const validFilters: readonly string[] = ["Inbox", ...INBOX_LANES];
  const rawFilter = onFilter ? controlled || "Inbox" : localFilter;
  const filter = validFilters.includes(rawFilter) ? rawFilter : "Inbox";
  const setFilter = onFilter ?? setLocalFilter;
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const previousFilter = useRef(filter);
  useEffect(() => {
    if (previousFilter.current !== filter) {
      previousFilter.current = filter;
      setPage(1);
    }
  }, [filter]);
  useEffect(() => {
    if (search === term) return;
    const timer = setTimeout(() => {
      setSearch(term);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [term, search]);
  const input = { filter, term: search, source: selected, page };
  const result = useQuery({
    queryKey: [...orbitKeys.items, "mail", input],
    queryFn: ({ signal }) =>
      apiFetch<{
        rows: OrbitRecord[];
        sources: string[];
        counts: Record<string, number>;
        page: number;
        pages: number;
        total: number;
      }>("inbox/page", "POST", input, signal),
    gcTime: 60000,
  });
  const data = result.data;
  const sources = data?.sources ?? (selected ? [selected] : []);
  const visible = term === search ? (data?.rows ?? []) : [];
  useEffect(() => {
    if (!data) return;
    if (selected && !data.sources.includes(selected)) {
      setSource("");
      setPage(1);
    } else if (page !== data.page) setPage(data.page);
  }, [data, page, selected]);
  function move(next: number) {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
    top.current?.focus({ preventScroll: true });
  }
  const pager =
    data && data.pages > 1 ? (
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <Button
          type="button"
          variant="plain"
          disabled={data.page === 1}
          onClick={() => move(data.page - 1)}
        >
          Previous
        </Button>
        <span role="status">
          {(data.page - 1) * 50 + 1}–{Math.min(data.page * 50, data.total)} of{" "}
          {data.total}
        </span>
        <Button
          type="button"
          variant="plain"
          disabled={data.page === data.pages}
          onClick={() => move(data.page + 1)}
        >
          Next
        </Button>
      </div>
    ) : null;
  return (
    <Card className="mail">
      <div ref={top} tabIndex={-1} className="filters scroll-mt-24">
        <Input
          type="search"
          maxLength={500}
          value={term}
          aria-label="Search inbox"
          placeholder="Search subject or sender"
          onChange={(e) => setTerm(e.target.value)}
        />
        <NativeSelect
          aria-label="Filter by source"
          value={selected}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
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
              setPage(1);
              setFilter(k);
            }}
          >
            {k} <b>{data?.counts[k] ?? "…"}</b>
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
      {result.isError ? (
        <p role="alert">
          Could not load inbox.{" "}
          <Button type="button" onClick={() => void result.refetch()}>
            Retry
          </Button>
        </p>
      ) : result.isPending || term !== search ? (
        <p role="status">Loading messages…</p>
      ) : (
        pager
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
              save(
                {
                  ...m,
                  triage: e.target.value as OrbitRecord["triage"],
                },
                m,
              )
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
            onClick={() => save({ ...m, archived: !m.archived }, m)}
          >
            {m.archived ? <Undo2 /> : <Archive />}
          </Button>
        </div>
      ))}
      {visible.length > 0 && pager}
      {data && term === search && !visible.length && (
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
