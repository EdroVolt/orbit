import { Fragment } from "react";
import { parseInlineTokens, parseMarkdownBlocks } from "../lib/markdown.ts";

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInlineTokens(text).map((token, idx) => {
        if (token.type === "code") return <code key={idx}>{token.value}</code>;
        if (token.type === "strong")
          return <strong key={idx}>{token.value}</strong>;
        if (token.type === "em") return <em key={idx}>{token.value}</em>;
        if (token.type === "link") {
          return (
            <a
              key={idx}
              href={token.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {token.label}
            </a>
          );
        }
        return <Fragment key={idx}>{token.value}</Fragment>;
      })}
    </>
  );
}

export function Markdown({ text }: { text?: string }) {
  const blocks = parseMarkdownBlocks(text || "");
  if (!blocks.length) return null;
  return (
    <div className="markdown">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          if (block.level === 1)
            return (
              <h3 key={idx}>
                <Inline text={block.text} />
              </h3>
            );
          if (block.level === 2)
            return (
              <h4 key={idx}>
                <Inline text={block.text} />
              </h4>
            );
          return (
            <h5 key={idx}>
              <Inline text={block.text} />
            </h5>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={idx}>
              {block.items.map((item, j) => (
                <li key={j}>
                  <Inline text={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx}>
            {block.text.split("\n").map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline text={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
