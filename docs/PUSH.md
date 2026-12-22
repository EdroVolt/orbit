# Phone installation and reminders

Set ORBIT_TAILSCALE_USER in .env to your exact Tailscale login and ORBIT_ORIGIN to the private HTTPS origin before starting the proxy. Remote requests must carry the matching Tailscale-User-Login identity from Serve. Unauthenticated or mismatched requests are rejected. Verify access from an authorized device and denial without identity. Keep the server bound to loopback and never expose a proxy accepting untrusted identity headers.

One option is [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) on an owner-only private network. Install and sign in on both devices, verify only your devices can access the host, then run `tailscale serve --bg 4321` on the PC. Set ORBIT_ORIGIN in .env to the exact displayed HTTPS origin without a trailing slash, then restart Orbit. Use the displayed URL on your phone. Never use a public tunnel. Orbit has no separate login. If using another proxy, preserve Host and require authentication on every route including /api.

Keep the server running on an awake host. Use a private, owner-only HTTPS reverse proxy with a trusted certificate on the phone. Keep the API behind the same authentication boundary as the UI. Never expose the loopback listener directly. Localhost on your phone refers to the phone itself.

1. Open the private HTTPS URL in Safari on iOS 16.4+ or Chrome on Android. Use Share → Add to Home Screen on iOS, or the install option in the Android browser menu.
2. Launch Orbit from the new icon. Enable reminders from inside the app and allow notifications on that device. On iOS the Home Screen launch and user gesture are required by [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
3. Create an unfinished task due two minutes from now. Close the app. A generic notification should arrive after the due time. Tap to open Orbit. Check Focus mode, system notification settings and network access if delivery fails.
4. To opt out, revoke site notification permission. The server removes subscriptions when the push service returns 404 or 410.

Set VAPID_SUBJECT to a contact URI such as mailto:you@yourdomain.com before production use. Protect database backups as secrets because they include signing keys and device endpoints. After losing the signing keys, clear site data and re-enable reminders on each device.

For tasks, the server scans every 30 seconds, catches up for one hour, retries transient failures during that window and requests a 15-minute delivery lifetime. Delivery is best effort. Successful submissions are tracked per device and due time. A crash during submission may cause a duplicate. The notification omits task text. Offline launches show a retry screen. The service worker does not cache personal data.

Run `node --test tests/push.test.mjs` from the repository root to verify request encryption and scheduler logic without contacting a push service.

## Weekly review delivery

[Weekly reviews](WORKSPACE-TIME.md#weekly-review-reminders) use the existing push subscription and quiet hours, including travel quiet hours. Enable push on the preferred device last. The most recently registered subscription receives a single generic weekly notification. Tap it to open Insights. The notification contains no task, schedule or vacation details. The in-app prompt works without push.

The server reserves due reviews in SQLite before contacting the provider. Concurrent scans, restarts and other devices share that reservation. Simultaneously due reviews share one notification. Explicit postponement schedules a new reminder. Disabled or completed reviews are suppressed. Reminders predating activation or at least an hour late are ineligible. A definite provider rejection releases the reservation for retry. An expired endpoint is removed, allowing another subscription to take over. An ambiguous timeout or a crash after reservation can lose an alert because Orbit avoids retrying a possibly accepted notification. A push already submitted cannot be withdrawn.

Run `node --test tests/weekly.test.mjs tests/push.test.mjs tests/server.test.mjs tests/workspace-time.test.mjs` for synthetic provider, API and recovery checks.
