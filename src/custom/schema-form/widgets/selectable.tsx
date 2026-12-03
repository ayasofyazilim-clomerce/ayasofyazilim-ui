import {
  Selectable,
  SelectableProps,
} from "@ayasofyazilim-clomerce/ui/custom/selectable";
import { WidgetProps } from "@rjsf/utils";
import { useExternalValueKey } from "./use-external-value-key";

export function CustomSelectableWidget<T>(
  selectableProps: Omit<SelectableProps<T>, "onChange">
) {
  const { getKey, options, defaultValue } = selectableProps;

  function Widget(widgetProps: Omit<WidgetProps, "options">) {
    const { key, markEmitted } = useExternalValueKey(widgetProps.value);
    const handleChange = (values: T[]) => {
      const next = values.map((item) => getKey(item));
      markEmitted(next);
      widgetProps.onChange(next);
    };
    // Selectable keeps the selection in internal state seeded from
    // defaultValue, so a field that already holds keys has to be matched back
    // to its options or an existing record opens with nothing selected.
    const selectedKeys: unknown[] = Array.isArray(widgetProps.value)
      ? widgetProps.value
      : [];
    const valueAsOptions = options?.filter((option) =>
      selectedKeys.includes(getKey(option))
    );
    return (
      // Only the field id and the lock come from RJSF: spreading all widget
      // props handed Selectable RJSF's ui-options object as `options`.
      <Selectable<T>
        {...selectableProps}
        key={key}
        id={widgetProps.id}
        disabled={
          widgetProps.disabled ||
          widgetProps.readonly ||
          selectableProps.disabled
        }
        defaultValue={defaultValue ?? valueAsOptions}
        onChange={handleChange}
      />
    );
  }
  return Widget;
}
