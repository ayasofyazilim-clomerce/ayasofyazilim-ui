import { LazyDatePicker as DatePicker } from "@ayasofyazilim-clomerce/ui/custom/date-picker/lazy";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { WidgetProps } from "@rjsf/utils";
import { useDateEntryField } from "../date-entries.internal";
import type { SchemaFormDateEntryLabels } from "../types";
import { useExternalValueKey } from "./use-external-value-key";
import { WidgetAria } from "./widget-aria.internal";

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A "YYYY-MM-DD" value is a calendar day, not an instant: read it as local
 * midnight, which the picker shows as that same day in any zone. (`new Date`
 * reads it as UTC midnight, the day before in zones behind UTC.)
 */
function toDate(value: unknown): Date | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const day = typeof value === "string" ? CALENDAR_DATE.exec(value) : null;
  const date = day
    ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
    : new Date(value);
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
 * `formatMinimum` / `formatMaximum` as the selectable range. A
 * `format: "date"` field stores the picked calendar day as it is.
 *
 * `ui:options.labels.date` names the picker (the field's label by default)
 * and `ui:options.labels.time` the time field ("Time" by default);
 * `labels.from` / `labels.to` word the range tooltip ("From" / "To").
 *
 * In a SchemaForm, a date that is half typed or does not exist blocks the
 * submit; `labels.incomplete`, `labels.incompleteDateTime`, `labels.impossible`
 * and `labels.adjusted` word the errors of this field.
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
    rawErrors = [],
  } = props;
  const locale = registry.formContext?.locale;
  const labels = options.labels as
    | ({ date?: string; time?: string; from?: string; to?: string } & SchemaFormDateEntryLabels)
    | undefined;

  const { key: valueKey, markEmitted } = useExternalValueKey(value);
  const emit = (next: unknown) => {
    markEmitted(next);
    onChange(next);
  };
  const { pickerKey, onEntryChange } = useDateEntryField({
    id,
    isLocked: Boolean(disabled || readonly),
    hasTime: useTime,
    labels,
    valueKey,
  });

  return (
    <WidgetAria id={id} rawErrors={rawErrors}>
      <DatePicker
        key={pickerKey}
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
          dateInput: cn(
            "shadow-xs date-input",
            rawErrors.length > 0 && "border-destructive"
          ),
        }}
        onEntryChange={onEntryChange}
        onClear={() => {
          // The picker says so only after this, and the form's change event
          // would still carry the error.
          onEntryChange?.({ status: "empty", text: "" });
          emit(options.emptyValue);
        }}
        {...(schema.format === "date"
          ? { onCalendarDateChange: emit }
          : {
              onChange: (selectedDate: Date) => {
                if (!selectedDate) return;
                emit(selectedDate.toISOString());
              },
            })}
      />
    </WidgetAria>
  );
}

export const DateWidget = (props: WidgetProps) => (
  <SchemaDatePicker props={props} useTime={false} />
);

export const DateTimeWidget = (props: WidgetProps) => (
  <SchemaDatePicker props={props} useTime />
);
