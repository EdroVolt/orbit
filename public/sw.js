// Only the empty capture form and script are cached.
// Bump when changing either capture asset.
const shell = "orbit-capture-v2";
const assets = ["/offline.html", "/offline.js"];
const prime = async () => {
  try {
    const cache = await caches.open(shell);
    await cache.addAll(assets);
  } catch {
    console.warn("Offline form unavailable");
  }
};
self.addEventListener("install", (event) => event.waitUntil(prime()));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("orbit-capture-") && name !== shell)
          await caches.delete(name);
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  const home = event.request.mode === "navigate" && url.pathname === "/";
  if (!home && url.pathname !== "/offline.js") return;
  if (home) event.waitUntil(prime());
  event.respondWith(
    (async () => {
      let response;
      try {
        response = await fetch(event.request);
        if (response.status < 500) return response;
      } catch {
        response = Response.error();
      }
      return (
        (await (
          await caches.open(shell)
        ).match(home ? assets[0] : assets[1])) || response
      );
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
