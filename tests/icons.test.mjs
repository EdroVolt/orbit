import { renderIcons } from "../scripts/orbit-icons.mjs";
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
