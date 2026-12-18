# Orbit • personal work hub

## Daily loop
Review due work and unread signals. Promote a message to a task with provenance, group by project, capture decisions with rationale, and close tasks. Each agent explicitly records concise handoffs. Never crawl chat logs or auto-send replies. Default to empty personal data. Mobile prioritizes capture and reminders. Desktop prioritizes scanning and search. Use system appearance plus manual light and dark.

## Research and choices
Use one local stdio MCP adapter for [Codex](https://developers.openai.com/codex/mcp/), [Claude Code](https://code.claude.com/docs/en/mcp) and [Antigravity](https://antigravity.google/docs/plugins/?tab=ide). Limit agent access to work records. Treat imported content as untrusted. Use delegated reads and bounded periodic pulls with stable IDs. [Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes) restricts metadata access, so keep credentials server-side and request only required scopes. [Teams](https://learn.microsoft.com/graph/api/chat-list-messages?view=graph-rest-1.0) needs chat access and may require tenant approval. [Slack](https://docs.slack.dev/reference/methods/conversations.history/) visibility depends on membership and scopes. Avoid exhaustive backfills. [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) requires home screen installation and a user gesture for iPhone push.

## Architecture and operations
React + shadcn, one Node 24 process and SQLite on persistent disk (see [README.md](../README.md) for setup and operations). Browser-only scheduling fails when closed. Hosted multi-tenant services add unnecessary identity and operations work. Start on loopback, extend via authenticated private HTTPS proxy. Keep secrets out of source and backups encrypted. One owner, no shared-device access. Store times as UTC, display local. Only cache shell assets. Push is best effort, keep overdue tasks visible. Stop service before backing up data directory and test restoration on a separate port. Review imported records weekly and purge obsolete personal data. No telemetry. Future work includes retention policies, multi-account sync, calendar conflict resolution and encrypted managed hosting.

## Trello cards in dependency order
1. Build local persistence and API — restart retains projects, tasks and decisions, reject unknown origins.
2. Build Today, project, task and decision views — capture, edit, search and complete work on desktop and phone in both themes.
3. Add inbox and provider adapters — deduplicate imports, surface auth failures, promote a message.
4. Expose MCP tools — verify a local client can record a handoff and read project context.
5. Package PWA and reminders — validate manifest, worker, subscriptions and scheduler.
6. Release — run production build, exercise critical flows, document consent and recovery.
7. Live acceptance — connect accounts with owner consent, compare imported items to source, test closed-app delivery on installed phone over HTTPS.
