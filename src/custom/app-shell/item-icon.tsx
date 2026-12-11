import * as React from "react";

/** True for anything React would render: not `undefined`, `null` or `false`. */
export function hasContent(node: React.ReactNode) {
  return node !== undefined && node !== null && node !== false;
}

/** A consumer icon, sized to 16px and hidden from assistive technology. */
export function ItemIcon({ icon }: { icon: React.ReactNode }) {
  if (!hasContent(icon)) return null;
  return (
    <span
      aria-hidden="true"
      className="flex size-4 shrink-0 items-center justify-center [&>svg]:size-4"
    >
      {icon}
    </span>
  );
}
