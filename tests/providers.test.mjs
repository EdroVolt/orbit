import test from "node:test";
import assert from "node:assert/strict";
import { clearTokenCache, sync, request } from "../src/server/providers.mjs";

const env = {
  GOOGLE_CLIENT_ID: "a",
  GOOGLE_CLIENT_SECRET: "b",
  GOOGLE_REFRESH_TOKEN: "r",
  MS_ACCESS_TOKEN: "test",
  SLACK_TOKEN: "test",
  TEAMS_CHAT_IDS: "chat",
  SLACK_CHANNEL_IDS: "C1",
};

test("sync reports Not configured when empty, deduplicates across providers, caches OAuth bearer tokens, and isolates auth failures", async (t) => {
  clearTokenCache();
  t.after(clearTokenCache);
  const records = new Map();
  const add = (item) => records.set(item.id, item);
  let denied = false;
  let refresh = 0;

  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("oauth2.googleapis.com")) {
      refresh++;
      return Response.json({ access_token: "test" });
    }
    assert.equal(options.headers.Authorization, "Bearer test");
    if (url.includes("slack.com"))
      return denied
        ? new Response("", { status: 401 })
        : Response.json({
            ok: true,
            messages: [{ ts: "12.34", text: "test" }],
          });
    if (url.includes("gmail.googleapis.com"))
      return Response.json(
        url.includes("format=metadata")
          ? {
              id: "1",
              labelIds: ["INBOX"],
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
  });

  for (const state of Object.values(await sync(add, {})))
    assert.equal(state, "Not configured");
  for (const state of Object.values(await sync(add, env)))
    assert.equal(state, "Synced · 1");
  assert.equal(records.size, 5);

  denied = true;
  const retry = await sync(add, env);
  assert.equal(retry.Slack, "Reconnect");
  assert.equal(retry.Gmail, "Synced · 1");
  assert.equal(refresh, 1);
  assert.equal(records.size, 5);
});

test("request retries transient GET failures but never replays POST or 401", async (t) => {
  for (const failure of [503, "network", 401, "post"]) {
    let calls = 0;
    const stub = t.mock.method(globalThis, "fetch", async () => {
      if (++calls > 1) return Response.json({ ok: true });
      if (failure === "network") throw new TypeError("offline");
      return new Response("", { status: failure === "post" ? 503 : failure });
    });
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
    stub.mock.restore();
  }
});

test("sync accepts empty provider pages and flags malformed Outlook, Teams and Slack envelopes", async (t) => {
  clearTokenCache();
  t.after(clearTokenCache);
  const records = new Map();
  const add = (item) => records.set(item.id, item);

  const emptyStub = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({ access_token: "test" });
    if (url.includes("slack.com"))
      return Response.json({ ok: true, messages: [] });
    if (url.includes("graph.microsoft.com"))
      return Response.json({ value: [] });
    return Response.json({});
  });
  for (const state of Object.values(await sync(add, env)))
    assert.equal(state, "Synced · 0");
  emptyStub.mock.restore();

  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("oauth2.googleapis.com"))
      return Response.json({ access_token: "test" });
    if (url.includes("slack.com")) return Response.json({ ok: true });
    return Response.json({});
  });
  const malformed = await sync(add, env);
  assert.equal(malformed.Outlook, "Sync failed");
  assert.equal(malformed.Teams, "Sync failed");
  assert.equal(malformed.Slack, "Sync failed");
  assert.equal(malformed.Gmail, "Synced · 0");
  assert.equal(records.size, 0);
});

test("sync evicts cached OAuth token on 401 and deduplicates concurrent refresh calls", async (t) => {
  clearTokenCache();
  t.after(clearTokenCache);
  const googleOnly = {
    GOOGLE_CLIENT_ID: "cid",
    GOOGLE_CLIENT_SECRET: "sec",
    GOOGLE_REFRESH_TOKEN: "rt-1",
    ORBIT_DISABLE: "Calendar",
  };
  let refreshes = 0;
  let failOnce = false;
  let releaseRefresh;
  const gate = new Promise((resolve) => {
    releaseRefresh = resolve;
  });

  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("oauth2.googleapis.com")) {
      const n = ++refreshes;
      if (n === 1) await gate;
      return Response.json({ access_token: "tok-" + n, expires_in: 3600 });
    }
    if (failOnce) {
      failOnce = false;
      return new Response("", { status: 401 });
    }
    return Response.json({ messages: [] });
  });

  // Two concurrent sync calls share a single OAuth refresh POST.
  const p1 = sync(() => {}, googleOnly);
  const p2 = sync(() => {}, googleOnly);
  releaseRefresh();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.Gmail, "Synced · 0");
  assert.equal(r2.Gmail, "Synced · 0");
  assert.equal(refreshes, 1);

  // A 401 evicts the cached token so the next sync refreshes cleanly.
  failOnce = true;
  const failed = await sync(() => {}, googleOnly);
  assert.equal(failed.Gmail, "Reconnect");
  const recovered = await sync(() => {}, googleOnly);
  assert.equal(recovered.Gmail, "Synced · 0");
  assert.equal(refreshes, 2);
});
