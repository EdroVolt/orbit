import assert from "node:assert/strict";
import test from "node:test";
import { createReader, github, watch } from "../src/server/watch.mjs";

function makeApi() {
  const routes = new Map();
  return {
    get(path, handler) {
      routes.set(path, handler);
    },
    read(path) {
      let body;
      routes.get(path)({}, { json: (data) => (body = data) });
      return body;
    },
  };
}

function jsonResponse(data, status = 200, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    async json() {
      return data;
    },
  };
}

test("github keeps review status when check-runs fails independently", async () => {
  const rows = await github("acme/orbit", async (url) => {
    if (url.includes("/pulls?state=open")) {
      return [
        { number: 7, title: "Fix cache", draft: false, head: { sha: "sha7" } },
      ];
    }
    if (url.includes("/check-runs")) {
      throw Error("Feed unavailable");
    }
    if (url.includes("/reviews")) {
      return [{ user: { id: 2 }, state: "CHANGES_REQUESTED" }];
    }
    throw Error("Unexpected URL");
  });

  assert.deepEqual(rows, [
    {
      title: "acme/orbit #7 · Fix cache",
      url: "https://github.com/acme/orbit/pull/7",
      detail: "Open · Changes requested · Checks unavailable",
    },
  ]);
});

test("malformed review rows preserve valid checks and flag partial results", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/pulls?"))
      return jsonResponse([
        { number: 1, title: "Example", head: { sha: "abc" } },
      ]);
    if (url.includes("/reviews")) return jsonResponse([null]);
    return jsonResponse({ check_runs: [{ conclusion: "success" }] });
  });
  const api = makeApi();
  const run = watch(api, { ORBIT_REPOS: "acme/orbit" });
  t.after(run.stop);
  await run.ready;
  const feed = api.read("/watch")["GitHub · acme/orbit"];
  assert.equal(feed.partial, true);
  assert.match(feed.rows[0].detail, /1 check finished/);
});

test("watch flags both partial and limited when a GitHub detail call is rate limited", async (t) => {
  const errLog = t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/pulls?state=open")) {
      return jsonResponse([
        {
          number: 31,
          title: "Review limited",
          draft: false,
          head: { sha: "sha31" },
        },
      ]);
    }
    if (url.includes("/check-runs")) {
      return jsonResponse({ check_runs: [{ conclusion: "success" }] });
    }
    if (url.includes("/reviews")) {
      return jsonResponse({ message: "API rate limit exceeded" }, 403, {
        "x-ratelimit-remaining": "0",
      });
    }
    throw Error("Unexpected URL");
  });

  const api = makeApi();
  const feedRun = watch(api, { ORBIT_REPOS: "acme/orbit" });
  t.after(feedRun.stop);
  await feedRun.ready;

  const feed = api.read("/watch")["GitHub · acme/orbit"];
  assert.equal(feed.partial, true);
  assert.equal(feed.limited, true);
  assert.equal(feed.error, undefined);
  assert.deepEqual(feed.rows, [
    {
      title: "acme/orbit #31 · Review limited",
      url: "https://github.com/acme/orbit/pull/31",
      detail: "Open · Reviews unavailable · 1 check finished",
    },
  ]);
  assert.equal(errLog.mock.callCount(), 0);
});

test("watch flags error and limited on top-level 429 rate limit", async (t) => {
  const errLog = t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async () =>
    jsonResponse({ message: "Too many requests" }, 429, {
      "retry-after": "60",
    }),
  );

  const api = makeApi();
  const feedRun = watch(api, { ORBIT_REPOS: "acme/orbit" });
  t.after(feedRun.stop);
  await feedRun.ready;

  const feed = api.read("/watch")["GitHub · acme/orbit"];
  assert.equal(feed.error, true);
  assert.equal(feed.limited, true);
  assert.equal(feed.partial, undefined);
  assert.equal(feed.rows, undefined);
  assert.equal(errLog.mock.callCount(), 0);
});

test("createReader sends If-None-Match and reuses cached JSON on HTTP 304", async (t) => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    seen.push(options.headers["If-None-Match"] || null);
    if (options.headers["If-None-Match"] === '"v1"') {
      return jsonResponse(null, 304);
    }
    return jsonResponse(
      [{ number: 9, title: "Cached PR", head: { sha: "s" } }],
      200,
      {
        etag: '"v1"',
      },
    );
  });

  const reader = createReader();
  const first = await reader("https://api.github.com/repos/acme/orbit/pulls");
  const second = await reader("https://api.github.com/repos/acme/orbit/pulls");
  assert.deepEqual(seen, [null, '"v1"']);
  assert.deepEqual(second, first);

  // 200 without ETag clears the cached ETag; lowercase authorization skips cache.
  const noTagSeen = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    noTagSeen.push(options.headers["If-None-Match"] || null);
    return jsonResponse([{ ok: true }], 200, {});
  });
  await reader("https://api.github.com/repos/acme/orbit/pulls");
  await reader("https://api.github.com/repos/acme/orbit/pulls");
  assert.deepEqual(noTagSeen, ['"v1"', null]);

  const authSeen = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    authSeen.push(options.headers["If-None-Match"] || null);
    if (!options.headers.authorization && !options.headers.Authorization) {
      return jsonResponse({ public: true }, 200, { etag: '"pub"' });
    }
    return jsonResponse({ private: true }, 200, { etag: '"secret"' });
  });
  // Prime the exact URL anonymously, then verify an authorized call sends no ETag and never reuses anonymous data.
  const anon = await reader("https://api.trello.com/1/boards/demo");
  const authed = await reader("https://api.trello.com/1/boards/demo", {
    authorization: "OAuth demo",
  });
  await reader("https://api.trello.com/1/boards/demo", {
    authorization: "OAuth demo",
  });
  assert.deepEqual(anon, { public: true });
  assert.deepEqual(authed, { private: true });
  assert.deepEqual(authSeen, [null, null, null]);
});
