import { WidgetProps } from "@rjsf/utils";
import { useEffect, useRef, useState } from "react";
import AsyncSelect, {
  BadgeConfig,
  SearchItem,
} from "@ayasofyazilim-clomerce/ui/custom/async-select";
import {
  Combobox,
  ComboboxProps,
} from "@ayasofyazilim-clomerce/ui/custom/combobox";

export function CustomComboboxWidget<T>({
  languageData,
  selectLabel,
  selectIdentifier,
  list,
  onChange,
  disabledItems,
  badges,
  link,
  customItemRenderer,
}: {
  languageData: {
    "Select.Placeholder": string;
    "Select.ResultLabel": string;
    "Select.EmptyValue": string;
  };
  selectIdentifier: keyof T;
  selectLabel: keyof T;
  list: T[];
  onChange?: (value: T | null | undefined) => void;
  disabledItems?: ComboboxProps<T>["disabledItems"];
  badges?: ComboboxProps<T>["badges"];
  link?: ComboboxProps<T>["link"];
  customItemRenderer?: ComboboxProps<T>["customItemRenderer"];
}) {
  function Widget(props: WidgetProps) {
    const { uiSchema } = props;
    const uiList = (uiSchema?.["ui:optionList"] as T[] | undefined) ?? list;
    const allowEmpty = uiSchema?.["ui:options"]?.allowEmpty !== false;
    const currentValue = props.value ?? props.defaultValue;
    // Loose match: a saved id may come back as "1" for an item whose id is 1.
    const selectedItem =
      uiList.find(
        (item) =>
          currentValue !== undefined &&
          currentValue !== null &&
          String(item[selectIdentifier]) === String(currentValue)
      ) ?? null;
    return (
      <Combobox<T>
        id={props.id}
        disabled={props.disabled || props.readonly}
        required={props.required}
        list={uiList}
        value={selectedItem}
        selectIdentifier={selectIdentifier}
        selectLabel={selectLabel}
        searchPlaceholder={languageData["Select.Placeholder"]}
        searchResultLabel={languageData["Select.ResultLabel"]}
        emptyValue={languageData["Select.EmptyValue"]}
        classNames={{ trigger: { button: "shadow-xs hover:bg-background" } }}
        disabledItems={disabledItems}
        badges={badges}
        link={link}
        customItemRenderer={customItemRenderer}
        onValueChange={(item) => {
          const clickedId = item?.[selectIdentifier];
          const newValue =
            allowEmpty && String(clickedId) === String(currentValue)
              ? props.options.emptyValue
              : clickedId;
          props.onChange(newValue);
          onChange?.(
            newValue === undefined
              ? null
              : uiList.find((i) => i[selectIdentifier] === newValue) ?? null
          );
        }}
      />
    );
  }
  return Widget;
}

/**
 * A searchable select over `fetchAction(search)`. The form stores the
 * selected item's `selectIdentifier` (an array of them with `multiple`).
 *
 * To show a saved value, the widget needs the item behind each id: it asks
 * `resolveAction(ids)` when given, and otherwise looks in the first page of
 * results, `fetchAction("")` - where an id outside that page is not found.
 */
export function AsyncComboboxWidget<T extends SearchItem>({
  languageData,
  selectIdentifier,
  selectLabel,
  fetchAction,
  resolveAction,
  onChange,
  badges,
  multiple = false,
}: {
  languageData: {
    "Select.Placeholder": string;
    "Select.ResultLabel": string;
    "Select.EmptyValue": string;
  };
  selectIdentifier: keyof T & string;
  selectLabel: keyof T & string;
  fetchAction: (search: string) => Promise<T[]>;
  /** Looks up the items behind saved ids; see the description above. */
  resolveAction?: (ids: Array<T[keyof T & string]>) => Promise<T[]>;
  onChange?: (value: T | T[] | null | undefined) => void;
  badges?: BadgeConfig<T>[];
  multiple?: boolean;
}) {
  function Widget(props: WidgetProps) {
    const [selectedItems, setSelectedItems] = useState<T[]>([]);
    const selectedItemsRef = useRef<T[]>(selectedItems);
    selectedItemsRef.current = selectedItems;

    useEffect(() => {
      if (!props.value) {
        setSelectedItems([]);
        return;
      }
      const ids: unknown[] = Array.isArray(props.value)
        ? props.value
        : [props.value];
      if (ids.length === 0) {
        setSelectedItems([]);
        return;
      }
      const current = selectedItemsRef.current;
      const alreadyResolved = ids.every((id) =>
        current.some((item) => String(item[selectIdentifier]) === String(id))
      );
      if (alreadyResolved && current.length === ids.length) return;
      let stale = false;
      const lookup = resolveAction
        ? resolveAction(ids as Array<T[keyof T & string]>)
        : fetchAction("");
      lookup.then((results) => {
        if (stale) return;
        const matched = ids
          .map((id) =>
            results.find((r) => String(r[selectIdentifier]) === String(id))
          )
          .filter(Boolean) as T[];
        setSelectedItems(matched);
      });
      return () => {
        stale = true;
      };
    }, [props.value]);

    return (
      <AsyncSelect<T>
        id={props.id}
        disabled={props.disabled || props.readonly}
        fetchAction={fetchAction}
        value={selectedItems}
        onChange={(items) => {
          setSelectedItems(items);
          if (multiple) {
            const newValue = items.map((item) => item[selectIdentifier]);
            props.onChange(newValue);
            if (onChange) {
              onChange(items);
            }
          } else {
            const item = items[0];
            const newValue = item ? item[selectIdentifier] : undefined;
            props.onChange(newValue);
            if (onChange) {
              onChange(item ?? null);
            }
          }
        }}
        multiple={multiple}
        closeOnSelect={!multiple}
        identifierKey={selectIdentifier}
        labelKey={selectLabel}
        searchText={languageData["Select.Placeholder"]}
        resultText={languageData["Select.ResultLabel"]}
        noResultText={languageData["Select.EmptyValue"]}
        badges={badges}
      />
    );
  }
  return Widget;
}
