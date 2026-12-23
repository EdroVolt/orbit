# Workspace time

Settings defaults to Africa/Cairo and Sunday as the first day of the week. Sunday through Thursday are the planned workdays with review on Thursday. Workday customization and travel exceptions are deferred to Phase 2B.

The workspace zone determines calendar days and weeks. Device display follows the current device. Enable the secondary clock to see workspace time when offsets differ, or choose workspace display. Preview a zone change and confirm or cancel. Existing stored instants and recurring rules stay unchanged. When entering a skipped time, accept the adjustment or cancel. Choose between offsets for a repeated time. Daily Focus picks remain local to each browser.

## Storage and recovery

GET /api/plan includes time. POST /api/workspace-time accepts zone, weekStart (Sunday is 0), display (device or workspace), secondary and the current revision. A zone change also needs confirmZone matching the new zone. On HTTP 409 refresh settings and review the change again.

The first save writes the workspaceTime preference in the existing SQLite preferences table. No schema migration is needed. Release the server and client together after Phase 1 clearance and a verified backup. To undo a preference change, select the previous values and confirm. For a code rollback restore the previous server and client together. The prior version ignores the extra preference. Verify backup recovery against a separate database before considering any live restore.

Run `node --test tests/workspace-time.test.mjs tests/daily.test.mjs` with Node 24 for synthetic date and recovery checks.

## Working schedule

In Settings, select a day’s hours to add periods in chronological order. Gaps are breaks. Leave periods empty for unknown hours. Turning a day off retains its periods for reuse. Copying replaces hours on all working days in the selected template. Duplicate a schedule to customize another week. Saving activates the selected template. Cancel discards all pending template edits. Weekly review preferences do not send alerts yet.

GET /api/plan includes schedule. POST /api/working-schedule replaces the complete schedule with a matching revision or returns 409 on conflict. Reload the latest values before reapplying edits. Times are same-day workspace clock values. Weeks use Sunday index zero regardless of display order. Up to 16 templates and 12 periods per day are supported.

The workingSchedule preference is independent of workspaceTime. Existing databases default to Sunday through Thursday with no configured hours. The previous build ignores the new row. For recovery, verify a separate backup restore with the workspace time tests and compare templates and review settings before any live restore. No routine or existing alert is rewritten.
