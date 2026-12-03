import { LazyDatePicker as DatePicker } from "@ayasofyazilim-clomerce/ui/custom/date-picker/lazy";
import { WidgetProps } from "@rjsf/utils";
import { useRef } from "react";

function toDate(value: unknown): Date | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Shared by DateWidget and DateTimeWidget.
 *
 * The picker keeps its own state seeded from `defaultValue`, so the widget
 * remounts it when the value changes from OUTSIDE (a new seed, a reset,
 * setFieldValue) - but not for the value the user just entered, which would
 * steal focus mid-typing. It reports only the user's changes (not the seed on
 * mount), a cleared date as the field's emptyValue, and takes
 * `formatMinimum` / `formatMaximum` as the selectable range.
 */
function SchemaDatePicker({
  props,
  useTime,
}: {
  props: WidgetProps;
  useTime: boolean;
}) {
  const { id, value, onChange, disabled, readonly, registry, schema, options } =
    props;
  const locale = registry.formContext?.locale;

  const lastEmittedRef = useRef<unknown>(value);
  const generationRef = useRef(0);
  if (value !== lastEmittedRef.current) {
    lastEmittedRef.current = value;
    generationRef.current += 1;
  }

  const emit = (next: unknown) => {
    lastEmittedRef.current = next;
    onChange(next);
  };

  return (
    <DatePicker
      key={generationRef.current}
      id={id}
      locale={locale}
      defaultValue={toDate(value)}
      useTime={useTime}
      disabled={disabled || readonly}
      minDate={toDate(schema.formatMinimum)}
      maxDate={toDate(schema.formatMaximum)}
      emitOnMount={false}
      classNames={{
        dateInput: "shadow-xs date-input",
      }}
      onClear={() => emit(options.emptyValue)}
      onChange={(selectedDate) => {
        if (!selectedDate) return;
        emit(
          schema.format === "date"
            ? selectedDate.toISOString().split("T").at(0)
            : selectedDate.toISOString()
        );
      }}
    />
  );
}

export const DateWidget = (props: WidgetProps) => (
  <SchemaDatePicker props={props} useTime={false} />
);

export const DateTimeWidget = (props: WidgetProps) => (
  <SchemaDatePicker props={props} useTime />
);
