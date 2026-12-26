import { z } from "zod";
import { lane } from "../shared/brief.ts";
import { INBOX_LANES } from "../shared/constants.ts";
import type { OrbitRecord } from "../shared/contracts.ts";
import type { DatabaseSync } from "node:sqlite";
import { ownerLinks } from "./inboxLinks.ts";

export const pageInput = z.strictObject({
  filter: z.enum(["Inbox", ...INBOX_LANES]),
  term: z.string().max(500),
  source: z.string().max(500),
  page: z.number().int().min(1).max(10000000),
});
type Options = z.infer<typeof pageInput>;
type Entry = { item: OrbitRecord; date: number; action: boolean };
const newest = (a: Entry, b: Entry) => b.date - a.date;
export function mailbox(db: DatabaseSync, options?: Options) {
  const sources = new Set<string>();
  const term = options?.term.trim().toLowerCase();
  const counts: Record<string, number> = {
    Inbox: 0,
    Action: 0,
    Waiting: 0,
    FYI: 0,
    Archived: 0,
  };
  const matches: Entry[] = [];

  const stmt = db.prepare(
    "SELECT data FROM items WHERE json_extract(data,'$.kind')='message' ORDER BY rowid DESC",
  );
  for (const row of stmt.iterate()) {
    const item = JSON.parse(String(row.data)) as OrbitRecord;
    if (item.source) sources.add(item.source);
    if (options?.source && item.source !== options.source) continue;
    if (
      term &&
      ![item.title, item.notes, item.source]
        .join(" ")
        .toLowerCase()
        .includes(term)
    )
      continue;
    const label = lane(item);
    counts[label]++;
    if (!item.archived) counts.Inbox++;

    if (
      (options?.filter ?? "Inbox") === "Inbox"
        ? item.archived
        : label !== options?.filter
    )
      continue;
    const entry = {
      item,
      date: Date.parse(item.created || "") || 0,
      action: label === "Action",
    };
    if (options) matches.push(entry);
    else {
      matches.push(entry);
      matches.sort(
        (a, b) => Number(b.action) - Number(a.action) || newest(a, b),
      );
      if (matches.length > 4) matches.pop();
    }
  }
  const total = counts[options?.filter ?? "Inbox"];
  const pages = Math.max(1, Math.ceil(total / 50));
  const page = Math.min(options?.page ?? 1, pages);
  if (options) matches.sort(newest);
  const decorate = ownerLinks(db);
  const selected = matches.slice((page - 1) * 50, page * 50).map((x) => x.item);
  const rows = selected.map(decorate);
  return { rows, counts, sources: [...sources], page, pages, total };
}
