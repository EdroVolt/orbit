import { z } from "zod";
import { day, instant, localTime } from "./schedule-time.ts";

const anchor = z
  .union([z.strictObject({ day }), z.strictObject({ at: instant })])
  .nullable();
const key = z.string().min(1);
const revision = z.int().nonnegative();
const revisions = { taskRevision: revision, scheduleRevision: revision };
const rule = z.strictObject({
  id: key,
  timing: z.union([
    z.strictObject({ fixed: instant }),
    z.strictObject({ from: z.enum(["plan", "deadline"]), minutes: z.int() }),
  ]),
  snoozedUntil: instant.optional(),
});
export const schedule = z
  .strictObject({
    version: z.literal(1),
    plan: anchor.default(null),
    deadline: anchor.default(null),
    optedOut: z.boolean().default(false),
    reminders: z.array(rule).default([]),
  })
  .refine((s) => {
    const ids = new Set<string>(),
      times = new Set<number>();
    return s.reminders.every(({ id, timing, snoozedUntil }) => {
      if (ids.has(id)) return false;
      ids.add(id);
      let ms: number;
      if ("fixed" in timing) ms = Date.parse(timing.fixed);
      else {
        const base = s[timing.from];
        if (!base || !("at" in base)) return false;
        ms = Date.parse(base.at) + timing.minutes * 60000;
        if (!Number.isFinite(new Date(ms).getTime())) return false;
      }
      if (snoozedUntil) ms = Date.parse(snoozedUntil);
      if (times.has(ms)) return false;
      times.add(ms);
      return true;
    });
  });
const title = z.string().trim().min(1).max(500);
export const capture = z.strictObject({
  title,
  schedule: schedule.prefault({ version: 1 }),
});
type Schedule = z.output<typeof schedule>;
export function overdue(
  s: Schedule,
  now: number,
  workspace: string,
  done = false,
  archived = false,
) {
  const today = localTime(now, workspace).slice(0, 10);
  const d = s.deadline;
  return (
    !done &&
    !archived &&
    d !== null &&
    ("day" in d ? today > d.day : now > Date.parse(d.at))
  );
}

export function legacyDue(s: Schedule) {
  return s.deadline && "at" in s.deadline ? s.deadline.at : "";
}

// Trusted server context only. Never derive permissions or task metadata from a patch.
type Actor =
  | { kind: "owner" }
  | { kind: "assistant"; project: string; edit: boolean }
  | { kind: "denied" };
type Task = z.output<typeof capture> & {
  taskRevision: number;
  scheduleRevision: number;
} & {
  id: string;
  project: string;
  restricted: boolean;
  archived: boolean;
  done: boolean;
};
function visible(actor: Actor, t: Task) {
  return (
    actor.kind === "owner" ||
    (actor.kind === "assistant" &&
      typeof actor.project === "string" &&
      !!actor.project.trim() &&
      actor.project === t.project &&
      t.restricted === false)
  );
}
export function read(actor: Actor, t: Task) {
  if (!visible(actor, t)) return null;
  const { id, title, done, archived } = t;
  const s = schedule.parse(t.schedule);
  const summary = {
    id,
    title,
    done,
    archived,
    plan: s.plan,
    deadline: s.deadline,
  };
  return structuredClone(
    actor.kind === "owner"
      ? {
          ...summary,
          schedule: s,
          taskRevision: t.taskRevision,
          scheduleRevision: t.scheduleRevision,
        }
      : summary,
  );
}
export function activeTasks(actor: Actor, tasks: Task[], search = "") {
  const rows = tasks
    .map((t) => read(actor, t))
    .filter((t) => t !== null)
    .filter((t) => !t.archived && !t.done && t.title.includes(search));
  return { rows, count: rows.length };
}

const bad = { status: 400 } as const;
const denied = { status: 404 } as const;
const conflict = {
  status: 409,
  reason: "Refresh or upgrade before editing",
} as const;
export function legacyEdit(actor: Actor, t: Task, input: unknown) {
  if (actor.kind !== "owner") return denied;
  const legacyInstant = z
    .string()
    .transform((s) => s.replace(/(\.\d{3})0+(?=Z|[+-])/, "$1"))
    .pipe(instant);
  const p = z
    .strictObject({
      title: title.optional(),
      due: z.union([legacyInstant, z.literal("")]).optional(),
    })
    .safeParse(input);
  if (!p.success) return bad;
  const { due, title: name } = p.data;
  if (
    due !== undefined &&
    (due !== legacyDue(t.schedule) || (!due && t.schedule.deadline))
  )
    return conflict;
  return { status: 200, title: name ?? t.title };
}

const edit = z.strictObject({
  ...revisions,
  version: z.literal(1),
  field: z.enum(["plan", "deadline"]),
  value: anchor,
  dependent: z.enum(["remove", "fixed"]).optional(),
});
// Returns a validated command only. The later transaction must recheck and apply it.
export function validateEdit(actor: Actor, t: Task, input: unknown) {
  if (
    !visible(actor, t) ||
    actor.kind === "denied" ||
    (actor.kind === "assistant" && actor.edit !== true)
  )
    return denied;
  const p = edit.safeParse(input);
  if (!p.success)
    return actor.kind === "assistant"
      ? { status: 400, reason: "Clarify the target and change" }
      : bad;
  const { taskRevision, scheduleRevision, field, value, dependent } = p.data;
  if (
    t.taskRevision !== taskRevision ||
    t.scheduleRevision !== scheduleRevision
  )
    return conflict;
  const losesTime = !value || "day" in value;
  const affected = t.schedule.reminders.some(
    (r) => "from" in r.timing && r.timing.from === field,
  );
  if (losesTime && (affected || actor.kind === "assistant") && !dependent)
    return { status: 409, reason: "Specify how to handle dependent reminders" };
  if (dependent && !losesTime) return bad;
  return { status: 200, command: p.data };
}

type Receipt = "pending" | "reserved" | "submitted" | "retryable" | "unknown";
export function classify(
  t: Pick<Task, "archived" | "done">,
  receipt: Receipt,
  fire: number,
  now: number,
  quiet: boolean,
) {
  if (!Number.isSafeInteger(fire) || !Number.isSafeInteger(now))
    throw new RangeError("Invalid clock");
  const elapsed = now - fire;
  const state =
    receipt === "submitted" || receipt === "unknown" || receipt === "reserved"
      ? receipt
      : t.done
        ? "cancelled"
        : t.archived
          ? "paused"
          : elapsed >= 3600000
            ? "missed"
            : receipt;
  const eligible =
    !t.archived && !t.done && !quiet && elapsed >= 0 && elapsed < 3600000;
  const send = eligible && (state === "pending" || state === "retryable");
  return {
    state,
    send,
    ttlSeconds: send
      ? Math.min(900, Math.floor((3600000 - elapsed) / 1000))
      : 0,
  };
}
export function recovery(
  actor: Actor,
  t: Task,
  input: unknown,
  attempt: {
    receipt: Receipt;
    fire: number;
    now: number;
    held: boolean;
    quiet: boolean;
  },
) {
  if (actor.kind !== "owner") return denied;
  const p = z
    .strictObject({
      ...revisions,
      action: z.enum(["retry", "dismiss"]),
      acknowledgeDuplicate: z.boolean().optional(),
    })
    .safeParse(input);
  if (!p.success) return bad;
  const { taskRevision, scheduleRevision, action, acknowledgeDuplicate } =
    p.data;
  if (
    t.taskRevision !== taskRevision ||
    t.scheduleRevision !== scheduleRevision ||
    attempt.receipt !== "unknown"
  )
    return conflict;
  if (
    action === "retry" &&
    (!acknowledgeDuplicate ||
      attempt.held ||
      !classify(t, "pending", attempt.fire, attempt.now, attempt.quiet).send)
  )
    return conflict;
  return { status: 200, action };
}
