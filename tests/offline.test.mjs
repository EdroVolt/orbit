import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
function script(name, globals) {
  runInNewContext(
    readFileSync(new URL("../public/" + name, import.meta.url), "utf8"),
    globals,
  );
}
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
  const before = requests;
  assert.equal(await send("fetch", "/api/items"), undefined);
  assert.equal(requests, before);
  fail = false;
  const recovered = await Promise.all([send("fetch"), send("fetch")]);
  assert.ok(
    recovered.every((value) =>
      ["previous form", "fresh/offline.html"].includes(value),
    ),
  );
  assert.equal(stores.has("orbit-capture-v2"), false);
  assert.equal(await send("fetch"), "fresh/offline.html");
});
