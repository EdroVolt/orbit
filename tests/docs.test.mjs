import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tracked } from "../scripts/tracked.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

function stripCode(markdownText) {
  const withoutFences = markdownText.replace(
    /^(?:```|~~~)[\s\S]*?^(?:```|~~~)/gm,
    "",
  );
  return withoutFences.replace(/`[^`\n]*`/g, "");
}

function slugifyHeading(rawHeading) {
  const plain = rawHeading
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .trim()
    .toLowerCase();
  return plain.replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-");
}

export function collectHeadingSlugs(markdownText) {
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

function isExternalTarget(target) {
  return /^(?:https?:|mailto:|tel:|data:)/i.test(target);
}

export function extractMarkdownTargets(markdownText) {
  const cleaned = stripCode(markdownText);
  const targets = [];
  const definitions = new Map();

  // Reference-style link definitions: [label]: path/to/doc.md "optional title"
  for (const match of cleaned.matchAll(
    /^\s{0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/gm,
  )) {
    const key = match[1].trim().toLowerCase();
    const target = match[2].trim();
    definitions.set(key, target);
    if (target && !isExternalTarget(target)) {
      targets.push(target);
    }
  }

  // Inline links & images: [label](target "optional title")
  for (const match of cleaned.matchAll(
    /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
  )) {
    const target = match[1].trim();
    if (target && !isExternalTarget(target)) {
      targets.push(target);
    }
  }

  // Reference-style usages: [text][ref] or collapsed [ref][]
  const withoutDefs = cleaned.replace(
    /^\s{0,3}\[[^\]]+\]:\s*<?[^\s>]+>?(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/gm,
    "",
  );
  for (const match of withoutDefs.matchAll(/!?\[([^\]]+)\]\[([^\]]*)\]/g)) {
    const key = (match[2] || match[1]).trim().toLowerCase();
    const resolved = definitions.get(key);
    if (!resolved) {
      targets.push(`__unresolved_ref__:${key}`);
    }
  }

  return targets;
}

function validateTargetsForFile(mdFile, content, trackedSet) {
  const fullMdPath = join(repoRoot, mdFile);
  const baseDir = dirname(fullMdPath);
  const selfSlugs = collectHeadingSlugs(content);

  for (const rawTarget of extractMarkdownTargets(content)) {
    assert.equal(
      rawTarget.startsWith("__unresolved_ref__:"),
      false,
      `${mdFile} has unresolved reference link [${rawTarget.slice("__unresolved_ref__:".length)}]`,
    );

    if (rawTarget.startsWith("#")) {
      const anchor = rawTarget.slice(1).toLowerCase();
      assert.equal(
        selfSlugs.has(anchor),
        true,
        `${mdFile} links to missing same-file heading ${rawTarget}`,
      );
      continue;
    }

    const [rawPath, anchor] = rawTarget.split("#");
    const resolvedPath = resolve(baseDir, decodeURIComponent(rawPath));
    const repoRelative = relative(repoRoot, resolvedPath).replaceAll("\\", "/");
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

test("all tracked Markdown inline links, reference links, and heading anchors resolve", () => {
  const trackedSet = new Set(tracked.map((f) => f.replaceAll("\\", "/")));
  const markdownFiles = [...trackedSet].filter((f) => f.endsWith(".md"));
  assert.ok(markdownFiles.length >= 9, "expected tracked Markdown files");

  for (const mdFile of markdownFiles) {
    const content = readFileSync(join(repoRoot, mdFile), "utf8");
    validateTargetsForFile(mdFile, content, trackedSet);
  }
});

test("Markdown link extractor checks reference definitions, unresolved refs, and same-file anchors", () => {
  const sample = [
    "# Overview",
    "See [section](#overview), [missing](#absent), [guide][p], and [dangling][nope].",
    "",
    "[p]: docs/PROVIDERS.md#gmail-catch-up",
    "[ext]: https://example.com/guide",
  ].join("\n");

  const targets = extractMarkdownTargets(sample);
  assert.deepEqual(targets, [
    "docs/PROVIDERS.md#gmail-catch-up",
    "#overview",
    "#absent",
    "__unresolved_ref__:nope",
  ]);
  const slugs = collectHeadingSlugs(sample);
  assert.equal(slugs.has("overview"), true);
  assert.equal(slugs.has("absent"), false);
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
