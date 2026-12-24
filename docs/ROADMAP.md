# Orbit implementation roadmap

**20 December 2026 · O-40 · Consolidated plan for owner review**

The [five product directions](PRODUCT.md#five-agreed-decisions) and [six operating decisions](PRODUCT.md#six-operating-decisions) are agreed. **Implementation is on hold.** This draft proposes the delivery sequence, scope and checks. No code, data, permission, configuration or live deployment changes are authorized.

## Delivery order

| Phase | Priority | Deliverable | Prerequisites | Product and operating decisions |
| --- | --- | --- | --- | --- |
| 1 | Critical | Project privacy and safe inbox migration | Owner review and approval to start | P1 · D3 |
| 2 | Critical | Shared time, work schedule and independent task dates | 1 | P2 · D1, D2, D4 |
| 3 | Critical | Reliable calendars and protected fallback | 1 for retrieval and storage, 2 for workspace views | P3 · D1, D2, D5 |
| 4 | High | Synchronized Daily Focus and daily history | 1 and 2 | P4 · D1, D2, D6 |
| 5 | High | Weekly review, priorities and historical snapshots | 1 and 2 for actions, 4 for focus outcomes | P5 · D1, D2, D6 |
| 6 | High | Capacity, time blocks and meeting workflows | 2, 3 and 4, plus 5 for weekly planning | P2–P5 · D1, D2, D5 |
| 7 | Later | Trends, exports and optional assistant summaries | 1–6 and sufficient history per metric | P1, P3–P5 · D3, D5, D6 |

Use this order for one implementer. After privacy enforcement, calendar retrieval and caching can run alongside phase 2. Do not wait for calendar enhancements to deliver synchronized focus or manual weekly reviews. Withhold capacity claims until phase 6. Build retention and access checks when each store is introduced, before collecting history.

Each numbered step is a proposed work package. Split it into smaller pull requests where needed. Review the exit evidence before enabling dependent features. The definitions and defaults in [PRODUCT.md](PRODUCT.md#six-operating-decisions) apply across desktop, phone and assistant tools.

## Phase 1 · Protect private work

1. Define and test a policy matrix for project inheritance, stricter record overrides, unassigned work and moves. Enforce permissions before reads, writes, search, ranking, pagination, counts, briefs and handoffs. Keep owner access intact.
2. Replace message conversion with a linked, clean task draft. Keep the original and its reference private. Preview assistant-visible fields, support explicit subject copying and offer archiving. Save atomically and preserve import deduplication.
3. Run an owner-only dry run of [D3](PRODUCT.md#d3-guided-review-of-existing-conversions). Include completed and archived tasks. Preview counts and reasons. During the approved migration, protect strong matches before enabling assistant access. Flag weaker matches without changing visibility. Add resumable review, bulk restriction and individual confirmation before any expansion.

**Exit check.** Seed strong, weak and false matches plus private and ordinary records. Test interrupted migration, retry, rollback, dismissal and linked task cancellation. Compare IDs, content and dates before and after. No private marker, count or focus position reaches an assistant. No record is lost, duplicated or automatically rewritten to remove text. Never restore a version that bypasses the new restrictions.

## Phase 2 · Make dates mean the same thing everywhere

1. Establish [D1](PRODUCT.md#d1-workspace-time-and-travel) and [D2](PRODUCT.md#d2-working-week-and-availability) before changing tasks. Share Africa/Cairo workspace boundaries, Sunday week start and Sunday–Thursday workdays. Add configurable work periods, breaks and exceptions. Preserve explicit weekday rules. Add device-time display, secondary labels and reversible server-synced travel preferences.
2. Separate planned dates, deadlines and alerts across the editor, Today, Tasks, project timeline, Schedule, Insights and assistant contracts. Keep title-only capture. Preserve legacy due instants as deadlines with equivalent at-deadline alert behavior and delivery history. Offer reminder-only correction. Preserve compatibility with existing clients.
3. Add fixed, relative, planned-start and multiple reminders, snoozing and workday presets. Implement [D4](PRODUCT.md#d4-removing-a-deadline) consistently. Preselect removal of dependent alerts, offer conversion to future fixed times and preserve unrelated alerts. Include draft cancellation, safe Undo and explicit assistant instructions. Apply reminder retention without losing deduplication.

**Exit check.** Test a Cairo desktop and travelling phone across midnight, daylight saving gaps and overlaps, quiet hours and a return date. Thursday's next workday is normally Sunday. Tomorrow remains Friday. Verify that date-only deadlines use workspace time and timed appointments retain their instant. A Wednesday nudge must leave Friday's deadline intact. Test changes and removal with mixed, expired, delivered and snoozed alerts, concurrent edits, reopening, migration and a real closed-app phone alert.

### Phase 2B delivery order

Follow the [approved operating rules](PRODUCT.md#phase-2b-operating-rules) after 2A.

- **2B.1** delivers shared weekly templates, per-day hours, breaks and review preferences.
- **2B.2** adds manual exceptions, temporary schedules and date suggestions on 2B.1. Defer country suggestions until a reliable source is verified.
- **2B.3** adds confirmed travel mode and automatic restoration on 2B.1.
- **2B.4** combines schedule exceptions and travel behavior with weekly reminder delivery. Detailed reflections and history remain in Phase 5.

### Phase 2B acceptance criteria

- [ ] 1. Default to Sunday through Thursday for work.
- [ ] 2. Default Friday and Saturday to days off.
- [ ] 3. Allow changing working days and switching named templates.
- [ ] 4. Leave hours unset until configured.
- [ ] 5. Allow different hours by day.
- [ ] 6. Support split periods and breaks.
- [ ] 7. Reject overlapping or invalid periods.
- [ ] 8. Copy hours to other working days.
- [ ] 9. Default review to Thursday.
- [ ] 10. Keep review reminders optional and off until configured.
- [ ] 11. Apply accepted holidays over regular days.
- [ ] 12. Support vacation ranges.
- [ ] 13. Allow extra working days.
- [ ] 14. Expire temporary schedules automatically and retain history.
- [ ] 15. Skip days off and exceptions for next working day.
- [ ] 16. Keep tomorrow as the next calendar day.
- [ ] 17. Honor explicit dates.
- [ ] 18. Preserve existing routines, deadlines and meetings.
- [ ] 19. Detect zone differences without GPS.
- [ ] 20. Require travel confirmation.
- [ ] 21. Sync temporary preferences across devices.
- [ ] 22. Apply travel time only to selected routines, quiet hours and presets.
- [ ] 23. Preserve existing commitments and Daily Focus during travel.
- [ ] 24. Support automatic return and manual cancellation.
- [ ] 25. Handle daylight saving gaps and overlaps.
- [ ] 26. Reject stale simultaneous edits.
- [ ] 27. Verify keyboard access and both themes on desktop and mobile.
- [ ] 28. Upgrade an existing synthetic database safely.
- [ ] 29. Restore schedule preferences from backup.
- [ ] 30. Pass regression tests and hosted CI.

Exercise Thursday holidays, full-week vacations, postponement, completion suppression and duplicate prevention across devices before enabling weekly delivery.

## Phase 3 · Make calendar coverage explicit

1. Fetch bounded pages per selected calendar and window. Retain event starts, ends, busy status, all-day spans and recurrence identity. Handle cancellations, rescheduling and partial pages without treating missing rows as deletions. Record last complete success separately for each calendar.
2. Implement [D5](PRODUCT.md#d5-calendar-fallback-and-privacy) with protected server persistence outside normal backups. Add freshness warnings, retry, reconnect, manual clearing and revocation. Keep the server cache enabled with a 72-hour maximum. Never renew its age on restart, failed refresh or partial retrieval.
3. Offer explicit calendar selection and 7, 14 and 30-day windows with day, week and agenda views. Begin with the primary calendar and seven days. Keep provider access read-only. Add trusted-device caching only by opt-in, busy-only by default, capped at 24 hours from source success. Exclude cached private data from general service-worker responses.

**Exit check.** Test 0, 15 and 16 events, failed second page, one failing source, restart, no network and revocation. Verify transitions at 15 minutes, 1, 6, 24 and 72 hours. No automatic planning from a source aged six hours or more. At 24 hours purge the device copy and restrict server viewing to manual access. At 72 hours purge server details. Confirm independent offline expiry and reconnect invalidation.

## Phase 4 · Share the daily plan and retain outcomes

1. Persist ordered picks, workspace day, version and outcomes. Import valid current browser picks once with a preview when devices disagree. Leave previous history unavailable. Provide keyboard and touch reordering, three active slots, unlimited replacements, collapsible completions and separate chosen, planned and suggested work.
2. Support minimal offline state, pending status, safe reconciliation and cross-device refresh. Merge compatible changes. Surface true conflicts and reject stale edits across rollover. Apply phase 1 permissions to assistant reads and require explicit instructions for changes.
3. Apply [D6](PRODUCT.md#d6-focus-completion-and-review-history) from the first recorded day. Capture original picks and overall commitments, preserve events and daily outcomes, add optional wrap-up, private reflections, morning carry-forward and rescheduling. Expire detailed changes after 90 days and daily history after 12 months by default. Preserve the daily counts needed for longer-lived summaries.

**Exit check.** Complete three original picks, add two and finish one. Require 100% original and 80% overall. Verify duplicate selection, immediate Undo, removal, completion outside Today, same-day and later reopening, no selections and midnight offline. Confirm the same order on two devices and no silent overwrite. Carry-forward must not alter deadlines.

## Phase 5 · Turn weekly review into decisions

1. Add actionable Overview links in Insights. Cover overdue work, projects lacking next actions, explained health indicators, pause and correction, and private Waiting follow-up dates. Preserve direct record access and existing feed states.
2. Deliver the optional five-step review in [P5](PRODUCT.md#p5-a-weekly-review-that-leads-to-decisions). Support save and resume, skip, weekly priorities, private reflections, Thursday review by default and an optional reminder. Offer configurable reporting ranges with the rolling seven-day view retained.
3. Save review-time outcomes, period, zone, schedule and revisions. Keep completed reviews, priorities and reflections until manual deletion. Finalize Sunday–Saturday totals separately. Link current details without recalculating historical outcomes from mutable records. Enforce deletion and current access rules.

**Exit check.** Resume a review after interruption and finish twice without duplicating actions. A Thursday snapshot of 22 completions followed by two weekend completions shows 22 at review, two since and 24 at close. Reopen, rename, delete and restrict underlying records. Confirm that original outcomes remain intelligible, identifying content is removed on deletion and private details never reappear. The review must work without AI or calendar access.

## Phase 6 · Plan around real availability

1. Intersect configured work periods with breaks, holidays, vacations and merged busy intervals. Handle travel and overlapping events. Add optional estimates and avoid double counting time-blocked work. Clearly identify unavailable or incomplete inputs.
2. Integrate workload, local time blocks, conflict explanations and deadline risks into Today, Daily Focus, Schedule and weekly planning. Respect D5 freshness limits. Keep every adjustment under owner control.
3. Extend meeting preparation to any meeting with manual project correction. Offer explicit follow-up tasks, decisions and updates with a visibility preview. Never copy private meeting details automatically or write to the provider.

**Exit check.** An eight-hour workday with two two-hour meetings overlapping by one hour and a separate one-hour break leaves four hours. Two hours of planned work leave two. Test split days, unknown estimates, expired data, one partial source, weekends, travel and all-day events. No unverified free-slot claims or automatic rescheduling.

## Phase 7 · Compare history and offer private assistance

1. Add Trends and Activity while retaining detailed assistant sessions. Aggregate only comparable periods. Show original and overall focus rates, carry-forward, deadline adherence, workload, waiting time and project inactivity with sample sizes and missing-data labels. Retain aggregates for 24 months by default. Distinguish estimates from measured hours.
2. Add retention management, deletion previews and owner-only Markdown and JSON exports. Validate what remains after deletion and backup rotation. Keep GitHub and Trello snapshots distinct from historical totals and avoid productivity scoring.
3. Provide optional evidence-linked summaries and next-week suggestions. Recheck permissions before aggregating. Exclude private records, mixed totals, reflections and raw meetings. Require opt-in for derived availability and explicit instructions for changes.

**Exit check.** For daily results of 3/3, 4/5, 2/3, 3/3 and 1/2, require 13/16 overall. Empty days contribute nothing. Missing history yields no comparison. Verify exports, retention boundaries, incomplete feeds and revoked access to a previously shared project. Declining assistance changes nothing.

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

**Current handoff.** Review the seven phases, dependencies and exit checks. The first proposed deliverable after approval is a privacy policy matrix and a synthetic migration test plan. Keep the PR in draft. No application edits, merge or deployment are planned during this review.
