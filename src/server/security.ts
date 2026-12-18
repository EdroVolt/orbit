import express, { type RequestHandler, type Router } from "express";

export function createOriginGuard(
  port: number,
  env: Record<string, string | undefined>,
): RequestHandler {
  const remoteOrigin = env.ORBIT_ORIGIN ? new URL(env.ORBIT_ORIGIN) : null;
  const origins = [
    "http://localhost:" + port,
    "http://127.0.0.1:" + port,
    remoteOrigin?.origin,
  ].filter((x): x is string => Boolean(x));
  const allowedHosts = new Set(origins.map((x) => new URL(x).host));
  const allowedOrigins = new Set(origins);

  return (req, res, next) => {
    const owner = env.ORBIT_TAILSCALE_USER;
    const login = req.get("Tailscale-User-Login");
    const host = req.headers.host || "";
    const remote = !!remoteOrigin && remoteOrigin.host === host;
    if (
      (remote || login || req.get("X-Forwarded-For") || req.get("Forwarded")) &&
      (!remote || !owner || login !== owner)
    ) {
      return res.sendStatus(403);
    }
    if (
      !allowedHosts.has(host) ||
      (req.headers.origin && !allowedOrigins.has(req.headers.origin)) ||
      (req.headers["sec-fetch-site"] === "cross-site" &&
        req.path.startsWith("/api"))
    ) {
      return res.sendStatus(403);
    }
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "Referrer-Policy": "no-referrer",
    });
    next();
  };
}

export function registerApiJsonMiddleware(api: Router): void {
  const requireJson: RequestHandler = (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && !req.is("application/json")) {
      return res.sendStatus(415);
    }
    next();
  };
  api.use(requireJson, express.json());
}
