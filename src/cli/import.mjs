// One-time JSON inbox importer CLI.
import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";
const batch = z
  .array(
    z.object({
      source: z.enum(["Gmail", "Outlook", "Teams", "Slack", "Calendar"]),
      key: z.string().min(1).max(1024),
      title: z.string(),
      notes: z.string().default(""),
      url: z.string().url().optional(),
    }),
  )
  .max(100)
  .parse(JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, "")));
const allowed = {
  Gmail: ["mail.google.com"],
  Outlook: [
    "outlook.office.com",
    "outlook.office365.com",
    "outlook.live.com",
    "outlook.cloud.microsoft",
  ],
  Teams: ["teams.microsoft.com", "teams.cloud.microsoft"],
  Slack: ["slack.com"],
  Calendar: ["calendar.google.com", "www.google.com"],
};
const db = new DatabaseSync((process.env.ORBIT_DATA || "data") + "/orbit.db", {
  open: true,
});
db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
let added = 0;
try {
  for (const { source, key, title, notes, url } of batch.reverse()) {
    if (url) {
      const u = new URL(url);
      if (
        u.protocol !== "https:" ||
        !allowed[source].some(
          (host) => u.hostname === host || u.hostname.endsWith("." + host),
        )
      )
        throw Error("Unexpected link host");
    }
    const digest = createHash("sha256")
      .update(JSON.stringify([process.env.ORBIT_ACCOUNT || "", source, key]))
      .digest("hex");
    if (
      !db.prepare("INSERT OR IGNORE INTO imports VALUES(?)").run(digest).changes
    )
      continue;
    const now = new Date().toISOString(),
      id = randomUUID();
    db.prepare("INSERT INTO items VALUES(?,?)").run(
      id,
      JSON.stringify({
        id,
        kind: "message",
        source,
        title: title.trim().slice(0, 150) || "(No subject)",
        notes: notes.slice(0, 500),
        url,
        created: now,
        updated: now,
        done: false,
        project: "",
        due: "",
      }),
    );
    added++;
  }
  db.exec("COMMIT");
  console.log(JSON.stringify({ received: batch.length, added }));
} finally {
  db.close();
}
