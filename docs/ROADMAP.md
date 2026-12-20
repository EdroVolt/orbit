# Orbit outcome roadmap

**Draft for discussion · 20 December 2026 · O-40**

Read the [product evidence and competitive research](PRODUCT.md) first. These experiments are listed in proposed order. No implementation, release date, new integration or change to live data is approved.

## What to decide in the review

1. **Privacy.** Should converting a message offer a clean task by default, or should a clearly previewed selection of fields be carried forward? Decide whether titles, notes and source links need different rules.
2. **Time.** Think of the last three reminders. How many were actual deadlines? If the answer is all three, test clearer wording before splitting the model.
3. **Continuity.** Should a phone show the desktop's choices or a deliberately different list? If priorities differ by device, keep the current behavior.
4. **Review.** Name one recurring decision the current Insights or Projects view fails to support. Without one, skip the proposed weekly review.

**Recommendation.** Start by testing conversion visibility and date comprehension using fictional examples. If only one product improvement can follow, choose independent reminders and deadlines when the owner confirms the conflict. Escalate a confirmed privacy surprise ahead of convenience work.

## Ranked opportunities

The goal is to identify a justified first action in under a minute on more working days, while keeping commitments and private information safe. These are qualitative judgments for one owner. Confidence describes the evidence for the mechanism, not demand. Effort estimates apply to a potential implementation. Small means one existing surface, medium spans several components and large changes stored state or synchronization. Risk reflects the cost of getting it wrong.

| Rank | Owner outcome | Impact | Confidence | Effort | Risk | Why here |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Know which information becomes assistant-readable | High | High on field flow, unknown on expectations | Medium | High | A mistaken disclosure is hard to undo. Check before streamlining conversion. |
| P2 | Get a nudge without creating false urgency | High | High on shared timestamp, unknown on frequency | Large | High | One choice affects reminders, ordering, filters and weekly review. |
| P3 | Recognize an incomplete schedule | High on busy weeks | High on result cap, unknown on exposure | Small for disclosure, medium for pagination | Medium | Prevent misleading availability before estimating capacity. |
| P4 | Resume the same priorities across devices | Medium to high | High on local storage, low on desired sharing | Large for sync | Medium | First test a cheaper change to Today and whether sharing is wanted. |
| P5 | Catch one neglected commitment during weekly review | Medium | Medium on coverage, low on incremental value | Small for links, medium for stored follow-ups | Medium | Use existing review views before adding maintenance. |

P1 is a guardrail across the whole roadmap. P2 and P3 address misleading signals. P4 and P5 concern continuity. Within each phase, prefer the smallest experiment that could disprove the proposal.

## Now · Establish trust

### P1 · Keep control when a message becomes a task

**Evidence.** [Editor](../src/client/features/editor/EditorModal.tsx), [work routes](../src/server/routes/items.ts) and [MCP summary](../src/mcp/mcp.ts). A saved task can carry message fields into a different visibility category.

**Options.** A short visibility warning, a clean task with a private source reference, or an explicit field preview with opt-in copying. Compare all three against today's conversion. A warning alone cannot prevent accidental copying.

**Experiment after review.** Use a synthetic message with distinct fake markers in its subject, notes and link. Ask the owner to predict what remains visible in Orbit, a copied handoff and an assistant read before saving. Compare with the actual fixture results for project-linked, unlinked, archived, cancelled and edited cases. Never send the fixture to an external assistant.

**Decision rule.** Every predicted field must match the approved policy for all five cases. Any unexpected marker takes precedence over speed. If expectations already match and the boundary is deliberate, document it and stop. Otherwise prefer explicit selection with a safe default.

**Before a future release.** Cover list, search, brief and copied handoff separately. Preserve local source traceability, import deduplication and cancel behavior. Review existing converted records separately with the owner. Do not silently rewrite or delete history.

### P2 · Distinguish reminders from deadlines

**Evidence.** [Reminder field](../src/client/features/editor/ReminderField.tsx), [date groups](../src/client/features/planner/taskDates.ts) and [push scheduler](../src/server/push.mjs) use the same timestamp. [Todoist's distinction](https://www.todoist.com/help/todoist/features/introduction-to-deadlines-in-todoist-uMqbSLM6U) suggests a useful comparison.

**Options.** Label the current combined behavior explicitly, add an optional separate alert time, or offer a lead-time preset relative to a deadline. A relative preset cannot express a reminder-only task.

**Experiment after review.** Compare paper versions using five tasks. Include a Wednesday reminder for Friday delivery, a deadline without an alert, a reminder without a deadline, an undated task and a recurring task. Ask when each will notify and when it becomes overdue. Count incorrect predictions and unnecessary fields.

**Decision rule.** Choose the simplest version that supports the owner's real examples with five correct predictions out of five. If two times are needed, preserve a one-field quick capture path. If clarity alone solves it, avoid a migration.

**Before a future release.** Establish a compatibility rule for old records with one date. Preserve existing notification behavior unless deliberately changed. Test a synthetic upgrade and rollback, midnight and zone changes, quiet hours, completion, reopening, recurring generation, duplicate suppression and older assistant clients. A reminder alone must never move a task into Overdue. Never replay an old alert.

### P3 · Make calendar coverage honest

**Evidence.** The [provider](../src/server/providers.mjs) reads one page with a 15-event limit. The [agenda](../src/client/features/planner/Agenda.tsx) expands loaded entries. These are distinct operations.

**Options.** Clarify the source and window, propagate a partial-result indicator with a link to the source, or fetch additional pages with an explicit bound. Prefer a provider continuation signal over guessing from a count of 15.

**Experiment after review.** Compare the current agenda with an annotated example under six conditions — no connection, successful empty result, exactly 15 complete events, 16 events over two pages, failed refresh and a cancelled event. Ask whether the afternoon is known to be clear.

**Decision rule.** All six states must distinguish what is known from what remains unknown. The sixteenth event must either appear or be covered by a clear partial-results notice. If the owner never checks capacity here, stop at disclosure. Retain deadline visibility when Calendar is unavailable.

**Dependency.** Defer availability calculations until event ends, overlapping calendars, all-day behavior, time zones and work hours are understood. Keep provider access read-only.

## Next · Carry decisions into the next session

### P4 · Pick up the intended work

**Evidence.** [Focus choices](../src/client/features/planner/daily.ts) are device-local for one day. [Daily briefing](../src/client/features/workspace/Digest.tsx) independently ranks tasks. These are separate hypotheses. Test them separately.

**Options.** Give a chosen task precedence over the default suggestion, offer a deliberate copy of today's picks, or share an ordered list of up to three task IDs through the owner server.

**Experiment after review.** For five workdays record how often a competing suggestion slows the first choice. For five genuine device switches count how often the same priorities are rebuilt. Compare a paper Today view with the chosen task first. Keep urgent due items visible in both variants.

**Decision rule.** Try shared state only when at least three of five switches require reconstructing the same list and the owner wants a single plan. If visual hierarchy alone helps, keep local storage. A successful sync trial restores the intended order on five of five switches without changing deadlines.

**Before a future release.** Decide which clock defines the day and what happens during simultaneous edits. Cover stale phone reconnects, temporary storage failure, completed or archived tasks, duplicate IDs and the three-item cap. A stale device must not overwrite a newer plan silently.

### P5 · Turn weekly review into a useful decision

**Evidence.** [Projects Review](../src/client/features/planner/projectReview.ts) checks for missing open tasks. [Insights](../src/client/features/planner/Insights.tsx) shows activity and current overdue work. [Inbox](../src/client/features/workspace/Mailbox.tsx) already distinguishes Waiting.

**Options.** A manual checklist across existing views, links to filtered records from Insights, or an optional revisit date for Waiting. Defer a new dashboard.

**Experiment after review.** Run two ten-minute reviews. Look at overdue tasks, projects without a next action, blocked projects with an open task, Waiting messages and decisions that imply work. For each exception choose act, defer with a reason, or dismiss. Count meaningful decisions and false alarms.

**Decision rule.** Proceed only if each review uncovers at least one previously missed commitment or saves five minutes against a recorded baseline. Stop if the checklist is sufficient. Never turn waiting messages into assistant-visible tasks automatically.

## Later · Evidence required before reconsideration

| Candidate | Revisit when | Safer first step |
| --- | --- | --- |
| Project timeline combining decisions and updates | Finding the reason for a change takes more than two minutes in three of five resume attempts | Compare a single project chronology with the current filtered histories. Preserve type and source. |
| Workload estimates and suggested time blocks | Overcommitment continues after P2 and P3, and effort estimates are practical | Compare a handwritten time budget with actual available time. Avoid calendar writes. |
| More providers or multiple accounts | A specific unsupported source causes repeated missed actions and access is authorized | Validate one read-only fixture, source identity and disconnect behavior first. |
| Proactive assistant recommendations | The owner can name a repeated decision and P1 has passed | Use a manually requested, project-scoped preview with evidence and explicit acceptance. |
| Reliability and recovery guidance | A phone misses capture or a restore drill fails | Prioritize confirmed loss or duplicate alerts immediately. Check offline retry, current snapshot and restore instructions before adding new controls. |

Keep automatic sending, transcript capture, team administration and a general-purpose database builder outside this proposal. Reopen only if the single-owner product goal changes.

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

**Ownership.** The owner chooses one problem and defines acceptable behavior. Codex can then prepare a bounded proposal, fixture tests, recovery plan and verification checklist. Review that proposal before changing the app. For any later UI work check keyboard, phone and desktop layouts, both themes, empty states and failures. For phone delivery, verify on an installed device separately from simulated tests.

**Current state.** Research and documentation only. No feature is scheduled. Keep this draft open for review and revise the ordering when the owner provides examples.
