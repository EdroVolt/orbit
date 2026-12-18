import { createHash } from "node:crypto";

const root = "https://gmail.googleapis.com/gmail/v1/users/me/";
const digest = (value) => createHash("sha256").update(value).digest("hex");
function requireValid(condition) {
  if (!condition) throw new Error("Invalid Gmail response");
}
function cursor(value) {
  requireValid(typeof value === "string" && /^\d+$/.test(value));
  return value;
}
function next(page) {
  const token = page.nextPageToken;
  if (token === undefined) return "";
  requireValid(typeof token === "string" && token.length > 0);
  return token;
}

function accountState(db, label, address) {
  const scope = digest(label);
  const account = digest(JSON.stringify([scope, address.trim().toLowerCase()]));
  // The first mailbox for each old Orbit label inherits its existing import keys.
  db.prepare(
    "INSERT OR IGNORE INTO gmail_sync(account, scope, legacy) VALUES (?, ?, NOT EXISTS(SELECT 1 FROM gmail_sync WHERE scope=?))",
  ).run(account, scope, scope);
  const row = db
    .prepare("SELECT * FROM gmail_sync WHERE account=?")
    .get(account);
  return {
    ...row,
    save(history, page, scanned, resume = "", trail = row.trail) {
      db.prepare(
        "UPDATE gmail_sync SET history=?, page=?, scanned=?,resume=?,trail=? WHERE account=?",
      ).run(history, page, scanned, resume, trail, account);
    },
  };
}

async function metadata(get, id) {
  let row;
  try {
    row = await get(
      root +
        "messages/" +
        encodeURIComponent(id) +
        "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&fields=id,labelIds,internalDate,payload(headers)",
    );
  } catch (error) {
    if (error.status === 404) return null; // Missing message.
    throw error;
  }
  requireValid(row.id === id);
  requireValid(Array.isArray(row.labelIds ?? []));
  if (!row.labelIds?.includes("INBOX")) return null;
  const headers = row.payload?.headers ?? [];
  requireValid(Array.isArray(headers));
  const received = new Date(
    typeof row.internalDate === "string" && /^\d+$/.test(row.internalDate)
      ? Number(row.internalDate)
      : NaN,
  );
  return {
    headers: Object.fromEntries(
      headers
        .filter(
          (h) => typeof h?.name === "string" && typeof h.value === "string",
        )
        .map((h) => [h.name.toLowerCase(), h.value]),
    ),
    received: Number.isFinite(received.getTime())
      ? received.toISOString()
      : undefined,
  };
}

async function history(get, state, consume) {
  const start = state.history;
  let committed = start;
  const visited = new Set();
  let token = state.resume || "";
  while (true) {
    requireValid(!visited.has(token));
    visited.add(token);
    const params = new URLSearchParams({
      startHistoryId: start,
      maxResults: "50",
      labelId: "INBOX",
    });
    params.append("historyTypes", "messageAdded");
    params.append("historyTypes", "labelAdded");
    if (token) params.set("pageToken", token);
    let page;
    try {
      page = await get(root + "history?" + params);
    } catch (error) {
      if (error.status === 400 && token && token === state.resume) {
        state.save(start, state.page, state.scanned);
        token = "";
        continue;
      }
      if (error.status === 404) return null;
      throw error;
    }
    const end = cursor(page.historyId);
    requireValid(BigInt(end) >= BigInt(committed));
    const ids = [];
    requireValid(Array.isArray(page.history ?? []));
    for (const event of page.history ?? []) {
      requireValid(
        event &&
          Array.isArray(event.messagesAdded ?? []) &&
          Array.isArray(event?.labelsAdded ?? []),
      );
      for (const change of event.messagesAdded ?? [])
        ids.push(change?.message?.id);
      for (const change of event.labelsAdded ?? []) {
        requireValid(Array.isArray(change?.labelIds));
        if (change.labelIds.includes("INBOX")) ids.push(change?.message?.id);
      }
    }
    await consume(ids);
    token = next(page);
    if (!token) return end;
    requireValid(!visited.has(token));
    // A page historyId describes the whole mailbox. Only the last applied
    // event is a safe restart point before the terminal page.
    const last = page.history?.at(-1)?.id;
    if (last !== undefined && BigInt(cursor(last)) > BigInt(committed)) {
      requireValid(BigInt(last) <= BigInt(end));
      committed = last;
      state.save(committed, state.page, state.scanned);
    }
    if (visited.size >= 3) {
      // Empty filtered pages have no event id. Resume their exact request.
      if (committed === start)
        state.save(start, state.page, state.scanned, token);
      return "pending";
    }
  }
}

export async function gmailInbox(get, emit, options) {
  const { db, label, progress } = options;
  let state, anchor;
  if (db) {
    const profile = await get(root + "profile?fields=emailAddress,historyId");
    requireValid(
      typeof profile.emailAddress === "string" && profile.emailAddress.trim(),
    );
    anchor = cursor(profile.historyId);
    state = accountState(db, label, profile.emailAddress);
  }
  const seen = new Set();
  async function consume(ids) {
    const fresh = [];
    for (const id of ids) {
      requireValid(typeof id === "string" && /^[a-zA-Z0-9_-]+$/.test(id));
      if (!seen.has(id)) fresh.push(id);
      seen.add(id);
    }
    for (let i = 0; i < fresh.length; i += 5) {
      const batch = fresh.slice(i, i + 5);
      const rows = await Promise.all(batch.map((id) => metadata(get, id)));
      for (const [j, row] of rows.entries()) {
        if (!row) continue;
        const { headers, received } = row;
        const id = batch[j];
        await emit(
          state && !state.legacy ? [state.account, id] : id,
          headers.subject,
          [headers.from, headers.date],
          "https://mail.google.com/mail/#all/" + encodeURIComponent(id),
          received,
        );
      }
      progress?.(
        "Checking inbox · " + (seen.size - fresh.length + i + batch.length),
      );
    }
  }
  // No cursor is advanced until the import callbacks have committed.
  let pageToken = state?.page || "",
    scanned = state?.scanned || 0;
  if (state?.history) {
    const end = await history(get, state, consume);
    if (end === "pending") return "Catching up · " + seen.size + " checked";
    if (end) {
      if (!pageToken) {
        state.save(end, pageToken, scanned);
        return;
      }
      anchor = end;
    } else {
      pageToken = "";
      scanned = 0;
    }
  }
  const params = new URLSearchParams({ labelIds: "INBOX", maxResults: "50" });
  if (pageToken) params.set("pageToken", pageToken);
  let page;
  try {
    page = await get(root + "messages?" + params);
  } catch (error) {
    if (!pageToken || ![400, 404].includes(error.status)) throw error;
    params.delete("pageToken");
    scanned = 0;
    page = await get(root + "messages?" + params);
  }
  const token = next(page);
  const trail =
    pageToken && params.has("pageToken") ? JSON.parse(state.trail) : [];
  if (token) {
    const fingerprint = digest(token);
    if (trail.includes(fingerprint)) {
      // Discard the broken listing. Rebuild from the first page next poll.
      state.save(null, "", 0, "", "[]");
      throw new Error("Repeated Gmail inbox page");
    }
    trail.push(fingerprint);
  }
  requireValid(Array.isArray(page.messages ?? []));
  const ids = (page.messages ?? []).map((m) => m.id);
  await consume(ids);
  scanned += ids.length;
  state?.save(anchor, token, scanned, "", token ? JSON.stringify(trail) : "[]");
  if (token) return "Catching up · " + scanned + " checked";
}
