# Phase 2C.1 — When to work, when work is due and when to notify

**Research and decisions · O-55 · 22 December 2026.** This audit compares [main at fcbd0e7](https://github.com/EdroVolt/orbit/tree/fcbd0e759187f75dc6ce91d097a0f29b8f27745d) with [the integrated candidate at 6ef4b5d](https://github.com/EdroVolt/orbit/tree/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f). The running installation was not inspected. Findings describe source and synthetic observations. No migration, design change or release action is included.

See the [Phase 2C.2 decisions and acceptance checks](PHASE-2C-DECISIONS.md) for the follow-up to this audit.

## The user problem

Imagine a proposal due Friday at 3 pm Cairo time. You intend to work on it Sunday and want a Wednesday morning reminder. In Orbit, choosing Wednesday under **Remind me** changes the task's only timestamp. A moment after Wednesday's reminder, the proposal looks overdue. Friday disappears from the project deadline list, and an authorized assistant can report a missed commitment two days early. Clearing the reminder also clears the date.

**Recommendation.** Keep title-only capture. Let owners independently answer “When will I work on this?”, “When must I finish?” and “When should Orbit notify me?”. Show one compact summary in the task panel. Expand controls only when needed. A reminder-only task should never contribute to deadline counts.

## What the code does

Both versions connect the [main editor](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/client/features/editor/ReminderField.tsx) and [candidate editor](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/editor/EditorFields.tsx#L112-L115) to a single optional `due` string. The [main briefing](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/shared/brief.ts) and [main sender](https://github.com/EdroVolt/orbit/blob/fcbd0e759187f75dc6ce91d097a0f29b8f27745d/src/server/push.mjs) already interpret that value as both a deadline and a notification trigger. The candidate adds shared workspace boundaries, travel and working-day choices, privacy controls and separate weekly reviews. The task field still serves both purposes.

| Surface | Candidate behavior | Consequence for 2C |
| --- | --- | --- |
| [Capture and contracts](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/shared/contracts.ts) | Quick capture accepts a title. Task dates accept an empty value or an offset-bearing date-time. | Keep capture immediate. A date alone needs its own representation. Midnight is a real time. |
| [Task editor](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/editor/ReminderField.tsx) | Manual date and time, short offsets, day presets, next working day, next week and Clear replace the same value. Ambiguous local times offer a choice. Travel can change personal presets while work suggestions use workspace time. | Show the affected field, zone and resulting date before saving. Preserve custom times on days off. |
| [Today and briefing](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/shared/brief.ts#L55-L89) | Open tasks rank overdue, due today, high priority, then other. A timestamp earlier than now is already overdue, even today. | A planning slip or a dismissed nudge should never imply a missed deadline. |
| [Task filters](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/planner/taskDates.ts) and [projects](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/planner/Views.tsx#L79-L90) | Overdue, Today, Next 7 days and No date use the deadline value. Project deadlines include dated open project tasks. | Distinguish “No deadline” from “Unplanned”. Keep project commitments independent from reminder timing. |
| [Schedule](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/planner/schedule.ts) and [Insights](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/planner/Insights.tsx) | Schedule combines calendar events and open, unarchived task deadlines. Insights reports current overdue work. | Label plans separately from commitments. Prevent duplicate rows and inflated counts for a task with several alerts. |
| [Daily Focus](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/planner/DailyFocus.tsx) and [routines](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/server/routines.mjs) | Focus is a separate daily selection. Routines generate tasks with timed due values. | Keep Focus independent. Preserve existing routine occurrences and rules during migration. |
| [Linked inbox tasks](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/client/features/editor/linkedTask.ts) and [assistant tools](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/mcp/mcp.ts) | Linked drafts carry the same date field. Authorized assistant operations use due timestamps and summaries. | Update both creation paths. Preserve owner access checks, inbox exclusions and project filtering. Keep personal reminder details private by default. |
| [Service worker](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/public/sw.js#L135-L173) | Task notifications use generic text and open or focus Orbit. Weekly reviews route to Insights. | The current “task due” copy would be misleading for an early reminder. Use neutral copy. Resolve the intended task only after access checks. |

## Delivery and failure modes

The [candidate sender](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/server/push.mjs#L153-L236) scans about every 30 seconds. It checks each subscription for unfinished tasks from the due instant until just before one hour later. Muting skips a scan. A push has a 15-minute provider lifetime. That lifetime applies after submission and is separate from the one-hour eligibility window.

For tasks the delivery record consists of a subscription endpoint and a tag derived from the task ID and exact due string. Orbit records success after the sender resolves. An expired endpoint can be removed. An uncertain failure can lead to another attempt. The [weekly review path](https://github.com/EdroVolt/orbit/blob/6ef4b5d8aaec5c9cd9fff136602a54c1edba7d2f/src/server/weekly.ts) instead reserves an occurrence before dispatch and favors a single device. Preserve that distinction unless the owner deliberately changes it.

### Synthetic observations

Node 24, isolated detached copy of 6ef4b5d, in-memory SQLite, simulated clock and fake subscription and sender. No provider calls. The 16 existing tests in push, task-dates, brief and weekly passed. Additional one-off probes below used a task at 2027-01-07 13:00 UTC. They characterize current behavior and are not permanent CI tests.

| Scenario | Observed | Risk or next check |
| --- | --- | --- |
| Briefing at due time plus 1 ms | Task counted late | High. Reminder-only work distorts urgency. |
| Save a bare calendar date through the work patch validator | Rejected | High. Date-only tasks need a compatible contract. |
| Scan twice, complete, reopen with the same value on the same endpoint | One send attempt total after success | Preserve this protection when introducing multiple alerts. |
| After success, replace 13:00 UTC with 15:00 +02:00 on the same ID | Both values represent one instant. The second string passed validation and caused another dispatch in the fixture. | High. Use stable occurrence identity. During upgrade, check historical tags before changing timestamp formatting. |
| Mute through the entire window | Eligible at 59 min 59.999 s, excluded at exactly 60 min | High. A reminder can silently expire during quiet hours or downtime. Decide when to defer and when to show a missed reminder. |
| Simulate timeout, then scan again | Two attempts with the same tag | Provider acceptance is uncertain. Two attempts do not prove two visible notifications. Define retry semantics per channel. |
| Seed an unfinished task with archived set | Sender attempted dispatch and briefing counted it late. Schedule excludes it by inspection. | Conditional. Verify whether real task workflows can create this state before treating it as a user-facing defect. |

Further failure cases worth automating include a task completed while another device is being notified, subscription rotation, concurrent edits, and restoring a snapshot older than the latest delivery. A successful provider response does not establish that a phone displayed a notification.

## Competitive research

The comparison focuses on personal planning across devices. Sources are first-party guides, not hands-on competitor tests. Feature availability can vary by plan, OS and account. An undocumented behavior is unknown. No market-share or pricing assumptions are needed for this decision.

| Product | Documented pattern | What to borrow | Limit or trade-off for Orbit |
| --- | --- | --- | --- |
| Todoist | [Dates and deadlines](https://www.todoist.com/help/todoist/features/introduction-to-deadlines-in-todoist-uMqbSLM6U) distinguish scheduled work from a fixed cutoff. [Reminder settings](https://www.todoist.com/help/todoist/features/introduction-to-reminders-9PezfU) cover automatic relative alerts and multiple custom alerts on Pro and Business. | Place work and deadline dates side by side. Name the anchor of every relative alert. | An offset relative to the scheduled time can surprise someone expecting a deadline alert. Avoid an unlabeled default. |
| TickTick | [Multiple reminders and notification actions](https://help.ticktick.com/articles/7055782395743567872) include snoozing. [Constant Reminder](https://help.ticktick.com/articles/7374017550633402368) adds persistent alarms. | Let one task hold more than one alert. Make snooze act on the selected occurrence. | Persistent alarms increase interruption cost. Defer them and avoid promising native alarm behavior from a web app. |
| Things 3 | [Scheduling](https://culturedcode.com/things/support/articles/2803579/) distinguishes the date to begin from the date to finish. [Reminders](https://culturedcode.com/things/support/articles/2803585/) offer short snoozes and next-day deferral. | Make Today useful before a deadline. Keep quick actions short. | A start date alone cannot express several independent notifications. Keep the full list in task details. |
| Microsoft To Do | Separate [Add due date and Remind me](https://support.microsoft.com/en-us/todo/add-due-dates-and-reminders-in-microsoft-to-do) controls, with presets and a Planned list. | Use familiar labels and preserve quick entry. | Orbit also needs to distinguish a work plan from a hard commitment. A list name alone cannot convey both. |
| Apple Reminders | [Date-only notifications](https://support.apple.com/en-us/102484) default to a configurable 9 am. [Early reminders](https://support.apple.com/en-euro/guide/iphone/iphec7a1de82/ios) can precede the scheduled time. | Allow a visible, configurable day-level alert time. | The notification hour must never determine when an all-day deadline becomes late. |

**Best fit for Orbit.** Combine the planning distinction from Things and Todoist, the simple entry controls from Microsoft, the alert list from TickTick and the separation of date and notification hour from Apple. Orbit already knows the workspace week, exceptions and travel settings. Use these to explain exactly why Thursday's “Tomorrow” is Friday while “Next working day” normally means Sunday. Never silently shift a Friday deadline to Sunday.

## Decision brief for Phase 2C.2

### Preserve the agreed behavior

The [roadmap](https://github.com/EdroVolt/orbit/blob/063169d0a5f8b8fb3f820694fc2c1ff4136d1173/docs/ROADMAP.md) and [decision D4](https://github.com/EdroVolt/orbit/blob/063169d0a5f8b8fb3f820694fc2c1ff4136d1173/docs/PRODUCT.md#d4-removing-a-deadline) already establish the following constraints.

1. Map legacy due instants to equivalent timed deadlines and at-deadline alerts. Preserve delivery history, old-client compatibility and a way to correct reminder-only intent. Never infer intent from private text.
2. Support fixed alerts, deadline-relative alerts, planned-start alerts, multiple reminders and snooze. Moving a date affects only dependents. Offer a resolution for a pending alert recalculated into the past.
3. On removing an anchor with pending dependents, preselect **Remove dependent reminders** and offer **Keep as fixed reminders** with exact future times. Include pending dependent snoozes. Keep independent reminders. Skip the dialog when nothing depends on that date.
4. Confirmation changes the draft. Save commits. Cancel leaves stored data alone. Undo must guard against newer edits. Preserve expired and delivered history without replay. Apply the same rules to assistant commands and planned-time removal.

### Recommendations at the time of the audit

| Priority | Decision | Proposed starting point |
| --- | --- | --- |
| 1 | New deadline defaults | Show a removable at-deadline reminder for new timed deadlines to preserve familiar behavior. For date-only deadlines, show an optional 9 am workspace reminder, initially off. Mark late only on the next workspace date. |
| 2 | Today and overdue | Show planned work and actual due work with distinct labels. Count each task once. A missed plan can be rescheduled without becoming overdue. |
| 3 | Quiet hours and expired alerts | Defer within a visible grace window. After expiry show one private missed-alert summary instead of replaying a backlog. Agree the window before coding. |
| 4 | Device delivery and snooze | Preserve per-device task delivery initially. Share snooze and completion across devices. Never promise recall of pushes already submitted. |
| 5 | Compatibility and privacy | Require explicit edits to change reminder lists. An old client's title edit must preserve new fields. Require clarification for an ambiguous assistant request and exclude private reminder details from summaries. |

**First review scenario.** Plan a proposal for Sunday, remind on Wednesday and set a Friday deadline. Snooze Wednesday, move only the plan, then remove the deadline. The snoozed independent alert must survive. Repeat with a deadline-relative alert to verify the agreed removal choice. Check the editor, Today, project view, assistant summary and delivery history after each operation.

The decision brief records the subsequent review. Prototyping, implementation, production measurements and physical phone testing remain separate.
