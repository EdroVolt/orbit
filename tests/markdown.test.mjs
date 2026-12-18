import test from "node:test";
import assert from "node:assert/strict";
import {
  parseInlineTokens,
  parseMarkdownBlocks,
  safeHttpsUrl,
} from "../src/client/lib/markdown.ts";

test("safeHttpsUrl permits only credential-free HTTPS URLs", () => {
  assert.equal(
    safeHttpsUrl("https://github.com/EdroVolt/orbit"),
    "https://github.com/EdroVolt/orbit",
  );
  assert.equal(safeHttpsUrl("http://example.com"), null);
  assert.equal(safeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpsUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeHttpsUrl("https://user:pass@example.com/secret"), null);
});

test("parseMarkdownBlocks and parseInlineTokens parse headings, lists, formatting, and strip unsafe links", () => {
  const blocks = parseMarkdownBlocks(
    "# Release notes\n\n- Ship **MCP** tools\n- Check `orbit_search`\n\nSee [docs](https://example.com/docs) and [xss](javascript:alert(1)).",
  );
  assert.deepEqual(blocks, [
    { type: "heading", level: 1, text: "Release notes" },
    { type: "list", items: ["Ship **MCP** tools", "Check `orbit_search`"] },
    {
      type: "paragraph",
      text: "See [docs](https://example.com/docs) and [xss](javascript:alert(1)).",
    },
  ]);

  const tokens = parseInlineTokens(
    "Ship **bold** *italic* `code` [safe](https://example.com) [bad](javascript:alert(1))",
  );
  assert.deepEqual(tokens, [
    { type: "text", value: "Ship " },
    { type: "strong", value: "bold" },
    { type: "text", value: " " },
    { type: "em", value: "italic" },
    { type: "text", value: " " },
    { type: "code", value: "code" },
    { type: "text", value: " " },
    { type: "link", label: "safe", href: "https://example.com/" },
    { type: "text", value: " " },
    { type: "text", value: "bad" },
  ]);
});
