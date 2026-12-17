import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
const name = "Xenova/all-MiniLM-L6-v2";
async function model(root, download = false) {
  const load = createRequire(resolve(root, "package.json"));
  const { pipeline, env } = load("@huggingface/transformers");
  env.allowRemoteModels = download;
  env.allowLocalModels = !download;
  env.localModelPath = join(resolve(root), "models") + "/";
  env.cacheDir = env.localModelPath;
  env.useFSCache = download;
  return pipeline("feature-extraction", name, {
    dtype: "q8",
    session_options: { intraOpNumThreads: 2 },
  });
}
if (import.meta.main) {
  if (!process.env.ORBIT_MODEL_HOME) throw Error("Set ORBIT_MODEL_HOME");
  await model(process.env.ORBIT_MODEL_HOME, true);
  console.log("Local model installed");
}
export function semantic(api, db, home) {
  let encoder,
    busy = false;
  const cache = new Map();
  api.post("/related", async (req, res) => {
    if (!home) return res.sendStatus(404);
    if (busy) return res.sendStatus(429);
    const q = req.body?.query;
    if (typeof q !== "string" || !q.trim() || q.length > 500)
      return res.sendStatus(400);
    busy = true;
    try {
      encoder ??= await model(home);
      const embed = async (text) =>
        (await encoder(text, { pooling: "mean", normalize: true })).data;
      const query = await embed(q);
      const results = [];
      for (const { data } of db
        .prepare("SELECT data FROM items ORDER BY rowid DESC LIMIT 300")
        .all()) {
        const item = JSON.parse(data);
        if (req.body.morning === true && (item.done || item.archived)) continue;
        const text = [item.kind, item.title, item.notes]
          .join(" ")
          .slice(0, 512);
        const key = createHash("sha256").update(text).digest("hex");
        if (!cache.has(key)) {
          if (cache.size >= 600) cache.delete(cache.keys().next().value);
          cache.set(key, await embed(text));
        }
        const score = cache
          .get(key)
          .reduce((sum, x, j) => sum + x * query[j], 0);
        if (score > 0.25) results.push({ id: item.id, score });
      }
      res.json(
        results
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map((r) => r.id),
      );
    } finally {
      busy = false;
    }
  });
}
