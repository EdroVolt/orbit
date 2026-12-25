# Orbit scheduling prototype

Run `node prototypes/phase2c/preview.mjs` from this branch with Node 24 and dependencies installed. Open [desktop](http://127.0.0.1:48972/) or [phone width](http://127.0.0.1:48972/mobile) on the same computer. Pass a new HTML file path as the only argument to export a self-contained responsive copy instead. The server binds only to loopback and builds in memory. No Orbit API, credentials, service worker, database or push delivery is used.

Each tab starts with separate synthetic data at 09:30 Cairo time on Wednesday, January 6. Reset demo in the sidebar or reload to start over. Only the shared sidebar component may remember its collapsed state on this isolated origin.

1. Open Prepare the quarterly report. Snooze its first reminder, remove the deadline and compare removal with fixed conversion. Confirm updates the draft. Save applies it. Undo restores the last change.
2. Try a date-only deadline, then add a time. Try two reminders at the same instant. Cancel should discard the draft.
3. Review unfinished plans, move one to the next working day, fill Focus and complete a task. Check Tasks filters and Schedule.
4. Open the bell to dismiss or reschedule a missed reminder. Check Reminders, search and both themes.

The clock, meetings, workday suggestions and missed alert are examples. Tomorrow and the next working day both fall on Thursday here. This demonstrates wall-time editing and local state, not a time-zone engine, delivery retries, bulk editing, sync, conflict resolution, real notification permission or saved history. Phone width is a layout simulation.

[Scheduling decisions](https://github.com/EdroVolt/orbit/blob/2a0f0cf9f4820ace122335d625e1292bd4917906/docs/PHASE-2C-DECISIONS.md)
