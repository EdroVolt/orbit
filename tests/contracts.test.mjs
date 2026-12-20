import test from "node:test";
import ts from "typescript";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
import {
  activityEventSchema,
  captureSchema,
  inboxPurgeSchema,
  isWorkRecord,
  itemInputSchema,
  quietHoursSchema,
  routineRuleSchema,
  workPatchSchema,
} from "../src/shared/contracts.ts";
import {
  INBOX_PURGE_MODES,
  ITEM_KINDS,
  TRIAGE_CATEGORIES,
  WORK_KINDS,
} from "../src/shared/constants.ts";
import {
  MIN_NODE_MAJOR,
  isSupportedNodeVersion,
} from "../src/shared/node-version.mjs";

test("shared contracts validate item, work patch, capture, purge, activity, and routine payloads", () => {
  const item = itemInputSchema.parse({
    kind: "task",
    title: "  Ship shared contracts  ",
  });
  assert.equal(item.title, "Ship shared contracts");
  assert.equal(item.priority, "Normal");
  assert.equal(item.triage, "Automatic");
  assert.equal(item.done, false);

  assert.equal(
    itemInputSchema.safeParse({
      kind: "task",
      title: "Bad link",
      url: "javascript:alert(1)",
    }).success,
    false,
  );

  assert.equal(
    workPatchSchema.safeParse({ title: "Updated", archived: true }).success,
    false,
  );
  assert.equal(
    workPatchSchema.safeParse({ done: true, priority: "High" }).success,
    true,
  );

  const capture = captureSchema.parse({
    id: "11111111-1111-4111-8111-111111111111",
    title: "Quick task",
  });
  assert.equal(capture.title, "Quick task");

  const purge = inboxPurgeSchema.parse({ mode: "archive-fyi" });
  assert.equal(purge.olderThanDays, 30);
  assert.equal(
    inboxPurgeSchema.safeParse({ mode: "delete-all" }).success,
    false,
  );

  assert.equal(
    activityEventSchema.safeParse({
      source: "Antigravity",
      session: "a".repeat(64),
      project: "11111111-1111-4111-8111-111111111111",
      phase: "SessionStart",
    }).success,
    true,
  );

  assert.equal(
    quietHoursSchema.safeParse({ start: "22:00", end: "07:30" }).success,
    true,
  );
  assert.equal(
    quietHoursSchema.safeParse({ start: "25:00", end: "07:30" }).success,
    false,
  );
  assert.equal(
    routineRuleSchema.safeParse({
      title: "Weekly review",
      time: "09:00",
      days: "Monday",
    }).success,
    true,
  );

  assert.deepEqual(WORK_KINDS, ["project", "task", "decision", "update"]);
  assert.ok(ITEM_KINDS.includes("message"));
  assert.deepEqual(TRIAGE_CATEGORIES, ["Action", "Waiting", "FYI"]);
  assert.deepEqual(INBOX_PURGE_MODES, ["archive-fyi", "purge-archived"]);
});

test("Node version guard and package engines enforce Node >= 24", () => {
  assert.equal(MIN_NODE_MAJOR, 24);
  assert.equal(isSupportedNodeVersion("24.0.0"), true);
  assert.equal(isSupportedNodeVersion("25.1.2"), true);
  assert.equal(isSupportedNodeVersion("22.14.0"), false);
  assert.equal(isSupportedNodeVersion("20.18.0"), false);
  assert.equal(isSupportedNodeVersion("invalid"), false);

  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.engines?.node, ">=24");
  assert.match(pkg.scripts.start, / server\.mjs$/);

  for (const shim of [
    "server.mjs",
    "mcp.mjs",
    "hook.mjs",
    "install-hooks.mjs",
    "import.mjs",
    "restore.mjs",
    "semantic.mjs",
  ]) {
    const firstImport = read(shim)
      .split(/\r?\n/)
      .find((line) => /^\s*import\b/.test(line));
    assert.equal(
      firstImport?.trim(),
      'import "./src/shared/require-node.mjs";',
      `${shim} must evaluate the Node version guard first`,
    );
  }
});

test("client ESLint rules reject zod subpaths and runtime contract imports", async () => {
  const { ESLint } = await import("eslint");
  const eslint = new ESLint({ cwd: fileURLToPath(root) });
  const lint = async (code) =>
    (
      await eslint.lintText(code, { filePath: "src/client/lib/probe.ts" })
    )[0].messages.filter((m) => m.ruleId?.endsWith("no-restricted-imports"));
  assert.equal(
    (await lint('import { z } from "zod/v4";\nexport const s = z.string();\n'))
      .length,
    1,
  );
  assert.equal(
    (
      await lint(
        'import { itemInputSchema } from "../../shared/contracts.ts";\nexport const s = itemInputSchema;\n',
      )
    ).length,
    1,
  );
  assert.equal(
    (
      await lint(
        'import type { OrbitRecord } from "../../shared/contracts.ts";\nexport type R = OrbitRecord;\n',
      )
    ).length,
    0,
  );
});

test("shared modules do not depend on client code and CSS styles are layered", () => {
  for (const file of [
    "src/shared/brief.ts",
    "src/shared/focus.ts",
    "src/shared/contracts.ts",
    "src/shared/constants.ts",
  ]) {
    const source = read(file);
    assert.doesNotMatch(source, /\.\.\/client\//, `${file} imports client`);
  }

  const styleCss = read("src/client/styles/style.css");
  const entry = read("src/client/main.tsx");
  assert.match(
    entry,
    /import "\.\/styles\/style\.css";\s*import "\.\/styles\/planner\.css";/,
  );
  const layers = ["base", "layout", "content"];
  assert.deepEqual(
    [...styleCss.matchAll(/^@import "\.\/(\w+)\.css";/gm)].map(
      (match) => match[1],
    ),
    layers,
  );
  for (const name of layers.slice(1))
    assert.match(
      read("src/client/styles/" + name + ".css"),
      /@layer components\s*\{/,
    );
  const plannerCss = read("src/client/styles/planner.css");
  assert.match(read("src/client/styles/base.css"), /@layer base\s*\{/);
  assert.match(styleCss, /@layer components\s*\{/);
  assert.match(plannerCss, /@layer components\s*\{/);
  // Brand Button overrides must stay unlayered (after all layers) to keep beating utilities.
  const lastLayer = styleCss.lastIndexOf("@layer components");
  const override = styleCss.indexOf('button[data-slot="button"] {');
  assert.ok(override > lastLayer);
  const before = styleCss.slice(0, override).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(
    before.split("{").length,
    before.split("}").length,
    "Button overrides must be unlayered",
  );
  assert.match(read("src/client/app/Palette.tsx"), /palette max-h-\[78dvh\]/);
  assert.equal(
    styleCss.split('button[data-slot="button"] {').length - 1,
    1,
    "Button override must be defined exactly once",
  );
});

test("Orbit routes and features use shared shadcn controls", () => {
  const rootDir = new URL("src/client/", root);
  const controls = new Set([
    "button",
    "textarea",
    "input",
    "select",
    "label",
    "details",
  ]);
  for (const path of readdirSync(rootDir, { recursive: true })) {
    const file = path.replaceAll("\\", "/");
    if (!file.endsWith(".tsx") || file.startsWith("components/ui/")) continue;
    const tree = ts.createSourceFile(
      file,
      read("src/client/" + file),
      ts.ScriptTarget.Latest,
    );
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(tree);
        assert.ok(!controls.has(tag), file + " uses a raw " + tag);
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
});

test("client modules stay focused and use direct imports", () => {
  const client = new URL("src/client/", root);
  const files = readdirSync(client, { recursive: true })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.(tsx?|css)$/.test(file));
  assert.ok(files.includes("app/RootLayout.tsx"));
  assert.ok(files.includes("app/Palette.tsx"));
  assert.ok(files.includes("routes/TodayPage.tsx"));
  for (const file of files) {
    assert.doesNotMatch(file, /(^|\/)index\.tsx?$/);
    const source = read("src/client/" + file);
    if (!file.endsWith(".css")) {
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
      for (const statement of tree.statements) {
        if (
          !ts.isImportDeclaration(statement) &&
          !ts.isExportDeclaration(statement)
        )
          continue;
        const spec = statement.moduleSpecifier;
        if (!spec || !ts.isStringLiteral(spec) || !spec.text.startsWith("."))
          continue;
        assert.match(
          spec.text,
          /\.(tsx?|css)$/,
          file + " must import an explicit file",
        );
        assert.ok(
          !ts.isExportDeclaration(statement) || statement.isTypeOnly,
          file + " must not forward runtime exports",
        );
      }
    }
    const lines = source.trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 350, file + " exceeds 350 lines");
  }
});

test("isWorkRecord validates optional field types while isolating inbox messages", () => {
  assert.equal(
    isWorkRecord({
      id: "p1",
      kind: "project",
      title: "Orbit",
      extra: "allowed-legacy-field",
    }),
    true,
  );
  assert.equal(
    isWorkRecord({
      id: "m1",
      kind: "message",
      title: "Private inbox email",
    }),
    false,
  );
  assert.equal(
    isWorkRecord({
      id: "t1",
      kind: "task",
      title: "Corrupt notes type",
      notes: 12345,
    }),
    false,
  );
});

test("Orbit is the labeled sidebar control in both layouts", () => {
  const source = read("src/client/components/ui/sidebar.tsx");
  assert.match(
    source,
    /aria-label=\{label\}\s+aria-expanded=\{expanded\}\s+onClick=\{toggleSidebar\}/,
  );
  assert.match(
    source,
    /<svg\s+className="orbit-mark"[\s\S]*?className="orbit-track"[\s\S]*?<\/svg>\s*\{!mobileMenu/,
  );
  assert.match(
    read("src/client/styles/sidebar.css"),
    /aria-expanded="false"\] \.orbit-track/,
  );
});
