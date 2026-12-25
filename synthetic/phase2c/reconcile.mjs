import { createHash } from "node:crypto";
import { z } from "zod";

const digest = (value) => createHash("sha256").update(value).digest("hex");
export const subscription = (endpoint) => digest("subscription:" + endpoint);
const endpoint = z.string().min(1);
const flags = z.strictObject({
  ledgerIncomplete: z.boolean().default(false),
  changedKeys: z.array(endpoint).default([]),
  restored: z.array(endpoint).default([]),
  inFlight: z
    .array(z.strictObject({ endpoint, task: z.string().min(1) }))
    .default([]),
});

// Deliberately retain the original spelling until legacy tags have been joined.
export function legacyTag(id, rawDue) {
  return digest(JSON.stringify([id, rawDue]));
}

export function reconcile({
  now,
  tags,
  options,
  ledger,
  endpoints,
  historyRows,
  rows,
}) {
  const evidence = flags.parse(options);
  const active = new Set(endpoints.map((r) => endpoint.parse(r.endpoint)));
  const receipts = new Map();
  if (ledger) {
    for (const row of historyRows) {
      const device = endpoint.parse(row.endpoint);
      if (!receipts.has(device)) receipts.set(device, new Set());
      receipts.get(device).add(z.string().min(1).parse(row.tag));
    }
  }
  const knownTags = new Set(tags.values());
  const deliveries = [],
    holds = [];
  function issue(key, reason) {
    holds.push([key, reason]);
  }
  if (!ledger || evidence.ledgerIncomplete) issue("*", "ledger");
  const changed = new Set(evidence.changedKeys),
    restored = new Set(evidence.restored);
  const devices = new Set([
    ...active,
    ...receipts.keys(),
    ...changed,
    ...restored,
    ...evidence.inFlight.map((f) => f.endpoint),
  ]);

  for (const device of devices) {
    const key = subscription(device);
    const history = receipts.get(device) ?? new Set();
    const unmatched = [...history].some((tag) => !knownTags.has(tag));
    const flights = new Set(
      evidence.inFlight.filter((f) => f.endpoint === device).map((f) => f.task),
    );
    if (unmatched) issue(key, "unmatched");
    if (!active.has(device)) issue(key, "inactive");
    if (changed.has(device)) issue(key, "changed");
    if (restored.has(device)) issue(key, "restored");
    if (flights.size) issue(key, "inflight");
    for (const row of rows) {
      const exact = history.has(tags.get(row.task_id));
      const overlap =
        row.fire_ms <= now &&
        now < row.expires_ms &&
        ["pending", "held"].includes(row.status);
      const uncertain =
        flights.has(row.task_id) ||
        (active.has(device) &&
          overlap &&
          (!ledger ||
            evidence.ledgerIncomplete ||
            changed.has(device) ||
            restored.has(device) ||
            unmatched));
      // A positive receipt survives a hold. Imported timestamps never claim actual delivery time.
      if (exact || uncertain)
        deliveries.push([
          row.occurrence_id,
          key,
          exact ? "submitted" : "unknown",
          now,
        ]);
    }
  }
  return { deliveries, holds };
}

export function report(db) {
  const totals = db
    .prepare(
      `SELECT
 (SELECT count(*) FROM task_time) tasks,
 (SELECT count(*) FROM task_alert) rules,
 (SELECT count(*) FROM alert_occurrence) occurrences,
 (SELECT count(*) FROM alert_occurrence WHERE status='held') archived,
 (SELECT count(*) FROM alert_occurrence WHERE status='pending' AND fire_ms<=migrated_ms AND migrated_ms<expires_ms) overlap,
 dispatch_held held FROM scheduling_gate WHERE singleton=1`,
    )
    .get();
  const holds = db
    .prepare("SELECT * FROM migration_hold ORDER BY subscription_key,reason")
    .all();
  const devices = new Map();
  function add(key) {
    if (!devices.has(key)) devices.set(key, { key, submitted: 0, unknown: 0 });
    return devices.get(key);
  }
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='devices'").get()) {
    for (const { endpoint } of db
      .prepare("SELECT endpoint FROM devices ORDER BY endpoint")
      .iterate())
      add(subscription(endpoint));
  }
  for (const row of db
    .prepare(
      "SELECT subscription_key,status FROM alert_delivery ORDER BY subscription_key",
    )
    .iterate()) {
    const counts = add(row.subscription_key);
    if (row.status === "submitted") counts.submitted++;
    if (row.status === "unknown") counts.unknown++;
  }
  for (const h of holds)
    if (h.subscription_key !== "*") add(h.subscription_key);
  return { ...totals, holds, devices: [...devices.values()] };
}
