# Orbit product strategy and audit

**20 December 2026 · Five product decisions agreed · Implementation pending review · O-40**

Baseline [fcbd0e7](https://github.com/EdroVolt/orbit/tree/fcbd0e759187f75dc6ce91d097a0f29b8f27745d) · [Proposed roadmap](ROADMAP.md)

## Product direction

Keep Orbit a private work hub for one person moving between a computer, a phone and coding assistants. Its most useful promise is simple. **I can see what needs my attention, decide what to do next and pick up the same work later without reconstructing the context.**

Keep quick capture as simple as entering a title. Planning, reminders, reviews and assistant help remain optional. Preserve the existing design, desktop side panels, mobile details and keyboard access.

The strongest reason to keep using Orbit alongside email, calendars and code hosting is the connection between a task, its project, the decisions behind it and a deliberately shared handoff. The source tools remain authoritative for conversations, events and repository status.

## Five agreed decisions

The owner chose Option C for each finding. P1–P5 identify product decisions throughout both documents. Numbers are identifiers, not release dates. These describe the intended experience. The audit below records what exists today.

### P1 · Project-based privacy

The owner can see their work on their own devices. Project privacy controls what connected assistants can see and change.

| Record or action | Agreed behavior |
| --- | --- |
| Original inbox message | Always private, including sender, original notes and source link. Keep the original when creating a linked task. Offer to archive it. |
| New inbox-derived task | Start with clean fields and an optional copy-subject action. Keep the private reference separate. Unassigned tasks from the inbox default to private. Preview visibility before saving. |
| Tasks, decisions and updates | Inherit the project's setting. A record may be more restrictive. A private project always wins. Regular standalone tasks retain assistant access unless marked private. |
| Move or change of visibility | Warn before expanding access. Preserve individual restrictions. Review existing records separately without automatically reclassifying them. |
| Assistant tools and handoffs | Enforce access on the server before searching, ranking, counting, summarizing or writing. Exclude restricted records from assistant-facing exports, including indirect clues such as hidden focus positions. |

### P2 · Independent dates and reminders

**Planned for** means when to work. **Deadline** means when delivery is due. **Reminders** mean when to send an alert. Each is optional. Missing a planned day prompts rescheduling. Only a missed deadline creates overdue work. Date-only deadlines run through the end of the local day.

Support multiple fixed alerts, deadline-relative alerts and snoozing. Moving a deadline moves only relative alerts. Completing a task cancels pending notifications. Reopening restores only future ones. Preserve quiet hours and deduplication. A title alone must still be enough to capture a task.

For example, plan a report for Wednesday, request a Wednesday morning nudge and keep Friday at 5 pm as the deadline. Thursday's briefing can suggest replanning without reporting a missed delivery.

### P3 · Reliable calendar planning

Read selected calendars over 7, 14 or 30 days. Retrieve additional pages within safe limits, retain start and end times and distinguish complete, partial, stale, refreshing, disconnected and unconfigured states. Show last success and manual refresh. Retain clearly marked previous results through temporary failures and clear affected data on disconnect or loss of access.

Offer day, week and agenda views, local time blocks, conflict warnings and optional task estimates. Use working hours, breaks and merged busy intervals for capacity. Flag missing estimates and unknown coverage. Each meeting can open project preparation and lead to a manually created task, decision or update. Calendar details stay private. Sharing even derived availability with assistants requires opt-in. Keep provider access read-only and leave rescheduling to the owner.

### P4 · One Daily Focus across devices

Share up to three active priorities in owner-selected order. Show completed picks and retain their history when replacements are added. Distinguish chosen priorities, other planned work and suggested next tasks. Keep urgent warnings visible without duplicating rows. Selecting a task never moves a deadline.

Support offline edits with visible pending status and safe conflict handling. Offer an optional morning review of unfinished picks with carry forward, reschedule and skip actions. Never move them automatically. Show capacity when supported by P3. Assistants may suggest and read permitted picks. Changing the plan requires explicit instruction.

### P5 · A weekly review that leads to decisions

Keep one Insights destination with **Overview**, **Weekly review**, **Trends** and **Activity**. Preserve detailed assistant sessions and existing feed links. Each metric should open its supporting records. The optional review should take about 5–10 minutes and resume after an interruption.

1. **Reflect** on verifiable work and optionally record a private reflection.
2. **Resolve** unfinished commitments by completing, replanning, explicitly changing a deadline, deferring, breaking down, archiving or skipping.
3. **Review projects** using explainable, correctable indicators for progress, inactivity, risk, blockers, missing next actions, paused and completed work.
4. **Follow up** on Action and Waiting messages with private revisit dates. Never send a message automatically.
5. **Plan** next week's outcomes against known commitments and capacity. Weekly outcomes can span several tasks. They do not replace the three daily picks.

Allow a configurable week start and optional review reminder. Preserve completed reviews, actions, selected highlights, priorities and historical metrics. Show comparisons only with adequate history. Keep personal reflections private. Optional assistant summaries must cite authorized records. The whole review works without AI, productivity scores or tracking conversations.

## Evidence and limits

The audit compares [the planned daily workflow](PLAN.md) with all eleven [route components](../src/client/routes), shared client features, server behavior, tests and the six official product references below. I ran 52 focused tests across 15 workflow test files. These test deterministic behaviors. They cannot establish how often the owner experiences friction. No production inbox, transcripts, usage analytics or device history were sampled. No paid competitor accounts were exercised.

**Current** describes the audited implementation. **Risk** describes a plausible consequence. **Agreed** describes the target. Delivery order, engineering choices and acceptance thresholds are proposals. No application work is authorized. The methods come from [PM Skills](https://github.com/phuryn/pm-skills/tree/9af7bfd0bc47fdad43c2eaa7a43cd13918e7aaef), adapted to one owner without fabricated reach, satisfaction or revenue estimates.

## A day in the current app

Consider a fictional request to review a release by Friday. On Tuesday the owner converts the message, asks for a Wednesday reminder and chooses the review for Daily Focus on a computer. At lunch they check their phone. On Thursday they ask an assistant to resume the project.

| Moment | What the implementation does | What could go wrong |
| --- | --- | --- |
| Convert the request | The editor changes the draft kind and retains existing fields. Saving makes it a work record. | Notes appropriate for a private message may be inappropriate in a later assistant summary. |
| Ask for a Wednesday nudge | The task editor writes the reminder to the same field used by deadline filters and push. | By Wednesday afternoon the task can look late even though delivery is due Friday. There is no independent pair of times here. |
| Reopen on a phone | Tasks come from the server. Focus IDs live in this browser's storage for the local day. | The task exists, but the choice to work on it may need to be made twice. |
| Find an hour | Schedule combines deadlines and a bounded set of upcoming events. | A gap in the displayed list does not establish availability. |
| Resume later | Project detail, meeting preparation, copied handoffs and assistant briefs use different selections of work. | The newest title may be less useful than the decision that explains the next step. |

This example illustrates the code paths. No incident was observed. The highest-value research question is where the owner actually leaves Orbit to check another tool or reconstruct a choice.

## Existing feature audit

Each recommendation keeps the current visual design and interaction model as the baseline. Priority IDs refer to the [roadmap](ROADMAP.md).

| Area | Current value and evidence | Recommendation and trade-off |
| --- | --- | --- |
| [Today](../src/client/routes/TodayPage.tsx) | [Daily Focus](../src/client/features/planner/DailyFocus.tsx) allows three chosen tasks. [Briefing](../src/client/features/workspace/Digest.tsx) separately picks the first ranked open task. Up next, recent activity and project and inbox previews add context. | **Simplify.** Let chosen work lead. Keep overdue warnings independently visible. Test a case where the suggested task differs from the chosen one before changing layout. P4 |
| [Schedule](../src/client/features/planner/Agenda.tsx) and [meeting prep](../src/client/features/planner/meeting.ts) | Current week and rolling week views, compact and expanded rows, project matching and manual correction. Preparation scopes tasks, decisions and blockers to a project. | **Improve.** Separate the count of loaded rows from source coverage. Retain explicit correction for ambiguous matches. P3 |
| [Tasks](../src/client/routes/TasksPage.tsx) | Quick entry, open and completed work, five deadline groups, priority, linked projects and reminder presets. Earlier today counts as overdue. | **Improve.** Separate the commitment from the alert. Keep date-free capture and avoid requiring estimates. P2 |
| [Inbox](../src/client/features/workspace/Mailbox.tsx) | Source and text filters, Action, Waiting, FYI, category overrides, archive, restore, bulk FYI archive and age-based purge. Saved messages have a reading view and explicit conversion. | **Improve.** Make the transition to assistant-readable work understandable. Add private revisit dates for Waiting. P1, P5 |
| [Projects](../src/client/features/planner/Views.tsx) | List, board, timeline and review. [Review](../src/client/features/planner/projectReview.ts) identifies active projects without an open task. | **Keep.** A project with one indefinitely blocked task passes the current test. Explain why a project needs attention without assigning a score. P5 |
| [Project detail](../src/client/routes/ProjectDetailPage.tsx) | Markdown notes and linked tasks, decisions and updates. [Copyable handoff](../src/client/features/planner/handoff.ts) shows up to five recent titles per kind and discloses omissions. | **Keep.** Test whether one explicitly chosen next action improves resumption. Preserve the preview and clipboard fallback. |
| [Decisions](../src/client/routes/DecisionsPage.tsx) and [Updates](../src/client/routes/UpdatesPage.tsx) | [Shared history](../src/client/features/workspace/HistoryList.tsx) supports text, source and project filtering. Decisions preserve reasons. Updates record progress. | **Consolidate retrieval only.** Try one project-scoped timeline on paper. Preserve separate record types, filters and direct destinations. |
| [Assistants](../src/client/features/workspace/Sessions.tsx) | Session timing and project filters complement explicit work updates. [Suggestions](../src/client/features/planner/Suggestions.tsx) can start a follow-up from an update. [MCP](MCP.md) supports scoped work and excludes message records. | **Keep.** Distinguish session activity from delivered outcomes. Do not collect prompts or infer completion from elapsed time. P1 |
| [Insights](../src/client/features/planner/Insights.tsx) | Weekly completed tasks and decisions, current overdue work and paged detail. GitHub and Trello monitoring has partial and stale states. | **Improve.** Test a weekly review that leads to a next action. Keep current overdue stock distinct from weekly completions. Never equate a limited PR sample with full repository health. P5 |
| [Connections](../src/client/features/connections/ConnectionsView.tsx) | Read-only feeds, last successful refresh, manual sync, calendar controls and assistant setup. [Provider access](PROVIDERS.md) varies by account and permissions. | **Simplify recovery.** Link stale data to its existing recovery control. Validate access before treating a connector as usable. Prioritize reliable reads over new providers. P3 |
| [Settings](../src/client/routes/SettingsPage.tsx) | Profile, push setup and test, draft recovery, [routines, quiet hours and snapshot status](../src/client/features/planner/Controls.tsx). | **Consolidate guidance.** The [README](../README.md) places recurring tasks and quiet hours under Connections. The controls are in Settings. Align onboarding and documentation after review. |
| [Navigation and capture](../src/client/app/RootLayout.tsx) | Command palette, responsive navigation, light and dark appearance, [task and message details](../src/client/features/editor/EditorModal.tsx) and change-discard protection. | **Keep.** Benchmark opening, editing and returning to a filtered list with keyboard and thumb. Check focus return and retained filters before adding shortcuts. |
| [Installed app](../public/sw.js), [offline recovery](../src/client/features/planner/Recovery.tsx) and [push](PUSH.md) | Text or link share preview, offline task queue, retry and rejected drafts. [Capture IDs](../src/server/routes/items.ts) prevent duplicate inserts. Reminders depend on the running host. | **Protect.** Verify a closed-app alert and reconnect on a real phone. A queued draft is device-local and stored in plaintext. Keep explicit save and never imply the entire workspace is offline. |
| [Search and continuity](../README.md) | Optional local semantic ranking uses the newest 300 records and first 512 characters. Seven daily snapshots cover local data, with separate credential recovery. | **Keep.** Show scope when a search may be incomplete. Treat snapshot freshness and tested recovery as separate facts. Never use live private data in a demo. |

**Removal decision.** No evidence supports removing a route. The first candidate to retire is the competing start suggestion when a manual focus exists. Keep it when focus is empty. Remove it only if a comparison shows faster selection without more missed urgent work.

## Three constraints that change the roadmap

1. **Visibility follows record type.** [Conversion](../src/client/features/editor/EditorModal.tsx) changes the draft kind. The [write and work routes](../src/server/routes/items.ts) preserve fields and select work by kind. [MCP summaries](../src/mcp/mcp.ts) can include up to 800 characters of notes. A saved converted task can therefore be eligible for a later assistant read. This does not establish that any content was transmitted. Use a synthetic marker to test the boundary.
2. **One timestamp has two jobs.** [Remind me](../src/client/features/editor/ReminderField.tsx) edits the value used in [briefing rank](../src/shared/brief.ts), [task filters](../src/client/features/planner/taskDates.ts) and [push eligibility](../src/server/push.mjs). Relabeling alone can clarify current behavior but cannot express two different times. Preserve existing alerts through migration.
3. **A week can be partial.** The [calendar reader](../src/server/providers.mjs) requests one page of up to 15 primary-calendar events over seven days and emits starts. [Sync](../src/server/sync.ts) holds meetings in memory. Expanding the display cannot fetch omitted events. Accurate availability would also require end times, overlaps, working hours and explicit treatment of all-day events.

## Competitive research

The relevant alternative is often the owner's existing calendar plus email and a short list. Compare the effort needed to take the next action with that baseline. Four planners are close substitutes. Linear and Notion are adjacent references for project continuity. Commercial models describe how vendors package the workflow, not purchasing advice. Links lead to vendor documentation and pricing checked for this audit.

| Product and audience | Documented strength | Implication for Orbit |
| --- | --- | --- |
| [Sunsama](https://help.sunsama.com/docs/getting-started/basics/daily-planning-the-basics/) · guided daily planning · [trial and paid plan](https://www.sunsama.com/pricing) | A planning routine checks predicted workload against a chosen finish time. | Test a short check before accepting another focus task. A required ritual could make quick capture slower. |
| [Akiflow](https://product.akiflow.com/help/articles/5284502-your-inbox) · people consolidating inputs · [trial and subscription](https://akiflow.com/pricing) | Inbox items can be planned into a precise slot or a broader period. | Test a lightweight revisit choice for Waiting. Preserve the distinction between a private message and a task. |
| [Todoist](https://www.todoist.com/help/todoist/features/introduction-to-deadlines-in-todoist-uMqbSLM6U) · flexible task lists · [free and paid tiers](https://www.todoist.com/pricing) | A fixed deadline can coexist with a working date. | Distinguish scheduling concepts. Start with the actual Orbit conflict between a nudge and a deadline. Keep the planned day optional. |
| [Motion](https://www.usemotion.com/help/time-management/auto-scheduling/reference-auto-scheduling/how-auto-scheduling-works-behind-the-scenes) · automatic planning · [trial and paid plans](https://www.usemotion.com/pricing) | Scheduling accounts for task constraints and flags deadline risk. | Borrow an explanation of risk. Automatic calendar changes would exceed current read-only scope and rely on missing inputs. |
| [Linear](https://linear.app/docs/initiative-and-project-updates) · project teams · [free and paid seats](https://linear.app/pricing) | Structured health updates and reminders expose projects overdue for an update. | Try a solo exception list. Recurring status reports could add work with no second reader. |
| [Notion](https://www.notion.com/help/relations-and-rollups) · configurable workspaces · [tiered plans](https://www.notion.com/pricing) | Relations link databases and rollups summarize related information. | Use existing project links to assemble context. Avoid making the owner maintain a general database schema. |

**Strategic choice.** Generic task entry, dashboards and automated calendars are widely available. Orbit should earn its place by making a private signal actionable and a project easy to resume with chosen context. If the owner already plans comfortably in another calendar, preserve that workflow and concentrate on trustworthy handoffs.

## How to tell whether this helps

Proposed primary measure is the **share of sampled workdays with a clear first action**. Count a day when the owner identifies one actionable task and its reason within 60 seconds of opening Orbit, without consulting another app. Divide by sampled days with work to choose. Exclude days off and empty days, and report exclusions. Record raw counts alongside the ratio.

Use a private five-day baseline and five comparable trial days. Record elapsed time, whether another source was needed, false overdue flags and unexpected visibility. Use no names, titles, message content or background telemetry. A gain bought with a missed real deadline, a duplicate alert or unintended disclosure fails. Small samples guide a personal decision, not a population claim.

**Next review.** Check the proposed [implementation order and release criteria](ROADMAP.md), especially migration defaults, how a shared day is defined and what should happen to historical reviews after privacy changes.
