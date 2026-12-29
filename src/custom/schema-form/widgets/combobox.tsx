import { WidgetProps } from "@rjsf/utils";
import {
  KEEP_FOCUS_COLORS,
  KEEP_OUTLINE_COLORS,
} from "../../../lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import AsyncSelect, {
  BadgeConfig,
  SearchItem,
} from "@ayasofyazilim-clomerce/ui/custom/async-select";
import {
  Combobox,
  ComboboxProps,
} from "@ayasofyazilim-clomerce/ui/custom/combobox";
import { WidgetAria } from "./widget-aria.internal";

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
  emptyContent,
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
  emptyContent?: ComboboxProps<T>["emptyContent"];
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
      <WidgetAria id={props.id} rawErrors={props.rawErrors}>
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
          classNames={{
            trigger: {
              button: cn("shadow-xs hover:bg-background", KEEP_OUTLINE_COLORS),
            },
          }}
          disabledItems={disabledItems}
          badges={badges}
          link={link}
          customItemRenderer={customItemRenderer}
          emptyContent={emptyContent}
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
                : (uiList.find((i) => i[selectIdentifier] === newValue) ?? null)
            );
          }}
        />
      </WidgetAria>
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
 * With `multiple`, an id without an item is a chip with the id itself, and is
 * still sent.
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
    /**
     * Stand-ins for ids without an item: only an id and a label, so no function
     * of the caller (a badge's `value`, `onChange`) may get one.
     */
    const standInsRef = useRef(new WeakSet<T>());
    const itemBadges = badges?.map((badge) => ({
      ...badge,
      value: (item: T) => {
        // AsyncSelect draws no badge for an empty value.
        if (standInsRef.current.has(item)) return "";
        return badge.value
          ? badge.value(item)
          : (item[badge.key] as string | number);
      },
    }));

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
          .map((id) => {
            const isMatch = (item: T) =>
              String(item[selectIdentifier]) === String(id);
            const item = results.find(isMatch) ?? current.find(isMatch);
            if (item || !multiple) return item;
            const standIn = {
              [selectIdentifier]: id,
              [selectLabel]: String(id),
            } as T;
            standInsRef.current.add(standIn);
            return standIn;
          })
          .filter((item) => item !== undefined);
        setSelectedItems(matched);
      });
      return () => {
        stale = true;
      };
    }, [props.value]);

    return (
      <WidgetAria id={props.id} rawErrors={props.rawErrors}>
        <AsyncSelect<T>
          id={props.id}
          disabled={props.disabled || props.readonly}
          fetchAction={fetchAction}
          value={selectedItems}
          onChange={(items) => {
            setSelectedItems(items);
            if (multiple) {
              const has = (list: T[], id: unknown) =>
                list.some(
                  (item) => String(item[selectIdentifier]) === String(id)
                );
              const saved: unknown[] = Array.isArray(props.value)
                ? props.value
                : [];
              // Keep the saved ids as they are, also one whose lookup is not
              // done yet: the user has not seen it, so did not remove it.
              const kept = saved.filter(
                (id) => has(items, id) || !has(selectedItems, id)
              );
              const added = items
                .map((item) => item[selectIdentifier])
                .filter((id) => !kept.some((k) => String(k) === String(id)));
              props.onChange([...kept, ...added]);
              if (onChange) {
                onChange(
                  items.filter((item) => !standInsRef.current.has(item))
                );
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
          badges={itemBadges}
          classNames={{
            trigger: cn(KEEP_FOCUS_COLORS, "aria-invalid:border-border"),
          }}
        />
      </WidgetAria>
    );
  }
  return Widget;
}
