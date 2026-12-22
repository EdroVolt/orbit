import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Build only the prototype, without loading Orbit configuration or serving the checkout.
const bundle = await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  plugins: [react(), tailwind()],
  build: {
    write: false,
    assetsInlineLimit: 1000000,
    rollupOptions: {
      input: fileURLToPath(new URL("./app.tsx", import.meta.url)),
    },
  },
});
const js = bundle.output.find((x) => x.type === "chunk").code;
const css = bundle.output.find((x) => x.fileName.endsWith(".css")).source;
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Orbit · Scheduling preview</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js.replaceAll("</script", "<\\/script")}</script></body></html>`;
if (process.argv[2]) writeFileSync(process.argv[2], page, { flag: "wx" });
else
  createServer((req, res) => {
    if (req.url === "/mobile") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit · Phone preview</title><style>body{background:#e6efee;margin:0;min-height:100dvh;display:grid;place-items:center}iframe{width:min(390px,100vw);height:min(844px,100dvh);border:0;border-radius:18px;box-shadow:0 12px 48px #14333422}@media(max-width:420px){iframe{border-radius:0}}</style><iframe title="Orbit mobile" src="/"></iframe></html>`,
      );
      return;
    }
    if (req.url !== "/") {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(page);
  }).listen(48972, "127.0.0.1", () =>
    console.log("Prototype ready at http://127.0.0.1:48972/"),
  );
