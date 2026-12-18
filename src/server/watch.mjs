// Optional GitHub and Trello status watchers.
import { Entry } from "@napi-rs/keyring";

const feedMeta = Symbol("feedMeta");

function isRateLimited(response) {
  if (response.status === 429) return true;
  if (response.status !== 403 || !response.headers) return false;
  return (
    response.headers.get("x-ratelimit-remaining")?.trim() === "0" ||
    response.headers.has("retry-after")
  );
}

function isLimitedError(error) {
  return Boolean(
    error &&
    (error.limited === true ||
      error.status === 429 ||
      error.statusCode === 429),
  );
}

export function createReader() {
  const etags = new Map();
  return async function readWithEtag(url, headers) {
    const hasAuth =
      !!headers &&
      (headers instanceof Headers
        ? headers.has("authorization")
        : Object.keys(headers).some(
            (k) => k.toLowerCase() === "authorization",
          ));
    const cacheable = !hasAuth;
    const cached = cacheable ? etags.get(url) : undefined;
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Orbit-personal",
        ...(cached?.etag ? { "If-None-Match": cached.etag } : {}),
        ...(headers instanceof Headers
          ? Object.fromEntries(headers.entries())
          : headers),
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 304 && cached) {
      etags.delete(url);
      etags.set(url, cached);
      return structuredClone(cached.data);
    }
    if (!response.ok) {
      const error = Error("Feed unavailable");
      if (isRateLimited(response)) error.limited = true;
      throw error;
    }
    const data = await response.json();
    const etag = cacheable ? response.headers?.get("etag") : null;
    if (etag) {
      etags.delete(url);
      etags.set(url, { etag, data: structuredClone(data) });
      while (etags.size > 64) etags.delete(etags.keys().next().value);
    } else if (cacheable) {
      etags.delete(url);
    }
    return data;
  };
}

const read = createReader();

function reviewSummary(reviews) {
  const latest = new Map();
  for (const r of reviews)
    if (
      r.user &&
      ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(r.state)
    )
      latest.set(r.user.id, r.state);
  const states = [...latest.values()];
  return states.includes("CHANGES_REQUESTED")
    ? "Changes requested"
    : states.includes("APPROVED")
      ? "Approval recorded"
      : "No approval";
}

function checkSummary(runs) {
  const failed = runs.filter(
    (c) =>
      c.conclusion && !["success", "neutral", "skipped"].includes(c.conclusion),
  ).length;
  const pending = runs.filter((c) => !c.conclusion).length;
  return failed
    ? failed + " failed"
    : pending
      ? pending + " pending"
      : runs.length
        ? runs.length +
          (runs.length === 1 ? " check finished" : " checks finished")
        : "No checks";
}

export async function github(repo, get = read) {
  if (
    !/^[\w-]+\/[\w.-]+$/.test(repo) ||
    repo.endsWith("/.") ||
    repo.endsWith("/..")
  )
    throw Error("Invalid repository");
  const base = "https://api.github.com/repos/" + repo;
  const prs = await get(
    base + "/pulls?state=open&per_page=3&sort=updated&direction=desc",
  );
  let partial = false;
  let limited = false;
  const rows = await Promise.all(
    prs.map(async (p) => {
      const [checksResult, reviewsResult] = await Promise.allSettled([
        Promise.resolve().then(() =>
          get(base + "/commits/" + p.head.sha + "/check-runs?per_page=100"),
        ),
        Promise.resolve().then(() =>
          get(base + "/pulls/" + p.number + "/reviews?per_page=100"),
        ),
      ]);
      const checksOk =
        checksResult.status === "fulfilled" &&
        Array.isArray(checksResult.value?.check_runs) &&
        checksResult.value.check_runs.every(
          (c) =>
            c && (c.conclusion === null || typeof c.conclusion === "string"),
        );
      const reviewsOk =
        reviewsResult.status === "fulfilled" &&
        Array.isArray(reviewsResult.value) &&
        reviewsResult.value.every(
          (r) =>
            r &&
            typeof r.state === "string" &&
            (r.user === null || Number.isInteger(r.user?.id)),
        );
      if (!checksOk) {
        partial = true;
        if (
          checksResult.status === "rejected" &&
          isLimitedError(checksResult.reason)
        )
          limited = true;
      }
      if (!reviewsOk) {
        partial = true;
        if (
          reviewsResult.status === "rejected" &&
          isLimitedError(reviewsResult.reason)
        )
          limited = true;
      }
      const detail =
        !checksOk && !reviewsOk
          ? "Checks and reviews unavailable"
          : [
              p.draft ? "Draft" : "Open",
              reviewsOk
                ? reviewSummary(reviewsResult.value)
                : "Reviews unavailable",
              checksOk
                ? checkSummary(checksResult.value.check_runs)
                : "Checks unavailable",
            ].join(" · ");
      return {
        title: repo + " #" + p.number + " · " + p.title,
        url: "https://github.com/" + repo + "/pull/" + p.number,
        detail,
      };
    }),
  );
  if (partial || limited) {
    Object.defineProperty(rows, feedMeta, {
      value: { partial, limited },
      enumerable: false,
    });
  }
  return rows;
}

export async function board(
  get = read,
  value = (name) => new Entry("Orbit checks", name).getPassword(),
) {
  const key = value("trello-key"),
    token = value("trello-token");
  if (!key || !token) throw Error();
  const lists = await get(
    "https://api.trello.com/1/boards/VOOtvr3u/lists/open?fields=name&cards=open&card_fields=name,shortUrl,dueComplete",
    {
      Authorization:
        'OAuth oauth_consumer_key="' + key + '", oauth_token="' + token + '"',
    },
  );
  return lists.flatMap((l) =>
    l.cards
      .filter(
        (c) => !c.dueComplete && /^https:\/\/trello\.com\/c\//.test(c.shortUrl),
      )
      .map((c) => ({ title: c.name, detail: l.name, url: c.shortUrl })),
  );
}

export function watch(api, env) {
  const feeds = {};
  const reader = createReader();
  api.get("/watch", (req, res) => res.json(feeds));
  const sources = new Map();
  if (env.ORBIT_TRELLO === "yes") sources.set("Trello", () => board(reader));
  for (const repo of (env.ORBIT_REPOS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 3))
    sources.set("GitHub · " + repo, () => github(repo, reader));
  async function poll() {
    await Promise.all(
      [...sources].map(async ([name, load]) => {
        try {
          const rows = await load();
          const meta = rows?.[feedMeta];
          const feed = {
            rows,
            updated: new Date().toISOString(),
          };
          if (meta?.partial) feed.partial = true;
          if (meta?.limited) feed.limited = true;
          feeds[name] = feed;
        } catch (error) {
          const feed = { ...feeds[name], error: true };
          if (isLimitedError(error)) feed.limited = true;
          else delete feed.limited;
          feeds[name] = feed;
        }
      }),
    );
  }
  const timer = setInterval(poll, 1800000);
  timer.unref();
  return { ready: poll(), stop: () => clearInterval(timer) };
}
