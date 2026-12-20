import * as React from "react";
import { cn } from "../../lib/utils.ts";

function NativeSelect({
  className,
  size = "default",
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & { size?: "sm" | "default" }) {
  return (
    <select
      data-slot="native-select"
      data-size={size}
      className={cn(
        "disabled:opacity-50 focus-visible:ring-ring/40 focus-visible:ring-2",
        className,
      )}
      {...props}
    />
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn(
        "disabled:opacity-50 focus-visible:ring-ring/40 focus-visible:ring-2",
        className,
      )}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn(
        "disabled:opacity-50 focus-visible:ring-ring/40 focus-visible:ring-2",
        className,
      )}
      {...props}
    />
  );
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
