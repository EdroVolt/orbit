import { claimWeekly, releaseWeekly } from "./weekly.ts";
// Web Push reminder scheduling and delivery.
import * as webpush from "web-push";
import { createHash, ECDH } from "node:crypto";
import { Entry } from "@napi-rs/keyring";

function subscription(body) {
  if (typeof body?.endpoint !== "string" || body.endpoint.length > 4096)
    throw Error();
  const u = new URL(body.endpoint);
  const trusted =
    /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.(?:apple\.com|services\.mozilla\.com)|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/;
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !trusted.test(u.hostname)
  )
    throw Error();
  const { auth, p256dh } = body.keys;
  if (!/^[\w-]{22}$/.test(auth) || !/^[\w-]{87}$/.test(p256dh)) throw Error();
  ECDH.convertKey(Buffer.from(p256dh, "base64url"), "prime256v1");
  return { endpoint: u.href, keys: { auth, p256dh } };
}

export function vapidSecretAccount(publicKey) {
  return (
    "vapid-private:" +
    createHash("sha256").update(String(publicKey)).digest("hex").slice(0, 32)
  );
}

function defaultSecretStore(enabled) {
  if (!enabled) return null;
  return {
    get(publicKey) {
      return new Entry("Orbit", vapidSecretAccount(publicKey)).getPassword();
    },
    set(publicKey, value) {
      new Entry("Orbit", vapidSecretAccount(publicKey)).setPassword(value);
    },
  };
}

function loadVapidKeys(db, secretStore) {
  const row = db.prepare("SELECT keys FROM vapid WHERE id=1").get();
  const stored = row ? JSON.parse(row.keys) : null;

  if (stored?.publicKey) {
    if (stored.privateKey) {
      // Legacy DB containing privateKey: migrate into OS keyring keyed by publicKey hash.
      if (secretStore) {
        try {
          secretStore.set(stored.publicKey, stored.privateKey);
          db.prepare("UPDATE vapid SET keys=? WHERE id=1").run(
            JSON.stringify({ publicKey: stored.publicKey }),
          );
        } catch {
          /* Keep legacy SQLite privateKey if keyring is unavailable. */
        }
      }
      return stored;
    }
    // Preserve existing public identity; never overwrite or regenerate on keyring errors.
    let privateKey = null;
    if (secretStore) {
      try {
        privateKey = secretStore.get(stored.publicKey) || null;
        if (!privateKey) {
          console.warn(
            "VAPID private key missing from OS keyring. Use restore --clear-reminders on a new machine to reset push.",
          );
        }
      } catch {
        console.warn("VAPID keyring unavailable. Push delivery deferred.");
      }
    }
    return { publicKey: stored.publicKey, privateKey };
  }

  const fresh = webpush.generateVAPIDKeys();
  if (secretStore) {
    try {
      secretStore.set(fresh.publicKey, fresh.privateKey);
      db.prepare("INSERT OR REPLACE INTO vapid VALUES(1,?)").run(
        JSON.stringify({ publicKey: fresh.publicKey }),
      );
      return fresh;
    } catch {
      /* Fall back to SQLite storage when OS keyring is unavailable on first run. */
    }
  }
  db.prepare("INSERT OR REPLACE INTO vapid VALUES(1,?)").run(
    JSON.stringify(fresh),
  );
  return fresh;
}

export function setupPush(
  app,
  db,
  send = webpush.sendNotification.bind(webpush),
  muted = () => false,
  dir,
  secretStore = defaultSecretStore(Boolean(dir)),
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vapid (id INTEGER PRIMARY KEY, keys TEXT);
    CREATE TABLE IF NOT EXISTS devices (endpoint TEXT PRIMARY KEY, sub TEXT);
    CREATE TABLE IF NOT EXISTS reminders (endpoint TEXT, tag TEXT, PRIMARY KEY(endpoint,tag));
  `);
  const keys = loadVapidKeys(db, secretStore);
  const resolvePrivateKey = () => {
    if (keys.privateKey) return keys.privateKey;
    if (!secretStore) return null;
    try {
      const secret = secretStore.get(keys.publicKey);
      if (secret) {
        keys.privateKey = secret;
        return secret;
      }
    } catch {
      /* Retry on the next reminder scan once keyring is accessible. */
    }
    return null;
  };
  const remove = (endpoint) => {
    db.prepare("DELETE FROM devices WHERE endpoint=?").run(endpoint);
    db.prepare("DELETE FROM reminders WHERE endpoint=?").run(endpoint);
  };
  app.get("/push", (_, res) => res.json({ key: keys.publicKey }));
  app.post("/push", (req, res) => {
    let sub;
    try {
      sub = subscription(req.body);
    } catch {
      return res
        .status(400)
        .json({ error: "Unsupported push service or invalid keys" });
    }
    db.prepare("INSERT OR REPLACE INTO devices VALUES(?,?)").run(
      sub.endpoint,
      JSON.stringify(sub),
    );
    res.json({ ok: true });
  });
  app.delete("/push", (req, res) => {
    if (typeof req.body?.endpoint === "string") remove(req.body.endpoint);
    res.json({ ok: true });
  });
  let busy = false;
  let active = null;
  async function runTick() {
    if (busy || muted()) return;
    busy = true;
    try {
      const privateKey = resolvePrivateKey();
      if (!privateKey) return;
      const now = Date.now();
      const devices = db.prepare("SELECT sub FROM devices").all();
      if (!devices.length) return;
      const options = {
        TTL: 900,
        timeout: 10000,
        vapidDetails: {
          publicKey: keys.publicKey,
          privateKey,
          subject: process.env.VAPID_SUBJECT || "mailto:orbit@example.com",
        },
      };
      const tasks = db
        .prepare(
          "SELECT id,data FROM items WHERE json_extract(data,'$.kind')='task'",
        )
        .all();
      for (const row of devices) {
        const sub = JSON.parse(row.sub);
        for (const { id, data } of tasks) {
          const { due, done } = JSON.parse(data);
          const elapsed = now - Date.parse(due);
          if (done || !(elapsed >= 0 && elapsed < 3600000)) continue;
          const tag = createHash("sha256")
            .update(JSON.stringify([id, due]))
            .digest("hex");
          if (
            db
              .prepare("SELECT 1 FROM reminders WHERE endpoint=? AND tag=?")
              .get(sub.endpoint, tag)
          )
            continue;
          try {
            if (muted()) return;
            await send(sub, tag, options);
            db.prepare("INSERT OR IGNORE INTO reminders VALUES(?,?)").run(
              sub.endpoint,
              tag,
            );
          } catch (error) {
            if ([404, 410].includes(error.statusCode)) remove(sub.endpoint);
            else
              console.warn(
                "Push delivery failed",
                error.statusCode || "network",
              );
            break;
          }
        }
      }
      // Weekly reviews are owner-wide. Prefer the most recently registered device.
      const target = db
        .prepare("SELECT sub FROM devices ORDER BY rowid DESC LIMIT 1")
        .get();
      if (!target || muted()) return;
      const sub = JSON.parse(target.sub);
      const rows = claimWeekly(db, Date.now());
      if (rows) {
        const tag =
          "review-" +
          createHash("sha256")
            .update(JSON.stringify(rows.map((r) => [r.week, r.revision])))
            .digest("hex");
        try {
          await send(sub, tag, options);
        } catch (error) {
          // A timeout may follow provider acceptance. Retry only definite rejections.
          if (error.statusCode) {
            releaseWeekly(db, rows, Date.now());
            if ([404, 410].includes(error.statusCode)) remove(sub.endpoint);
          }
          console.warn(
            "Weekly reminder failed",
            error.statusCode || "unknown delivery status",
          );
        }
      }
    } finally {
      busy = false;
    }
  }
  function tick() {
    if (active) return active;
    const current = runTick().finally(() => {
      if (active === current) active = null;
    });
    active = current;
    return current;
  }
  const timer = setInterval(
    () => tick().catch(() => console.warn("Reminder scan failed")),
    30000,
  );
  timer.unref();
  return {
    tick,
    stop: () => {
      clearInterval(timer);
      return active;
    },
  };
}
