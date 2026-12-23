import {
  type FieldAria,
  FieldAriaContext,
} from "@ayasofyazilim-clomerce/ui/lib/field-aria.internal";
import { ariaDescribedByIds, type WidgetProps } from "@rjsf/utils";
import { type ReactNode, useMemo } from "react";

/**
 * Tells the picker inside (combobox, date picker …) that the field has an
 * error, and the ids of its error, description and help.
 */
export function WidgetAria({
  id,
  rawErrors = [],
  children,
}: Pick<WidgetProps, "id" | "rawErrors"> & { children: ReactNode }) {
  const invalid = rawErrors.length > 0 || undefined;
  const aria = useMemo<FieldAria>(
    () => ({
      "aria-invalid": invalid,
      // A widget may also be used without a form, and then have no id.
      "aria-describedby": id ? ariaDescribedByIds(id) : undefined,
    }),
    [id, invalid]
  );
  return (
    <FieldAriaContext.Provider value={aria}>
      {children}
    </FieldAriaContext.Provider>
  );
}
