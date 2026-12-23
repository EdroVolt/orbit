# Phase 2C.2 — Planning, deadlines and reminders

[Audit and research](PHASE-2C-AUDIT.md) · [Product decisions](https://github.com/EdroVolt/orbit/blob/063169d0a5f8b8fb3f820694fc2c1ff4136d1173/docs/PRODUCT.md) · Documentation only

Option C governs scheduling and Today. This brief carries the recommended direction through all five decisions. The exact grace period, snooze menu and retry rules below are proposed implementation defaults. Nothing here changes the application or authorizes deployment.

## 1. Separate the plan, deadline and alerts

A title alone saves a task. Show optional **Planned for**, **Deadline** and **Reminders** controls in the existing desktop panel and mobile full-screen editor. Expand only the selected control.

| Choice | Default | Effect |
| --- | --- | --- |
| Plan a day or a time | No alert | Add to that day's plan. Offer an at-start alert for a timed plan. |
| Set a deadline date | No alert | Offer 9 am workspace time. The task becomes late when the next workspace date begins, even on a short or long daylight-saving day. |
| Set a timed deadline | One visible, removable at-deadline alert | Become late after the instant passes. Removing the alert leaves the deadline. Remember an explicit opt-out on later edits. |
| Set a reminder alone | Fixed date and time | Leave the task unplanned and without a deadline. Never make it late. |
| Add multiple alerts | Label the anchor and preview the exact result | Allow fixed, at-deadline, deadline-relative and planned-start alerts. Require a time for offsets from a date-only anchor. Distinguish calendar days from working days. |

Use workspace dates for planning and preserve exact timed commitments. Show the input zone, distinguish repeated local times and explain missing times. Travel may change selected presets and quiet hours. Never move saved instants on a trip. Tomorrow after Thursday is Friday. Next working day is normally Sunday and skips closures. Explicit dates always stand.

**Editing dependencies.** Move only alerts anchored to the changed property. Resolve any pending alert moved into the past by removing it or choosing a future time. When removing a date or its required time, preselect **Remove dependent reminders** and offer **Keep as fixed reminders** with exact future times. Include dependent snoozes. Preserve independent alerts. Skip the prompt when no pending dependents exist. Confirm edits the draft, Save commits atomically and Cancel discards the draft. Undo must reject intervening changes and never replay handled alerts.

## 2. Make Today a guided plan

Keep quick capture and Daily Focus first. Follow with needs attention, today's plan and meetings, remaining deadlines, completed work and supporting information. Show the earliest three overdue deadlines before expansion. Keep unfinished plans visible as a count with a review action. On days off use a quieter presentation without hiding explicit dates, alerts or deadlines.

Assign one primary actionable row to each unfinished task, using the first applicable rule below. Other relevant labels stay on the row. Retain chronological Schedule entries and membership in each matching filter. Deduplicate combined totals by task ID.

| Order | Primary row | Rule |
| --- | --- | --- |
| 1 | Daily Focus | Manually selected, including future, overdue or unscheduled tasks. Keep deadline warnings visible. |
| 2 | Overdue | Only an expired deadline qualifies. Moving a plan cannot clear it. |
| 3 | Due today | Remaining timed or date-only deadline today. Also display any planned time. |
| 4 | Today's plan | Planned for this workspace date, even after the planned hour. |
| 5 | Unfinished plans | A prior workspace date with unfinished work. Keep the original date until an explicit edit. |
| 6 | Tasks | Everything else. Never infer a deadline from a notification. |

Review offers Today, Tomorrow, Next working day, Choose date, Remove plan, Complete, Keep for later and Add to Focus. Adding to Focus alone never moves the plan. Preview bulk changes and affected reminders before saving. Expose separate Unplanned and No deadline filters alongside planned, unfinished, Focus, deadline and completion filters. Put secondary filters in a compact menu on mobile.

**Focus boundary.** Keep three active slots, manual selection, no automatic carry-forward and no implicit edits to dates or reminders. Phase 4 owns cross-device Focus, completed pick history, optional morning planning and wrap-up, manual carry-forward and the original versus overall completion metrics. Do not report those as available now. Phase 5 owns actionable weekly reviews. Phase 6 owns workload balancing and automatic scheduling.

## 3. Respect quiet hours and explain missed reminders

Keep deadlines and notification eligibility separate. An alert may expire while the task is still on time. Never silently move the underlying commitment.

| Situation | Proposed rule |
| --- | --- |
| Server is quiet or temporarily unavailable | Keep the existing one-hour eligibility window, measured from the intended instant. Retry at the first eligible scan before expiry. No unsolicited quiet-hours override. |
| The full hour passes without submission | Record a missed alert. At next active use show one private, dismissible in-app summary with Review and Reschedule. No burst of catch-up pushes. |
| The phone is offline after provider acceptance | Record submission, not confirmed display. Bound provider lifetime by the remaining window and the existing 15-minute maximum. Never infer a missed alert from an absent receipt. |
| The task is completed or the alert superseded | Cancel pending work. Recheck immediately before dispatch. Omit obsolete alerts from the actionable summary. |
| Clock or travel settings change | Evaluate quiet hours in the selected zone. Do not restart the grace period or rewrite fixed instants. |

For example, an 8:30 am reminder can still go out when quiet hours end at 9 am. An 8 am reminder reaching that same boundary has expired. Surface it once inside Orbit. If one device received a successful submission, avoid claiming the whole reminder was missed.

## 4. Coordinate devices without duplicating alerts

Keep task delivery per subscribed device and weekly review delivery owner-wide. Identify the logical occurrence separately from the device and timestamp spelling. Normalize equivalent instants and retain legacy delivery mappings. Store a reservation before sending. Release only the matching reservation on a definite retryable failure. Retire invalid endpoints. On uncertain provider results, mark delivery unknown, avoid blind automatic repeats and allow a deliberate retry. This favors fewer duplicates at the cost of potentially missing an alert.

Snooze only the selected occurrence. Offer 15 minutes, one hour, tomorrow at 9 am, next working day and custom time. Show the resulting time and zone before saving. A snooze creates one shared future occurrence and suppresses remaining pending attempts for the original. Keep its dependency for removal decisions. Do not move sibling alerts, plans or deadlines. Already submitted pushes cannot be recalled.

Use server revisions for snooze, edit and completion. Offline actions remain visibly pending until acknowledged. Reject stale actions and refresh instead of reviving completed work. Completion anywhere suppresses pending reminders after sync. Reopening may restore only future eligible alerts. Keep notification text generic and check current access before opening a task.

## 5. Preserve existing tasks and assistant permissions

- Map each legacy due instant to a timed deadline plus equivalent at-deadline behavior. Preserve IDs, exact instants, completion, links, restrictions and delivery history. Offer a reversible reminder-only correction without inferring intent from notes or inbox content.
- Preserve title-only and offline capture. An omitted field on an older client must leave new state intact. Reject ambiguous destructive legacy changes with an actionable conflict. Never silently discard alerts.
- Keep assistant reads project-scoped and filtered. Keep private reminder details, snoozes and delivery logs out of general briefings. Apply the same dependency checks to authorized explicit instructions. Ask for clarification when the target or removal choice is ambiguous.
- Retain delivery details for 90 days by default under the approved retention policy. Keep the minimum deduplication state needed to prevent replay. Reconcile reservations and later deliveries before enabling dispatch after restore.

## Acceptance scenarios for the next implementation

These are proposed tests, not results. Use synthetic fixtures and simulated transports first.

| Case | Expected result |
| --- | --- |
| Title only, plan only, deadline only, reminder only | Four valid tasks. Only the deadline can become overdue. |
| Sunday plan, independent Wednesday reminder, Friday deadline | Snoozing Wednesday and moving Sunday leave Friday unchanged. Removing Friday preserves the independent snooze. |
| Same example with a deadline-relative snooze | Removal defaults to removing it. Fixed conversion previews the future instant. Cancel, Save, Undo and conflicting edits behave safely. |
| Planned 10 am, observed at 11 am and next workspace midnight | Still planned today at 11. Unfinished at rollover. No automatic move or overdue warning. |
| Focus task overdue and planned today | One primary row with an overdue label. Each relevant filter finds it. Combined count is one. |
| Thursday wrap into a Friday deadline and Sunday holiday | Friday remains due. Next working day suggests Monday. No automatic Focus selection. |
| Cairo midnight, daylight-saving changes and travel | Date-only deadline rolls at the next workspace date. Timed commitments keep their instants. |
| Quiet window ends at elapsed 59:59 or 60:00 | First is eligible. Second appears in the missed summary once. No backlog burst on restart. |
| Two devices snooze concurrently, then one completes | One accepted revision. Stale requests cannot reactivate the task. Unrelated alerts survive snooze. |
| Provider timeout, definite rejection, equivalent offsets, restart | Unknown status is distinct from rejection. Equivalent instants never create a second logical dispatch. |
| Upgrade, old-client edit, reopen and restored snapshot | No lost fields, repeated delivered alerts or changed IDs. Compare historical delivery records before dispatch. |
| Linked private task and assistant requests | No inbox metadata, unauthorized reads, writes or inflated counts. Explicit permitted edits follow owner rules. |

## Sequence after review

1. **2C.3** Prototype capture, editing, Today and unfinished-plan review at desktop and mobile widths. Include keyboard, themes, quiet hours, conflicts and empty states.
2. **2C.4** Design versioned contracts, occurrence identity, delivery state and a reversible migration. Rehearse upgrades and restore on disposable databases.
3. **2C.5** Finalize acceptance tests and implementation slices. Establish compatibility and permission checks before enabling writes. Validate read surfaces before turning on new delivery behavior.
4. Keep production and physical closed-phone delivery verification separate. Do not claim device delivery from a provider acknowledgement.
