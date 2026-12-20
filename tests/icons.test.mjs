import { EventEmitter } from "node:events";
import {
  renderIcons,
  iconAssets,
  orbitIcons,
} from "../scripts/orbit-icons.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const asset = (path) =>
  readFileSync(new URL("../public/" + path, import.meta.url));
test("browser, install and reminder icons use the Orbit assets", () => {
  const manifest = JSON.parse(asset("manifest.webmanifest").toString());
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const links = [
    ...html.matchAll(
      /<link rel="(?:apple-touch-)?icon"[^>]+sizes="([^"]+)" href="([^"]+)"/g,
    ),
  ].map(([, sizes, src]) => ({ sizes, src }));
  assert.deepEqual(
    links.map((link) => link.sizes),
    ["32x32", "any", "180x180"],
  );
  assert.equal(links.find((link) => link.sizes === "any").src, "/orbit.svg");
  const offline = asset("offline.html")
    .toString()
    .match(/data:image\/svg\+xml,([^"]+)/);
  assert.equal(
    decodeURIComponent(offline[1]),
    asset("orbit.svg").toString().trim().replace(/>\s+</g, "><"),
  );
  const mask = manifest.icons.find((icon) => icon.purpose === "maskable");
  assert.equal(mask.sizes, "512x512");
  assert.notEqual(
    mask.src,
    manifest.icons.find((icon) => icon.sizes === "512x512" && !icon.purpose)
      .src,
  );
  const reminder = manifest.icons.find((icon) => icon.sizes === "192x192");
  assert.ok(asset("sw.js").toString().includes(JSON.stringify(reminder.src)));
  const icons = renderIcons();
  for (const { src, sizes } of [...links, ...manifest.icons]) {
    if (sizes === "any") continue;
    const png = icons.get(src.slice(1).split("?")[0]);
    assert.ok(png, src);
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), sizes);
  }
});

test("icon URLs follow image bytes while app identity stays stable", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  function versions(svg) {
    const { files, rewrite } = iconAssets(svg);
    const manifest = JSON.parse(files.get("manifest.webmanifest"));
    const original = JSON.parse(asset("manifest.webmanifest"));
    const urls = manifest.icons.map((icon) => icon.src);
    assert.ok(files.get("sw.js").includes(JSON.stringify(urls[0])));
    for (const icon of manifest.icons) icon.src = icon.src.split("?")[0];
    assert.deepEqual(manifest, original);
    const page = rewrite(html);
    assert.ok(page.includes('href="/manifest.webmanifest"'));
    for (const [, url] of page.matchAll(
      /rel="(?:apple-touch-)?icon"[^>]+href="([^"]+)"/g,
    ))
      urls.push(url);
    assert.equal(urls.length, 6);
    for (const url of urls) {
      assert.match(url, /\?v=[a-f0-9]{16}$/);
      assert.ok(files.has(url.slice(1).split("?")[0]));
    }
    return urls;
  }
  const before = versions();
  assert.deepEqual(versions(), before);
  const changed = versions(
    Buffer.from(
      asset("orbit.svg")
        .toString()
        .replace(/fill="#[a-f0-9]+"/i, 'fill="#ff0055"'),
    ),
  );
  changed.forEach((url, i) => assert.notEqual(url, before[i]));
});

test("invalid artwork keeps the previous preview until the next valid save", () => {
  const watcher = new EventEmitter();
  const errors = [];
  let svg = asset("orbit.svg");
  const plugin = orbitIcons(() => iconAssets(svg));
  plugin.configureServer({
    watcher,
    config: { logger: { error: (message) => errors.push(message) } },
    middlewares: { use() {} },
  });
  const preview = () => plugin.transformIndexHtml('"/orbit.svg"');
  const original = preview();
  svg = Buffer.from("<svg>");
  watcher.emit("change", "/public/orbit.svg");
  assert.equal(errors.length, 1);
  assert.equal(preview(), original);
  svg = Buffer.concat([asset("orbit.svg"), Buffer.from(" ")]);
  watcher.emit("change", "/public/orbit.svg");
  assert.notEqual(preview(), original);
  assert.equal(preview(), iconAssets(svg).rewrite('"/orbit.svg"'));
});
