# Phase 2C-B.1 through B.3 · Scheduling storage rehearsal

Run `node --test synthetic/phase2c/*.test.mjs` with Node 24. The [harness](storage.mjs) accepts only connections it created. Restart and recovery tests use private disposable SQLite directories. All other fixtures use memory. No workspace path, provider or application startup is involved. Scanner tests enable mock reservations only.

## Scope and evidence

The [plan](https://github.com/EdroVolt/orbit/blob/fda7a4bf755b2e5a3148e1c4f7ec3af424b3e8de/docs/PHASE-2C-PLAN.md) defines the criteria. [Fixture SQL](fixture.sql) and [scheduling SQL](storage.sql) adapt the [earlier synthetic design](https://github.com/EdroVolt/orbit/tree/75a8dea8cf44b752860cf7cac4b48782f70b1826/docs/phase-2c). Never apply these files to an existing workspace.

| Check | Synthetic assertion |
| --- | --- |
| B01 | Exercise fresh through v6 fixtures in order, plus a database created by main’s v3 initializer. Compare the schema with the expected version and installed optional services. Refuse unexpected objects, versions, incompatible targets and missing privacy state. |
| B02 | Compare every row of 13 populated source tables before and after upgrade and rerun. Seven tasks yield seven schedules and five rules. The message stays separate. |
| B03 | Preserve the original due text in items and exact UTC milliseconds in scheduling storage. Create one zero-offset rule per timed task. Cancel completed work, hold archived work, expire historical work at one hour and leave undated tasks without alerts. |
| B06 | Require foreign keys on every write. Preserve row identity and children on title UPSERT. Abort on invalid relations. Delete linked rows atomically and reserve the deleted ID in a separate minimal tombstone table. Preserve the source message and legacy submission evidence. |

## Delivery reconciliation

| Check | Synthetic assertion |
| --- | --- |
| B04 | Compute the old tag from the exact ID and original due string before parsing the timestamp. Match per endpoint. Preserve positive receipts, including retired endpoints. An unmatched tag on a device makes its other unproven overlapping reminders uncertain. |
| B05 | Reject an invalid due and inject exceptions during rule insertion and receipt import. Compare schema, version and every source row after rollback. Correct and retry against a clean run, then repeat without changing IDs or counts. |
| B10 | Compare a quiet cutover with an in-flight attempt and a missing ledger. Close and reopen the temporary database. Verify the hold, task and rule totals, archived configuration, receipts and uncertainty survive. |

Run `node --test synthetic/phase2c/reconcile.test.mjs` for B.2 alone. The [reconciler](reconcile.mjs) consumes synthetic evidence at initial upgrade. Changed keys, restored endpoints, incomplete history and in-flight requests must be supplied by the fixture. A missing ledger creates a workspace hold. The new tables use opaque subscription identifiers. The old ledger stays intact. Delivery updated_ms records import time only. Unknown outcomes remain separate from submitted receipts. No path here clears dispatch or calls a provider.

A rerun reads the recorded result. It does not reclassify evidence against a later clock. New evidence discovered after import requires a separate review before any release. The restart test exercises a committed database. The injected interruptions are exceptions inside the transaction, not process kills or power failures.

## B.3 backup and recovery

Run `node --test synthetic/phase2c/recovery.test.mjs` for the [rehearsal](recovery.test.mjs) alone. It uses only generated records and a fixed time.

| Check | Evidence |
| --- | --- |
| B07 | Leave WAL frames uncheckpointed, use SQLite online backup, compare every table and restore independently at v6 and v7. Verify version, integrity, foreign keys, 3,007 tasks and one message. Compare the full restored contents accounting for explicit recovery holds. |
| B08 | Set privacy readiness off and v7 dispatch held on the private copy before invoking the [actual CLI](../../src/cli/restore.mjs) in a separate process. Run verification and restore, including a device reset. Merge a later submission, convert a reservation to unknown, and block elapsed work for replacement subscriptions. Confirm a future reminder remains eligible after simulated review. Reject inconsistent evidence or missing controls before publication. |
| B09 | Perform a read-only version check before admitting writers. Exercise all eight maintenance, privacy and dispatch combinations. Synchronize two [scanner workers](scanner-worker.mjs) on the same synthetic database. One holds a separate SQLite lock for its lifetime. Durable per-device reservations prevent replay after ownership ends. |

The [recovery policy](recovery.mjs) assumes a known synthetic snapshot and a matching set of later receipts. It holds past and uncertain occurrences for review. It cannot reconstruct missing post-backup edits or prove a provider displayed anything. Keep the original snapshot and later records separate. If verification fails, discard the private staging copy, correct the input and repeat. Never resume a restored old scanner.

These checks exercise a proposed preflight and staging wrapper. The existing CLI alone does not apply these controls. The v6 restore is for comparison only. A future rollout must enforce the wrapper for every writer and prevent older processes from bypassing it. The lock coordinates cooperating workers on the same local path. No production CLI, launcher, worker or migration has been changed.

## Recovery and limits

The fixture chain, backfill and checks run in a single transaction. Failure rolls back the attempted operation. Verify the original version and contents, correct the synthetic input and retry or recreate the fixture. Deletion tests inject a final-step failure and compare the entire pre-delete snapshot.

The v4–v6 chain is modeled from pinned SQL. Version 7 is provisional. The strict schema comparison is specific to these fixtures. Reconfirm supported historical shapes, actual privacy cleanup, inbox request retention and the next free version on integrated main before registration. No production migration is registered. A pending row here never authorizes a send.
