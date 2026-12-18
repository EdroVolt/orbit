import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { sync } from "../src/server/providers.mjs";
import { setupAuth, calendarEnabled } from "../src/server/auth.mjs";
import { createHash } from "node:crypto";
test("Legacy Google credential and Calendar setting remain readable without migration", () => {
  const env = { GOOGLE_CLIENT_ID: "demo", GOOGLE_CLIENT_SECRET: "demo" };
  const values = { GOOGLE: "legacy-token", Calendar: "yes" };
  setupAuth(
    express(),
    express.Router(),
    4321,
    "./test-data",
    async () => {},
    env,
    (name) => ({ getPassword: () => values[name] }),
  );
  assert.equal(env.GOOGLE_REFRESH_TOKEN, values.GOOGLE);
  assert.equal(calendarEnabled(env), true);
});
test("Keyring errors disable Calendar and preserve rotated tokens in memory", async (t) => {
  const env = {
    GOOGLE_CLIENT_ID: "fixture",
    GOOGLE_CLIENT_SECRET: "fixture",
    GOOGLE_REFRESH_TOKEN: "old",
  };
  t.mock.method(console, "warn", () => {});
  const persist = setupAuth(
    express(),
    express.Router(),
    4321,
    "./test-data",
    async () => {},
    env,
    () => {
      throw Error("locked");
    },
  );
  assert.equal(calendarEnabled(env), false);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ access_token: "fixture", refresh_token: "new" }),
  );
  const result = await sync(() => {}, env, persist);
  assert.equal(result.Gmail, "Reconnect");
  assert.equal(env.GOOGLE_REFRESH_TOKEN, "new");
  assert.equal(calendarEnabled(env), false);
});
test("Manual Google credentials share the same calendar state across sync and features", async (t) => {
  const env = {
    GOOGLE_CLIENT_ID: "fixture",
    GOOGLE_CLIENT_SECRET: "fake",
    GOOGLE_REFRESH_TOKEN: "dummy",
  };
  setupAuth(
    express(),
    express.Router(),
    4321,
    "./test-data",
    async () => {},
    env,
    (name) => ({ getPassword: () => (name === "Calendar" ? "no" : null) }),
  );
  assert.equal(calendarEnabled(env), false);
  assert.equal(env.GOOGLE_REFRESH_TOKEN, "dummy");
  let calls = 0;
  t.mock.method(global, "fetch", async (url) => {
    if (url.includes("oauth2"))
      return Response.json({
        access_token: "fixture",
        scope: "https://www.googleapis.com/auth/calendar.events.readonly",
      });
    if (url.includes("/calendar/")) calls++;
    return Response.json({});
  });
  for (const [disabled, only, expected] of [
    ["", undefined, true],
    ["Calendar", "no", false],
    ["", "yes", false],
  ]) {
    env.ORBIT_DISABLE = disabled;
    env.ORBIT_GMAIL_ONLY = only;
    const status = await sync(() => {}, env);
    assert.equal(status.Calendar.startsWith("Synced"), expected);
    assert.equal(calendarEnabled(env), expected);
  }
  assert.equal(calls, 1);
});
test("Local consent is bound to the browser, uses PKCE and expires after one use", async (t) => {
  const app = express(),
    api = express.Router();
  app.use("/api", express.json(), api);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const port = server.address().port,
    base = "http://127.0.0.1:" + port;
  const env = {
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "fake",
    MS_CLIENT_ID: "test",
  };
  const gmail = "https://www.googleapis.com/auth/gmail.metadata",
    calendar = "https://www.googleapis.com/auth/calendar.events.readonly";
  let denyPreference = false;
  let saved,
    challenge,
    granted = gmail;
  const vault = new Map();
  const entry = (name) => ({
    getPassword: () => vault.get(name),
    setPassword: (x) => {
      if (name === "GOOGLE" && denyPreference) throw Error("denied");
      vault.set(name, x);
      if (name === "GOOGLE") saved = x;
    },
  });
  const restart = () => {
    const config = {
      GOOGLE_CLIENT_ID: "fake",
      GOOGLE_CLIENT_SECRET: "fixture",
    };
    setupAuth(
      express(),
      express.Router(),
      port,
      "./test-data",
      async () => {},
      config,
      entry,
    );
    return config.ORBIT_GMAIL_ONLY;
  };
  setupAuth(app, api, port, "./test-data", async () => {}, env, entry);
  const http = global.fetch;
  t.mock.method(global, "fetch", async (url, { body }) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(
      createHash("sha256")
        .update(body.get("code_verifier"))
        .digest("base64url"),
      challenge,
    );
    return Response.json({
      scope: granted,
      refresh_token: "test-value",
    });
  });
  async function start(id, events = false, expected = events) {
    const r = await http(base + "/api/connect/" + id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(events === null ? {} : { calendar: events }),
    });
    const params = new URL((await r.json()).url).searchParams;
    if (id === "google")
      assert.equal(
        params.get("scope"),
        expected ? gmail + " " + calendar : gmail,
      );
    challenge = params.get("code_challenge");
    const cookie = r.headers.get("set-cookie").split(";")[0];
    return (code = true, send = true) =>
      http(
        params.get("redirect_uri") +
          "?state=" +
          params.get("state") +
          (code ? "&code=demo" : ""),
        { headers: { cookie: send ? cookie : "" }, redirect: "manual" },
      );
  }
  for (const header of [
    { "Tailscale-User-Login": "owner@example.com" },
    { Forwarded: "for=198.51.100.1" },
  ]) {
    const remoteAccounts = await (
      await http(base + "/api/accounts", { headers: header })
    ).json();
    assert.equal(remoteAccounts.google.ready, false);
    assert.equal(
      (
        await http(base + "/api/connect/google", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...header },
          body: "{}",
        })
      ).status,
      403,
    );
  }
  const cancel = await start("microsoft");
  assert.equal((await cancel(false)).headers.get("location"), "/#cancelled");
  const stale = await start("google");
  const real = Date.now;
  const clock = t.mock.method(Date, "now", () => real() + 660000);
  assert.equal((await stale()).status, 403);
  clock.mock.restore();
  const finish = await start("google");
  assert.equal((await finish(true, false)).status, 403);
  assert.equal((await finish()).headers.get("location"), "/#connected");
  assert.equal(env.GOOGLE_REFRESH_TOKEN, "test-value");
  assert.ok(saved.startsWith("orbit-google-v1:"));
  assert.equal((await finish()).status, 403);
  const consent = async () =>
    (await (await start("google", true))()).headers.get("location");
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "yes");
  assert.equal(restart(), "yes");
  granted = gmail + " " + calendar;
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  assert.equal(restart(), "no");
  await start("google", null, true);
  granted = undefined;
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  granted = calendar;
  assert.equal(await consent(), "/#failed");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  env.ORBIT_DISABLE = "Gmail, Teams, Slack, Outlook, Other, Calendar";
  await start("google", true, false);
  delete env.ORBIT_DISABLE;
  const previous = saved;
  denyPreference = true;
  granted = gmail;
  assert.equal(
    (await (await start("google", false))()).headers.get("location"),
    "/#credential-error",
  );
  assert.equal(saved, previous);
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  denyPreference = false;
  assert.equal(restart(), "no");
  granted = gmail + " " + calendar;
  assert.equal(
    (await (await start("google", false))()).headers.get("location"),
    "/#connected",
  );
  assert.equal(restart(), "yes");
});
