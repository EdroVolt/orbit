import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

export function renderIcons(svg = readAsset("orbit.svg").toString()) {
  const square = svg.replace('rx="10"', 'rx="0"');
  if (square === svg) throw Error("Expected rounded Orbit tile");
  const icons = new Map();
  for (const size of [32, 180, 192, 512]) {
    const render = (source) =>
      new Resvg(source, { fitTo: { mode: "width", value: size } })
        .render()
        .asPng();
    icons.set("icon-" + size + ".png", render(size === 180 ? square : svg));
    if (size === 512) icons.set("icon-maskable-512.png", render(square));
  }
  return icons;
}

const readAsset = (name) =>
  readFileSync(new URL("../public/" + name, import.meta.url));

export function iconAssets(svg = readAsset("orbit.svg")) {
  const files = renderIcons(svg.toString());
  files.set("orbit.svg", svg);
  const urls = new Map();
  for (const [name, bytes] of files) {
    const version = createHash("sha256")
      .update(bytes)
      .digest("hex")
      .slice(0, 16);
    urls.set("/" + name, "/" + name + "?v=" + version);
  }
  const rewrite = (text) =>
    text.replace(/"(\/[^"\s]+)"/g, (match, path) =>
      urls.has(path) ? JSON.stringify(urls.get(path)) : match,
    );
  for (const name of ["manifest.webmanifest", "sw.js"])
    files.set(name, rewrite(readAsset(name).toString()));
  return { files, rewrite };
}

export function orbitIcons(loadAssets = iconAssets) {
  let assets = loadAssets();
  return {
    name: "orbit-icons",

    transformIndexHtml(html) {
      return assets.rewrite(html);
    },
    configureServer(server) {
      server.watcher.on("change", (path) => {
        if (
          /[/\\]public[/\\](orbit\.svg|manifest\.webmanifest|sw\.js)$/.test(
            path,
          )
        ) {
          try {
            assets = loadAssets();
          } catch (error) {
            server.config.logger.error(
              "Keeping previous Orbit icons after failed refresh: " +
                error.message,
            );
          }
        }
      });
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split("?")[0].slice(1);
        const file = assets.files.get(name);
        if (!file || !["GET", "HEAD"].includes(req.method)) return next();
        const types = new Map([
          ["orbit.svg", "image/svg+xml"],
          ["manifest.webmanifest", "application/manifest+json"],
          ["sw.js", "text/javascript"],
        ]);
        res.setHeader("Content-Type", types.get(name) ?? "image/png");
        res.setHeader("Cache-Control", "no-cache");
        res.end(file);
      });
    },
    generateBundle() {
      for (const [fileName, source] of assets.files)
        this.emitFile({ type: "asset", fileName, source });
    },
  };
}
