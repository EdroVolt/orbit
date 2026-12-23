# Phase 1 rollout review

**Status — synthetic verification only. Production approval is pending.** This covers the cumulative privacy foundation, owner controls, linked inbox tasks historical review and controlled release maintenance. The live database has not been scanned. Real match counts, provider behavior and physical phone behavior remain unknown.

## Owner decisions at rollout

1. Review the stacked changes together. Retarget in order, rerun checks on each final head, and complete independent review and both protected checks before merging. Do not deploy intermediate branches.
2. After authorization, freeze edits and stop servers, background writers and assistant bridges. Keep the complete original directory including any WAL files. Record the release commit and previous service configuration privately. Confirm free space and an owner-only parent directory outside Git, sync and retention paths. On Windows verify inherited ACLs.
3. Run the offline rehearsal below. Stop for any mismatch. Keep the verified backup separate and never serve the rehearsal files. If writes resume, repeat the rehearsal during the deployment freeze. Stage matching assets and server from the approved commit. The rollout script replaces only client assets. Confirm explicit `ORBIT_DATA` and both switches below before the first authorized restart. Check the maintenance banner, health count, blocked writes and HTTP 503 for work and hook submissions before approval.
4. On the coordinated release, open Settings → Privacy & assistants → Preview migration. Existing task databases pause work reads, writes and handoffs. A fresh empty database starts normally. The preview is local. Strong matches require both a recognized provider and its HTTPS link. A single or conflicting signal gets a review flag without automatic restriction. An email address in notes alone has no effect.
5. Confirm the backup only after checking it and reconciling newer restrictions. **Apply and resume** makes eligible work available to policy previews. The independent server pause continues to block assistant traffic. Without that switch eligible work resumes immediately. Strong matches remain private. If a possible match should be private before any assistant sees it, keep bridges disconnected and protect it before reconnecting. Review later preserves the current state. A stale preview requires another check.
6. Compare Preview assistant access against expected records, counts and handoffs. Sample records without matching evidence. Run post-migration verification below and review the actual decisions before resuming services. The owner API, shell, browser and filesystem remain separate trust boundaries. Orbit cannot recall previously shared text.

## Offline rehearsal and synthetic release safety report

Run Node 24 directly with two explicit absolute paths. Use a trusted, quiescent v3 source and a destination that does not exist.

```text
node src/cli/rehearse.mjs <absolute-source-db> <absolute-new-private-directory>
```

The command opens the source read-only and uses SQLite backup, including committed WAL data. It verifies `pre-phase-1.db`, restores into `rehearsal/orbit.db` using the recovery command's implementation and checks the restore hold. It simulates migration and approval there, checks strong-match exclusion and empty historical links, and resets readiness. It starts no server and loads no provider configuration. Both artifacts contain private data. Keep them offline even after interruption. A stop report or interrupted run invalidates the attempt. Investigate privately and retry in a fresh directory.

| Synthetic gate | Result |
| --- | --- |
| Backup and recovery | All ten original tables compared row by row after backup, restore and migration. Four items, one import, one delivery record, one device, one embedding and one sync checkpoint survived. The other four tables were empty. |
| Classification | v3 source and backup preserved. v6 copy paused again. One strong match excluded and one moderate match flagged. |
| Failure handling | Same-count delivery change detected. Missing arguments, damaged input, invalid identity, missing table and occupied destination stopped. |
| Access | Owner review worked while work reads, creates, edits and activity submissions returned 503 before and after approval. |

The JSON report exposes counts on success or a failing stage on exit 1. It cannot verify OS secrets, production permissions, service configuration, actual matches or external delivery. Review those separately before release. See [rehearsal tests](../tests/rehearse.test.mjs) and [maintenance behavior](MCP.md).

## Controlled maintenance and restart

Both flags accept only `1` or `0`. Unset means off. Set them in the actual service environment. Each transition requires a restart.

| Stage | ORBIT_RELEASE_MAINTENANCE | ORBIT_ASSISTANT_PAUSE | Behavior |
| --- | --- | --- | --- |
| Verify | 1 | 1 | Require an explicit existing v3 or v6 workspace. Startup migrates schema. Owner reads, privacy review and permission-only corrections remain available. |
| Resume background work | 0 | 1 | Ordinary edits, provider connections, sync, routines, snapshot rotation and push resume together. Work API and hook writes stay paused. |
| Resume assistants | 0 | 0 | Normal policy enforcement. Reconnect current bridges only after owner sign-off. |

Full maintenance alone also blocks assistant traffic. Existing owner and origin checks remain active. Provider connections, meetings and feeds may appear empty while provider setup is skipped. The banner indicates a server write freeze. Some edit controls remain visible and device-local preferences can still change. Offline captures are retained on HTTP 503 and may retry after the freeze. Close older tabs, check pending captures and refresh installed clients. Direct database writers and external scripts must remain stopped separately.

### Post-migration gate

After classification and corrections, before background work resumes, leave the workspace idle and run from the approved release with absolute paths.

```text
node src/cli/reconcile.mjs <verified-pre-phase-1.db> <migrated-orbit.db>
```

The [read-only check](../src/cli/reconcile.mjs) uses SQLite read transactions. Require exit 0 and `reconciled`. It checks v3 and v6 integrity, table inventory, all original rows, absence of invented links, completed approval, matching evidence and exclusion of unresolved strong matches. Pending counts can change after decisions. Inspect remaining moderate matches and owner permissions separately. A pass cannot establish whether a release decision reflects owner intent. Repeat after further privacy changes. Stop on any discrepancy or interruption. Never retry against a different baseline just to pass.

After approval for the second stage, monitor import deduplication, reminders, routines and snapshot retention. Check phone and desktop records, offline captures and provider health. Before the final stage confirm the server still rejects work requests and hook posts. After the final restart verify filtered reads and a controlled write before reconnecting bridges.

### Additional synthetic evidence

- A second fixture populated all ten tables with 3,005 items across two projects, Arabic and English titles, completed and archived tasks, two devices, reminder history, activity, preferences and a daily routine. A fresh restore and retry after interrupted approval yielded 501 pending strong and 501 pending moderate matches. Evidence tampering and a same-count reminder change stopped verification.
- Server restart tests covered blocked writes, permission-only changes preserving original fields, independent assistant pause and normal resumption. Synthetic browser checks covered the banner in both themes at 390 and 1224 pixels, keyboard navigation and the mobile preview. No real accounts, physical phone or production database were verified.

## Recovery

Freeze writes, preserve the failed directory and stop the server on any missing record, stale decision, unexpected visible title or failed integrity check. Keep assistant clients offline. An interrupted classification rolls back and can be retried. For recovery, use the [restore procedure](../README.md) to publish a verified snapshot to a new directory. Orbit's restore command pauses assistant access on the restored copy. A manual file copy lacks this safeguard. Restore from the verified pre-release backup into another new directory without clearing reminders. Reconcile changes since backup, especially deliveries that could repeat. Open only with the current privacy-aware release and both maintenance switches enabled, reconcile post-snapshot changes, verify the review queue and repeat the owner checks. Never revert to a server that ignores privacy state. A backup acknowledgement in the UI is an owner assertion, not a backup operation.

## Synthetic acceptance evidence

Use Node 24 and `npm run check` in an isolated checkout. The automated cases below are in [privacy tests](../tests/privacy.test.mjs), [end-to-end tests](../tests/e2e.test.mjs) and the linked suites. Browser checks use generated records at desktop and 390 × 844 CSS pixels. Mobile emulation does not establish physical-device behavior.

| Criteria | Verification |
| --- | --- |
| P1-01–04 | Owner retains all records. The work projection excludes private projects, their children, private overrides, inbox messages and pending strong matches. |
| P1-05–07 | Real stdio MCP and HTTP checks block restricted writes and policy fields. Search and list limits, counts, overdue totals and handoff text use filtered data. |
| P1-08–10 | Missing parents fail closed. Moves preserve restrictions. Project previews match eligible titles and reject changed data. Settings and the handoff were compared after review. |
| P1-11–14 | Linked drafts start blank. Browser checks cover explicit subject copy, keyboard discard, preservation of the original, optional archive and both navigation directions. |
| P1-15–18 | Injected archive failure rolls back. Retries reuse the result. Multiple tasks, independent deletion, purge and import keys are covered. Work responses omit link metadata. |
| P1-19–22 | Strong, partial, unrelated, archived and completed fixtures exercise classification. Database rows compare byte-for-byte before and after. |
| P1-23–27 | Interrupted apply, retry, dismissal, reload, stale confirmations, local-only matching, upgrade and [restore](../tests/restore.test.mjs) preserve protections. A restored copy starts paused. |
| P1-28–30 | Desktop and phone-width checks in both themes cover project and record controls, linked tasks, privacy review, keyboard focus, cancellation, empty results and paused access. |
| P1-31–32 | [CRUD and restart](../tests/server.test.mjs), [reminders](../tests/push.test.mjs), [inbox controls](../tests/inbox-ui.test.mjs), [offline capture](../tests/offline.test.mjs) and [Gmail fixtures](../tests/gmail.test.mjs) run in the regression suite. |
| P1-33–35 | [MCP](../tests/mcp.test.mjs), [handoffs](../tests/handoff-preview.test.mjs), stale task, destination, policy and bulk operations, full tests, type checking and in-memory build cover the integrated branch. |

The review queue records policy decisions only. Keeping a task private is reversible through its normal editor with a new preview. Marking a task unrelated resolves the classification without bypassing stronger restrictions. No batch release is available.
