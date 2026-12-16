# Orbit assistant bridge

Start Orbit on the same machine as the assistant. The bridge uses Node 24 and the loopback API on port 4321. If using another port, set ORBIT_MCP_PORT in the MCP client environment. Run the following from this folder in PowerShell for each installed client you want to use.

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

The tools provide explicit reads and additions only. They never import previous sessions. Connected clients can read summaries across projects, including details copied into tasks. Message records are excluded. Assistant names are self-reported. Remove the orbit entry to disconnect. Test without accounts using node --test mcp.test.mjs.
