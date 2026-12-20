# Orbit implementation roadmap

**20 December 2026 · O-40 · Proposed sequence for owner review**

All five [product decisions](PRODUCT.md#five-agreed-decisions) are agreed. **This plan does not authorize implementation.** No dates, data migrations, permission changes or releases are scheduled. The owner reviews the sequence and open choices below before any application work begins.

## Delivery order

Protect private data first. Make dates and calendar coverage reliable before computing workload. Record focus and review history before comparing weeks. Provide manual actions before adding assistant help.

| Phase | Priority | Outcome | Needs | Decisions |
| --- | --- | --- | --- | --- |
| 1 | Critical | Private work stays private across all access paths | Owner approval | P1 |
| 2 | Critical | A reminder never creates false urgency | 1 | P2 |
| 3 | Critical | The schedule states exactly what it covers | 1, can proceed alongside 2 | P3 |
| 4 | High | One daily plan survives device changes | 1 and 2 | P4 |
| 5 | High | Weekly review resolves neglected commitments | 1 and 2 for actions, 4 for focus history | P5 |
| 6 | High | Plan a realistic day and week around meetings | 2, 3 and 4, plus 5 for weekly integration | P2, P3, P4, P5 |
| 7 | Later | Compare trustworthy history and get optional assistant help | 1–6 and enough recorded history for each metric | P1, P3, P4, P5 |

The table gives a default order for one implementation owner. Each numbered step within a phase is a candidate pull request. Keep changes independently testable. Calendar reliability can move ahead of time management if missed meetings are the more urgent problem. Basic weekly actions can proceed while focus synchronization is being tested.

## Phase 1 · Project-based privacy

1. Define private and assistant-accessible projects, inherited access, restrictive overrides and the default for unassigned records. Preserve existing visibility on upgrade. Preview any expansion of access when moving work or changing project settings.
2. Enforce the same effective policy in server reads and writes, search, briefs, counts, assistant summaries and exported handoffs. Filter before ranking or pagination. Keep owner access intact.
3. Replace destructive message conversion with a linked task draft. Keep the original message and its metadata private. Start with clean fields, show what will be shared, allow explicit copying and offer archive on save. Preserve import deduplication and safe cancellation.

**Exit check.** Use fictional markers in title, notes and URL. Test both project settings, unassigned tasks, restrictive overrides, moves, cancelled conversion and legacy records. No private marker, count or position may reach assistant output. Denied writes leave data unchanged. An interrupted save cannot lose the original or create duplicate tasks.

## Phase 2 · Time management

1. Separate planned day, deadline and reminders. Keep title-only capture. Preserve each legacy due time as a deadline with its existing alert behavior, including previously sent alerts. Offer review because original intent cannot be inferred.
2. Update task editing, Today, deadline groups, Schedule, project timeline, Insights and assistant contracts together. Preserve older clients. Keep overdue, due today and planned today distinct. Show each task once with relevant indicators.
3. Support multiple absolute and relative alerts, presets and snoozing. Recalculate relative alerts after a deadline change. Keep independent reminders fixed. Preserve quiet hours, recurring tasks and generic lock-screen text.

**Exit check.** Test undated, reminder-only, deadline-only, planned-only and combined tasks. A Wednesday alert must leave Friday's deadline intact. Check date-only expiry, local midnight, daylight saving changes, offline retries, simultaneous device updates, completion and reopening. No duplicate or expired alerts after migration. Verify a closed-app notification on an installed phone separately from fixture tests.

## Phase 3 · Calendar coverage and recovery

1. Replace the single 15-event page with bounded pagination for a selected window. Carry coverage, start and end times, cancellations, recurrence instances and all-day spans through the server and client. Identify events by calendar and occurrence.
2. Track refresh state and last success per source. Offer retry from Schedule and Connections. Keep previous results clearly marked during transient failures. Invalidate them on disconnect, revoked access or account change. Keep task deadlines usable through outages.
3. Add explicit calendar selection, 7, 14 and 30-day windows and day, week and agenda views. Default to the existing primary calendar and seven days. Review any additional read permissions before requesting them. Do not request calendar writes.

**Exit check.** Compare 0, 15 and 16 events, failed second page, one failed calendar among several, overlapping and multi-day events, cancellation, rescheduling, restart and disconnection. Event 16 appears or the view clearly states that coverage is partial. Expanding loaded rows cannot imply complete retrieval. Never present an unknown interval as free.

## Phase 4 · Shared Daily Focus

1. Persist ordered task IDs, day, version and completion history on the owner server. Import today's valid local selections once, with a preview if devices disagree. Offer reordering with keyboard and touch. Show three active priorities at most and retain completed picks when replacements enter.
2. Add cached reads, pending edits and reconnect handling. Merge compatible edits. Ask only when two edits cannot be reconciled safely. Reject a stale write to another day. Keep offline storage minimal and visible to the owner.
3. Add a dismissible morning card for unfinished work. Carry forward only on request, skip or reschedule without moving deadlines. Put chosen tasks above suggestions. Provide assistant access to permitted picks only, with explicit instructions required for changes.

**Exit check.** On desktop and phone, add, reorder, complete, replace and remove. Confirm identical state after reconnect, including a concurrent edit, a full list, a deleted task and midnight while offline. No silent overwrite, duplicate pick or private position leak. A device with no cache must distinguish unavailable data from an empty plan.

## Phase 5 · Actionable weekly review

1. Keep Insights as the entry point. Add Overview with linked exceptions and direct actions on overdue tasks, projects without a next action, blocked or inactive work and Waiting messages. Explain each health signal and support correction and pause. Store private follow-up dates independently from task dates.
2. Build an optional, resumable review with five steps — reflect, resolve, review projects, follow up and plan. Preserve edits already confirmed, allow skipping, and distinguish changing a planned date from revising a deadline. Keep the current rolling seven-day summary distinct from a selected calendar week.
3. Add weekly priorities, week-start preference, optional review reminder, private reflections and review history. Connect focus outcomes from phase 4. Save a stable snapshot on completion. Finishing twice must not duplicate actions or silently change dates.

**Exit check.** Resume after closing midway. Check a blocked project with an open task, a deliberately paused project, an old overdue item, a waiting message and a week with no activity. A follow-up can be scheduled without sending anything. A later edit must not silently rewrite a prior week's figures. The review must work without calendar access or AI.

## Phase 6 · Capacity, time blocks and meetings

1. Combine optional task durations, working hours and breaks with the union of busy intervals. Clip intervals to the selected workday. Count overlaps once and avoid counting a time-blocked task twice. Identify unestimated work and suppress definitive availability when coverage is incomplete.
2. Show workload in Today, Daily Focus, Schedule and weekly planning. Flag overlaps, deadline risks and work outside chosen hours. Offer local time blocks and owner-confirmed adjustments. No automatic rescheduling.
3. Extend preparation to any meeting, retaining manual project correction. Allow explicit creation of a follow-up task, decision or project update. Preview visibility and keep original meeting details private.

**Exit check.** On an eight-hour day with two two-hour meetings overlapping by one hour and a separate one-hour break, four hours remain before tasks. Two hours of planned work leave two hours. Recheck with unknown estimates, partial coverage, all-day events and a changed time zone. Verify no provider writes or automatic copying of meeting details.

## Phase 7 · Trends, activity and optional assistance

1. Add Trends for focus completion, carry-forward, deadline adherence, waiting time, workload and planned versus completed work. Compare equivalent periods only. Show sample counts and missing history. Estimated effort must never be presented as measured hours.
2. Group assistant, GitHub and Trello activity within Insights. Retain the detailed Assistants page. Record only approved history needed for comparisons. A limited feed snapshot cannot establish historical totals. Session count is not a measure of productivity.
3. Offer source-linked weekly summaries and proposed priorities from permitted records only. Apply current privacy rules to historical data. Keep inbox, private reflections and event details excluded. Derived availability requires separate opt-in. Require explicit instructions for changes.

**Exit check.** With no deadlines, show no applicable rate. With one week, omit comparisons. Test partial feeds, a project made private after review, and a mixed-visibility focus list. Every generated claim must point to permitted evidence. Declining suggestions changes nothing.

## Choices for this review

These are proposed defaults, separate from the five agreed outcomes.

| Decision | Proposed default | Reason |
| --- | --- | --- |
| Shared day and week | One configurable workspace time zone for focus rollover, date-only deadlines and reviews. Start weeks on Monday unless changed. | A phone travelling across zones should not reset the plan twice. |
| Existing conversions | Keep current access until individually reviewed. Offer a private review list without guessing which old fields came from a message. | Previously replaced originals may not be recoverable. |
| Removing a deadline | Ask whether to remove dependent reminders or convert future ones to fixed times. | Prevent silent loss or unexpected alerts. |
| Calendar fallback | Keep the last good event list in memory only while authorized. After restart, show unavailable until refreshed. | Avoid persisting private calendars by default. |
| Focus completion | Count unique tasks selected for the day, including replacements. Show active slots separately. | Finishing five tasks across three slots should never produce a rate above 100%. |
| Review history | Preserve owner-visible snapshots and private reflections. Recheck access at read time and omit restricted contributions from assistant summaries. Define retention and deletion before storing history. | Historical reports must respect later privacy changes. |

## Validation and release boundary

**Baseline.** The owner can privately record five ordinary workdays before choosing a build. Use five comparable days for the selected alternative. Exclude empty days and report how many were skipped. Do not add analytics or put personal examples in Git.

| Private observation | What to record |
| --- | --- |
| First action | Seconds to name the task and why, plus whether a second tool was needed |
| Time and coverage | False overdue count, missed real deadlines, incomplete calendar surprises |
| Device switch | Same picks wanted, picks reconstructed, order retained |
| Trust | Unexpected fields, lost captures, duplicate or missed alerts |
| Weekly review | Minutes spent, decisions made and false alarms |

**Proposed success threshold.** Reach four of five eligible days with a justified first action in 60 seconds without another tool, improving by at least one day over baseline. If already at four or five, prioritize a documented trust problem instead of optimizing the score. Report small counts directly. Any unintended sharing, lost capture or missed real deadline triggers investigation before expansion.

**Weekly review trial.** Compare two reviews against the current manual process. Aim to surface at least one overlooked commitment or save five minutes per review. Count false alarms. If it adds work without improving decisions, simplify the steps before adding analytics.

**For each future change.** Record scope, dependencies and rollback in its own task. Run the full checks and targeted fixtures. For persistence changes, verify an upgrade and recovery on synthetic data before any live migration. Back up SQLite before an approved rollout. Never roll back to a version that would expose private records or replay alerts. Check phone and desktop, both themes, keyboard use, empty states and failures. Keep provider tests separate from live verification.

**Current handoff.** Review the sequence, defaults and exit checks. The next proposed deliverable after approval is a phase 1 privacy policy matrix and migration test plan. This document authorizes no app edits, merge or deployment.
