import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

test("stdio records handoffs, excludes messages and rejects unknown projects", async (t) => {
  const items = [
    { kind: "message", title: "PRIVATE" },
    { kind: "project", id: "p", title: "Orbit", extra: "PRIVATE" },
  ];
  const mock = createServer(async (req, res) => {
    if (req.url != "/api/items") return res.writeHead(404).end();
    if (req.method === "GET") return res.end(JSON.stringify(items));
    let data = "";
    for await (const chunk of req) data += chunk;
    items.push({ ...JSON.parse(data), id: "test" });
    res.end(JSON.stringify(items.at(-1)));
  });
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
  t.after(() => mock.close());
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/mcp/mcp.mjs", import.meta.url))],
      env: { ORBIT_MCP_PORT: String(mock.address().port) },
    }),
  );
  t.after(() => client.close());
  const write = (project) =>
    client.callTool({
      name: "orbit_record",
      arguments: {
        kind: "decision",
        title: "Use SQLite",
        project,
        source: "Codex",
      },
    });
  assert.equal((await write("bad")).isError, true);
  assert.match((await write("p")).content[0].text, /SQLite/);
  assert.equal(items.length, 3);
  const list = async (args) =>
    (await client.callTool({ name: "orbit_list", arguments: args })).content[0]
      .text;
  assert.doesNotMatch(await list({}), /PRIVATE/);
  const brief = (
    await client.callTool({ name: "orbit_brief", arguments: { project: "p" } })
  ).content[0].text;
  assert.match(brief, /SQLite/);
  assert.doesNotMatch(brief, /PRIVATE/);
  assert.match(await list({ project: "p", kind: "decision" }), /SQLite/);
});
