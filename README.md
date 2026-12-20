# Orbit

## Connected workspace

Ctrl/Cmd+K opens commands. Projects offers a board and deadline timeline. Connections manages recurring tasks and quiet hours (host clock, same-day catch-up, reminders expire after an hour). Offline launches at / after service worker installation offer task capture and retry. Drafts stay in plaintext browser storage until the next online load. Use only on personal devices.

Enable the Google Calendar API and select Connect Gmail + Calendar locally for calendar.events.readonly. The agenda holds up to 15 events for the coming week in memory. Insights polls every 30 minutes. ORBIT_REPOS accepts up to three comma-separated public owner/repo pairs (three recently updated open PRs each, up to 100 reviews and checks per PR, indicative only). Store the Trello key and read-only token in Windows Credential Manager under service `Orbit checks` with account names `trello-key` and `trello-token` respectively. Set ORBIT_TRELLO=yes for the Orbit board. Switch to Gmail only in Connections to stop Calendar sync locally. On Google sign-in or refresh-token rotation, the token and Calendar preference are saved together in a versioned credential. Existing separate credentials remain readable. After reverting to an older build you may need to reconnect. A narrower Google refresh response suspends Calendar for this process and is checked again at the next startup. Revoke previous grants separately in Google settings. ORBIT_DISABLE=Calendar suppresses event reads and Calendar consent requests. Reconnecting Google while disabled requests Gmail only and requires a new Calendar grant to restore access. Old Calendar messages, if any, are historical copies. Archive or delete them manually after verifying the agenda.

For optional local semantic ranking set ORBIT_MODEL_HOME in the shell and .env to a private absolute directory outside the checkout. In PowerShell run `npm install --prefix "$env:ORBIT_MODEL_HOME" @huggingface/transformers@3.8.1` then `node semantic.mjs` once online to install Xenova/all-MiniLM-L6-v2. Restart Orbit. Runtime remote model loading is disabled. Ranking uses the newest 300 records and first 512 characters per record. Morning suggestions and search return original records for verification.

Restoring a snapshot pauses assistant access. Follow the [privacy and recovery checklist](docs/PHASE-1.md) before reconnecting assistants.

Orbit keeps seven daily SQLite snapshots alongside the database (or in `ORBIT_BACKUP_DIR` when set) including messages and public push metadata. Web Push private keys migrate automatically into the OS keyring keyed by the public key hash so same-machine restores to a new `ORBIT_DATA` directory preserve push delivery. Protect the whole directory. These copies do not cover disk failure, environment files or OS credentials. Validate a snapshot with `node restore.mjs --verify <snapshot>`, or stop Orbit and run `node restore.mjs --clear-reminders <snapshot> data/recovered` (using a new target folder; `--clear-reminders` resets push subscriptions, history, and VAPID identity for clean cross-machine recovery without replaying stale alerts). Restore requires a filesystem with hard link support and leaves competing files untouched. On Windows use a private parent directory since permissions are inherited. Verify the copy, set ORBIT_DATA to that folder, restore client configuration separately and reconnect accounts. Before changing ORBIT_DATA again, reconcile newer restrictions and keep assistants disconnected until a privacy-aware server verifies the recovery.

### Share to Orbit

On devices that offer installed web apps as share targets, open Orbit online first and allow the service worker to update. Share text or a link to Orbit, edit the task title (up to 500 characters), then save or cancel. Files are unsupported. If Orbit is missing from the share sheet, paste into task capture instead. Shared links are treated as text. Saved tasks use the existing offline queue and sync when Orbit opens online.

## Contributing

Read [AGENTS.md](AGENTS.md) for the shared workflow. Use one branch per task and open a pull request to `main`. Use Node 24 and run `npm ci` in a fresh checkout.

- `npm run review` checks all Git index paths and lints working copies of tracked JS, MJS, CJS, JSX, TS and TSX sources. Stage additions and deletions first. Restricted paths fail review without being linted. Review the diff for embedded secrets yourself.
- `npm run typecheck` gates PRs through `npm run verify` and `npm run check`. It selects tracked, unrestricted TS and TSX files as compiler roots without emitting files. TypeScript also resolves imported dependencies.
- `npm run verify` runs the tests, type check and an in-memory client build. It leaves the running app’s `dist/` alone.
- `npm run check` runs review and verification. [Orbit checks](.github/workflows/verify.yml) runs them on pull requests targeting main and after changes land on main. Findings appear in the Actions summary and file annotations. Human approval and deployment remain separate.

Use `npm run build` when you intend to replace the served client. Vite generates the installed app and notification PNGs from `public/orbit.svg` using `scripts/orbit-icons.mjs`, replacing legacy public PNGs in the build output. Vite derives each icon URL from its file contents in the manifest, HTML and notification worker. Keep source paths unversioned and the manifest URL stable. Installed apps refresh on the browser’s schedule.

### Review and branch safeguards

Verify that the current GitHub plan supports enforcement for the repository's visibility before relying on these rules.

Follow [Required GitHub checks](CHECKS.md) for Trello tracking and the Antigravity Neon review and debate. Both checks must come from the Orbit checks EdroVolt GitHub App.

Codex reviews eligible team PRs on each push using [review guidelines](AGENTS.md#review-guidelines). Check the actual PR for feedback. A green Actions job alone cannot confirm an AI review.

The optional [pre-push hook](scripts/pre-push) rejects pushes targeting main, including deletions and pushes from differently named branches. Copy it to the active Git hooks directory as `pre-push` and make it executable on Unix. Preserve any existing hook by integrating the check. Local hooks do not protect web merges, API writes or other clones.

On main require pull requests, resolved conversations and an up-to-date branch. Require **Review, test and build** from GitHub Actions and both **Orbit / Trello tracking** and **Orbit / Neon review and debate** from Orbit checks EdroVolt. Include administrators, block force pushes and deletion, and leave mandatory peer approvals off for a solo maintainer.

## Local instance

[Open Orbit](http://127.0.0.1:4321/) · [Private backlog](https://trello.com/b/VOOtvr3u/orbit-personal-work-hub) · [Plan](docs/PLAN.md)

Orbit runs locally on Node 24. After reboot double-click **Start Orbit.cmd** and open the link above. Keep the terminal running. The initial background instance can be stopped by checking the process listening on 127.0.0.1 port 4321 in Resource Monitor and ending only that Orbit node process. A second instance on the same port produces EADDRINUSE.

## First week

1. Select Orbit in Projects and review the decisions. Add another project and use its Add controls for tasks, decisions and updates. Up next ranks open tasks by reminder time. Open a message and choose Create linked task. Start with a blank task or copy the subject explicitly.
2. Restart your assistant session and ask it to use orbit_list to find the project. At each milestone, ask it to use orbit_record for a decision, rationale or next task. See [assistant setup](docs/MCP.md). The global registrations reference this directory. Update them if you move it. Remove via codex mcp remove orbit, agy mcp remove orbit and claude mcp remove --scope user orbit.
3. Follow [provider setup](docs/PROVIDERS.md). Connections shows sync results. Delete local items you no longer need. Imported identifiers remain hashed to avoid re-import. There is no two-way sync.
4. Follow [phone setup](docs/PUSH.md) for private network access. Use a real contact for VAPID_SUBJECT. The server must be awake for sync and push.

## Maintenance

Run npm ci, npm test, npm run build and npm start from this directory. After editing the client rebuild and refresh. After server or .env changes restart the process. Tests use fake providers and a temporary database. The local API trusts other processes on the same computer. Only deploy on a trusted single-user host. Keep data/orbit.db and .env private. They contain plaintext personal data and secrets. Stop the process and copy data and .env to encrypted storage before upgrades. Restore with the process stopped. Never commit backups. The UI needs a connection to the server. Offline launches at / offer capture and retry only after the service worker has cached both the capture form and its script online. Installation alone does not guarantee availability.

Orbit uses the [shadcn/ui New York registry](https://ui.shadcn.com/) with Radix primitives. [components.json](components.json) points to the [local components](src/client/components/ui/) and [MIT license](src/client/components/ui/LICENSE.md). Run `npm ci` after updating dependencies. The command palette uses cmdk with Orbit’s search results and Sonner handles notifications. NativeSelect and native date and time inputs keep browser form behavior. Review registry updates against the local styles, explicit import extensions, sidebar preference, and sheet focus handling before applying them. The service worker’s standalone offline capture page stays independent of React.

## Everyday use

Today shows a live daily briefing in your browser's time zone. Select a counter to see its records. Tasks rank overdue work first, followed by today's deadlines, high priority and other work. Done today counts completions recorded since this feature was installed. Ctrl+K or Cmd+K opens commands. Use the search box to find records.

Inbox filters imported records by source and by Action, Waiting, FYI or Archived. Suggestions use title keywords locally. Set a category manually or switch back to automatic. Orbit archive and restore have no effect on the source account. Linked tasks keep the original private. Archiving in Orbit is selected by default. A message can have multiple tasks. Deleting one side removes the link and keeps the other record.

Assistants combines high-level handoffs with optional session timing. See [docs/MCP.md](docs/MCP.md) for configuration and review. The phone navigation bar links directly to Today, Tasks, Inbox and Assistants.
