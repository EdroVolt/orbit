# Phase 1 rollout review

**Status — synthetic verification only. Production approval is pending.** This covers the cumulative privacy foundation, owner controls, linked inbox tasks and historical review. The live database has not been scanned. Real match counts, provider behavior and physical phone behavior remain unknown.

## Owner decisions at rollout

1. Review the stacked changes together. Retarget in order, rerun checks on each final head, and complete independent review and both protected checks before merging. Do not deploy intermediate branches.
2. After authorization, freeze edits and stop servers, background writers and assistant bridges. Keep the complete original directory including any WAL files. Record the release commit and previous service configuration privately. Confirm free space and an owner-only parent directory outside Git, sync and retention paths. On Windows verify inherited ACLs.
3. Run the offline rehearsal below. Stop for any mismatch. Keep the verified backup separate. Never point a server at the rehearsal files. Stage the matching client and server together. The rollout script only replaces client assets. Confirm service paths and set `ORBIT_ASSISTANT_PAUSE=1` before the first server start. Normal startup enables sync, push and scheduled work, so restart only under separate deployment approval. Verify HTTP 503 on work and hook submissions before classification.
4. On the coordinated release, open Settings → Privacy & assistants → Preview migration. Existing task databases pause work reads, writes and handoffs. A fresh empty database starts normally. The preview is local. Strong matches require both a recognized provider and its HTTPS link. A single or conflicting signal gets a review flag without automatic restriction. An email address in notes alone has no effect.
5. Confirm the backup only after checking it and reconciling newer restrictions. **Apply and resume** makes eligible work available to policy previews. The independent server pause continues to block assistant traffic. Without that switch eligible work resumes immediately. Strong matches remain private. If a possible match should be private before any assistant sees it, keep bridges disconnected and protect it before reconnecting. Review later preserves the current state. A stale preview requires another check.
6. Compare Preview assistant access against expected tasks, counts and handoffs. Check a private project, a private override and an authorized update. After owner sign-off, restart with the pause removed, test filtered reads and a controlled write, then reconnect only current bridges. The owner API, direct shell, browser and filesystem access are separate trust boundaries. Orbit cannot recall previously shared text.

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

## Recovery

Freeze writes, preserve the failed directory and stop the server on any missing record, stale decision, unexpected visible title or failed integrity check. Keep assistant clients offline. An interrupted classification rolls back and can be retried. For recovery, use the [restore procedure](../README.md) to publish a verified snapshot to a new directory. Orbit's restore command pauses assistant access on the restored copy. A manual file copy lacks this safeguard. Restore from the verified pre-release backup into another new directory without clearing reminders. Reconcile changes since backup, especially deliveries that could repeat. Open only with the current privacy-aware release and assistant pause enabled, reconcile post-snapshot changes, verify the review queue and repeat the owner checks. Never revert to a server that ignores privacy state. A backup acknowledgement in the UI is an owner assertion, not a backup operation.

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
