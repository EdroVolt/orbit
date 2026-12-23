# Workspace time

Settings defaults to Africa/Cairo and Sunday as the first day of the week. Sunday through Thursday are the planned workdays with review on Thursday. Workday customization and travel exceptions are deferred to Phase 2B.

The workspace zone determines calendar days and weeks. Device display follows the current device. Enable the secondary clock to see workspace time when offsets differ, or choose workspace display. Preview a zone change and confirm or cancel. Existing stored instants and recurring rules stay unchanged. When entering a skipped time, accept the adjustment or cancel. Choose between offsets for a repeated time. Daily Focus picks remain local to each browser.

## Storage and recovery

GET /api/plan includes time. POST /api/workspace-time accepts zone, weekStart (Sunday is 0), display (device or workspace), secondary and the current revision. A zone change also needs confirmZone matching the new zone. On HTTP 409 refresh settings and review the change again.

The first save writes the workspaceTime preference in the existing SQLite preferences table. No schema migration is needed. Release the server and client together after Phase 1 clearance and a verified backup. To undo a preference change, select the previous values and confirm. For a code rollback restore the previous server and client together. The prior version ignores the extra preference. Verify backup recovery against a separate database before considering any live restore.

Run `node --test tests/workspace-time.test.mjs tests/daily.test.mjs` with Node 24 for synthetic date and recovery checks.

## Working schedule

In Settings, select a day’s hours to add periods in chronological order. Gaps are breaks. Leave periods empty for unknown hours. Turning a day off retains its periods for reuse. Copying replaces hours on all working days in the selected template. Duplicate a schedule to customize another week. Saving activates the selected template. Cancel discards all pending template edits. Weekly reminders require a separate opt-in and a review time.

GET /api/plan includes schedule. POST /api/working-schedule replaces the complete schedule with a matching revision or returns 409 on conflict. Reload the latest values before reapplying edits. Times are same-day workspace clock values. Weeks use Sunday index zero regardless of display order. Up to 16 templates and 12 periods per day are supported.

The workingSchedule preference is independent of workspaceTime. Existing databases default to Sunday through Thursday with no configured hours. The previous build ignores the new row. For recovery, verify a separate backup restore with the workspace time tests and compare templates and review settings before any live restore. No routine or existing alert is rewritten.

## Schedule exceptions

Add holidays, vacations and personal days manually in Settings. Dates include both endpoints in workspace time. For a temporary schedule, first save a working template. The exception copies its weekly hours. Later template changes leave that copy intact. Preview each week before saving. Shorten the end date to finish early. The regular schedule resumes automatically.

An explicit date override wins over vacations and other days off, then temporary schedules and finally the active regular schedule. Two temporary schedules cannot share a date. Only one explicit override can apply per date. Select a date override to work on a holiday or change hours for one day.

In the reminder editor, Next working day looks ahead up to 366 days. Next week searches only the following workspace week. Both suggest the first period start, or 09:00 as a reminder preset when hours are unset. No availability is inferred. Existing Tomorrow and Next Mon presets, appointments and routines remain unchanged.

GET /api/plan includes exceptions. POST /api/schedule-exception accepts a revision, UUID id and item (null to remove). Refresh after a 409 conflict. SQLite stores scheduleExceptions in preferences and retains superseded temporary schedules and date overrides under `scheduleExceptionHistory.<revision>` for historical reporting. If stored exceptions fail validation, the plan omits exceptions and writes return 503. Recover from a verified snapshot before editing exceptions. Removed holidays and vacations are not separately archived. These preferences stay outside assistant tools. Roll back client and server together. Older builds ignore these rows. Test backup recovery on a separate synthetic database before any release.

## Travel mode

Today compares the browser time zone to the workspace zone without GPS. A difference offers a review in Settings. Keeping current settings dismisses that zone pair on the device. While travel is active, other devices follow the saved trip without prompting. To set up a trip manually, open Settings and choose a different time zone. Review the selected routines, quiet hours and reminder presets before enabling it. Existing routines are preselected. Routines added later stay on their usual clock unless selected in Edit travel mode.

Selected routines follow their weekday and time in the travel zone. A skipped hour shifts forward by the gap. A repeated hour runs once at the first occurrence. The existing last-run date prevents replay when clocks move backward. Quiet hours use the selected local wall clock. Unselected routines and quiet hours keep the server clock. Day presets use the travel zone when enabled. Next working day and Next week stay anchored to the workspace calendar. Existing reminders, commitments and Focus picks are unchanged.

The return date is the first day back. Orbit stores the first instant of that date in the workspace zone used at confirmation. Editing the date recalculates the instant. Leaving it blank keeps travel active until ended manually. The running server checks expiry even with clients closed. Clients refresh from the plan and the next routine scan clears expired trip details. The schedule, reporting week and permanent zone do not change.

GET /api/plan returns travel state. POST /api/travel expects revision, home, trip and a matching confirmZone on activation or edit. Send a null trip to end it. On HTTP 409 reload the plan and review the latest choices. The travelMode preference is private to the owner interface and excluded from assistant responses. Device dismissal uses local browser storage.

Existing databases start with travel off. No schema migration is required. End active travel before rolling back server and client together, as older versions ignore the preference. Verify a restored copy separately and review travel settings before resuming scans. Run `node --test tests/travel.test.mjs tests/server.test.mjs tests/workspace-time.test.mjs` with Node 24 and synthetic fixtures.

If stored travel settings fail validation, the plan omits travel and travel writes return 503. Orbit preserves the row, pauses routines and push notifications, and continues local snapshots. Recover from a verified snapshot in isolation before resuming.

## Weekly review reminders

Under Settings → Working schedule → Weekly review, choose a day and workspace time, enable reminders and save the schedule. A previously saved time alone never activates delivery. Insights shows the reporting dates and the adjusted reminder. Today links to Insights once a review is due. Mark reviewed suppresses that week’s reminder without closing its totals. Full review notes and historical reports are separate features.

The default Thursday reminder moves to the previous working day if Thursday is off. Other options are next working day, skip and keep the original day. A vacation covering the review date skips delivery by default. Remind on return uses the next working day. A date override has priority. Searches stop before the next weekly occurrence to avoid a backlog after long closures. An adjusted reminder may fall outside the reporting week. The original week stays attached.

Travel mode never moves the weekly reminder. Scheduled times shift forward across a daylight-saving gap and use the first occurrence of a repeated hour. Postpone chooses a later explicit workspace time, including on days off. Pick an offset for repeated times and choose another time for a gap. A saved postponement preserves the instant across later edits.

GET /api/plan includes weekly rows when enabled. POST /api/weekly-review takes week, zone, revision, expectedDue and postpone. Use null to complete or a local date and minute with a separate offset to postpone. A stale request returns 409. The owner-only weeklyEnabledAt and weeklyReviews preferences require no schema migration. State older than 90 days is pruned on writes except for pending postponements. No review information goes to assistant tools.

Before rollback, turn off weekly reminders and restore the previous client, service worker and server together. Older builds ignore the separate preferences. Test backups in isolation. Restoring a snapshot from before a push was reserved could make that reminder eligible again. Check the restored week before enabling delivery.

Weekly push reservations use private claim IDs. Only user actions change the review revision. Invalid review records or schedule exceptions pause weekly reminders and block review edits with HTTP 503. Verify recovery in isolation before resuming.

Changing the week start moves review state with the original scheduled weekday. Pending delivery claims, completed reviews and explicit postponements remain attached even if the reminder moved across a boundary. Skipped reminders cannot be postponed.
