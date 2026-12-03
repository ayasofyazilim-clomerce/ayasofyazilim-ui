import { LazyDatePicker as DatePicker } from "@ayasofyazilim-clomerce/ui/custom/date-picker/lazy";
import { WidgetProps } from "@rjsf/utils";
import { useExternalValueKey } from "./use-external-value-key";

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
 *
 * `ui:options.labels.date` names the picker (the field's label by default)
 * and `ui:options.labels.time` the time field ("Time" by default);
 * `labels.from` / `labels.to` word the range tooltip ("From" / "To").
 */
function SchemaDatePicker({
  props,
  useTime,
}: {
  props: WidgetProps;
  useTime: boolean;
}) {
  const {
    id,
    value,
    onChange,
    disabled,
    readonly,
    registry,
    schema,
    options,
    label,
  } = props;
  const locale = registry.formContext?.locale;
  const labels = options.labels as
    | { date?: string; time?: string; from?: string; to?: string }
    | undefined;

  const { key, markEmitted } = useExternalValueKey(value);
  const emit = (next: unknown) => {
    markEmitted(next);
    onChange(next);
  };

  return (
    <DatePicker
      key={key}
      id={id}
      locale={locale}
      defaultValue={toDate(value)}
      useTime={useTime}
      disabled={disabled || readonly}
      minDate={toDate(schema.formatMinimum)}
      maxDate={toDate(schema.formatMaximum)}
      emitOnMount={false}
      translations={{
        "DatePicker.label": labels?.date || label || undefined,
        "DatePicker.time": labels?.time,
        "DatePicker.from": labels?.from,
        "DatePicker.to": labels?.to,
      }}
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
