import * as React from "react";
import { cn } from "../../lib/utils.ts";
import { Circle, CheckCircle2, CircleMinus } from "lucide-react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn("group/check shrink-0 justify-center", className)}
      {...props}
    >
      <Circle className="hidden group-data-[state=unchecked]/check:block" />
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none"
      >
        <CheckCircle2 className="group-data-[state=indeterminate]/check:hidden" />
        <CircleMinus className="hidden group-data-[state=indeterminate]/check:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
