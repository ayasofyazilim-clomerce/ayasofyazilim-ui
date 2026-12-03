import { TableCell } from "@ayasofyazilim-clomerce/ui/components/table";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { FieldTemplateProps } from "@rjsf/utils";
import { FieldLabel } from "../custom";

export const FieldTemplate = (props: FieldTemplateProps) => {
  const {
    id,
    classNames,
    style,
    label,
    help,
    required,
    description,
    errors,
    children,
    displayLabel,
    hidden,
    schema,
    registry,
    fieldPathId,
  } = props;

  const shouldRenderLabel = label && displayLabel && schema.type !== "boolean";
  if (hidden) return null;
  // An array index in the path means "inside an array item". This used to be
  // the regex /root_\w+_\d+/ on the id, which never matched a form with its own
  // idPrefix (and did match a property merely named like "line_1").
  const isInArray = fieldPathId.path.some((part) => typeof part === "number");
  const { useTableForArrayFields } = registry.formContext;
  if (schema.type === "object" && isInArray && useTableForArrayFields)
    return children;
  if (isInArray && useTableForArrayFields)
    return (
      <TableCell
        className={cn(
          "p-0",
          "*:data-wrapper:border-0 *:data-wrapper:shadow-none *:data-wrapper:rounded-none *:data-wrapper:justify-center",
          "**:[[role=combobox]]:border-0 **:[[role=combobox]]:shadow-none **:[[role=combobox]]:rounded-none",
          "**:data-[slot=input]:border-0 **:data-[slot=input]:shadow-none **:data-[slot=input]:rounded-none",
          "**:data-rac:border-0 **:data-rac:shadow-none **:data-rac:rounded-none",
          "*:data-[slot=drawer-trigger]:border-0"
        )}
      >
        {children}
        {/* Without this the cell swallows its field's validation errors, and
            since SchemaForm also defaults showErrorList to false, a failed
            submit inside a table array reports nothing at all - the form just
            refuses to save. Only the cell branch gets them: the object branch
            above renders straight into a <TableRow>, where a stray node would
            be invalid table markup. */}
        {errors}
      </TableCell>
    );
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 h-max",
        props.schema.type === "object" && "gap-3",
        classNames
        // `label` used to be spread in here, which turned a field's own
        // human-readable title into class names. Any label containing a
        // Tailwind utility word silently applied it - "Fallback fixed fee"
        // became `fixed`, giving the field position: fixed and lifting it out
        // of the form onto the field above.
      )}
      style={style}
    >
      {shouldRenderLabel && (
        <FieldLabel
          id={id}
          label={label}
          description={description}
          required={required}
        />
      )}
      {children}
      {errors}
      {help}
    </div>
  );
};
