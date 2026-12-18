# Orbit assistant bridge

Start Orbit on the same machine as the assistant. The bridge uses Node 24 and the loopback API on port 4321. If using another port, set ORBIT_MCP_PORT in the client environment. Run the following from the Orbit repository root in PowerShell for each installed client you want to use.

## [Codex](https://developers.openai.com/codex/mcp/)

~~~powershell
codex mcp add orbit -- node (Resolve-Path ./mcp.mjs).Path
~~~

## [Claude Code](https://code.claude.com/docs/en/mcp)

~~~powershell
claude mcp add --transport stdio --scope user orbit -- node (Resolve-Path ./mcp.mjs).Path
~~~

## [Antigravity](https://antigravity.google/docs/mcp/) and JSON clients

In Antigravity App, open Customizations → Installed → MCP Servers → Copy Config File Path. Open that file and merge the orbit entry into mcpServers. Generate the exact JSON with this command.

~~~powershell
@{mcpServers=@{orbit=@{command=(Get-Command node).Source;args=@((Resolve-Path ./mcp.mjs).Path)}}} | ConvertTo-Json -Depth 6
~~~

Restart the client. Leave write confirmation enabled. Test with this prompt.

> Call orbit_list with kind project. If Orbit is missing, create it with orbit_record. Record a short update under its ID describing what we completed, what remains, and your assistant name as source.

For ongoing use add this rule to the selected project's assistant instructions.

> At session start, read the project's Orbit summaries. At handoff, record one concise update and any distinct decisions with rationale. Look for duplicates first. Include only high-level work details. Omit secrets and message content.

The tools provide explicit reads and scoped work updates only. They read from `/api/work` and write via `/api/items` and `/api/work/:id`, enforcing server-side inbox exclusion. They never import previous sessions or modify inbox messages. Connected clients can read summaries across projects, including details copied into tasks. Assistant names are self-reported. Remove the orbit entry to disconnect. Test without accounts using `node --test tests/mcp.test.mjs`.

## Available MCP tools

- `orbit_list`: Read work summaries filtered by optional `kind` (`project`, `task`, `decision`, `update`), `project`, and `limit` (1–50).
- `orbit_brief`: Resume work with ranked open tasks (`next`) and latest updates or decisions (`recent`), optionally scoped to a `project`.
- `orbit_search`: Keyword search across non-message work records (`query`, optional `kind`, `project`, `limit` 1–25).
- `orbit_record`: Add one concise `project`, `task`, `decision`, or `update` with your assistant name as `source`.
- `orbit_complete`: Mark an existing `task` complete or reopen it by `id` (`done`, default `true`). Rejects messages and non-task records.
- `orbit_update`: Update `title`, `notes`, `priority`, `due`, or `project` on an existing non-message record by `id`. Rejects messages and invalid field combinations.

## Session activity and project briefing

Use orbit_brief with a project ID to retrieve the five next tasks and five latest updates or decisions. Omit the ID for a workspace briefing. Inbox messages are excluded even when flagged for action.

Run the following from the Orbit repository root for any additional workspace you want to track. Use orbit_list with kind project to find the ID.

~~~powershell
node install-hooks.mjs "C:\path\to\project" PROJECT_UUID
~~~

The installer adds project-local [Codex](https://developers.openai.com/codex/hooks/), [Claude Code](https://code.claude.com/docs/en/hooks) and [Antigravity](https://antigravity.google/docs/hooks/) SessionStart and Stop commands. Review changes in .codex/hooks.json, .claude/settings.local.json and .agents/hooks.json before trusting them. Keep these machine-specific files out of other repositories. In Codex open /hooks in the CLI or Settings → Hooks in the app and review both commands for the trusted folder. Start a new session after configuration.

The hook receives the client event on standard input. Only the source, a hash of the session ID scoped to the project, project ID and event type are posted to the loopback server. No transcript files are opened. If the server is unavailable, events are dropped. Sessions show first and last observed events, not elapsed work or continuous presence. The latest 200 sessions are shown and the next event prunes sessions untouched for 30 days. Only explicit orbit_record handoffs contain notes.

To disable, remove just the hook.mjs commands in each local config or the orbit-activity block for Antigravity. Moving Orbit requires replacing absolute hook paths.
