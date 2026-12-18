import { build } from "vite";
import fs from "node:fs";
import { resolve } from "node:path";

export async function rollout(root = process.cwd(), runBuild = build) {
  const distDir = resolve(root, "dist");
  const nextDir = resolve(root, "dist.next");
  const prevDir = resolve(root, "dist.prev");

  fs.rmSync(nextDir, { recursive: true, force: true });
  fs.rmSync(prevDir, { recursive: true, force: true });

  await runBuild({
    root,
    build: { outDir: "dist.next", emptyOutDir: true },
  });

  if (!fs.existsSync(resolve(nextDir, "index.html"))) {
    fs.rmSync(nextDir, { recursive: true, force: true });
    throw Error("Build output missing dist.next/index.html");
  }

  const hadDist = fs.existsSync(distDir);
  try {
    if (hadDist) fs.renameSync(distDir, prevDir);
    fs.renameSync(nextDir, distDir);
  } catch (error) {
    if (hadDist && !fs.existsSync(distDir) && fs.existsSync(prevDir)) {
      fs.renameSync(prevDir, distDir);
    }
    fs.rmSync(nextDir, { recursive: true, force: true });
    throw error;
  }
  fs.rmSync(prevDir, { recursive: true, force: true });
  return { ok: true, distDir };
}

if (import.meta.main) {
  await rollout();
  console.log("Rolled out client build to dist/ safely.");
}
