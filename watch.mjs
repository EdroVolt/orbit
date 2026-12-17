import { Entry } from "@napi-rs/keyring";
async function read(url, headers) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Orbit-personal", ...headers },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Feed unavailable");
  return response.json();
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
  return Promise.all(
    prs.map(async (p) => {
      try {
        const [checks, reviews] = await Promise.all([
          get(base + "/commits/" + p.head.sha + "/check-runs?per_page=100"),
          get(base + "/pulls/" + p.number + "/reviews?per_page=100"),
        ]);
        const latest = new Map();
        for (const r of reviews)
          if (
            r.user &&
            ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(r.state)
          )
            latest.set(r.user.id, r.state);
        const states = [...latest.values()];
        const runs = checks.check_runs;
        const failed = runs.filter(
          (c) =>
            c.conclusion &&
            !["success", "neutral", "skipped"].includes(c.conclusion),
        ).length;
        const pending = runs.filter((c) => !c.conclusion).length;
        return {
          title: repo + " #" + p.number + " · " + p.title,
          url: "https://github.com/" + repo + "/pull/" + p.number,
          detail: [
            p.draft ? "Draft" : "Open",
            states.includes("CHANGES_REQUESTED")
              ? "Changes requested"
              : states.includes("APPROVED")
                ? "Approval recorded"
                : "No approval",
            failed
              ? failed + " failed"
              : pending
                ? pending + " pending"
                : runs.length
                  ? runs.length + " checks finished"
                  : "No checks",
          ].join(" · "),
        };
      } catch {
        return {
          title: repo + " #" + p.number + " · " + p.title,
          url: "https://github.com/" + repo + "/pull/" + p.number,
          detail: "Checks and reviews unavailable",
        };
      }
    }),
  );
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
  api.get("/watch", (req, res) => res.json(feeds));
  const sources = new Map();
  if (env.ORBIT_TRELLO === "yes") sources.set("Trello", board);
  for (const repo of (env.ORBIT_REPOS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 3))
    sources.set("GitHub · " + repo, () => github(repo));
  async function poll() {
    await Promise.all(
      [...sources].map(async ([name, load]) => {
        try {
          feeds[name] = {
            rows: await load(),
            updated: new Date().toISOString(),
          };
        } catch {
          feeds[name] = { ...feeds[name], error: true };
        }
      }),
    );
  }
  poll();
  setInterval(poll, 1800000).unref();
}
