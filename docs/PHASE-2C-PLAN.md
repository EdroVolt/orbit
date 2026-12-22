# Phase 2C.5 · Scheduling acceptance and implementation plan

**O-58 · For review only.** Orbit should let the owner plan Sunday, request a Wednesday reminder and commit to Friday without one action silently changing the others. Only deadlines can become overdue.

Review the six proposed PRs in order. Start with A alone after review and recheck the integrated baseline first. No change to Checkpoint A, the release candidate, running services or workspace data. This plan authorizes no rollout.

## Approved defaults

All three Option C decisions are agreed. These rules supersede provisional defaults in earlier documents and prototype controls. Implementation awaits Phase A review.

| Decision | Agreed behavior | Acceptance checks |
| --- | --- | --- |
| Smart catch-up | Attempt at the first eligible scan from the scheduled instant until strictly before 60 minutes. Respect quiet hours. Summarize confirmed misses privately in Today. Never replay a backlog or automatically repeat an uncertain submission. | A09, E01–E07, E11–E13 |
| Context-aware snooze | Allow unlimited manual snoozes with one shared pending firing per rule. Use the five choices in E08. Preview time and zone, warn about deadline and quiet-hour conflicts and preserve dependencies. | A10, C04–C08, C10–C12, D06, D11–D12, E08–E09 |
| Preserve, pause and reconcile | Preserve archived tasks and pause reminders indefinitely. Match original receipts per device. Hold uncertain deliveries for owner review. Never replay historical alerts. | A11, B01–B10, D13–D14, E06, E11, E13, F02–F04 |

Keep the grace period and preset list fixed for this phase. Custom snooze times remain available. A missed reminder changes neither task status nor deadline. Only a deliberate new occurrence gets a new window.

## Evidence boundary

The [audit](https://github.com/EdroVolt/orbit/blob/2a0f0cf9f4820ace122335d625e1292bd4917906/docs/PHASE-2C-AUDIT.md) explains how the old due value couples display and delivery. The [decisions](https://github.com/EdroVolt/orbit/blob/2a0f0cf9f4820ace122335d625e1292bd4917906/docs/PHASE-2C-DECISIONS.md) define the twelve cases below. The [prototype](https://github.com/EdroVolt/orbit/blob/5f11444ca061b66579db65b812316e1fe09124fd/prototypes/phase2c/README.md) contributed three passing model tests. The [storage rehearsal](https://github.com/EdroVolt/orbit/blob/75a8dea8cf44b752860cf7cac4b48782f70b1826/docs/phase-2c/README.md) contributed six passing synthetic SQLite tests. Both suites were rerun under Node 24 for this review.

These nine tests demonstrate selected model and fixture behavior only. The two-connection rehearsal interleaves operations sequentially. It does not prove race safety. **All 64 integrated criteria below are pending.** Record the build SHA, check ID, fixture, expected and observed outcome and pass, fail or blocked for each future run. A blocked or failed row stops its dependent stage.

## Implementation order

| PR | Deliverable | Exit evidence |
| --- | --- | --- |
| A | Versioned contracts and privacy | Payload and access matrix |
| B | Upgrade and recovery | Before/after inventory and restore comparison |
| C | Write transactions | Conflict, offline replay and Undo traces |
| D | Owner workflows | Desktop and phone-width walkthroughs, matching counts |
| E | Notification behavior | Fake-clock timeline and per-device ledger |
| F | Integration | Consolidated results and both recovery drills |

A–C protect stored data. D makes the outcome visible before E can send. F is a separate release review. Each PR depends on the previous exit evidence. Keep intermediate code isolated from deployment. Cross-device Focus history, weekly review redesign and automatic scheduling stay in later roadmap phases.

### Phase A review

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

Before B exits, extend the design for task revisions, durable request receipts, Undo and missed-summary dismissal. Bind receipts to actor, operation, key and payload fingerprint. Store a minimal reversible schedule snapshot with its resulting revisions. Key dismissal by owner and occurrence. Test retention and restore of these records. Use a pre-start version check for older binaries that might accept newer schemas. Schema constraints alone cannot enforce these contracts.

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

### C · Atomic edits and offline retries

After B, exercise the real store and API on isolated fixtures. Keep new routes disabled outside tests. Require concurrent connections and injected failures.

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

After E, assemble one matched test build including migration registration in the isolated candidate. No release action follows automatically.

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
