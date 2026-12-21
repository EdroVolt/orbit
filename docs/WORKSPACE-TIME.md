# Workspace time

Settings defaults to Africa/Cairo and Sunday as the first day of the week. Sunday through Thursday are the planned workdays with review on Thursday. Workday customization and travel exceptions are deferred to Phase 2B.

The workspace zone determines calendar days and weeks. Device display follows the current device. Enable the secondary clock to see workspace time when offsets differ, or choose workspace display. Preview a zone change and confirm or cancel. Existing stored instants and recurring rules stay unchanged. When entering a skipped time, accept the adjustment or cancel. Choose between offsets for a repeated time. Daily Focus picks remain local to each browser.

## Storage and recovery

GET /api/plan includes time. POST /api/workspace-time accepts zone, weekStart (Sunday is 0), display (device or workspace), secondary and the current revision. A zone change also needs confirmZone matching the new zone. On HTTP 409 refresh settings and review the change again.

The first save writes the workspaceTime preference in the existing SQLite preferences table. No schema migration is needed. Release the server and client together after Phase 1 clearance and a verified backup. To undo a preference change, select the previous values and confirm. For a code rollback restore the previous server and client together. The prior version ignores the extra preference. Verify backup recovery against a separate database before considering any live restore.

Run `node --test tests/workspace-time.test.mjs tests/daily.test.mjs` with Node 24 for synthetic date and recovery checks.
