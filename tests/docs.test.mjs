import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { tracked } from "../scripts/tracked.mjs";

function slugifyHeading(rawHeading) {
  const plain = rawHeading
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .trim()
    .toLowerCase();
  return plain.replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-");
}

function collectHeadingSlugs(markdownText) {
  const slugs = new Set();
  const withoutFences = markdownText.replace(
    /^(?:```|~~~)[\s\S]*?^(?:```|~~~)/gm,
    "",
  );
  for (const match of withoutFences.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    slugs.add(slugifyHeading(match[1]));
  }
  return slugs;
}

function extractRelativeLinks(markdownText) {
  const withoutFences = markdownText.replace(
    /^(?:```|~~~)[\s\S]*?^(?:```|~~~)/gm,
    "",
  );
  const withoutInlineCode = withoutFences.replace(/`[^`\n]*`/g, "");
  const links = [];
  for (const match of withoutInlineCode.matchAll(
    /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
  )) {
    const target = match[1].trim();
    if (
      !target ||
      target.startsWith("#") ||
      /^(?:https?:|mailto:|tel:|data:)/i.test(target)
    ) {
      continue;
    }
    links.push(target);
  }
  return links;
}

test("all tracked Markdown relative links and heading anchors resolve to tracked files", () => {
  const trackedSet = new Set(tracked.map((f) => f.replaceAll("\\", "/")));
  const markdownFiles = [...trackedSet].filter((f) => f.endsWith(".md"));
  assert.ok(markdownFiles.length >= 9, "expected tracked Markdown files");

  for (const mdFile of markdownFiles) {
    const content = readFileSync(mdFile, "utf8");
    const baseDir = dirname(resolve(mdFile));
    for (const rawTarget of extractRelativeLinks(content)) {
      const [rawPath, anchor] = rawTarget.split("#");
      const resolvedPath = resolve(baseDir, decodeURIComponent(rawPath));
      const repoRelative = relative(process.cwd(), resolvedPath).replaceAll(
        "\\",
        "/",
      );
      assert.equal(
        existsSync(resolvedPath),
        true,
        `${mdFile} links to missing path ${rawTarget} (${repoRelative})`,
      );
      assert.equal(
        trackedSet.has(repoRelative) ||
          [...trackedSet].some((f) => f.startsWith(repoRelative + "/")),
        true,
        `${mdFile} links to untracked path ${rawTarget} (${repoRelative})`,
      );
      if (anchor && repoRelative.endsWith(".md")) {
        const targetSlugs = collectHeadingSlugs(
          readFileSync(resolvedPath, "utf8"),
        );
        assert.equal(
          targetSlugs.has(anchor.toLowerCase()),
          true,
          `${mdFile} links to missing heading #${anchor} in ${repoRelative}`,
        );
      }
    }
  }
});

test("root Markdown files stay minimal and reference guides live in docs/", () => {
  const trackedSet = new Set(tracked.map((f) => f.replaceAll("\\", "/")));
  const rootMarkdown = [...trackedSet]
    .filter((f) => !f.includes("/") && f.endsWith(".md"))
    .sort();
  assert.deepEqual(rootMarkdown, [
    "AGENTS.md",
    "CHECKS.md",
    "CLAUDE.md",
    "README.md",
  ]);
  for (const guide of [
    "docs/MCP.md",
    "docs/MICROSOFT-ACCESS.md",
    "docs/PLAN.md",
    "docs/PROVIDERS.md",
    "docs/PUSH.md",
  ]) {
    assert.equal(trackedSet.has(guide), true, `expected ${guide} in docs/`);
  }
});
