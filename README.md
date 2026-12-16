# Orbit

## Contributing

Read [AGENTS.md](AGENTS.md) for the shared workflow. Use one branch per task and open a pull request to `main`. Use Node 24 and run `npm ci` in a fresh checkout.

- `npm run review` checks all Git index paths and lints working copies of tracked JS, MJS, CJS, JSX, TS and TSX sources. Stage additions and deletions first. Restricted paths fail review without being linted. Review the diff for embedded secrets yourself.
- `npm run typecheck` gates PRs through `npm run verify` and `npm run check`. It selects tracked, unrestricted TS and TSX files as compiler roots without emitting files. TypeScript also resolves imported dependencies.
- `npm run verify` runs the tests, type check and an in-memory client build. It leaves the running app’s `dist/` alone.
- `npm run check` runs review and verification. [Orbit checks](.github/workflows/verify.yml) runs them on pull requests targeting main and after changes land on main. Findings appear in the Actions summary and file annotations. Human approval and deployment remain separate.

Use `npm run build` when you intend to replace the served client.

### Review and branch safeguards

Verify that the current GitHub plan supports enforcement for the repository's visibility before relying on these rules.

Follow [Required GitHub checks](CHECKS.md) for Trello tracking and the Antigravity Neon review and debate. Both checks must come from the Orbit checks EdroVolt GitHub App.

Codex reviews eligible team PRs on each push using [review guidelines](AGENTS.md#review-guidelines). Check the actual PR for feedback. A green Actions job alone cannot confirm an AI review.

The optional [pre-push hook](scripts/pre-push) rejects pushes targeting main, including deletions and pushes from differently named branches. Copy it to the active Git hooks directory as `pre-push` and make it executable on Unix. Preserve any existing hook by integrating the check. Local hooks do not protect web merges, API writes or other clones.

On main require pull requests, resolved conversations and an up-to-date branch. Require **Review, test and build** from GitHub Actions and both **Orbit / Trello tracking** and **Orbit / Neon review and debate** from Orbit checks EdroVolt. Include administrators, block force pushes and deletion, and leave mandatory peer approvals off for a solo maintainer.

## Local instance

[Open Orbit](http://127.0.0.1:4321/) · [Private backlog](https://trello.com/b/VOOtvr3u/orbit-personal-work-hub) · [Plan](PLAN.md)

Orbit runs locally on Node 24. After reboot double-click **Start Orbit.cmd** and open the link above. Keep the terminal running. The initial background instance can be stopped by checking the process listening on 127.0.0.1 port 4321 in Resource Monitor and ending only that Orbit node process. A second instance on the same port produces EADDRINUSE.

## First week

1. Select Orbit in Projects and review the decisions. Add another project and use its Add controls for tasks, decisions and updates. Up next ranks open tasks by reminder time. Inbox messages can be converted to tasks. Review and redact the title and notes before saving a conversion because assistants can read tasks.
2. Restart your assistant session and ask it to use orbit_list to find the project. At each milestone, ask it to use orbit_record for a decision, rationale or next task. See [assistant setup](MCP.md). The global registrations reference this directory. Update them if you move it. Remove via codex mcp remove orbit, agy mcp remove orbit and claude mcp remove --scope user orbit.
3. Follow [provider setup](PROVIDERS.md). Connections shows sync results. Delete local items you no longer need. Imported identifiers remain hashed to avoid re-import. There is no two-way sync.
4. Follow [phone setup](PUSH.md) for private network access. Use a real contact for VAPID_SUBJECT. The server must be awake for sync and push.

## Maintenance

Run npm ci, npm test, npm run build and npm start from this directory. After editing the client rebuild and refresh. After server or .env changes restart the process. Tests use fake providers and a temporary database. The local API trusts other processes on the same computer. Only deploy on a trusted single-user host. Keep data/orbit.db and .env private. They contain plaintext personal data and secrets. Stop the process and copy data and .env to encrypted storage before upgrades. Restore with the process stopped. Never commit backups. The UI needs a connection to the server. Offline launches show a retry page.

The button component is adapted from the [shadcn registry](https://ui.shadcn.com/r/styles/new-york-v4/button.json). See [license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md).

## Everyday use

Today shows a live daily briefing in your browser's time zone. Select a counter to see its records. Tasks rank overdue work first, followed by today's deadlines, high priority and other work. Done today counts completions recorded since this feature was installed. Ctrl+K or Cmd+K focuses workspace search.

Inbox filters imported records by source and by Action, Waiting, FYI or Archived. Suggestions use title keywords locally. Set a category manually or switch back to automatic. Orbit archive and restore have no effect on the source account. Converting a message into a task makes it readable by assistants. Review the contents first.

Assistants combines high-level handoffs with optional session timing. See [MCP.md](MCP.md) for configuration and review. The phone navigation bar links directly to Today, Tasks, Inbox and Assistants.
