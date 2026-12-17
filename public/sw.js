// Only the empty capture form and script are cached.
const shell = "orbit-capture-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches.open(shell).then((c) => c.addAll(["/offline.html", "/offline.js"])),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (
    url.pathname === "/offline.js" ||
    (event.request.mode === "navigate" && url.pathname === "/")
  ) {
    event.respondWith(
      fetch(event.request).catch(
        async () =>
          (await (
            await caches.open(shell)
          ).match(url.pathname === "/" ? "/offline.html" : "/offline.js")) ||
          Response.error(),
      ),
    );
  }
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
      const app = windows.find((w) => w.url === self.registration.scope);
      if (app) return app.focus();
      return clients.openWindow("/");
    })(),
  );
});
