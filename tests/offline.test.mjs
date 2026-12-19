import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
test("shared content stays in an escaped preview until explicit save", async () => {
  let handle;
  script("sw.js", {
    self: {
      location: { origin: "https://orbit.test" },
      addEventListener(name, fn) {
        if (name === "fetch") handle = fn;
      },
    },
    URL,
    Response,
    Set,
    caches: {
      keys: async () => [],
      match: async (path) =>
        new Response(
          readFileSync(new URL("../public" + path, import.meta.url)),
        ),
    },
  });
  const data = new FormData();
  data.set("title", '"><img src=x>');
  data.set("text", "https://example.org");
  data.set("url", "https://example.org");
  let response;
  handle({
    waitUntil() {},
    request: {
      headers: new Headers({ "Sec-Fetch-Site": "none", Origin: "null" }),
      mode: "navigate",
      method: "POST",
      url: "https://orbit.test/share",
      formData: async () => data,
    },
    respondWith(p) {
      response = p;
    },
  });
  const preview = await response;
  assert.equal(preview.headers.get("cache-control"), "no-store");
  const html = await preview.text();
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img"));
  assert.equal(html.split("https://example.org").length, 2);
  assert.ok(html.includes("Cancel"));
  for (const headers of [
    { "Sec-Fetch-Site": "cross-site", Origin: "null" },
    { "Sec-Fetch-Site": "cross-site" },
    { Origin: "https://elsewhere.test" },
  ]) {
    handle({
      waitUntil() {},
      request: {
        mode: "navigate",
        method: "POST",
        url: "https://orbit.test/share",
        headers: new Headers(headers),
      },
      respondWith(p) {
        response = p;
      },
    });
    assert.equal((await response).status, 403);
  }
});
function script(name, globals) {
  runInNewContext(
    readFileSync(new URL("../public/" + name, import.meta.url), "utf8"),
    globals,
  );
}
test("share cancellation writes nothing and explicit save queues the edited title once", () => {
  const input = { value: "shared" },
    a = {},
    form = {},
    status = {},
    saved = [],
    routes = [];
  const ctx = {
    document: { querySelector: (q) => ({ input, a, form })[q] ?? status },
    crypto,
    localStorage: { setItem: (...args) => saved.push(args) },
    location: { pathname: "/share", replace: (path) => routes.push(path) },
    addEventListener: () => {},
  };
  script("offline.js", ctx);
  const e = { preventDefault() {} };
  a.onclick(e);
  assert.deepEqual(routes, ["/"]);
  assert.equal(saved.length, 0);
  input.value = "a".repeat(501);
  form.onsubmit(e);
  assert.equal(saved.length, 0);
  input.value = "  edited  ";
  form.onsubmit(e);
  form.onsubmit(e);
  assert.equal(saved.length, 1);
  assert.match(saved[0][0], /^orbit\.capture\./);
  assert.equal(saved[0][1], "edited");
});
test("Offline retry ignores whitespace but protects edits and storage failures", () => {
  const field = { value: "   " },
    form = {},
    link = {},
    status = {};
  let resumed = false;
  const context = {
    document: {
      querySelector: (q) => ({ input: field, a: link, form })[q] || status,
    },
    addEventListener: (name, fn) => (context[name] = fn),
    location: {
      assign: () => {
        resumed = true;
      },
    },
    crypto,
    get localStorage() {
      throw Error("denied");
    },
  };
  script("offline.js", context);
  let stopped = false;
  const e = {
    preventDefault() {
      stopped = true;
    },
  };
  link.onclick(e);
  assert.equal(stopped, false);
  context.online();
  assert.equal(resumed, true);
  field.value = "Still needed";
  link.onclick(e);
  assert.equal(stopped, true);
  form.onsubmit(e);
  assert.match(status.textContent, /Storage unavailable/);
  assert.equal(field.value, "Still needed");
});
test("Failed cache upgrade retains working capture assets and bypasses private API requests", async () => {
  const events = {},
    origin = "https://orbit.test",
    stores = new Map();
  let fail = true,
    requests = 0;
  const caches = {
    match: (path, { cacheName }) => stores.get(cacheName)?.get(path),
    keys: () => [...stores.keys()],
    delete: (name) => stores.delete(name),
    open: (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const data = stores.get(name);
      return {
        match: (path) => data.get(path),
        addAll: (paths) => {
          if (fail) throw Error();
          for (const path of paths) data.set(path, "fresh" + path);
        },
      };
    },
  };
  stores.set(
    "orbit-capture-v2",
    new Map([
      ["/offline.html", "previous form"],
      ["/offline.js", "previous script"],
    ]),
  );
  script("sw.js", {
    self: {
      location: { origin },
      addEventListener: (name, fn) => (events[name] = fn),
    },
    caches,
    URL,
    Response,
    fetch: async () => {
      requests++;
      return new Response("", { status: 503 });
    },
    console: { warn() {} },
  });
  async function send(name, path = "/") {
    let result;
    const jobs = [];
    events[name]({
      request: { url: origin + path, method: "GET", mode: "navigate" },
      waitUntil: (p) => jobs.push(p),
      respondWith: (p) => {
        result = p;
      },
    });
    await Promise.all(jobs);
    return result;
  }
  await send("install");
  await send("activate");
  assert.equal(await send("fetch"), "previous form");
  assert.equal(await send("fetch", "/offline.js"), "previous script");
  const retained = stores.get("orbit-capture-v2");
  fail = false;
  let share, repair;
  events.fetch({
    waitUntil(p) {
      repair = p;
    },
    request: {
      mode: "navigate",
      method: "POST",
      url: origin + "/share",
      headers: new Headers(),
    },
    respondWith(p) {
      share = p;
    },
  });
  assert.equal(
    (await share).status,
    503,
    "pre-share scripts cannot handle cancel",
  );
  assert.ok(repair);
  await repair;
  const [repaired] = stores.values();
  assert.equal(repaired.get("/offline.html"), "fresh/offline.html");
  assert.equal(repaired.get("/offline.js"), "fresh/offline.js");
  assert.equal(stores.has("orbit-capture-v2"), false);
  const before = requests;
  assert.equal(await send("fetch", "/api/items"), undefined);
  assert.equal(requests, before);
  // Replay the upgrade with two concurrent launches.
  stores.clear();
  stores.set("orbit-capture-v2", retained);
  const recovered = await Promise.all([send("fetch"), send("fetch")]);
  assert.ok(
    recovered.every(
      (value) => value === "fresh/offline.html" || value === "previous form",
    ),
  );
  assert.equal(stores.has("orbit-capture-v2"), false);
  assert.equal(await send("fetch"), "fresh/offline.html");
});
