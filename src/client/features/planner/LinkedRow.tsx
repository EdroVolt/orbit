import { type ReactNode } from "react";

export function LinkedRow({
  url,
  children,
}: {
  url?: string;
  children: ReactNode;
}) {
  let href: string | undefined;
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password)
        href = parsed.href;
    } catch {
      /* Render a plain row. */
    }
  }
  return href ? (
    <a className="row" href={href} target="_blank" rel="noreferrer">
      {children} ↗
    </a>
  ) : (
    <div className="row">{children}</div>
  );
}
