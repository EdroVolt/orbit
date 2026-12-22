# Phase 2A–2B acceptance and release safety review

## O-53 · Phase 2B.5 verification

**The continuity blocker is resolved in the synthetic candidate. Release approval remains pending.** The O-52 evidence below describes the original failure. Its 2A check 4 and all three additional weekly scenarios now pass. The original 2A wording remains unavailable. This rerun uses the reconstructed scope.

- Changing the reporting boundary now moves each record with its nominal review weekday in the same transaction as the setting. Closure adjustments and postponements do not change its identity. No schema upgrade is required. Older conflicting entries favor completion, then the furthest postponement, retaining reservations for the same target. Legacy keys are interpreted using the configured review weekday because they lack historical weekday metadata.
- The three standalone cases now report zero duplicate claims and run during the standard test suite. review-continuity also exercises all seven starts, reverse edits, stale settings and review actions, two database connections, delayed rejection, a subsequent independent week, mixed legacy records, backup and reopening, and forced transaction rollback. A private reservation identifier lets a definite rejection release its own batch after a settings edit.
- Repeated the synthetic upgrade, two backup checks, isolated restore and baseline rollback. Repeated the Chrome reproduction with Enter. The completed status survived the Sunday to Monday change while the reporting end moved from December 26 to 27. Desktop and mobile widths (1224, 375 and 390 px) retained completion in both themes including a mobile reload. Other UI evidence below comes from prior feature checks.
- Keep the rollout and recovery precautions below. Before reverting to older software, pause delivery, preserve a verified snapshot and reconcile any intervening claims. The older candidate still has the week-change bug. The activation visibility observation remains separate. Physical push delivery, Neon and final integrated release approval remain outstanding.

## Original O-52 review

**O-52 · Historical release hold.** Reviewed #48 at af6fa8f60b938a0384959d55024aea8005ae3689, including #44–47. This review adds tests and a release probe only. All fixtures were synthetic. No production access, delivery, backup, migration or deployment took place.

## Release blocker — a week-start edit can repeat a review

A review due Thursday 7 January 2027 at 15:00 Cairo has a Sunday period key of January 3. Changing the week start to Monday 30 seconds after the due time produces a January 4 key for the same Thursday. In src/server/weekly.ts lines 36–49 and 144–162, lookup and reservation depend on that period key. The preference save in src/server/workspaceTime.ts lines 92–103 leaves the prior ledger under the old key.

Run `node scripts/phase2-release-gate.mjs` on Node 24. It uses real handlers with in-memory SQLite and exits 1 on this candidate. Run it separately from `npm run check`. A passing regression suite alone cannot clear this release.

| Before changing week start | Required | Observed |
| --- | --- | --- |
| Already reserved | No second claim | One new claim, although a repeat scan before editing returned none |
| Completed | Stay complete and silent | Reopened, one new claim |
| Postponed to Friday at 15:00 | Only Friday remains | Two rows and one new claim at the original time |

These are three failures with one cause. A claim authorizes dispatch. No external push was sent. Chrome independently reproduced the visible reset with New York workspace time and a Cairo trip. Completing December 24 at 15:00 in the December 20–26 week, then switching to December 21–27, restored “Mark reviewed” for that same Thursday.

**Required fix.** Preserve occurrence identity independently of reporting boundaries or reconcile ledger entries atomically with the preference edit. Keep prior completions, reservations and postponements, including carried reviews. Exercise both directions, old ledgers, stale devices, concurrent scans, restart and rollback. Promote the three assertions into mandatory CI and rerun the full stack before release.

**Secondary UX finding.** Enabling reminders 30 seconds after a due time yielded a past scheduled row and no delivery claim. Today checks due time and completion in src/client/features/planner/WeeklyReview.tsx lines 13–20, while dispatch also checks activation time. Align the visibility rule or explicitly explain that a past review remains available without a retroactive push.

## Acceptance evidence

The [approved roadmap](https://github.com/EdroVolt/orbit/blob/063169d0a5f8b8fb3f820694fc2c1ff4136d1173/docs/ROADMAP.md#phase-2b-acceptance-criteria) enumerates 2B. O-47 references 24 checks for 2A without their individual wording. The following 24 checks reconstruct that scope from the product decisions and implementation. Exact correspondence to the original list remains unverified.

Evidence names below refer to tests/<name>.test.mjs. Matrix means phase2-acceptance, covering five zones, six boundary dates and seven week starts (210 calendar combinations). Browser evidence includes prior synthetic feature checks and a consolidated Chrome pass at 1224, 375 and 390 px in light and dark themes. Phone widths simulate layout. They do not verify a physical phone.

### 2A — workspace clock

| # | Check | Result and evidence |
| --- | --- | --- |
| 1 | Default named zone | Pass · workspace-time, Africa/Cairo |
| 2 | Server preferences survive reload | Pass · server and browser |
| 3 | Sunday starts a full seven-day week | Pass · workspace-time and matrix |
| 4 | All seven starts across consumers | Partial · matrix passes for schedules and Insights, weekly review state fails above |
| 5 | Preview and cancel permanent changes | Pass · browser, prior feature flow |
| 6 | Require explicit zone confirmation | Pass · server and browser |
| 7 | Reject invalid settings | Pass · server and workspace-time |
| 8 | Prevent lost updates | Pass · server, competing revisions |
| 9 | Device display by default | Pass · workspace-time and browser |
| 10 | Show workspace reference when offsets differ | Pass · workspace-time and browser |
| 11 | Optional workspace display | Pass · matrix and workspace-time |
| 12 | Today uses workspace date | Pass · matrix and brief |
| 13 | Overdue and next seven days use correct boundaries | Pass · matrix and task-dates |
| 14 | Preserve eligible local Focus selections | Pass · daily and browser reload |
| 15 | Focus rolls at workspace midnight | Pass · matrix, 30 zone/date pairs |
| 16 | Current week and rolling schedule | Pass · schedule-days and matrix |
| 17 | Keep all-day calendar dates | Pass · matrix |
| 18 | Preserve timed tasks, meetings and reminders | Pass · matrix, e2e and browser |
| 19 | Insights counts completions at week boundary | Pass · matrix |
| 20 | Assistant project briefing agrees on day and due count | Pass · e2e, isolated stdio and HTTP |
| 21 | Keep inbox, leave names and travel zone out of briefing | Pass · e2e fixture markers |
| 22 | Leap day, year rollover and 23/25-hour days | Pass · matrix and workspace-time |
| 23 | Resolve missing and repeated wall times | Pass · workspace-time and prior browser dialogs |
| 24 | Preserve time settings on restore | Pass · workspace-time and rehearsal below |

### 2B — roadmap order

| # | Check | Result and evidence |
| --- | --- | --- |
| 1 | Sunday–Thursday default | Pass · working-schedule |
| 2 | Friday and Saturday off | Pass · working-schedule |
| 3 | Change working days and switch named templates | Pass · working-schedule and browser |
| 4 | Hours initially unset | Pass · working-schedule |
| 5 | Per-day hours | Pass · working-schedule |
| 6 | Split periods and breaks | Pass · working-schedule |
| 7 | Invalid periods and overlaps rejected | Pass · working-schedule |
| 8 | Copy hours independently | Pass · working-schedule and browser |
| 9 | Thursday review default | Pass · working-schedule |
| 10 | Reminders off until configured | Pass · weekly and upgrade, see activation caveat |
| 11 | Accepted holiday beats ordinary day | Pass · exceptions |
| 12 | Vacation ranges | Pass · exceptions and weekly |
| 13 | Extra working day | Pass · exceptions, explicit override |
| 14 | Temporary schedule expires with history | Pass · exceptions and rehearsal |
| 15 | Next working day skips closures | Pass · exceptions and matrix |
| 16 | Tomorrow means next calendar day | Pass · exceptions and browser |
| 17 | Explicit dates stand | Pass · matrix, Friday deadline |
| 18 | Retain routines, meetings and deadlines | Pass · rehearsal, travel and matrix |
| 19 | Zone difference without GPS | Pass · travel and browser |
| 20 | Confirm travel | Pass · server and browser |
| 21 | Shared temporary preferences | Pass · server state and client reload |
| 22 | Only selected routines, quiet hours and presets travel | Pass · travel and browser |
| 23 | Keep commitments and Focus | Pass · matrix, e2e and browser |
| 24 | Automatic return and manual cancellation | Pass · travel with clients closed, browser |
| 25 | DST gaps and overlaps | Pass · travel, weekly and workspace-time |
| 26 | Reject stale simultaneous saves | Pass · server, 200/409 conflict handling |
| 27 | Keyboard, light/dark, desktop and mobile | Pass · browser viewport checks, Enter and reload, no observed overflow |
| 28 | Upgrade existing synthetic database | Pass · rehearsal |
| 29 | Restore schedule preferences | Pass · rehearsal |
| 30 | Regression and hosted checks | Pass on candidate · runs below. Separate release gate fails |

**Additional required weekly scenarios.** weekly covers a Thursday holiday, full-week vacation, postponement, completion suppression, carryover and multiple simulated subscriptions under a stable week start. The final three state guarantees fail across week-start edits. Simulated delivery includes rejection and timeout. A reservation before a crash or uncertain response can lose a notification under at-most-once delivery. Physical background delivery remains unverified.

## Verification and release sequence

The candidate passed 173 Node tests under Pacific/Auckland. Hosted Linux and Windows runs passed for [#44](https://github.com/EdroVolt/orbit/actions/runs/50881518949), [#45](https://github.com/EdroVolt/orbit/actions/runs/50885433372), [#46](https://github.com/EdroVolt/orbit/actions/runs/50933023200), [#47](https://github.com/EdroVolt/orbit/actions/runs/51028503554) and [#48](https://github.com/EdroVolt/orbit/actions/runs/51031537421). This review adds the matrix, isolated assistant checks and maintenance rejection (503) for all five preference/review write routes.

The stack starts on #42 at 4b75891 and lacks the later #37 clipboard fix cb341ec. A disposable integration tree 7728533a60ee8f6ea2a2dbd8b01973edcba1ed3f included that fix without conflicts and passed npm run check under America/New_York, including type checks and in-memory build. No branch was merged. Revalidate actual integrated commits.

**Synthetic recovery rehearsal.** Seeded a baseline SQLite file with a task, routine, quiet hours, simulated delivery and privacy metadata. Verified a SQLite backup with verifySnapshot. Candidate opening preserved the original rows with travel and weekly alerts inactive. Shortening a temporary template retained its prior snapshot in history. Saved workspace, travel and weekly settings, verified a second backup and restored into a fresh location. Reusing a destination was rejected. Plans matched and privacyReady stayed false. After disabling travel and weekly delivery on the restored copy, baseline code read the same plan and row inventory. A fresh restore of the original backup also retained the privacy hold. This establishes fixture compatibility only.

1. Resolve the blocker, finish Phase 1 safety checks, propagate upstream fixes and retarget the stack in order. Repeat local, standalone, hosted and required Trello and Neon checks on exact heads. Obtain separate rollout approval.
2. Before any authorized rollout, pause assistants, writers, sync and dispatch. Verify maintenance rejection. Record version, database identity and preference and delivery state. Protect the backup with encryption, record its hash, verify integrity and compare row inventories. Rehearse restoration in a fresh isolated directory with providers and dispatch disabled. Stop on any mismatch.
3. Deploy matching server, dependencies, client and service worker with delivery paused. Verify privacy state, clock, schedule, trip return, existing commitments and review ledger before reopening writes. Restore assistant access only through the approved privacy workflow. Resume dispatch last after checking missed and duplicate occurrences and obtaining approval for device testing.
4. On failure, freeze again and preserve post-cutover writes. Disable travel and weekly jobs before reverting compatible binaries. If restoration is necessary, restore to a fresh location, reconcile later writes and reservations, revalidate privacy and integrity, then switch deliberately. Never overwrite the newer database or manually bypass privacy readiness.

No live backup, provider, physical device, service restart or deployment was tested. Later deadline and reminder redesigns, including date-only deadlines, multiple alerts and snoozing, are outside this review.
