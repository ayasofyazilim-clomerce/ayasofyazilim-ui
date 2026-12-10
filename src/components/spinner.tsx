import { Loader2Icon } from "lucide-react";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

function Spinner({
  className,
  label = "Loading",
  ...props
}: React.ComponentProps<"svg"> & {
  /** Accessible name of the status. A passed `aria-label` wins. */
  label?: string;
}) {
  return (
    <Loader2Icon
      role="status"
      aria-label={label}
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

export { Spinner };
