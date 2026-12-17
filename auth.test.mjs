import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { setupAuth } from "./auth.mjs";
import { createHash } from "node:crypto";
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
  let saved,
    challenge,
    granted = gmail;
  setupAuth(
    app,
    api,
    port,
    "./test-data",
    async () => {},
    env,
    (name) => ({
      getPassword: () => null,
      setPassword: (x) => {
        if (name === "GOOGLE") saved = x;
      },
    }),
  );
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
  async function start(id, events = false) {
    const r = await http(base + "/api/connect/" + id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ calendar: events }),
    });
    const params = new URL((await r.json()).url).searchParams;
    if (id === "google")
      assert.equal(
        params.get("scope"),
        events ? gmail + " " + calendar : gmail,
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
  const remoteAccounts = await (
    await http(base + "/api/accounts", {
      headers: { "Tailscale-User-Login": "owner@example.com" },
    })
  ).json();
  assert.equal(remoteAccounts.google.ready, false);
  assert.equal(
    (
      await http(base + "/api/connect/google", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Tailscale-User-Login": "owner@example.com",
        },
        body: "{}",
      })
    ).status,
    403,
  );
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
  assert.equal(saved, "test-value");
  assert.equal((await finish()).status, 403);
  const consent = async () =>
    (await (await start("google", true))()).headers.get("location");
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "yes");
  granted = gmail + " " + calendar;
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  granted = undefined;
  assert.equal(await consent(), "/#connected");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
  granted = calendar;
  assert.equal(await consent(), "/#failed");
  assert.equal(env.ORBIT_GMAIL_ONLY, "no");
});
