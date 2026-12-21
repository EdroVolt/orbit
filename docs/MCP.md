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

## Assistant visibility

The bridge lists and creates through `/api/work` and edits through `/api/work/:id`. The server filters before search, ranking, briefing and handoff counts. It rechecks writes against the current project and destination. Messages, private records, unresolved strong matches and invalid project links stay hidden. Standalone work and new projects default to visible. Private projects override child access. Owner clients preserve restrictions when moving work out of a private project. Older clients must refresh before creating tasks from messages. Review titles and notes before sharing. Visible text can contain information copied manually from other sources.

This boundary covers Orbit's MCP tools. Assistant names are self-reported. Separate permission to use the owner's browser, local HTTP API, shell or files can expose owner data. Remove the Orbit entry to disconnect. Previously shared content cannot be recalled.

### Owner controls

Choose Assistant access when creating or editing a project, task, decision or update. A private project keeps all its records private. Selecting Private on an individual record keeps it private even if its project later opens. Moving private work keeps it private by default. To share it, select Allow assistants or Use project setting, save and review the affected titles. Cancel to keep editing. If the content or access changes during review, refresh before trying again.

Settings → Privacy & assistants → Preview assistant access loads a local snapshot from the same work endpoint as the bridge. Search titles, projects and notes or open a result to edit it. Refresh for changes made on another device. Hiding a record does not remove copies already shared.

### Linked inbox tasks

Choose Create linked task from a saved message. Only the project is suggested. Copy subject is optional. Unassigned drafts default to private. Assigned drafts follow the project unless marked private. Review assistant-visible content before confirming. Only Orbit archives the message, and you can turn that off before saving. Existing archives remain archived.

Schema 5 adds a private link table. The owner API creates a task, records its link and optionally archives the original in one transaction. Retry the same draft after a connection failure. Creating another task uses a fresh request ID. Deletion and inbox purge clear references and retain only an opaque retry key. The original import key remains reserved. Restore the entire SQLite backup with the current schema in isolation. Never reconstruct links from titles or expose the owner item list to assistants.

### Upgrade and recovery

Hold production deployment until the [Phase 1 rollout review](PHASE-1.md) is approved. Stop all older servers and bridges before upgrading. Make and verify a consistent SQLite backup. Preview matches locally with `previewPrivacy` on a copy. Schema 4 adds policy tables without rewriting items. Existing tasks pause assistant operations and handoffs (HTTP 503) until the approved review workflow calls `applyPrivacy` with the preview revision. Schema 6 stores owner decisions. In Settings → Privacy & assistants, choose Preview migration. Check the local matches, confirm a verified backup and reconcile any newer restrictions. Apply protections only when ready to resume assistant access. This acknowledgement does not create or verify a backup.

Review later leaves access unchanged. After approval, use Pending, Protected, Reviewed and All to revisit tasks. Edit sensitive text before sharing. Keep private supports up to 100 selected tasks. Use project setting, Use default access and Mark unrelated require an individual preview and confirmation. Existing individual and project restrictions still win. Decisions change policy metadata without rewriting the original task.

A matching provider and HTTPS link flags a task for temporary protection. Either signal alone flags it for review without restricting access. A changed task invalidates the preview. An interrupted transaction leaves access paused. Retry with a fresh preview. For recovery, stop services, restore a verified snapshot in isolation and reapply the current schema and any later privacy decisions before reconnecting assistants. Never serve a restored copy with an older bridge or server. Restart all clients together.

Run `node --test tests/privacy.test.mjs tests/mcp.test.mjs tests/e2e.test.mjs` with synthetic fixtures.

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

## Assistant maintenance

Set `ORBIT_ASSISTANT_PAUSE=1` on the server and restart to return HTTP 503 for all work requests and activity submissions. Owner review and activity history remain available. Approval cannot clear this switch. Restart with the variable removed or set to `0` after verification. Other values abort startup before opening storage. Normal privacy checks still apply. This switch leaves provider sync, routines, push, and owner routes active. Use the [offline rehearsal](PHASE-1.md) for copies.

For a full release freeze set `ORBIT_RELEASE_MAINTENANCE=1` with explicit `ORBIT_DATA`. This suppresses provider startup, scheduled work, ordinary writes and assistant traffic. Keep `ORBIT_ASSISTANT_PAUSE=1` independently through the first normal service restart. Follow the [staged verification procedure](PHASE-1.md#controlled-maintenance-and-restart).

## Workspace dates

The authorized work response supplies `X-Orbit-Time-Zone`. The assistant uses this zone for `orbit_brief` fields `workspaceZone`, `today` and `dueTodayCount`. Older servers without the header default to Africa/Cairo. Project scope and privacy filters still apply.
