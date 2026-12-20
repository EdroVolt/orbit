import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Circle, CheckCircle2 } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/check shrink-0 justify-center focus-visible:ring-ring/40 focus-visible:ring-2",
        className,
      )}
      {...props}
    >
      <Circle className="group-data-[state=checked]/check:hidden" />
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none"
      >
        <CheckCircle2 />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
