import type { ComponentProps } from "react";
import { cn } from "../../lib/utils.ts";
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      data-slot="card"
      className={cn("text-card-foreground", className)}
      {...props}
    />
  );
}
export function CardHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      data-slot="card-header"
      className={cn("group/card-header", className)}
      {...props}
    />
  );
}
export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      data-slot="card-title"
      className={cn("text-card-foreground", className)}
      {...props}
    />
  );
}
