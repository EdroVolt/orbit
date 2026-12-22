# Phase 2C · Scheduling acceptance and implementation plan

**O-58 · For review only.** Orbit should let the owner plan Sunday, request a Wednesday reminder and commit to Friday without one action silently changing the others. Only deadlines can become overdue.

**Release remains on hold.** Review B.4.1 before implementation. This plan authorizes no app change, migration or rollout. Leave Checkpoint A, the release candidate, live application and database untouched.

## Approved defaults

The three scheduling defaults and four hardening decisions are approved under Option C. These rules supersede provisional defaults in earlier documents and prototype controls.

| Decision | Agreed behavior | Acceptance checks |
| --- | --- | --- |
| Smart catch-up | Attempt at the first eligible scan from the scheduled instant until strictly before 60 minutes. Respect quiet hours. Summarize confirmed misses privately in Today. Never replay a backlog or automatically repeat an uncertain submission. | A09, E01–E07, E11–E13 |
| Context-aware snooze | Allow unlimited manual snoozes with one shared pending firing per rule. Use the five choices in E08. Preview time and zone, warn about deadline and quiet-hour conflicts and preserve dependencies. | A10, C04–C08, C10–C12, D06, D11–D12, E08–E09 |
| Preserve, pause and reconcile | Preserve archived tasks and pause reminders indefinitely. Match original receipts per device. Hold uncertain deliveries for owner review. Never replay historical alerts. | A11, B01–B10, D13–D14, E06, E11, E13, F02–F04 |

Keep the grace period and preset list fixed for this phase. Custom snooze times remain available. A missed reminder changes neither task status nor deadline. Only a deliberate new occurrence gets a new window.

## Approved hardening decisions

| Finding | Approved default | Verification |
| --- | --- | --- |
| 1 · Restore safety | Every supported restore enters persistent Recovery Mode before publication. Preserve the original backup. Verify automatically and require separate owner approval for editing, assistant access, notifications and integrations. | R01–R10 |
| 2 · Downgrade protection | Mandatory read-only compatibility check, one coordinated server per workspace, multiple clients, exclusive maintenance and a managed transition from legacy processes. No destructive downgrade. | DP01–DP12 |
| 3 · Reminder timing | Use signed offset_minutes added to the planned start or deadline in elapsed minutes. Negative is before, zero is at, positive is after. Bound relative duration to 365 days either way. | O01–O12 |
| 4 · Missing reminders | Compare independent evidence record by record. Never silently recreate alerts. Require preview, trustworthy evidence and owner authorization. | I01–I14 |

**Recovery policy.** Automatically validate the database, compare evidence, identify exceptions and summarize them. Allow authenticated owner inspection and recovery tools while normal editing is paused. Verify provider settings before synchronization resumes. Preserve later edits and receipts separately. If newer evidence is incomplete, expose the recovery gap. Continuous transaction recovery and full event history remain deferred.

**Inventory policy.** Compare IDs, revisions, associations, anchor values, effective times, statuses, protected subscription identifiers, privacy restrictions, removals and opt-outs. Exclude titles, descriptions, notes, inbox content, raw endpoints, credentials and tokens. Protect private metadata and retain it only for the applicable recovery period. Run full comparisons for migration and restore, relevant comparisons for storage upgrades, lightweight startup and weekly local checks, targeted checks after crashes, transactional checks during changes and eligibility checks before sending. Report actionable discrepancies. Recompute expected state only from trusted sources.

**Interaction policy.** Use Before, At time and After with human-readable durations and exact previews. After is available through Custom. Calendar suggestions become explicit fixed reminders. Persistent working-day rules and multi-version database support remain deferred.

## Evidence boundary

The [audit](https://github.com/EdroVolt/orbit/blob/2a0f0cf9f4820ace122335d625e1292bd4917906/docs/PHASE-2C-AUDIT.md) explains how the old due value couples display and delivery. The [decisions](https://github.com/EdroVolt/orbit/blob/2a0f0cf9f4820ace122335d625e1292bd4917906/docs/PHASE-2C-DECISIONS.md) define the twelve cases below. The [prototype](https://github.com/EdroVolt/orbit/blob/5f11444ca061b66579db65b812316e1fe09124fd/prototypes/phase2c/README.md) contributed three passing model tests. The [storage rehearsal](https://github.com/EdroVolt/orbit/blob/75a8dea8cf44b752860cf7cac4b48782f70b1826/docs/phase-2c/README.md) contributed six passing synthetic SQLite tests. These are historical design results.

The [consolidated review](https://github.com/EdroVolt/orbit/blob/6f28f7edf6d899c07b8ab0941befe741c814fd41/docs/PHASE-2C-AB-REVIEW.md) recorded 21 isolated passes for A and B. Its additional checks reproduced all four findings. Those passes do not establish release safety. The 48 new hardening criteria are pending. B.6 must rerun **69 criteria** together. The remaining 43 checks in C–F bring the full plan to **112 unique criteria**. DP replaces the proposed downgrade prefix D to preserve the existing D01–D14 interface IDs.

Record the build SHA, check ID, fixture, expected and observed outcome and pass, fail or blocked for each future run. A blocked or failed row stops its dependent stage.

## Implementation order

| Stage | Deliverable | Exit evidence |
| --- | --- | --- |
| A | Versioned contracts and privacy | Payload and access matrix |
| B.1–B.3 | Upgrade, delivery reconciliation and recovery | Original B01–B10 rehearsal |
| B.4.1 | Startup compatibility | DP01–DP05 and DP11 preflight matrix |
| B.4.2 | Server ownership and worker coordination | DP06–DP08 and DP12 restart and exclusion evidence |
| B.4.3 | Mandatory protected restore | R01–R04 and R10, including direct restore and failure |
| B.4.4 | Privacy and notification reconciliation | R05–R07 with later evidence and changed devices |
| B.4.5 | Owner recovery UI and controls | R08–R09 and DP09–DP10 across callers and cached clients |
| B.4.6 | Rerun B.4 | All 22 R and DP checks on one build |
| B.5.1 | Signed offsets | O01–O12 contract and storage round-trips |
| B.5.2 | Independent inventory | I01–I14 plus repeat recovery with inventory required |
| B.6 | Consolidated safety review | A, B, DP, R, O and I together, all four reproductions and a release decision |
| C | Write transactions | Conflict, offline replay and Undo traces |
| D | Owner workflows | Desktop and phone-width walkthroughs, matching counts |
| E | Notification behavior | Fake-clock timeline and per-device ledger |
| F | Integration | Consolidated results and both recovery drills |

A–C protect stored data. D makes the outcome visible before E can send. F is a separate release review. Each stage depends on the previous exit evidence. Keep intermediate code isolated from deployment. Cross-device Focus history, weekly review redesign and automatic scheduling stay in later roadmap phases.

Use synthetic inputs and disposable workspaces throughout hardening. Exercise offsets, dependency actions, inventory and recovery in isolated tests before wiring normal editing. B.4.6 verifies its own scope. B.6 repeats it with B.5 protections and records results for each ID. A missing integration path stays blocked. Recheck the same rules during C–F. Approval of the defaults never releases the production hold.

## B.4.1 review · Database compatibility and startup

**Proposed first implementation.** Build one isolated check that decides whether the intended workspace may proceed to the next startup step. Reproduce the [v3 initializer accepting a newer version](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/server/db/migrations.mjs#L2-L10) with an inert writer and synthetic v7 fixture. Test the guard before invoking any initializer. Never run an old binary against a real workspace.

| Workspace at startup | Expected decision |
| --- | --- |
| Explicit new workspace, confirmed unused destination | Permit a separate initializer only. Never overwrite an existing file. |
| Expected file missing, path wrong, unreadable or unexpectedly empty | Stop without creating a directory or database. Explain how to locate or recover it. |
| Recognized matching schema, structural checks pass | Eligible for ownership and service checks. No worker or external access starts from this decision alone. |
| Known older schema with a supported upgrade path | Return migration required. Normal startup remains blocked pending an approved exclusive upgrade and verification. |
| Newer, unknown, malformed, corrupt or inconsistent | Block normal startup. Display supported and detected versions when available and offer recovery guidance. |
| Recovery active or migration interrupted | Allow only the compatible controlled recovery path. Reject normal writes. Unknown safety state stays blocked. |
| Application rollback | Admit a compatible build only after checks. On incompatibility freeze writes, preserve later edits and require verified matching recovery or forward repair. |

**Order and boundaries.** Identify the workspace and intended operation, inspect existing files read-only, compare schema version and required objects, check integrity and safety markers, and return a decision with a non-sensitive reason. An expected file must never be opened with create-on-missing behavior. Compare logical rows, schema, version and write counts before and after denial. Test missing destinations by checking that no file appeared. Include an allowed control so a guard that blocks everything cannot pass.

**Exit review.** Propose six checks for this slice, DP01–DP05 and DP11. Supply a fixture-by-fixture decision table, proof of zero writer and worker calls on rejection, a safe diagnostic sample and a supported entry-point inventory. Reproduce the unguarded behavior on a separate copy. Include a simulated approved upgrade and preserve newer edits on failed rollback. No actual migration registration, launch-service edits, recovery UI or production activation in this slice.

B.4.2 must coordinate ownership before final admission and recheck the workspace under that protection to catch swaps or concurrent upgrades. A guard cannot retrofit an obsolete binary that ignores it. Identify and retire obsolete supported startup paths before cutover. Exercise every supported entry point again in B.4.6, including recovery restrictions. A cached PWA remains an API client. Preserve compatible operations through DP10.

### Phase A contract reference

**Proposed boundary.** Define and test the versioned scheduling payload, legacy translation, time calculations and permission rules in isolation. Use synthetic input and expected output pairs. Leave routes, persisted data, migration registration, interfaces, notification workers and deployment unchanged. Phase B owns storage and recovery. Phase C owns durable writes.

A task keeps its identity, content and completion. The owner schedule carries task and schedule revisions, independent nullable plan and deadline, automatic-alert preference and authorized reminder rules. Each anchor is a calendar date or an exact instant. Each rule has a stable ID and a fixed time or timed anchor with offset. Separate the rule from each firing and each device attempt. Clients cannot assert delivery outcomes or bypass a pause.

| Caller or input | Expected contract result |
| --- | --- |
| Owner with current revisions | Validate the explicit change. Omission preserves state. Clearing an anchor with dependents requires a removal or conversion choice. |
| Older phone editing a title | Preserve new fields, including date-only deadlines, opt-outs and snoozes. An equivalent timed due value changes nothing. Return an actionable conflict for a destructive or ambiguous edit. |
| Authorized project assistant | Return only permitted task fields. Exclude private reminder details, device records and inbox metadata. Require explicit intent and the same edit protections. |
| Restricted, revoked or out-of-scope request | Deny before exposing validation details, hidden IDs, counts or histories. Reserve migration review and delivery recovery for the owner. |
| Authorized malformed or stale input | Return 400 for invalid values and 409 for stale revisions or incompatible edits. No partial change. |

**Review example.** An older phone renames a task with a Sunday plan, a Wednesday fixed reminder and a Friday date-only deadline. The legacy response has no timed due value. A title-only change preserves all three. An ambiguous empty due submission returns a conflict and upgrade guidance. A permitted assistant sees only the allowed project fields.

**Exit evidence.** Record the baseline revision, supported payload examples and synthetic results for A01–A11, including negative cases. Compare state before and after rejected inputs. Demonstrate that no production write or dispatch path was enabled. Review any unresolved compatibility issue before B.

### Storage decisions to settle before writes

Reconfirm the proposed v6 to v7 transition against merged main. The [SQL sketch](https://github.com/EdroVolt/orbit/blob/75a8dea8cf44b752860cf7cac4b48782f70b1826/docs/phase-2c/proposal.sql) is a fixture only. Keep task content and completion authoritative on the item. Store anchors in task_time, rules in task_alert, firings in alert_occurrence, device attempts in alert_delivery and the independent hold in scheduling_gate.

Before B exits, extend the design for task revisions, durable request receipts, Undo and missed-summary dismissal. Bind receipts to actor, operation, key and payload fingerprint. Store a minimal reversible schedule snapshot with its resulting revisions. Key dismissal by owner and occurrence. Test retention and restore of these records. The signed offset decision supersedes the sketch’s minutes_before field. Schema constraints alone cannot enforce these contracts.

## Synthetic acceptance matrix

Reset each case independently. Use a synthetic owner, a scoped assistant, an unauthorized caller, mock phone and desktop subscriptions and a fake provider. Freeze Wednesday 6 January 2027 at 09:30 Africa/Cairo unless a row changes time. Use Sunday–Thursday working days, a Sunday closure only where specified, and disposable SQLite copies. Use the [fixture](https://github.com/EdroVolt/orbit/blob/75a8dea8cf44b752860cf7cac4b48782f70b1826/docs/phase-2c/fixture.sql) for the seven-task comparison. No live imports, tokens or real sends.

### A · Contracts and permissions

Start from the integrated baseline after review. Pin schema, per-connection settings, scanner inventory and old payloads. Test pure contracts and policy before enabling any new writes.

| ID | Action and required outcome |
| --- | --- |
| A01 | Validate title only, plan only, deadline only and fixed reminder only. All save with a title. Only the deadline can become overdue. |
| A02 | Round-trip nullable day and instant separately for both anchors. Reject invalid dates, mixed shapes, unsafe precision and unknown zones without changing state. |
| A03 | Try a missing and repeated local time in America/New_York on March 14 and November 7, 2027 at 02:30 and 01:30 respectively. Reject the gap and require a choice of offset for the overlap. |
| A04 | Cross Cairo midnight on short and long days. A date deadline expires at the next workspace date. A timed deadline is still on time at equality and late one millisecond later. |
| A05 | Toggle travel and change device zones. Saved UTC instants and workspace days stay fixed. Presets and quiet hours show the selected zone. |
| A06 | Read through an old client. Project only timed deadlines into due. Omitted fields and equivalent offset echoes preserve all schedule state. Malformed input returns 400 and ambiguous clears return 409 with upgrade guidance. |
| A07 | Attempt non-owner writes, out-of-project reads and access to restricted linked tasks by ID, list, search, counts and brief. Deny without leaking existence, inbox metadata, reminders or delivery history. |
| A08 | Submit an ambiguous assistant edit. Request clarification without writing. Explicit permitted edits must use the same dependency and revision checks as owner edits. |
| A09 | Classify pending, reserved, submitted, retryable, unknown, missed, cancelled and paused states. Reject client-supplied outcomes. At 59:59.999 allow an otherwise eligible attempt. At 60:00 expire known unsent work and keep unknown outcomes distinct. |
| A10 | For a 10:00 reminder snoozed at 10:12, resolve the two durations to 10:27 and 11:12. On Thursday resolve tomorrow to Friday and the next working day to Sunday, or Monday with a Sunday closure. Verify travel zone previews and reject past targets. |
| A11 | Model a submitted phone receipt and uncertain desktop attempt for one firing. Preserve both independently. An archived task stays paused. Reject stale revisions, unauthorized recovery and ambiguous dependency removal without changing the input. |

### B · Storage and recovery

After A, build a disposable migration and restore harness. Keep the application migration unregistered and dispatch held through development. Require a successful restore drill before integration.

| ID | Action and required outcome |
| --- | --- |
| B01 | Inventory fresh, empty, supported older and partial optional-service fixtures. Upgrade supported shapes through the normal chain. Stop on unexpected versions, missing required tables or a mismatched target. |
| B02 | Backfill the seven-task fixture. Expect seven schedules, five timed rules, zero message schedules and unchanged contents across all 13 original tables including links, privacy and completion. |
| B03 | Preserve exact legacy due and equivalent at-deadline behavior. Leave undated tasks empty, completed work cancelled, archived work held for review and expired history silent. |
| B04 | Match the original raw due tag per subscription before normalizing. A known submission stays suppressed. Unmatched overlap remains unknown on rerun. Missing evidence, key changes or in-flight uncertainty keep affected delivery held. |
| B05 | Inject an invalid due and interrupt midway. Schema, source and version roll back together. Correct, retry and rerun with identical counts and identities. |
| B06 | Use in-place UPSERT for a title edit. Keep children intact with foreign keys active on every connection. Reject orphans. Explicit deletion cleans links and dependent data atomically without ID reuse. |
| B07 | Back up a synthetic WAL database with 3,007 tasks and one message. Restore independently and compare logical contents, integrity_check, foreign_key_check, versions and counts before and after upgrade. |
| B08 | Exercise the actual restore CLI on disposable copies. Force privacy readiness off and dispatch held before publication. Reconcile later receipts and changed endpoints. A new subscription must never replay old work. |
| B09 | Attempt a downgrade and simultaneous scanner startup. Block incompatible binaries before writes and prevent dual dispatch. Prove the maintenance, privacy and task dispatch controls operate independently. |
| B10 | Rehearse a quiet cutover with no eligible overlap, then repeat with an in-flight attempt and missing ledger. Keep dispatch held until reconciled. Preserve archived configuration and history through restart. Reconcile totals by task, rule and device with no invented send times. |

### DP · Startup and downgrade protection

| ID | Action and required outcome |
| --- | --- |
| DP01 | Trace every proposed writer from launch. Inspect the intended workspace read-only before initialization, migration, application writes or worker startup. A denied attempt invokes none of these. |
| DP02 | Present a newer schema to an older supported launcher. Refuse before writes and preserve all rows, schema and version. Repeat the v3 versus synthetic v7 case. |
| DP03 | Present an unknown version, missing table, incompatible columns, broken index or failed integrity check. Block normal startup with private diagnostics even when the version number matches. |
| DP04 | Remove the expected database or point to an empty or wrong workspace. Create no replacement. Only explicit new-workspace initialization may use a confirmed fresh destination. |
| DP05 | Present an older supported schema. Normal startup returns migration required. Only an approved, exclusive migration may proceed after verified backup. Recheck compatibility before admission. |
| DP06 | Race two application servers against the same workspace, including alternate path spellings. Admit one owner while several desktop and phone clients can use it. |
| DP07 | Start competing task, routine and weekly workers. Only one scanner per role may act. Prevent overlapping account syncs and verify exclusion between legacy and replacement senders. |
| DP08 | Terminate the owner during startup and after a reservation. Verify automatic lock release, reinspection, persistent holds and no replay of an uncertain attempt. A stale process ID alone grants no access. |
| DP09 | Exercise supported server, assistant, import, synchronization, worker, backup, migration, restore and maintenance entry points in Recovery Mode. Permit only authorized recovery operations. |
| DP10 | Use a cached phone client. Allow a compatible title edit outside recovery. Reject incompatible or stale scheduling writes with refresh guidance. Revalidate queued actions after upgrade. |
| DP11 | Try an incompatible rollback with newer edits. Block startup and preserve all edits. Exercise compatible rollback and a verified matching snapshot recovery before new writes. Never downgrade destructively. |
| DP12 | Inventory supported launchers and obsolete startup paths in a disposable environment. Simulate restart after transition. Prove incompatible services cannot resume or record a release blocker. |

### R · Protected recovery

| ID | Action and required outcome |
| --- | --- |
| R01 | Restore through each supported CLI and programmatic path, with and without notification reset. Each published workspace starts in mandatory Recovery Mode. |
| R02 | Start with an enabled snapshot. Before publication verify privacy access off, task, weekly and routine sending held, sync and background writes paused and normal editing locked. |
| R03 | Inject a missing safety control, integrity failure, invalid later receipt or interruption before publication. No usable target becomes visible and the existing workspace stays intact. |
| R04 | Restart twice during partial review. Preserve pending exceptions, individual approvals and remaining holds. Never automatically reactivate all services. |
| R05 | Merge known later receipts and interrupted attempts. Preserve submissions, classify ambiguous attempts as unknown, hold work due before restoration and prevent backlog replay. |
| R06 | Clear and replace subscriptions during restore. After review prove no historical sends and exactly one eligible future mock reservation for the replacement. |
| R07 | Reapply conversion and privacy checks. Preserve restrictions, temporarily restrict uncertain records, deny assistant access and retain unresolved restrictions after restart. |
| R08 | Reject non-owner and unauthenticated resolution or activation attempts. Allow the authenticated owner to inspect stored data, export a private report, make a recovery backup and resolve exceptions. |
| R09 | Verify and confirm editing, assistant access, notifications and integrations separately. Enable each only after its own checks and explicit owner approval. Leave unrelated holds intact. |
| R10 | Compare original backup bytes before and after success and failure. Report snapshot time, recovery gap, verified counts, unknowns, holds and next actions without asserting missing edits were recovered. |

### O · Signed reminder offsets

| ID | Action and required outcome |
| --- | --- |
| O01 | Round-trip signed integer offset_minutes through validation, API mapping, storage and calculation. A fixed UTC instant has no relative offset. Confirm identical units and sign. |
| O02 | For a 17:00 anchor, −15 produces 16:45. Offer deadline presets at time and 15, 30, 60 and 1,440 minutes before. Planned start omits the 24-hour shortcut. |
| O03 | Zero fires exactly at the anchor. Hide duration for At time. Preserve the timed-deadline default and explicit opt-out. |
| O04 | Custom After +15 produces 17:15. Preview exact local date, time and zone. Never add an automatic follow-up or extend the deadline. Cancel if completed first. |
| O05 | Persist and reload −15, 0 and +15 for each timed anchor. Compare UTC instants and identities. No sign inversion or drift. |
| O06 | Move one anchor. Recalculate only pending dependents, preserve fixed and sibling alerts, handled history and explicit snooze intent. Require a future replacement or removal for past results. |
| O07 | Remove an anchor or required time. Include dependent snoozes, preselect removal, offer fixed conversion at future effective times and confirm cancellation is harmless. |
| O08 | Reject elapsed offsets from date-only anchors. Offer an explicit time or fixed reminder. Preview calendar and working-day suggestions as fixed instants respecting closures. |
| O09 | Cross both daylight-saving transitions and change travel zones. A 24-hour offset stays exactly 1,440 elapsed minutes. Calendar suggestions use the selected local date. |
| O10 | Accept 1 through 525,600 whole minutes in either direction and zero only for At time. Reject fractions, overflow and out-of-range offsets. Prevent active duplicates and unresolved past results. |
| O11 | Convert draft minutes_before by negating once. Verify 0, 15, 60 and 1,440 become 0, −15, −60 and −1,440. Preserve firing times, IDs, status, opt-outs and receipts across rerun. Legacy due-time alerts use zero. |
| O12 | Snooze, complete, reopen and retry an offline action. Keep one eligible pending successor per rule. Never revive submitted, expired or superseded work. |

### I · Independent scheduling inventory

| ID | Action and required outcome |
| --- | --- |
| I01 | Before migration and with each backup, capture an independent protected inventory bound to workspace, snapshot, schema and revision. Keep it separate from the database being changed. Compare totals and identities. |
| I02 | Remove a task or schedule. Identify the missing record even if a substitute preserves totals. Check links, privacy and completion. |
| I03 | Repeat the one-task failure from the review. Delete the rule and occurrence but keep the deadline and schedule. Identify the missing expected rule and prevent silent success. |
| I04 | Delete just the expected occurrence. Identify the missing firing and verify the snooze predecessor and successor chain. |
| I05 | Reassign a reminder to another task while keeping totals constant. Report the relationship mismatch and prevent publication. |
| I06 | Alter the anchor, offset sign, firing instant or expiry independently. Detect each discrepancy, including a shift from 17:15 to 16:45. |
| I07 | Introduce an unexpected duplicate firing or extra rule. Identify the excess identity and prevent duplicate dispatch. |
| I08 | Remove delivery evidence for one device. Mark it uncertain without resending or changing a confirmed sibling receipt. If both source and evidence are lost, report incomplete verification. |
| I09 | Exercise explicit removal, automatic opt-out and approved fixed conversion. Match minimal decision records and do not recreate deliberately removed reminders. |
| I10 | Compare archived, completed, expired and superseded states, effective snoozes and previous deliveries. Block unintended reactivation. |
| I11 | Supply missing, damaged, stale, wrong-workspace or wrong-revision inventories. Reject verification without rebuilding the baseline from the suspect destination. |
| I12 | Block publication for unexplained migration differences. At runtime pause safely isolatable work, escalate systemic or privacy issues and keep affected access or sending held. |
| I13 | Preview owner-only recovery with source, expected and actual values. Require explicit confirmation, preserve recovery history and allow bulk restoration only for verified nonconflicting future rows. Default uncertain items to Keep paused. |
| I14 | Inspect inventory, reports and logs for unnecessary personal data. Prune detailed delivery history at 90 days by default, retain minimum deduplication and removal evidence, and verify no replay after cleanup. |

### C · Atomic edits and offline retries

After B.6 passes and its findings are reviewed, exercise the real store and API on isolated fixtures. Keep new routes disabled outside tests. Require concurrent connections and injected failures.

| ID | Action and required outcome |
| --- | --- |
| C01 | Create a plan with and without a time. Neither sends by default. Only a timed plan offers an at-start rule. |
| C02 | Set a date deadline. No automatic alert appears. Accepting 09:00 workspace time creates a visible fixed reminder that stays fixed on a date edit. |
| C03 | Set a timed deadline. Offer one preselected, removable at-deadline alert. Opt out, save, edit and reload. The alert remains off. |
| C04 | Combine fixed, planned-start and relative deadline rules. Require timed anchors for offsets. Reject duplicate active fire times on a task, cycles, invalid parents and cross-rule snoozes. |
| C05 | Move Sunday’s plan and snooze Wednesday’s fixed alert. Friday’s deadline is unchanged. Remove Friday and preserve the independent snooze. Moving an anchor adjusts only its pending dependents. |
| C06 | Move a dependent alert into the past. Require removal or a future replacement before saving. Reject a duplicate successor or reuse of a handled occurrence. |
| C07 | Remove an anchor or its required time. Preview pending dependents including snoozes with Remove dependent reminders preselected. Skip the prompt when none exist. |
| C08 | Choose Keep as fixed reminders. Preview exact future effective times. Confirm changes only the draft. Cancel leaves storage untouched. Save preserves identity and commits once or rolls back fully. |
| C09 | Correct a migrated deadline to reminder-only and undo. Preserve history. Reject Undo after intervening edits or dispatch and never reactivate handled work. |
| C10 | Race two clients under a write transaction. Recheck authorization, task revision, schedule revision and occurrence state. Exactly one conflicting save wins. Refresh the loser without partial changes. |
| C11 | Lose an offline create or snooze response and retry after restart. Show pending until acknowledged. Return one durable result for the same key and payload. Reject changed payloads under that key. |
| C12 | Snooze repeatedly across devices, including a retried offline action. Maintain one pending successor, preserve prior receipts and reject collisions with sibling times or handled firings. A stale or elapsed offline target requires a fresh choice. |

### D · Capture and read surfaces

After C, verify the complete owner flow with dispatch disabled. Pass the read and privacy checks before connecting the new sender.

| ID | Action and required outcome |
| --- | --- |
| D01 | Use quick capture, desktop side panel and mobile full screen. Preserve title-only offline capture. Expand Planned for, Deadline and Reminders independently with exact time and zone previews. |
| D02 | Combine Focus, expired deadline and today’s plan. Display one primary row with all warnings. Apply precedence Focus, overdue, due today, today’s plan, unfinished plan, remaining Tasks. |
| D03 | Inspect Today with four overdue tasks. Keep capture and Focus first, show earliest three overdue with expansion, unfinished count and review, plan and meetings, remaining deadlines, completed work and supporting information. |
| D04 | Observe a 10:00 plan at 11:00 and next midnight. It stays planned then becomes unfinished with original date. No automatic move. Replanning cannot clear an expired deadline. |
| D05 | Try Today, Tomorrow, Next working day, Choose date, Remove plan, Complete, Keep for later and Add to Focus. Preview bulk changes and affected alerts. Cancellation changes nothing. |
| D06 | On Thursday choose Tomorrow then Next working day with Sunday closed. Preview Friday then Monday. Preserve explicit Friday commitments on quieter days off. Distinguish calendar from working-day suggestions. |
| D07 | Select three active Focus tasks manually including future work. Prevent a fourth, automatic selection and automatic carry-forward. Focus alone changes no dates or alerts. |
| D08 | Filter by plan, unfinished, Focus, deadline and completion. Distinguish Unplanned from No deadline. Match every relevant filter but count each task once in combined totals. Provide compact mobile filters. |
| D09 | Compare Tasks, Today, chronological Schedule, project summaries and authorized briefs. Preserve event order and project scope. Multiple alerts cannot multiply task counts or invent deadlines. |
| D10 | Repeat capture, review, conflict and removal at 390 and 1440 px in both themes. Check keyboard order, focus restoration, labels, empty states, errors and narrow layouts without clipped actions. |
| D11 | Offer Snooze on task details, individual reminders and Today. Use a desktop popover and mobile bottom sheet. Reuse the picker for missed-alert rescheduling. Test supported notification actions and an in-app fallback. Omit the prototype’s extra +1 day option. |
| D12 | Choose a time beyond the deadline or inside quiet hours. Show each applicable warning and allow cancellation or explicit confirmation. Offer quiet-hours end with an updated preview. Keeping the time never overrides quiet hours or moves the deadline. |
| D13 | Exclude archived work from active planning, overdue totals and briefing counts. Show owner-only Settings review only for exceptions. Default to Keep paused, including bulk review. Restore requires review of future reminders. Removing pending reminders preserves task, deadline and history. |
| D14 | Review an unknown attempt per device. Dismiss preserves uncertainty without sending. Reschedule creates one new future occurrence. Retry warns of possible duplication and is unavailable after expiry or while held. Hide review when no actionable exceptions remain. |

### E · Delivery and missed alerts

After D, run fake-clock workers against mock subscriptions only. Keep the production hold closed. Require evidence for each endpoint and the owner summary.

| ID | Action and required outcome |
| --- | --- |
| E01 | Race two workers for phone and desktop. Reserve once per occurrence per eligible subscription before network I/O. Equivalent offsets reuse identity. Weekly review remains once per owner. |
| E02 | Recheck gate, quiet hours, task access, completion, active rule and expiry immediately before dispatch. Invalidate after reservation and verify zero new submissions. |
| E03 | End quiet hours at elapsed 59:59 and 60:00. Allow only the first. Restart or change travel settings mid-window without resetting elapsed time. |
| E04 | Restart after expiry with a backlog. Send zero catch-up pushes. Show one private summary with Review and Reschedule. Persist dismissal across sessions and omit completed or superseded entries. |
| E05 | Accept on one device with the other offline. Show submitted without claiming display or a global miss. Cap provider lifetime at the lesser of 15 minutes and remaining eligibility. |
| E06 | Simulate timeout or crash after reservation. Mark unknown separately from missed. Avoid automatic repeat. Deliberate retry warns about duplicates and rechecks eligibility. |
| E07 | Reject definitively with a transient error. Retry only the matching attempt inside the original window. Ignore stale callbacks and retire invalid endpoints. |
| E08 | Preview 15 minutes and one hour from the snooze action, tomorrow at 09:00, next working day at 09:00 and a custom future time with zone. Snoozing creates one shared child and suppresses unsent originals while preserving anchor and siblings. |
| E09 | Race two snoozes then complete on one device. Reject stale offline replay. Cancel pending work after sync. Reopening restores only eligible future alerts. Already submitted pushes cannot be recalled. |
| E10 | Inspect mock notification and logs for private content. Use generic lock-screen text. Revoke access before opening and prevent stale navigation from exposing the task. |
| E11 | Prune detailed receipts after the default 90 days. Retain minimal deduplication evidence. Replay old inputs and verify no repeat submission. |
| E12 | On restart inside the window, submit at the first permitted scan. For a snooze measure from its new firing. In Today offer Review, Reschedule, Complete and Dismiss. Synchronize dismissal across devices without changing task or deadline. Show a cause only when supported by evidence. |
| E13 | Try dispatch while archived and after restoration with expired work. Expect zero sends. For an unknown desktop attempt with a submitted phone receipt, retry only the selected eligible desktop after owner confirmation and hold clearance. Never restart the original window. |

### F · Integrated rehearsal

After E, assemble one matched isolated test build including migration registration and rerun all 112 criteria. No release action follows automatically.

| ID | Action and required outcome |
| --- | --- |
| F01 | Run the full repository checks and all previous rows on fresh and upgraded synthetic installations. Regress inbox privacy, routines, calendar, travel, weekly reminders and review continuity. Record zero unexplained differences. |
| F02 | Rehearse maintenance, backup, restore verification, migration and matched server, client and service worker startup. Test cached old clients and stale queued writes before enabling a mock sender. |
| F03 | Inject failure before new writes. Restore the verified old snapshot with matching binaries in isolation. Keep sends paused while reconciling later receipts. Compare data before releasing any test hold. |
| F04 | Inject failure after new writes. Freeze writes and sending, preserve the new state and reconcile deltas on a copy. Require a verified forward repair or lossless recovery before resumption. Never overwrite newer edits with a stale snapshot. |

## Traceability to the twelve decision scenarios

| Original case in order | Primary checks |
| --- | --- |
| 1 Independent fields | A01, C01–C03 |
| 2 Sunday, Wednesday and Friday | C05, E08 |
| 3 Dependent snooze removal | C07–C10 |
| 4 Missed planned time | D04 |
| 5 Overdue Focus overlap | D02, D08 |
| 6 Thursday wrap and closure | D06, D07 |
| 7 Midnight, DST and travel | A03–A05 |
| 8 Quiet boundary | E03–E05 |
| 9 Concurrent snooze and completion | C10, C11, E08, E09 |
| 10 Provider outcomes and offsets | B04, E01, E06, E07 |
| 11 Upgrade, old clients, reopen and restore | A06, B01–B09, E09, F02–F04 |
| 12 Private task and assistant | A07, A08, D09, E10 |

## Release review stays separate

Stop on any privacy leak, lost edit, unexplained count, duplicate send, unverified backup or unresolved dispatch ambiguity. Keep the affected systems held. Review the rehearsal report before any live operation. A later authorized rollout needs a fresh verified backup, a single scanner, matched versions and independent review of privacy readiness and sender resumption. Keep routine, weekly and provider jobs under their own maintenance controls.

A separate authorized physical test must check closed-phone delivery, quiet hours, offline recovery, generic lock-screen text and safe opening using synthetic tasks. Record actual display separately from provider acceptance. No physical delivery is verified here.
