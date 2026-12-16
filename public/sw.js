// No cached API responses or private pages, including behind an identity proxy.
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate") return
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><meta name="viewport" content="width=device-width"><title>Orbit</title><body style="background:#161333;color:#eee;font:18px system-ui;padding:10vw"><h1>Orbit is offline</h1><p>Check your connection and make sure the server is running.</p><a style="color:#c4b5fd" href="/">Try again</a>',
    {headers:{"Content-Type":"text/html; charset=utf-8"}}
  )))
})
self.addEventListener("push", event => {
  const tag = event.data?.text() || "orbit"
  event.waitUntil(self.registration.showNotification("Orbit", {
    body:"You have a task due. Open Orbit to review it.",
    icon:"/icon-192.png", tag
  }))
})
self.addEventListener("notificationclick", event => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await clients.matchAll({type:"window",includeUncontrolled:true})
    const app = windows.find(w => w.url === self.registration.scope)
    if (app) return app.focus()
    return clients.openWindow("/")
  })())
})
