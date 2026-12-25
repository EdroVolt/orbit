# Phase 2C-A · Isolated scheduling contracts

[Acceptance plan](https://github.com/EdroVolt/orbit/blob/fda7a4bf755b2e5a3148e1c4f7ec3af424b3e8de/docs/PHASE-2C-PLAN.md) · Base fcbd0e7 · No runtime wiring

On Node 24 run `node --test scheduling.test.mjs`. The tests use fixed synthetic inputs and clocks, without a database, network, production configuration or sender. Each named test corresponds to one Phase A criterion.

| Checks | Contract exercised |
| --- | --- |
| A01–A02 | Title-only capture, schema version 1, independent anchors, unique rule IDs and firing times, canonical UTC milliseconds and strict rejection of invalid fields |
| A03–A05 | Local minute resolution with explicit offset in minutes east of UTC on overlaps, Cairo midnight on 23/25-hour days, fixed commitments and travel previews |
| A06 | Legacy scheduling projection and title patch. Pass only title and due from authorized legacy edits. Omitted due preserves state. Changed or ambiguous due requires refresh or upgrade. |
| A07–A08 | Synthetic access policy, filtered active rows for search, counts and briefing, explicit anchor commands, stale edits and dependencies |
| A09–A11 | Per-device status and eligibility, snooze from action time, Sunday–Thursday calendar, owner recovery and archived holds |

## Integration boundaries

[Scheduling](../src/shared/scheduling.ts) evaluates values in memory. Supply trusted actor, project access, task restriction, revisions and per-device receipt from the server. Never accept these as authorization from the caller. Validate stored schedule shapes before use. The schedule describes active rules. Historical, completed and superseded occurrences require separate storage. The owner projection excludes device and inbox metadata. Assistant reads return an allowlist. Require a dependency choice on any assistant removal of a timed anchor to avoid disclosing private reminder existence.

[Time helpers](../src/shared/schedule-time.ts) expect an explicit zone, a resolved working calendar (Sunday = 0) and epoch milliseconds from the caller. The caller selects workspace or travel settings. Calendar days stay independent of instants. Provider lifetime rounds down to whole seconds, including zero for the final fraction of a second. Unknown receipts stay unknown through expiry. Reservations require reconciliation on interruption.

Recheck the integrated schema, privacy policy, calendar settings, client payloads and scanner inventory before integration. Phase B owns migration and recovery storage. Phase C must reauthorize and compare revisions inside the write transaction, apply reminder defaults and dependency choices, validate effective times, and bind recovery to the current occurrence and subscription. Phase D owns UI and actual read surfaces. Phase E owns dispatch, retry, reconciliation and notification behavior. Passing these pure tests establishes no end-to-end behavior. No migration, service restart or deployment is required.
