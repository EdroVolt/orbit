import { z } from "zod";
import type {
  OrbitRecord,
  ParsedItemInput,
  AccessPreview,
} from "../shared/contracts.ts";
import type { ItemStore } from "./store.ts";
import { accessPolicy, revision, restrict } from "./privacy.ts";
import { WORK_KINDS } from "../shared/constants.ts";

const changeSchema = z.strictObject({
  mode: z.enum(["private", "inherit"]),
  revision: z.string().optional(),
  parent: z.string().optional(),
  confirmation: z.string().optional(),
});

type Decision =
  { error: string } | { preview: AccessPreview } | { apply: () => void };

// Run under the same transaction as the item save. A preview never writes.
export function decideAccess(
  store: ItemStore,
  policy: ReturnType<typeof accessPolicy>,
  old: OrbitRecord | null,
  next: ParsedItemInput,
  id: string,
  input: unknown,
  previewOnly: boolean,
): Decision {
  const parsed = changeSchema.safeParse(input);
  if (
    !parsed.success ||
    next.kind === "message" ||
    (old && old.kind !== next.kind)
  )
    return { error: "Invalid privacy change." };
  const change = parsed.data;
  const current = old && policy.describe(old);
  const parent = next.project ? store.get(next.project) : null;
  if (
    change.revision !== current?.revision ||
    change.parent !== (parent ? policy.describe(parent).revision : undefined)
  )
    return {
      error: "Access or content changed. Reopen this record before saving.",
    };
  const expanding =
    current &&
    change.mode === "inherit" &&
    (current.mode === "private" ||
      (!current.visible &&
        !current.pending &&
        (!parent || policy.allowedProject(parent.id))));
  if (expanding) {
    if (
      current.paused ||
      current.pending ||
      (parent && !policy.allowedProject(parent.id))
    )
      return {
        error: "Access is restricted by the project or privacy review.",
      };
    const children =
      next.kind === "project"
        ? store.db
            .prepare(
              "SELECT id,data FROM items WHERE json_extract(data,'$.project')=? ORDER BY id",
            )
            .all(id)
            .flatMap((row) => {
              const item = JSON.parse(String(row.data)) as OrbitRecord;
              return item.id === row.id &&
                item.kind !== "project" &&
                (WORK_KINDS as readonly string[]).includes(item.kind) &&
                !policy.blocked(item.id)
                ? [item]
                : [];
            })
        : [];
    const preview = {
      revision: revision([current.revision, change.parent, next, children]),
      titles: [next.title, ...children.map((child) => child.title)],
    };
    if (previewOnly) return { preview };
    if (change.confirmation !== preview.revision)
      return { error: "Review the latest assistant access before sharing." };
  } else if (previewOnly)
    return { error: "Access changed. Reopen the record to refresh." };
  return {
    apply: () => {
      if (change.mode === "private") restrict(store.db, id);
      else if (current?.mode === "private")
        store.db
          .prepare("UPDATE item_privacy SET restricted=0 WHERE id=?")
          .run(id);
    },
  };
}
