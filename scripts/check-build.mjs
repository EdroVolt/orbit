import { build } from "vite";

// The running personal instance serves dist directly. Verification must leave it intact.
const result = await build({ envDir: false, build: { write: false } });
const files = [result].flat().flatMap((bundle) => bundle.output);
if (!files.some((file) => file.fileName === "index.html")) {
  throw new Error("The production build did not emit index.html");
}
console.log("Client build verified in memory. dist was left untouched.");
