# Phase 2C-A–B acceptance and release safety review

**O-63 · Release decision: HOLD.** The 21 [planned criteria](https://github.com/EdroVolt/orbit/blob/fda7a4bf755b2e5a3148e1c4f7ec3af424b3e8de/docs/PHASE-2C-PLAN.md) passed within their isolated contract and rehearsal scope. The additional checks below found two ways around the proposed production safeguards, one incompatible data representation and one missing consistency check. Resolve the representation and consistency gaps before enabling durable scheduling writes. Keep migration registration, dispatch and deployment deferred.

## What was tested

Node 24.14.1 on Windows. A detached worktree combined [main fcbd0e7](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/package.json), [Phase A c490881](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/docs/PHASE-2C-A.md) and [Phase B 70b763e](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/README.md), including B.1 and B.2. Combined Git tree **3ed032c2f3860ec411d152fe67080b107023ae2d**. The drafts share a checkout for this test. No adapter connects their models yet. Only synthetic inputs, local mock reservations, in-memory databases and disposable SQLite copies were used.

- Full combined check passed 166 tests, 93 TypeScript roots and an in-memory client build. This includes the 29 focused tests.
- The 29 focused tests also passed in each of UTC, America/Los_Angeles and Asia/Tokyo. Repetitions do not increase the criterion count.
- Each row links to the first relevant test. A pass covers the stated simulation. B08 and B09 require the wrapper or guard. Neither production path can be signed off yet.

## Findings and required retests

### 1. Direct restore can publish with both controls open — release blocker

On a disposable v7 snapshot with privacy ready and dispatch enabled, invoked the [standalone CLI](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/cli/restore.mjs#L54-L75) with `--clear-reminders` directly into a new private directory. The restored database still allowed assistant access and scanner startup under the B controls. Device reset alone did not establish the holds. The [B08 wrapper](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/recovery.mjs#L25-L72) correctly sets them on the private staging copy.

Make staging checks unavoidable for every supported restore path. Reject publication on missing gates or inconsistent later evidence. Repeat direct and wrapped restores with and without device reset. Verify privacy off and dispatch held before publication, then reconcile later writes and subscriptions before separate owner review. No real data exposure or send was tested.

### 2. Older startup accepts v7 — release blocker

Called [main’s v3 initializer](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/server/db/migrations.mjs#L2-L10) directly on the synthetic v7 database. It returned 7 without refusing startup. [B09](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/recovery.mjs#L74-L99) blocks this through a separate version check. The worker race only covers processes sharing the same lock.

Enforce read-only preflight before any writer starts, including CLI and background jobs. Stop incompatible processes and prove exclusion across old and new launch paths. Reject both an older binary and a future schema without modifying the database. Hold if any writer can bypass the check.

### 3. Reminder offset direction differs between A and B — resolve before Phase C writes

[A accepts signed minutes](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/src/shared/scheduling.ts#L10-L39) added to the anchor. [B stores nonnegative minutes before](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.sql#L19-L28). The contract accepted +15 after a deadline. The equivalent −15 in minutes_before failed the SQLite constraint. Copying +15 unchanged would fire 30 minutes earlier than intended.

Recommend a single signed offset in minutes from the anchor. Alternatively restrict the contract to before/at rules and explicitly translate the sign. Decide before persistence. Round-trip −15, zero and +15 across both anchors and compare actual UTC firing instants, including collision and snooze handling.

### 4. A valid schema can conceal missing reminders — reconciliation gap

Removed the sole legacy occurrence and rule from a freshly migrated one-task fixture, leaving its task and schedule intact. [Rerunning the upgrade](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.mjs#L227-L240) reported one task, zero rules and dispatch held. [Inventory validation](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.mjs#L118-L126) caught missing schedules in the existing tests but did not flag this loss. The hold prevented sending. A schema check alone cannot distinguish silent loss from intentional removal.

Compare expected and observed task, rule, occurrence and per-device identities against an independent preflight inventory. Account for deliberate opt-outs and later edits. Require an explicit discrepancy report before release of holds. Do not recreate missing alerts blindly.

## Acceptance ledger

| ID and evidence | Isolated result | Observation |
| --- | --- | --- |
| [A01](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L56) | Pass | Title-only, plan-only, reminder-only and deadline-only inputs are independent. Only the deadline can expire. |
| [A02](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L72) | Pass | Rejected invalid shapes, dates, excess precision and unknown zones. Independently round-tripped all nine pairs of absent, day and instant anchors. |
| [A03](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L94) | Pass | New York spring gap rejected. Fall overlap required an explicit offset and yielded two distinct instants. |
| [A04](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L103) | Pass | Cairo 23- and 25-hour days rolled at the next local date. Equality stayed on time and one millisecond later was overdue. |
| [A05](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L119) | Pass | Travel changed previews and quiet hours. Original dates and UTC instants survived all three host-zone runs. |
| [A06](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L136) | Pass | Only timed deadlines projected to legacy due. Omission and equivalent offsets preserved state. Invalid values gave 400 and ambiguous clears gave 409 with guidance. |
| [A07](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L171) | Pass | Restricted and out-of-project records were hidden from ID lookup, active lists, search and counts. The briefing projection excluded private fields. Real MCP integration remains untested. |
| [A08](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L218) | Pass | Ambiguous assistant requests required clarification. Explicit edits checked permissions, revisions and dependency choices. No writes. |
| [A09](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L248) | Pass | All eight states covered. Forged outcomes rejected. Eligibility ended at exactly one hour. Unknown stayed distinct. |
| [A10](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L284) | Pass | A 10:12 action gave 10:27 and 11:12. Thursday resolved to Friday or Sunday, Monday with closure. Travel preview and past rejection passed. |
| [A11](https://github.com/EdroVolt/orbit/blob/c490881f4a07612e6a9974771a1d11a2825a0d98/scheduling.test.mjs#L310) | Pass | Phone submitted and desktop unknown stayed independent. Paused, stale, unauthorized and unconfirmed retry requests were blocked. |
| [B01](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.test.mjs#L67) | Pass | Fresh, empty, older and partial fixtures upgraded. Wrong versions, missing objects and malformed targets stopped. Real v3 initializer plus modeled v4–v6. See finding 4. |
| [B02](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.test.mjs#L123) | Pass | All 13 source tables compared equal on migration and rerun. Seven tasks, seven schedules, five timed rules and no message schedule. |
| [B03](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.test.mjs#L143) | Pass | Exact offset milliseconds preserved. Blank, completed, archived and expired states remained distinct. Invalid legacy dates rolled back. |
| [B04](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/reconcile.test.mjs#L60) | Pass | Original due spelling matched by device. Unmatched overlap stayed unknown. Missing history, key changes, restored subscriptions and in-flight evidence kept holds. |
| [B05](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/reconcile.test.mjs#L108) | Pass | Invalid due and exceptions during rule and device receipt insertion rolled back data, DDL and version. Corrected retries matched a clean run including IDs. |
| [B06](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/storage.test.mjs#L193) | Pass | Title UPSERT preserved children and row identity. Foreign-key and orphan checks passed. Failed deletion rolled back. Successful deletion preserved the message and retired the task ID. |
| [B07](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/recovery.test.mjs#L107) | Pass | Compared full WAL snapshots and independent restores at v6 and v7 with 3,007 tasks and one message. Integrity, foreign keys, versions and expected hold changes checked. |
| [B08](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/recovery.test.mjs#L162) | Pass | Held staging plus real CLI reset preserved later submission evidence and blocked old work for a replacement device. One future control fired as a mock reservation. Missing gate or inconsistent receipt prevented publication. See finding 1. |
| [B09](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/recovery.test.mjs#L244) | Pass | Guarded downgrade stopped before writes. Eight control combinations passed. Two cooperating workers elected one owner and recorded two distinct reservations. Restart added zero. See finding 2. |
| [B10](https://github.com/EdroVolt/orbit/blob/70b763ea3d8ef377feae8a0348cc66f5b2c219dd/synthetic/phase2c/reconcile.test.mjs#L156) | Pass | Quiet cutover had zero overlap. In-flight and missing-ledger drills retained archived configuration, receipt totals and holds on reopen. Import timestamps were distinct in meaning from send times. |

## Reproduction and release boundaries

In a fresh disposable checkout at fcbd0e7 with Node 24, install locked dependencies and stage only the pinned draft files. The staging step ensures the repository type checker sees the added sources.

```powershell
npm.cmd ci --no-fund --no-audit
git restore --source=c490881 --staged --worktree -- docs/PHASE-2C-A.md scheduling.test.mjs src/shared/schedule-time.ts src/shared/scheduling.ts
git restore --source=70b763e --staged --worktree -- synthetic/phase2c
git write-tree
npm.cmd run check
node --test scheduling.test.mjs synthetic/phase2c/*.test.mjs
```

Repeat the focused command with each process TZ listed above. Run the four additional checks only on disposable fixtures. No production backups, physical notifications, hard power-loss tests, live privacy review, release candidate checks or automation changes were part of this review.

Before integration, recheck the merged calendar, privacy, client payloads, schema version and migration chain. Design durable task revisions, request receipts, safe Undo and missed-alert dismissal before enabling writes. Require synthetic end-to-end evidence for real route permissions and stale clients. Keep the existing scanner disabled during a future authorized cutover. Require independent review of the exact integration revision and a fresh verified backup before rollout.

On a rehearsal discrepancy, stop writers and sending. Before new writes, verify an independent pre-upgrade restore with matching binaries. After new writes, preserve both states and reconcile changes, reservations and later receipts on a copy. Resume only after lossless recovery, a single verified scanner and separate privacy and dispatch reviews.
