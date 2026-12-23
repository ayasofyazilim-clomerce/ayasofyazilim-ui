"use client";

import { CheckIcon, ChevronDown, XCircle, XIcon } from "lucide-react";
import {
  Dispatch,
  SetStateAction,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Badge, BadgeVariant } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Command as Cmd,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import { Skeleton } from "@ayasofyazilim-clomerce/ui/components/skeleton";
import { useFieldAria } from "@ayasofyazilim-clomerce/ui/lib/field-aria.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { useDebounce } from "../hooks/use-debounce";

export type SearchItem = Record<string, unknown>;

export type BadgeConfig<T extends SearchItem = SearchItem> = {
  key: (keyof T & string) | string;
  variant?: BadgeVariant;
  className?: string;
  value?: (item: T) => string | number;
};

function CommandGroupItem<T extends SearchItem>({
  items,
  id,
  title,
  onChange,
  value,
  multiple,
  identifierKey,
  labelKey,
  badges,
  itemClassName,
  itemContainerClassName,
}: {
  title: string;
  id: string;
  items: T[];
  value: T[];
  onChange: (value: T[]) => void;
  multiple: boolean;
  identifierKey: keyof T & string;
  labelKey: keyof T & string;
  badges?: BadgeConfig<T>[];
  itemClassName?: string;
  itemContainerClassName?: string;
}) {
  return (
    <CommandGroup heading={title}>
      {items?.map((currentItem, index) => {
        const itemId = String(currentItem[identifierKey] ?? "");
        const itemLabel = String(currentItem[labelKey] ?? "");
        const isSelected = value.find(
          (i) => String(i[identifierKey]) === itemId
        );
        return (
          <CommandItem
            id={`${id}_${index}`}
            key={itemId}
            onSelect={() => {
              if (isSelected) {
                return onChange(
                  value.filter((i) => String(i[identifierKey]) !== itemId)
                );
              }
              if (multiple) {
                return onChange([...value, currentItem]);
              }
              return onChange([currentItem]);
            }}
            value={`${itemId}__${itemLabel}`}
            className={itemContainerClassName}
          >
            <div className={itemClassName}>
              <span>{itemLabel}</span>
              {badges?.map((badge) => {
                const badgeValue = badge.value
                  ? badge.value(currentItem)
                  : currentItem[badge.key];
                if (
                  badgeValue === undefined ||
                  badgeValue === null ||
                  badgeValue === ""
                )
                  return null;
                return (
                  <Badge
                    key={badge.key}
                    variant={badge.variant ?? "outline"}
                    className={cn("text-xs", badge.className)}
                  >
                    {String(badgeValue)}
                  </Badge>
                );
              })}
            </div>
            {isSelected && <CheckIcon className={cn("ml-auto h-4 w-4")} />}
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}

export type AsyncSelectType<T extends SearchItem = SearchItem> = {
  suggestions?: T[];
  data?: T[];
  value: T[];
  onChange: (value: T[]) => void;
  fetchAction: (search: string) => Promise<T[]>;
  resultText?: string;
  searchText?: string;
  noResultText?: string;
  /** Heading of the selected items in the list. Defaults to "Selected". */
  selectedText?: string;
  /** Heading of the suggestions in the list. Defaults to "Suggestions". */
  suggestionsText?: string;
  /** Text of the badge that counts the selections past the first three. Defaults to `${count} more`. */
  moreText?: (count: number) => string;
  /** Accessible name of a chip's remove button. Defaults to `Remove ${label}`. */
  removeLabel?: (label: string) => string;
  /** Accessible name of the button that clears every selection. Defaults to "Clear all". */
  clearAllLabel?: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
  multiple?: boolean;
  id: string;
  /** Key used to uniquely identify each item. Defaults to `"id"`. */
  identifierKey?: keyof T & string;
  /** Key used as the display label for each item. Defaults to `"name"`. */
  labelKey?: keyof T & string;
  /** Extra fields to render as badges inside each dropdown item. */
  badges?: BadgeConfig<T>[];
  classNames?: {
    trigger?: string;
    item?: string;
    itemContainer?: string;
  };
};

export function AsyncSelectBase<T extends SearchItem = SearchItem>({
  suggestions = [],
  data,
  value,
  fetchAction,
  onChange,
  resultText = "Results",
  searchText = "Search",
  noResultText = "No result",
  selectedText = "Selected",
  suggestionsText = "Suggestions",
  disabled = false,
  multiple = true,
  closeOnSelect = false,
  id,
  identifierKey = "id" as keyof T & string,
  labelKey = "name" as keyof T & string,
  badges,
  setIsPopoverOpen,
  classNames,
}: AsyncSelectType<T> & {
  setIsPopoverOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const [loading, setLoading] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const searchValue = useDebounce(searchInput, 500);

  const [items, setItems] = useState<T[]>(data || []);
  const showableItems = items.filter(
    (item) =>
      !value.find(
        (i) => String(i[identifierKey]) === String(item[identifierKey])
      )
  );
  const showableSuggestions = suggestions.filter(
    (item) =>
      !value.find(
        (i) => String(i[identifierKey]) === String(item[identifierKey])
      )
  );
  function onSearch(search: string) {
    setSearchInput(search);
    setLoading(true);
    setItems([]);
  }
  function handleOnChange(value: T[]) {
    if (disabled) return;
    onChange(value);
  }

  useEffect(() => {
    if (searchValue === "" && searchInput === "") {
      setLoading(true);
      fetchAction("").then((res) => {
        setItems(res);
        setLoading(false);
      });
      return;
    }
    if (searchValue !== searchInput) return;

    fetchAction(searchValue).then((res) => {
      setItems(res);
      setLoading(false);
    });
  }, [searchValue, searchInput, fetchAction]);

  return (
    <Cmd aria-disabled={disabled} shouldFilter={false}>
      <CommandInput
        id={`${id}_input`}
        data-testid={`${id}_input`}
        placeholder={searchText}
        onValueChange={(search) => onSearch(search)}
        disabled={disabled}
      />

      <CommandList className="overflow-y-auto max-h-48">
        {loading && (
          <div className="p-1 text-sm">
            <Skeleton className="h-7 w-full mb-1" />
          </div>
        )}

        {!loading && items.length === 0 && searchValue.length > 0 && (
          <div className="text-sm p-2">{noResultText}</div>
        )}

        {value.length > 0 && (
          <CommandGroupItem
            items={value}
            id={`${id}_selected`}
            data-testid={`${id}_selected`}
            value={value}
            title={selectedText}
            onChange={(value) => {
              handleOnChange(value);
              if (closeOnSelect) setIsPopoverOpen(false);
            }}
            multiple={multiple}
            identifierKey={identifierKey}
            labelKey={labelKey}
            badges={badges}
            itemClassName={classNames?.item}
            itemContainerClassName={classNames?.itemContainer}
          />
        )}

        {!loading &&
          searchValue.length === 0 &&
          showableSuggestions?.length > 0 && (
            <CommandGroupItem
              id={`${id}_item`}
              items={showableSuggestions}
              value={value}
              title={suggestionsText}
              onChange={(value) => {
                handleOnChange(value);
                if (closeOnSelect) setIsPopoverOpen(false);
              }}
              multiple={multiple}
              identifierKey={identifierKey}
              labelKey={labelKey}
              badges={badges}
              itemClassName={classNames?.item}
              itemContainerClassName={classNames?.itemContainer}
            />
          )}

        {!loading && showableItems.length > 0 && (
          <CommandGroupItem
            id={`${id}_item`}
            items={showableItems}
            value={value}
            title={resultText}
            onChange={(value) => {
              handleOnChange(value);
              if (closeOnSelect) setIsPopoverOpen(false);
            }}
            multiple={multiple}
            identifierKey={identifierKey}
            labelKey={labelKey}
            badges={badges}
            itemClassName={classNames?.item}
            itemContainerClassName={classNames?.itemContainer}
          />
        )}
      </CommandList>
    </Cmd>
  );
}
/** The English defaults of the label functions, kept stable across renders. */
const defaultMoreText = (count: number) => `${count} more`;
const defaultRemoveLabel = (label: string) => `Remove ${label}`;

export default function AsyncSelect<T extends SearchItem = SearchItem>(
  props: AsyncSelectType<T>
) {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const baseId = useId();
  const fieldAria = useFieldAria();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const identifierKey = (props.identifierKey ?? "id") as keyof T & string;
  const labelKey = (props.labelKey ?? "name") as keyof T & string;
  const {
    searchText = "Search",
    moreText = defaultMoreText,
    removeLabel = defaultRemoveLabel,
    clearAllLabel = "Clear all",
  } = props;
  const hasChips = props.value.length > 0;
  const shownValues = props.value.slice(0, 3);
  const extraCount = props.value.length - 3;
  const chipLabelId = (index: number) => `${baseId}-chip-${index}`;
  const moreId = `${baseId}-more`;
  // With chips the trigger is empty: it takes its own label (if any) and the
  // chips' text as its name, leaving the remove buttons' names out.
  const triggerLabelledBy = hasChips
    ? [
        props.id,
        ...shownValues.map((_, index) => chipLabelId(index)),
        ...(extraCount > 0 ? [moreId] : []),
      ].join(" ")
    : undefined;
  // A remove button goes away with its chip, so focus returns to the trigger.
  const focusTrigger = () => triggerRef.current?.focus();
  return (
    <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
      <div className="grid w-full">
        <PopoverTrigger asChild className="w-full">
          <Button
            ref={triggerRef}
            id={props.id}
            data-testid={props.id}
            disabled={props.disabled}
            type="button"
            onClick={() => setIsPopoverOpen(true)}
            {...fieldAria}
            aria-labelledby={triggerLabelledBy}
            className={cn(
              "col-start-1 row-start-1 flex w-full p-1 rounded-md border items-center justify-between bg-field hover:bg-field",
              hasChips && "h-auto min-h-9",
              props.classNames?.trigger
            )}
          >
            {!hasChips && (
              <div className="flex items-center justify-between w-full mx-auto">
                <span className="text-sm text-muted-foreground mx-3 font-normal">
                  {searchText}
                </span>
                <ChevronDown className="h-4 cursor-pointer text-muted-foreground mx-2" />
              </div>
            )}
          </Button>
        </PopoverTrigger>
        {hasChips && (
          // The chips lie over the trigger in the same grid cell, outside the
          // trigger button: a click elsewhere falls through to the trigger, and
          // each chip and the clear button are buttons of their own.
          <div
            className={cn(
              "pointer-events-none relative col-start-1 row-start-1 flex w-full items-center justify-between rounded-md border border-transparent p-1 text-sm font-medium",
              props.disabled && "opacity-50"
            )}
          >
            <div className="flex flex-wrap items-center">
              {shownValues.map((value, index) => {
                const itemId = String(value[identifierKey] ?? "");
                const itemLabel = String(value[labelKey] ?? "");
                return (
                  <Badge
                    key={itemId}
                    asChild
                    className="pointer-events-auto cursor-pointer m-1 transition ease-in-out delay-150 hover:-translate-y-1 hover:scale-110 duration-300 border-foreground/10 text-foreground bg-card hover:bg-card/80 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none"
                  >
                    <button
                      type="button"
                      data-testid={`${props.id}_badge_${itemLabel}`}
                      aria-label={removeLabel(itemLabel)}
                      disabled={props.disabled}
                      onClick={() => {
                        props.onChange(
                          props.value.filter(
                            (i) => String(i[identifierKey]) !== itemId
                          )
                        );
                        focusTrigger();
                      }}
                    >
                      <span id={chipLabelId(index)}>{itemLabel}</span>
                      <XCircle className="ml-2 h-4 w-4" aria-hidden />
                    </button>
                  </Badge>
                );
              })}
              {extraCount > 0 && (
                <Badge
                  className={cn(
                    "bg-transparent text-foreground border-foreground/1 hover:bg-transparent"
                  )}
                >
                  <span id={moreId}>{moreText(extraCount)}</span>
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label={clearAllLabel}
                disabled={props.disabled}
                onClick={() => {
                  props.onChange([]);
                  focusTrigger();
                }}
                className="pointer-events-auto mx-2 inline-flex cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none"
              >
                <XIcon className="size-4" aria-hidden />
              </button>
              <Separator
                orientation="vertical"
                className="flex min-h-6 h-full"
              />
              <ChevronDown className="size-4 mx-2 text-muted-foreground" />
            </div>
          </div>
        )}
      </div>
      <PopoverContent
        className="p-0"
        align="start"
        onEscapeKeyDown={() => setIsPopoverOpen(false)}
      >
        <AsyncSelectBase {...props} setIsPopoverOpen={setIsPopoverOpen} />
      </PopoverContent>
    </Popover>
  );
}
