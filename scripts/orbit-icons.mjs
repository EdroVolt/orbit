import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

export function renderIcons() {
  const svg = readFileSync(
    new URL("../public/orbit.svg", import.meta.url),
    "utf8",
  );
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

export function orbitIcons() {
  return {
    name: "orbit-icons",
    configureServer(server) {
      const icons = renderIcons();
      server.middlewares.use((req, res, next) => {
        const png = icons.get(req.url?.split("?")[0].slice(1));
        if (!png || !["GET", "HEAD"].includes(req.method)) return next();
        res.setHeader("Content-Type", "image/png");
        res.end(png);
      });
    },
    generateBundle() {
      for (const [fileName, source] of renderIcons())
        this.emitFile({ type: "asset", fileName, source });
    },
  };
}
