// Read-only inbox and calendar provider sync.
import { calendarEnabled } from "./auth.mjs";
import { createHash } from "node:crypto";

const graph = "https://graph.microsoft.com/v1.0/me";
const gmail = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const encode = encodeURIComponent;
const problem = (status) =>
  Object.assign(new Error("Provider error"), { status });

// A refresh POST may rotate its token. Never replay it automatically.
export async function request(url, options = {}) {
  try {
    return await once(url, options);
  } catch (e) {
    if (
      e.name === "AbortError" ||
      (options.method && options.method !== "GET") ||
      (e.status && ![502, 503, 504].includes(e.status))
    )
      throw e;
    await new Promise((resolve) => setTimeout(resolve, 600));
    return once(url, options);
  }
}
async function once(url, options) {
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw problem(response.status);
  return response.json();
}

const tokenCache = new Map();
const tokenRefresh = new Map();
let cacheEpoch = 0;
export function clearTokenCache() {
  cacheEpoch++;
  tokenCache.clear();
  tokenRefresh.clear();
}
const tokenCacheKey = (prefix, clientId, refreshToken, scopeKey = "") =>
  prefix +
  ":" +
  createHash("sha256")
    .update(
      JSON.stringify([clientId || "", refreshToken || "", scopeKey || ""]),
    )
    .digest("hex");

async function token(env, prefix, endpoint, persist) {
  const refresh_token = env[prefix + "_REFRESH_TOKEN"];
  if (!refresh_token) return env[prefix + "_ACCESS_TOKEN"];
  const client_id = env[prefix + "_CLIENT_ID"];
  const client_secret = env[prefix + "_CLIENT_SECRET"];
  if (!client_id || (!client_secret && prefix === "GOOGLE")) throw problem(400);
  const scopeKey =
    prefix === "GOOGLE" ? (calendarEnabled(env) ? "cal" : "gmail") : "";
  const key = tokenCacheKey(prefix, client_id, refresh_token, scopeKey);
  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.access_token;
  if (tokenRefresh.has(key)) return tokenRefresh.get(key);
  const epoch = cacheEpoch;
  const pending = (async () => {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      client_id,
      refresh_token,
    });
    if (client_secret) body.set("client_secret", client_secret);
    const result = await request(endpoint, { method: "POST", body });
    if (
      !result.access_token ||
      env[prefix + "_REFRESH_TOKEN"] !== refresh_token
    )
      throw problem(401);
    if (result.refresh_token !== undefined) {
      if (typeof result.refresh_token !== "string" || !result.refresh_token)
        throw problem(401);
      // The old token may already be invalid. Retain its replacement even if storage fails.
      env[prefix + "_REFRESH_TOKEN"] = result.refresh_token;
      try {
        persist?.(prefix, result.refresh_token);
      } catch {
        console.warn(
          "Rotated credential is in memory only. Reconnect before restart.",
        );
        throw problem(401);
      }
    }
    // Refresh may narrow consent. Never turn Calendar back on after a local opt-out.
    if (
      prefix === "GOOGLE" &&
      typeof result.scope === "string" &&
      !result.scope
        .split(" ")
        .some((scope) =>
          [
            "calendar",
            "calendar.readonly",
            "calendar.events",
            "calendar.events.readonly",
            "calendar.events.owned",
            "calendar.events.owned.readonly",
          ].some((s) => scope === "https://www.googleapis.com/auth/" + s),
        )
    )
      env.ORBIT_GMAIL_ONLY = "yes";
    const seconds =
      result.expires_in === undefined ? 3600 : Number(result.expires_in);
    if (epoch === cacheEpoch && Number.isFinite(seconds) && seconds > 60) {
      const nextScope =
        prefix === "GOOGLE" ? (calendarEnabled(env) ? "cal" : "gmail") : "";
      tokenCache.delete(key);
      tokenCache.set(
        tokenCacheKey(
          prefix,
          client_id,
          env[prefix + "_REFRESH_TOKEN"],
          nextScope,
        ),
        {
          access_token: result.access_token,
          expiresAt: Date.now() + (seconds - 60) * 1000,
        },
      );
      while (tokenCache.size > 16)
        tokenCache.delete(tokenCache.keys().next().value);
    }
    return result.access_token;
  })().finally(() => {
    if (tokenRefresh.get(key) === pending) tokenRefresh.delete(key);
  });
  tokenRefresh.set(key, pending);
  return pending;
}

const text = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
const ids = (input) =>
  [...new Set((input || "").split(",").map(text).filter(Boolean))].slice(0, 5);

async function inbox(get, emit) {
  const page = await get(gmail + "?labelIds=INBOX&maxResults=10");
  const rows = await Promise.all(
    (page.messages || []).map(({ id }) =>
      get(
        gmail +
          "/" +
          encode(id) +
          "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",
      ),
    ),
  );
  for (const row of rows) {
    const headers = Object.fromEntries(
      (row.payload?.headers || []).map((h) => [h.name.toLowerCase(), h.value]),
    );
    emit(
      row.id,
      headers.subject,
      [headers.from, headers.date],
      "https://mail.google.com/mail/#all/" + encode(row.id),
    );
  }
}

async function calendar(get, emit) {
  const now = Date.now();
  const params = new URLSearchParams({
    timeMin: new Date(now).toISOString(),
    timeMax: new Date(now + 7 * 86400000).toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "15",
  });
  const page = await get(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events?" + params,
  );
  for (const row of page.items || []) {
    if (row.status !== "cancelled")
      emit(
        row.id,
        row.summary,
        [row.start?.dateTime || row.start?.date],
        row.htmlLink,
      );
  }
}

async function outlook(get, emit) {
  const page = await get(
    graph +
      "/mailFolders/inbox/messages?$top=15&$orderby=receivedDateTime%20desc&$select=id,subject,from,receivedDateTime,webLink",
  );
  if (!Array.isArray(page?.value)) throw problem(502);
  for (const row of page.value) {
    const sender = row.from?.emailAddress;
    emit(
      row.id,
      row.subject,
      [sender?.name || sender?.address, row.receivedDateTime],
      row.webLink,
    );
  }
}

async function teams(get, emit, chats) {
  for (const chat of chats) {
    const page = await get(
      graph + "/chats/" + encode(chat) + "/messages?$top=10",
    );
    if (!Array.isArray(page?.value)) throw problem(502);
    for (const row of page.value) {
      if (row.deletedDateTime || row.messageType !== "message") continue;
      const body = row.body?.content || "";
      const line =
        row.body?.contentType === "html" ? body.replace(/<[^>]*>/g, " ") : body;
      emit(
        chat + "/" + row.id,
        line,
        [row.from?.user?.displayName, row.createdDateTime],
        "https://teams.microsoft.com/l/message/" +
          encode(chat) +
          "/" +
          encode(row.id),
      );
    }
  }
}

async function slack(get, emit, channels) {
  for (const channel of channels) {
    const page = await get(
      "https://slack.com/api/conversations.history?limit=10&channel=" +
        encode(channel),
    );
    if (!page.ok)
      throw problem(
        ["invalid_auth", "token_revoked", "token_expired"].includes(page.error)
          ? 401
          : 403,
      );
    if (!Array.isArray(page?.messages)) throw problem(502);
    for (const row of page.messages) {
      if (!row.text || row.subtype === "message_deleted") continue;
      emit(
        channel + "/" + row.ts,
        row.text,
        [channel, row.user, new Date(Number(row.ts) * 1000).toISOString()],
        "https://slack.com/archives/" +
          encode(channel) +
          "/p" +
          encode(row.ts.replace(".", "")),
      );
    }
  }
}

export async function sync(add, env = process.env, persist) {
  const google = token(
    env,
    "GOOGLE",
    "https://oauth2.googleapis.com/token",
    persist,
  );
  const microsoft = token(
    env,
    "MS",
    "https://login.microsoftonline.com/" +
      encode(env.MS_TENANT || "common") +
      "/oauth2/v2.0/token",
    persist,
  );
  const jobs = [
    ["Gmail", google, inbox],
    ["Outlook", microsoft, outlook],
    ["Teams", microsoft, teams, ids(env.TEAMS_CHAT_IDS)],
    ["Slack", env.SLACK_TOKEN, slack, ids(env.SLACK_CHANNEL_IDS)],
    ["Calendar", google, calendar],
  ];
  return Object.fromEntries(
    await Promise.all(
      jobs.map(async ([source, credential, load, selected]) => {
        let count = 0;
        try {
          const access = await credential;
          if (
            !access ||
            selected?.length === 0 ||
            ids(env.ORBIT_DISABLE).includes(source) ||
            (source === "Calendar" && !calendarEnabled(env))
          )
            return [source, "Not configured"];
          const get = (url) =>
            request(url, { headers: { Authorization: "Bearer " + access } });
          await load(
            get,
            (key, title, details, link) => {
              const id = createHash("sha256")
                .update(JSON.stringify([env.ORBIT_ACCOUNT || "", source, key]))
                .digest("hex");
              add({
                id,
                kind: "message",
                source,
                title: text(title).slice(0, 150) || "(No subject)",
                notes: details
                  .map(text)
                  .filter(Boolean)
                  .join(" · ")
                  .slice(0, 500),
                url: /^https:\/\//i.test(link) ? link : undefined,
              });
              count++;
            },
            selected,
          );
          return [source, "Synced · " + count];
        } catch (error) {
          if (error?.status === 401) {
            const prefix =
              source === "Gmail" || source === "Calendar"
                ? "GOOGLE"
                : source === "Outlook" || source === "Teams"
                  ? "MS"
                  : null;
            if (prefix) {
              const scopeKey =
                prefix === "GOOGLE"
                  ? calendarEnabled(env)
                    ? "cal"
                    : "gmail"
                  : "";
              tokenCache.delete(
                tokenCacheKey(
                  prefix,
                  env[prefix + "_CLIENT_ID"],
                  env[prefix + "_REFRESH_TOKEN"],
                  scopeKey,
                ),
              );
            }
          }
          const status = {
            400: "Check settings",
            401: "Reconnect",
            403: "Check permissions",
            429: "Rate limited",
          }[error.status];
          return [source, status || "Sync failed"];
        }
      }),
    ),
  );
}
