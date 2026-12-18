// OAuth loopback authentication and OS keyring storage.
import { randomBytes, createHash } from "node:crypto";
import { Entry } from "@napi-rs/keyring";
import { resolve } from "node:path";
import { existsSync, readFileSync } from "node:fs";
export const calendarDisabled = (env) =>
  (env.ORBIT_DISABLE || "").split(",").some((v) => v.trim() === "Calendar");
export const calendarEnabled = (env) =>
  !calendarDisabled(env) &&
  env.ORBIT_GMAIL_ONLY !== "yes" &&
  Boolean(env.GOOGLE_REFRESH_TOKEN || env.GOOGLE_ACCESS_TOKEN);
const random = () => randomBytes(32).toString("base64url");
export function setupAuth(
  app,
  api,
  port,
  dir,
  refresh,
  env = process.env,
  entry = (name) =>
    new Entry(
      "Orbit-" +
        createHash("sha256").update(resolve(dir)).digest("hex").slice(0, 16),
      name,
    ),
) {
  const calendar = "https://www.googleapis.com/auth/calendar.events.readonly";
  const pending = new Map();
  const ms =
    "https://login.microsoftonline.com/" +
    encodeURIComponent(env.MS_TENANT || "common") +
    "/oauth2/v2.0/";
  const providers = {
    google: {
      prefix: "GOOGLE",
      auth: "https://accounts.google.com/o/oauth2/v2/auth",
      token: "https://oauth2.googleapis.com/token",
      scope: "https://www.googleapis.com/auth/gmail.metadata",
    },
    microsoft: {
      prefix: "MS",
      auth: ms + "authorize",
      token: ms + "token",
      scope:
        "offline_access https://graph.microsoft.com/Mail.ReadBasic https://graph.microsoft.com/Chat.Read",
    },
  };
  const file = resolve(dir, "google-client.json");
  if (existsSync(file)) {
    const config = JSON.parse(
      readFileSync(file, "utf8").replace(/^\uFEFF/, ""),
    ).installed;
    if (
      !config?.client_id?.endsWith(".apps.googleusercontent.com") ||
      !config.client_secret
    )
      throw Error("Expected Google desktop client");
    env.GOOGLE_CLIENT_ID = config.client_id;
    env.GOOGLE_CLIENT_SECRET = config.client_secret;
    env.ORBIT_GMAIL_ONLY = "yes";
  }
  const marker = "orbit-google-v1:";
  const ready = (p) =>
    !!env[p.prefix + "_CLIENT_ID"] &&
    (p.prefix !== "GOOGLE" || !!env.GOOGLE_CLIENT_SECRET);
  // One credential write commits both the token and its local access preference.
  const persist = (
    prefix,
    token,
    calendarAllowed = env.ORBIT_GMAIL_ONLY !== "yes",
  ) => {
    if (typeof token !== "string" || !token) throw Error("Invalid token");
    const google = prefix === "GOOGLE";
    const encoded = google
      ? marker + JSON.stringify({ token, calendarAllowed })
      : token;
    entry(prefix).setPassword(encoded);
    env[prefix + "_REFRESH_TOKEN"] = token;
    if (google) env.ORBIT_GMAIL_ONLY = calendarAllowed ? "no" : "yes";
  };
  for (const p of Object.values(providers)) {
    if (!ready(p)) continue;
    let value;
    try {
      value = entry(p.prefix).getPassword();
    } catch {
      if (p.prefix === "GOOGLE") env.ORBIT_GMAIL_ONLY = "yes";
      console.warn("Credential unavailable. Check the keyring and reconnect.");
      continue;
    }
    if (p.prefix === "GOOGLE") {
      if (value?.startsWith(marker)) {
        let saved;
        try {
          saved = JSON.parse(value.slice(marker.length));
        } catch {
          saved = null;
        }
        if (
          !saved ||
          typeof saved.token !== "string" ||
          !saved.token ||
          typeof saved.calendarAllowed !== "boolean"
        ) {
          console.warn("Invalid stored Google credential. Reconnect Google.");
          env.ORBIT_GMAIL_ONLY = "yes";
          continue;
        }
        value = saved.token;
        env.ORBIT_GMAIL_ONLY = saved.calendarAllowed ? "no" : "yes";
      } else {
        try {
          const saved = entry("Calendar").getPassword();
          if (saved === "yes" || saved === "no")
            env.ORBIT_GMAIL_ONLY = saved === "yes" ? "no" : "yes";
        } catch {
          env.ORBIT_GMAIL_ONLY = "yes";
          console.warn("Calendar preference unavailable");
        }
      }
    }
    if (value) env[p.prefix + "_REFRESH_TOKEN"] = value;
  }
  const local = (req) =>
    ["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host) &&
    !req.headers["x-forwarded-for"] &&
    !req.headers["forwarded"] &&
    !req.headers["tailscale-user-login"];
  api.get("/accounts", (req, res) =>
    res.json(
      Object.fromEntries(
        Object.entries(providers).map(([k, p]) => [
          k,
          {
            ready: ready(p) && local(req),
            connected: !!env[p.prefix + "_REFRESH_TOKEN"],
          },
        ]),
      ),
    ),
  );
  api.post("/connect/:id", (req, res) => {
    const id = req.params.id,
      p = Object.hasOwn(providers, id) && providers[id];
    if (!local(req) || !p) return res.sendStatus(403);
    if (!ready(p)) return res.status(409).send("Client registration required");
    const state = random(),
      verifier = random(),
      client_id = env[p.prefix + "_CLIENT_ID"];
    const redirect_uri = "http://" + req.headers.host + "/oauth/" + id;
    const scope =
      id === "google" &&
      !calendarDisabled(env) &&
      (req.body?.calendar === true ||
        (req.body?.calendar === undefined && calendarEnabled(env)))
        ? p.scope + " " + calendar
        : p.scope;
    pending.set(id, {
      scope,
      state,
      verifier,
      redirect_uri,
      client_id,
      expires: Date.now() + 600000,
    });
    res.cookie("orbit_" + id, state, {
      httpOnly: true,
      sameSite: "lax",
      path: "/oauth/" + id,
      maxAge: 600000,
    });
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: "code",
      scope,
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      ...(id === "google" ? { access_type: "offline", prompt: "consent" } : {}),
    });
    res.json({ url: p.auth + "?" + params });
  });
  app.get("/oauth/:id", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const id = req.params.id,
      s = pending.get(id),
      p = providers[id];
    if (
      !s ||
      !local(req) ||
      s.expires < Date.now() ||
      s.state !== req.query.state ||
      !req.headers.cookie
        ?.split(/;\s*/)
        .includes("orbit_" + id + "=" + s.state) ||
      s.redirect_uri !== "http://" + req.headers.host + req.path
    )
      return res.status(403).send("Session expired. Start again in Orbit.");
    pending.delete(id);
    res.clearCookie("orbit_" + id, { path: req.path });
    if (typeof req.query.code !== "string") return res.redirect("/#cancelled");
    try {
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code: req.query.code,
        code_verifier: s.verifier,
        client_id: s.client_id,
        redirect_uri: s.redirect_uri,
      });
      if (env[p.prefix + "_CLIENT_SECRET"])
        body.set("client_secret", env[p.prefix + "_CLIENT_SECRET"]);
      const response = await fetch(p.token, {
        method: "POST",
        body,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (typeof data.refresh_token !== "string" || !data.refresh_token)
        throw Error();
      if (id === "google") {
        if (data.scope === undefined) data.scope = s.scope;
        const scopes = data.scope.split(" ");
        if (!scopes.includes(p.scope)) throw Error();
      }
      try {
        const enabled =
          id === "google" &&
          s.scope.split(" ").includes(calendar) &&
          data.scope.split(" ").includes(calendar);
        persist(p.prefix, data.refresh_token, enabled);
      } catch {
        return res.redirect("/#credential-error");
      }
      await refresh();
      res.redirect("/#connected");
    } catch {
      res.redirect("/#failed");
    }
  });
  return persist;
}
