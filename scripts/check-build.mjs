import { build } from "vite";

// The running personal instance serves dist directly. Verification must leave it intact.
const result = await build({ envDir: false, build: { write: false } });
const files = [result].flat().flatMap((bundle) => bundle.output);
if (!files.some((file) => file.fileName === "index.html")) {
  throw new Error("The production build did not emit index.html");
}
for (const file of files) {
  if (file.type !== "chunk") continue;
  for (const id of file.moduleIds || []) {
    const normalized = id.replaceAll("\\", "/");
    if (
      normalized.includes("/node_modules/zod/") ||
      normalized.endsWith("/src/shared/contracts.ts")
    ) {
      throw new Error(
        `Client bundle chunk ${file.fileName} unexpectedly included ${normalized}`,
      );
    }
  }
}
console.log("Client build verified in memory. dist was left untouched.");
