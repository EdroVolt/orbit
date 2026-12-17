import { sync, request } from "./providers.mjs";
import assert from "node:assert/strict";
const env = {
  GOOGLE_CLIENT_ID: "a",
  GOOGLE_CLIENT_SECRET: "b",
  GOOGLE_REFRESH_TOKEN: "r",
  MS_ACCESS_TOKEN: "test",
  SLACK_TOKEN: "test",
  TEAMS_CHAT_IDS: "chat",
  SLACK_CHANNEL_IDS: "C1",
};
const records = new Map();
const add = (item) => records.set(item.id, item);
let denied = false,
  refresh = 0;
globalThis.fetch = async (url, options) => {
  if (url.includes("oauth2.googleapis.com")) {
    refresh++;
    return Response.json({ access_token: "test" });
  }
  assert.equal(options.headers.Authorization, "Bearer test");
  if (url.includes("slack.com"))
    return denied
      ? new Response("", { status: 401 })
      : Response.json({ ok: true, messages: [{ ts: "12.34", text: "test" }] });
  if (url.includes("gmail.googleapis.com"))
    return Response.json(
      url.includes("format=metadata")
        ? {
            id: "1",
            payload: { headers: [{ name: "Subject", value: "Hello" }] },
          }
        : { messages: [{ id: "1" }] },
    );
  if (url.includes("calendar"))
    return Response.json({ items: [{ id: "1", summary: "Review" }] });
  return Response.json({
    value: [
      {
        id: "1",
        messageType: "message",
        subject: "Update",
        body: { content: "Hi" },
      },
    ],
  });
};
for (const state of Object.values(await sync(add, {})))
  assert.equal(state, "Not configured");
for (const state of Object.values(await sync(add, env)))
  assert.equal(state, "Synced · 1");
assert.equal(records.size, 5);
denied = true;
const retry = await sync(add, env);
assert.equal(retry.Slack, "Reconnect");
assert.equal(retry.Gmail, "Synced · 1");
assert.equal(refresh, 2);
for (const failure of [503, "network", 401, "post"]) {
  let calls = 0;
  globalThis.fetch = async () => {
    if (++calls > 1) return Response.json({ ok: true });
    if (failure === "network") throw new TypeError("offline");
    return new Response("", { status: failure === "post" ? 503 : failure });
  };
  const read = request("https://example.invalid", {
    method: failure === "post" ? "POST" : "GET",
  });
  if (failure === "post" || failure === 401) {
    await assert.rejects(read);
    assert.equal(calls, 1);
  } else {
    assert.equal((await read).ok, true);
    assert.equal(calls, 2);
  }
}
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url) => {
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({ access_token: "test" });
    if (url.includes("slack.com"))
      return Response.json({ ok: true, messages: [] });
    if (url.includes("graph.microsoft.com"))
      return Response.json({ value: [] });
    return Response.json({});
  };
  for (const state of Object.values(await sync(add, env)))
    assert.equal(state, "Synced · 0");
  globalThis.fetch = async (url) => {
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({ access_token: "test" });
    if (url.includes("slack.com")) return Response.json({ ok: true });
    return Response.json({});
  };
  const malformed = await sync(add, env);
  assert.equal(malformed.Outlook, "Sync failed");
  assert.equal(malformed.Teams, "Sync failed");
  assert.equal(malformed.Slack, "Sync failed");
  assert.equal(malformed.Gmail, "Synced · 0");
  assert.equal(records.size, 5);
} finally {
  globalThis.fetch = originalFetch;
}
