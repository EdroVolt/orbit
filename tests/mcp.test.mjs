import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

test("stdio MCP tools read /api/work, search, record, complete, update, and isolate inbox messages", async (t) => {
  const items = [
    { id: "msg-1", kind: "message", title: "PRIVATE email", notes: "SECRET" },
    { id: "p", kind: "project", title: "Orbit", extra: "PRIVATE" },
    {
      id: "task-1",
      kind: "task",
      project: "p",
      title: "Ship scoped MCP tools",
      notes: "Add search and complete",
      done: false,
      priority: "Normal",
      due: "",
    },
  ];
  const mock = createServer(async (req, res) => {
    if (req.url === "/api/work" && req.method === "GET") {
      return res.end(
        JSON.stringify(items.filter((item) => item.kind !== "message")),
      );
    }
    if (req.url === "/api/items" && req.method === "POST") {
      let data = "";
      for await (const chunk of req) data += chunk;
      const body = JSON.parse(data);
      if (
        body.project &&
        !items.some((i) => i.kind === "project" && i.id === body.project)
      ) {
        return res.writeHead(400).end("Invalid project");
      }
      const created = { ...body, id: "created-" + items.length };
      items.push(created);
      return res.end(JSON.stringify(created));
    }
    if (req.url?.startsWith("/api/work/") && req.method === "PATCH") {
      const id = decodeURIComponent(req.url.slice("/api/work/".length));
      const idx = items.findIndex((i) => i.id === id && i.kind !== "message");
      if (idx < 0) return res.writeHead(404).end();
      let data = "";
      for await (const chunk of req) data += chunk;
      const patch = JSON.parse(data);
      items[idx] = { ...items[idx], ...patch };
      return res.end(JSON.stringify(items[idx]));
    }
    return res.writeHead(404).end();
  });
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
  t.after(() => mock.close());

  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      // Exercise the documented root mcp.mjs compatibility shim end-to-end.
      args: [fileURLToPath(new URL("../mcp.mjs", import.meta.url))],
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

  const list = async (args) =>
    (await client.callTool({ name: "orbit_list", arguments: args })).content[0]
      .text;
  assert.doesNotMatch(await list({}), /PRIVATE/);
  assert.match(await list({ project: "p", kind: "decision" }), /SQLite/);

  const brief = (
    await client.callTool({ name: "orbit_brief", arguments: { project: "p" } })
  ).content[0].text;
  assert.match(brief, /SQLite/);
  assert.doesNotMatch(brief, /PRIVATE/);

  // orbit_search finds matching work items and excludes inbox messages.
  const searchRes = (
    await client.callTool({
      name: "orbit_search",
      arguments: { query: "SQLite", project: "p" },
    })
  ).content[0].text;
  assert.match(searchRes, /Use SQLite/);
  const secretSearch = (
    await client.callTool({
      name: "orbit_search",
      arguments: { query: "PRIVATE" },
    })
  ).content[0].text;
  assert.equal(secretSearch, "[]");

  // orbit_complete marks tasks done and rejects messages and non-task records.
  const completed = await client.callTool({
    name: "orbit_complete",
    arguments: { id: "task-1", done: true },
  });
  assert.notEqual(completed.isError, true);
  assert.equal(JSON.parse(completed.content[0].text).done, true);
  assert.equal(
    (
      await client.callTool({
        name: "orbit_complete",
        arguments: { id: "msg-1" },
      })
    ).isError,
    true,
  );
  assert.equal(
    (
      await client.callTool({
        name: "orbit_complete",
        arguments: { id: "p" },
      })
    ).isError,
    true,
  );

  // orbit_update edits non-message fields and rejects messages or empty patches.
  const updated = await client.callTool({
    name: "orbit_update",
    arguments: {
      id: "task-1",
      title: "Shipped scoped MCP tools",
      priority: "High",
    },
  });
  assert.notEqual(updated.isError, true);
  const parsedUpdate = JSON.parse(updated.content[0].text);
  assert.equal(parsedUpdate.title, "Shipped scoped MCP tools");
  assert.equal(parsedUpdate.priority, "High");
  assert.equal(
    (
      await client.callTool({
        name: "orbit_update",
        arguments: { id: "msg-1", title: "Tamper" },
      })
    ).isError,
    true,
  );
  assert.equal(
    (
      await client.callTool({
        name: "orbit_update",
        arguments: { id: "task-1" },
      })
    ).isError,
    true,
  );
});
