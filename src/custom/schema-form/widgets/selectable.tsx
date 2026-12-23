import {
  Selectable,
  SelectableProps,
} from "@ayasofyazilim-clomerce/ui/custom/selectable";
import { KEEP_OUTLINE_COLORS } from "@ayasofyazilim-clomerce/ui/lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { WidgetProps } from "@rjsf/utils";
import _ from "lodash";
import { useExternalValueKey } from "./use-external-value-key";
import { WidgetAria } from "./widget-aria.internal";

/**
 * `Selectable` on the keys in the form value: the value is the selection, and
 * `defaultValue`, `options` and search results only supply the keys' items.
 */
export function CustomSelectableWidget<T>(
  selectableProps: Omit<SelectableProps<T>, "onChange">
) {
  const { getKey, getLabel, getGroup, getDisabled, renderOption, onSearch } =
    selectableProps;
  const { options = [], defaultValue = [] } = selectableProps;
  const toEntry = (item: T) => [String(getKey(item)), item] as const;
  // The last one wins: only defaultValue's item may carry the record's lock.
  const items = new Map([...options, ...defaultValue].map(toEntry));
  const found = new Map<string, T>();
  const byKey =
    <R,>(read: (item: T) => R, withoutItem: (key: unknown) => R) =>
    (key: unknown) => {
      const item = items.get(String(key)) ?? found.get(String(key));
      return item === undefined ? withoutItem(key) : read(item);
    };
  // The selection holds the form's own values, so 1 is not sent back as "1".
  const keyProps: Omit<SelectableProps<unknown>, "onChange"> = {
    ...selectableProps,
    options: selectableProps.options?.map(getKey),
    defaultValue: selectableProps.defaultValue?.map(getKey),
    getKey: String,
    getLabel: byKey(getLabel, String),
    getGroup: getGroup && byKey(getGroup, String),
    getDisabled: getDisabled && byKey(getDisabled, () => false),
    renderOption: renderOption && byKey(renderOption, String),
    onSearch:
      onSearch &&
      (async (search) => {
        const results = await onSearch(search);
        results.forEach((item) => found.set(...toEntry(item)));
        return results.map(getKey);
      }),
  };

  function Widget(widgetProps: Omit<WidgetProps, "options">) {
    const { value } = widgetProps;
    const { key, markEmitted } = useExternalValueKey(value);
    const selection = Array.isArray(value)
      ? _.uniqBy(value, String)
      : value === null
        ? []
        : keyProps.defaultValue;
    return (
      // Only the field id and the lock come from RJSF: spreading all widget
      // props handed Selectable RJSF's ui-options object as `options`.
      <WidgetAria id={widgetProps.id} rawErrors={widgetProps.rawErrors}>
        <Selectable<unknown>
          {...keyProps}
          className={cn(KEEP_OUTLINE_COLORS, keyProps.className)}
          key={key}
          id={widgetProps.id}
          disabled={
            widgetProps.disabled || widgetProps.readonly || keyProps.disabled
          }
          defaultValue={selection}
          onChange={(next) => {
            markEmitted(next);
            widgetProps.onChange(next);
          }}
        />
      </WidgetAria>
    );
  }
  return Widget;
}
