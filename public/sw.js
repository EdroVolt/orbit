// Only the empty capture form and script are cached.
// Bump when changing either capture asset.
const version = 3;
const shell = "orbit-capture-v" + version;
const assets = ["/offline.html", "/offline.js"];
async function complete(name) {
  return (
    await Promise.all(
      assets.map((path) => caches.match(path, { cacheName: name })),
    )
  ).every(Boolean);
}
let warming;
function prime(active = false) {
  return (warming ??= fill(active).finally(() => {
    warming = undefined;
  }));
}
async function fill(active) {
  try {
    if (!(await complete(shell))) {
      await (await caches.open(shell)).addAll(assets);
      if (active && (await complete(shell)))
        for (const name of await older()) await caches.delete(name);
    }
  } catch {
    console.warn("Offline form unavailable");
  }
}
const older = async () =>
  (await caches.keys())
    .filter(
      (k) =>
        /^orbit-capture-v\d+$/.test(k) && Number(k.split("v").pop()) < version,
    )
    .sort((a, b) => Number(b.split("v").pop()) - Number(a.split("v").pop()));
self.addEventListener("install", (event) => event.waitUntil(prime()));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      if (await complete(shell))
        for (const key of await older()) await caches.delete(key);
    })(),
  ),
);
async function fallback(path, response) {
  for (const name of [shell, ...(await older()), shell]) {
    if (!(await complete(name))) continue;
    const hit = await caches.match(path, { cacheName: name });
    if (hit) return hit;
  }
  return response;
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  const home = event.request.mode === "navigate" && url.pathname === "/";
  if (!home && url.pathname !== "/offline.js") return;
  if (home) event.waitUntil(prime(true));
  event.respondWith(
    (async () => {
      let response;
      try {
        response = await fetch(event.request);
        if (response.status < 500) return response;
      } catch {
        response = Response.error();
      }
      return fallback(home ? assets[0] : assets[1], response);
    })(),
  );
});
self.addEventListener("push", (event) => {
  const tag = event.data?.text() || "orbit";
  event.waitUntil(
    self.registration.showNotification("Orbit", {
      body: "You have a task due. Open Orbit to review it.",
      icon: "/icon-192.png",
      tag,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const scope = self.registration.scope.endsWith("/")
        ? self.registration.scope
        : self.registration.scope + "/";
      const app = windows.find(
        (w) =>
          w.url === self.registration.scope ||
          w.url.startsWith(scope) ||
          w.url.startsWith(self.registration.scope + "#"),
      );
      if (app) return app.focus();
      return clients.openWindow("/");
    })(),
  );
});
