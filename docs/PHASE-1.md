# Phase 1 rollout review

**Status — synthetic verification only. Production approval is pending.** This covers the cumulative privacy foundation, owner controls, linked inbox tasks and historical review. The live database has not been scanned. Real match counts, provider behavior and physical phone behavior remain unknown.

## Owner decisions at rollout

1. Review the stacked changes together. Retarget in order, rerun checks on each final head, and complete independent review and both protected checks before merging. Do not deploy intermediate branches.
2. After authorization, stop older servers, background writers and assistant bridges. Make a consistent, private SQLite backup including any committed WAL changes. Verify it with `node restore.mjs --verify <snapshot>`. Test a restore to a new private directory. Keep credentials, push registrations and production providers disconnected from test instances.
3. Inspect a private copy with the current server and client before production. Check the item and import counts, review reasons and compare IDs, content, dates and links against the backup. Schema 4 adds privacy state, 5 adds inbox links and 6 records decisions. No original message is reconstructed.
4. On the coordinated release, open Settings → Privacy & assistants → Preview migration. Existing task databases pause work reads, writes and handoffs. A fresh empty database starts normally. The preview is local. Strong matches require both a recognized provider and its HTTPS link. A single or conflicting signal gets a review flag without automatic restriction. An email address in notes alone has no effect.
5. Confirm the backup only after checking it and reconciling newer restrictions. **Apply and resume** releases eligible work immediately. Strong matches remain private. If a possible match should be private before any assistant sees it, keep bridges disconnected and protect it before reconnecting. Review later preserves the current state. A stale preview requires another check.
6. Compare Preview assistant access against expected tasks, counts and handoffs. Check a private project, a private override and an authorized update. Reconnect only current bridges. The owner API, direct shell, browser and filesystem access are separate trust boundaries. Orbit cannot recall previously shared text.

## Recovery

Stop on any missing record, stale decision, unexpected visible title or failed integrity check. Keep assistant clients offline. An interrupted classification rolls back and can be retried. For recovery, use the [restore procedure](../README.md) to publish a verified snapshot to a new directory. Orbit's restore command pauses assistant access on the restored copy. A manual file copy lacks this safeguard. Open only with the current privacy-aware release, reconcile post-snapshot changes, verify the review queue and repeat the owner checks. Never revert to a server that ignores privacy state. A backup acknowledgement in the UI is an owner assertion, not a backup operation.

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
