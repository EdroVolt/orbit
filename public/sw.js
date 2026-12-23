// Only the empty capture form and script are cached.
// Bump when changing either capture asset.
const version = 6;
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
async function fallback(path, response, minimumVersion = 0) {
  for (const name of [shell, ...(await older()), shell]) {
    if (Number(name.split("v").pop()) < minimumVersion) continue;
    if (!(await complete(name))) continue;
    const hit = await caches.match(path, { cacheName: name });
    if (hit) return hit;
  }
  return response;
}
async function sharePreview(request) {
  const site = request.headers.get("Sec-Fetch-Site");
  const origin = request.headers.get("Origin");
  if (
    (site && site !== "none" && site !== "same-origin") ||
    (origin && origin !== "null" && origin !== self.location.origin) ||
    (/^https?:/.test(request.referrer) &&
      new URL(request.referrer).origin !== self.location.origin)
  )
    return new Response("Use your device share sheet.", { status: 403 });
  // Earlier offline scripts block Cancel when the title is populated.
  const template = await fallback("/offline.html", null, 4);
  if (!template)
    return new Response("Open Orbit online first, then share again.", {
      status: 503,
    });
  const data = await request.formData().catch(() => null);
  if (!data) return new Response("Invalid share.", { status: 400 });
  const parts = ["title", "text", "url"]
    .map((key) => data.get(key))
    .filter((value) => typeof value === "string")
    .map((value) => value.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const draft = [...new Set(parts)]
    .join(" ")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const html = (await template.text())
    .replace("Orbit · Offline", "Orbit · Share")
    .replace("Orbit is offline", "Review shared task")
    .replace("Retry connection", "Cancel")
    .replace("<input", () => '<input value="' + draft + '"');
  return new Response(html, {
    headers: {
      "Content-Type": "text/html;charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin === self.location.origin &&
    url.pathname === "/share" &&
    event.request.method === "POST" &&
    event.request.mode === "navigate"
  ) {
    // Repair missing assets separately so navigation never waits on network.
    const preview = sharePreview(event.request);
    event.waitUntil(
      preview.then((response) =>
        response.status === 503 ? prime(true) : undefined,
      ),
    );
    event.respondWith(preview);
    return;
  }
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
      body: tag.startsWith("review-")
        ? "Open Orbit to review your week."
        : "You have a task due. Open Orbit to review it.",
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
      if (event.notification.tag?.startsWith("review-")) {
        const path = "/#/insights";
        const existing = windows.find(
          (w) => w.url === self.location.origin + path,
        );
        return existing ? existing.focus() : clients.openWindow(path);
      }
      const app = windows.find((w) => {
        try {
          const u = new URL(w.url);
          return u.origin === self.location.origin && u.pathname === "/";
        } catch {
          return false;
        }
      });
      if (app) return app.focus();
      return clients.openWindow("/");
    })(),
  );
});
