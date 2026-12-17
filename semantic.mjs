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
export function semantic(api, db, home, loadModel = model) {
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
      try {
        encoder ??= await loadModel(home);
      } catch {
        console.warn(
          "Local ranking unavailable. Check the model installation.",
        );
        return res.sendStatus(503);
      }
      const embed = async (text) =>
        (await encoder(text, { pooling: "mean", normalize: true })).data;
      const query = await embed(q);
      if (res.destroyed || res.closed) return;
      const results = [],
        docs = [];
      const sql =
        req.body.morning === true
          ? "SELECT data FROM items WHERE COALESCE(json_extract(data,'$.done'),0)=0 AND COALESCE(json_extract(data,'$.archived'),0)=0 ORDER BY rowid DESC LIMIT 300"
          : "SELECT data FROM items ORDER BY rowid DESC LIMIT 300";
      for (const { data } of db.prepare(sql).all()) {
        const item = JSON.parse(data);
        if (req.body.morning === true && (item.done || item.archived)) continue;
        const text = [item.kind, item.title, item.notes]
          .join(" ")
          .slice(0, 512);
        const key = createHash("sha256").update(text).digest("hex");
        docs.push({ item, key, text });
      }
      for (let i = 0; i < docs.length; i += 8) {
        if (res.destroyed || res.closed) return;
        const batch = docs.slice(i, i + 8);
        const missing = batch.filter((d) => !cache.has(d.key));
        if (missing.length) {
          const vectors = await encoder(
            missing.map((d) => d.text),
            { pooling: "mean", normalize: true },
          );
          if (res.destroyed || res.closed) return;
          missing.forEach((d, j) => cache.set(d.key, vectors[j].data.slice()));
        }
        for (const { item, key } of batch) {
          const vector = cache.get(key);
          cache.delete(key);
          cache.set(key, vector);
          const score = vector.reduce((sum, x, j) => sum + x * query[j], 0);
          if (score > 0.25) results.push({ id: item.id, score });
        }
        while (cache.size > 600) cache.delete(cache.keys().next().value);
      }
      if (res.destroyed || res.closed) return;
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
