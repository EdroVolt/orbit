import { build } from "vite";
import fs from "node:fs";
import { resolve } from "node:path";

const RM_OPTIONS = {
  recursive: true,
  force: true,
  maxRetries: 5,
  retryDelay: 100,
};

export async function rollout(root = process.cwd(), runBuild = build) {
  const distDir = resolve(root, "dist");
  const nextDir = resolve(root, "dist.next");
  const prevDir = resolve(root, "dist.prev");

  fs.rmSync(nextDir, RM_OPTIONS);
  fs.rmSync(prevDir, RM_OPTIONS);

  await runBuild({
    root,
    build: { outDir: "dist.next", emptyOutDir: true },
  });

  if (!fs.existsSync(resolve(nextDir, "index.html"))) {
    fs.rmSync(nextDir, RM_OPTIONS);
    throw Error("Build output missing dist.next/index.html");
  }

  const hadDist = fs.existsSync(distDir);
  try {
    if (hadDist) fs.renameSync(distDir, prevDir);
    fs.renameSync(nextDir, distDir);
  } catch (error) {
    if (hadDist && !fs.existsSync(distDir) && fs.existsSync(prevDir)) {
      try {
        fs.renameSync(prevDir, distDir);
      } catch {
        console.warn("Could not restore previous dist/ from dist.prev/");
      }
    }
    try {
      fs.rmSync(nextDir, RM_OPTIONS);
    } catch {
      /* Leave staging cleanup to next rollout. */
    }
    throw error;
  }
  try {
    fs.rmSync(prevDir, RM_OPTIONS);
  } catch {
    console.warn("Rolled out dist/, but could not remove dist.prev/");
  }
  return { ok: true, distDir };
}

if (import.meta.main) {
  await rollout();
  console.log("Rolled out client build to dist/ safely.");
}
