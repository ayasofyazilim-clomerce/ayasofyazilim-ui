"use client";

import {
  CheckIcon,
  ChevronsUpDown,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import React, { Dispatch, SetStateAction, useId, useState } from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@ayasofyazilim-clomerce/ui/components/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { useMediaQuery } from "@ayasofyazilim-clomerce/ui/hooks/use-media-query";
import {
  FieldAriaContext,
  NO_FIELD_ARIA,
  useFieldAria,
} from "../lib/field-aria.internal";
import {
  CommandEmptyStatus,
  keepEnterFromCommand,
} from "../lib/command-empty.internal";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Label } from "@ayasofyazilim-clomerce/ui/components/label";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ayasofyazilim-clomerce/ui/components/tooltip";

export type ComboboxBadgeOptions<T> = {
  className?: string;
  label: (item: T) => React.ReactNode;
};

export type ComboboxLinkOptions<T> = {
  /** Where the link icon is rendered. Defaults to "both". */
  linkLocation?: "trigger" | "item" | "both";
  /** Opens the link in a new tab. Defaults to true. */
  openInNewTab?: boolean;
  /** Icon shown for the link. Defaults to the `ExternalLink` icon. */
  linkIcon?: LucideIcon;
  /** Optional tooltip shown on hover of the link icon. */
  tooltip?: string;
  /**
   * Accessible name of the link icon. Defaults to `tooltip`, else "Open".
   * Pass it translated in localized apps.
   */
  label?: string;
  /** Builds the href from the item, e.g. `(item) => `/tr/${item.id}/details``. */
  linkBuilder: (values: T) => string;
  className?: string;
  /** Optional condition to determine if the link should be rendered. */
  condition?: (item: T) => boolean;
};

export type ComboboxFreeTextOptions<T> = {
  /** Builds the item that is selected when the typed text is chosen. */
  toItem: (text: string) => T;
  /** Label of the extra option. Defaults to `Use "text"`. */
  label?: (text: string) => string;
};

const FREE_TEXT_ITEM_VALUE = "__combobox-free-text__";

/**
 * Compares two `selectIdentifier` values as strings, so number ids work (cmdk
 * takes string values only) and a saved `"1"` matches an item whose id is `1`.
 * A missing id never matches.
 */
function sameId(a: unknown, b: unknown) {
  return a != null && b != null && String(a) === String(b);
}

export type ComboboxProps<T> = {
  id?: string;
  disabled?: boolean;
  emptyValue?: string;
  errorMessage?: string;
  classNames?: {
    container?: string;
    label?: string;
    trigger?: {
      button?: string;
      label?: string;
      icon?: string;
    };
    list?: {
      label?: string;
    };
    error?: string;
    required?: string;
  };
  label?: string;
  list: Array<T> | null | undefined;
  onValueChange?: (
    value: T | null | undefined
  ) => void | Dispatch<SetStateAction<T | null | undefined>>;
  required?: boolean;
  searchPlaceholder?: string;
  searchResultLabel?: string;
  /**
   * Shown instead of `searchResultLabel` when there is nothing to list: a text,
   * a link such as "Manage list", or a function of the trimmed search text.
   */
  emptyContent?: React.ReactNode | ((search: string) => React.ReactNode);
  selectIdentifier: keyof T;
  selectLabel: keyof T;
  value?: T | null | undefined;
  defaultValue?: T | null | undefined;
  badges?: Partial<Record<keyof T, ComboboxBadgeOptions<T>>>;
  /** Identifier values of items that should be rendered disabled. */
  disabledItems?: T[keyof T][];
  /** Renders link icons (built from the item) in the trigger and/or each item. */
  link?: Partial<Record<keyof T, ComboboxLinkOptions<T>>>;
  /** Replaces the default label/badge/link content of each item. */
  customItemRenderer?: (item: T) => React.ReactNode;
  /**
   * Lets the user pick the text they typed when it matches no item. The list
   * then ends with one extra option; choosing it selects `toItem(text)`.
   */
  freeText?: ComboboxFreeTextOptions<T>;
};

function ComboboxLinks<T>({
  item,
  link,
  location,
  testIdPrefix,
}: {
  item: T;
  link: Partial<Record<keyof T, ComboboxLinkOptions<T>>>;
  location: "trigger" | "item";
  testIdPrefix: string;
}) {
  const entries = (Object.keys(link) as (keyof T)[])
    .map((key) => [key, link[key]] as const)
    .filter((entry): entry is readonly [keyof T, ComboboxLinkOptions<T>] => {
      const options = entry[1];
      if (!options) return false;
      if (options.condition && !options.condition(item)) return false;
      const linkLocation = options.linkLocation ?? "both";
      return linkLocation === "both" || linkLocation === location;
    });
  if (entries.length === 0) return null;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1",
        location === "item" && "ml-auto"
      )}
    >
      {entries.map(([key, options]) => {
        const Icon = options.linkIcon ?? ExternalLink;
        const openInNewTab = options.openInNewTab !== false;
        const anchor = (
          <a
            data-testid={`${testIdPrefix}-link-${String(key)}`}
            href={options.linkBuilder(item)}
            target={openInNewTab ? "_blank" : undefined}
            rel={openInNewTab ? "noopener noreferrer" : undefined}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={options.label ?? options.tooltip ?? "Open"}
            className={cn(
              "text-muted-foreground hover:text-foreground inline-flex items-center justify-center rounded-[min(4px,var(--radius))] p-0.5 transition-colors",
              options.className
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </a>
        );
        if (options.tooltip) {
          return (
            <Tooltip key={String(key)}>
              <TooltipTrigger asChild>{anchor}</TooltipTrigger>
              <TooltipContent>{options.tooltip}</TooltipContent>
            </Tooltip>
          );
        }
        return <span key={String(key)}>{anchor}</span>;
      })}
    </div>
  );
}

export function Combobox<T>(props: ComboboxProps<T>) {
  const {
    id,
    label,
    list,
    value: controlledValue,
    defaultValue,
    disabled,
    selectIdentifier,
    required,
    errorMessage,
    emptyValue,
    classNames,
    link,
    onValueChange,
  } = props;
  const fieldAria = useFieldAria();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [open, setOpen] = useState(false);
  const generatedId = useId();
  const labelId = label ? `${id ?? generatedId}-label` : undefined;
  const valueId = `${id ?? generatedId}-value`;

  const [internalValue, setInternalValue] = useState<T | null | undefined>(
    defaultValue ?? null
  );

  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : internalValue;

  const handleValueChange = (newValue: T | null | undefined) => {
    if (!isControlled) {
      setInternalValue(newValue);
    }
    onValueChange?.(newValue);
  };

  const triggerLink =
    link && currentValue ? (
      <ComboboxLinks
        item={currentValue}
        link={link}
        location="trigger"
        testIdPrefix={id ?? "combobox"}
      />
    ) : null;

  const fieldValue =
    (list?.find((x: T) =>
      sameId(x[props.selectIdentifier], currentValue?.[selectIdentifier])
    )?.[props.selectLabel] as string) ||
    (props.freeText && currentValue?.[props.selectLabel] != null
      ? String(currentValue[props.selectLabel])
      : undefined) ||
    emptyValue ||
    (label && `Please select an ${label.toLocaleLowerCase()}`) ||
    "Please select";
  const DesktopContent = (
    <Popover open={open} onOpenChange={setOpen} modal>
      <div className="flex w-full items-center gap-1">
        <PopoverTrigger asChild className="min-w-0 flex-1">
          <Button
            id={id}
            data-testid={id}
            disabled={disabled}
            type="button"
            variant="outline"
            role="combobox"
            {...fieldAria}
            aria-labelledby={labelId}
            aria-required={required || undefined}
            className={cn(
              "text-muted-foreground w-full justify-between font-normal",
              currentValue && "text-foreground",
              classNames?.trigger?.button
            )}
          >
            <span
              id={valueId}
              className={cn(
                "overflow-hidden truncate",
                classNames?.trigger?.label
              )}
            >
              {fieldValue}
            </span>
            <ChevronsUpDown
              className={cn(
                "ml-2 h-4 w-4 shrink-0 opacity-50",
                classNames?.trigger?.icon
              )}
            />
          </Button>
        </PopoverTrigger>
        {triggerLink}
      </div>
      <PopoverContent className="p-0">
        <FieldAriaContext.Provider value={NO_FIELD_ARIA}>
          <List
            {...props}
            setOpen={setOpen}
            currentValue={currentValue}
            handleValueChange={handleValueChange}
          />
        </FieldAriaContext.Provider>
      </PopoverContent>
    </Popover>
  );

  const MobileContent = (
    <Drawer open={open} onOpenChange={setOpen} autoFocus>
      <div className="flex w-full items-center gap-1">
        <DrawerTrigger asChild className="min-w-0 flex-1">
          <Button
            id={id}
            data-testid={id}
            disabled={disabled}
            type="button"
            variant="outline"
            {...fieldAria}
            aria-labelledby={labelId ? `${labelId} ${valueId}` : undefined}
            className={cn(
              "text-muted-foreground w-full justify-between font-normal",
              currentValue && "text-foreground",
              classNames?.trigger?.button
            )}
          >
            <span
              id={valueId}
              className={cn("truncate", classNames?.trigger?.label)}
            >
              {fieldValue}
            </span>
            <ChevronsUpDown
              className={cn(
                "ml-2 h-4 w-4 shrink-0 opacity-50",
                classNames?.trigger?.icon
              )}
            />
          </Button>
        </DrawerTrigger>
        {triggerLink}
      </div>
      <DrawerContent
        aria-describedby={undefined}
        // Focus on the search box opens a phone's keyboard over the list, so on
        // a touch screen the panel takes it.
        onOpenAutoFocus={(event) => {
          if (!window.matchMedia?.("(pointer: coarse)").matches) return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <DrawerTitle className="sr-only">
          {label || props.searchPlaceholder || "Search..."}
        </DrawerTitle>
        <div className="mt-4 border-t">
          <FieldAriaContext.Provider value={NO_FIELD_ARIA}>
            <List
              {...props}
              setOpen={setOpen}
              currentValue={currentValue}
              handleValueChange={handleValueChange}
            />
          </FieldAriaContext.Provider>
        </div>
      </DrawerContent>
    </Drawer>
  );

  const Content = isDesktop ? DesktopContent : MobileContent;

  return (
    <div className={cn("w-full", classNames?.container)}>
      {label && (
        <Label id={labelId} className={classNames?.label}>
          {label}
          {required && (
            <span
              aria-hidden="true"
              className={cn("text-destructive", classNames?.required)}
            >
              *
            </span>
          )}
        </Label>
      )}
      {Content}
      {errorMessage && (
        <span
          className={cn(
            "text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-destructive",
            classNames?.error
          )}
        >
          {errorMessage}
        </span>
      )}
    </div>
  );
}

function List<T>({
  setOpen,
  currentValue,
  handleValueChange,
  ...props
}: ComboboxProps<T> & {
  setOpen: (open: boolean) => void;
  currentValue: T | null | undefined;
  handleValueChange: (value: T | null | undefined) => void;
}) {
  const {
    list,
    selectIdentifier,
    selectLabel,
    searchPlaceholder,
    searchResultLabel,
    emptyContent,
    id,
    classNames,
    badges,
    link,
    disabledItems,
    customItemRenderer,
    freeText,
  } = props;
  const [search, setSearch] = useState("");
  const emptyId = useId();
  const freeTextValue = search.trim();
  const showFreeText =
    !!freeText &&
    freeTextValue !== "" &&
    !list?.some(
      (item) =>
        String(item[selectLabel] ?? "").toLocaleLowerCase() ===
          freeTextValue.toLocaleLowerCase() ||
        String(item[selectIdentifier]) === freeTextValue
    );

  return (
    <Command
      filter={(value, search) => {
        if (value === FREE_TEXT_ITEM_VALUE) return 1;
        const filterResult = list?.find(
          (i) =>
            i[selectIdentifier] != null &&
            String(i[selectIdentifier]).toLocaleLowerCase() ===
              value.toLocaleLowerCase()
        )?.[selectLabel];
        if (
          value.includes(search) ||
          (filterResult != null &&
            String(filterResult)
              .toLocaleLowerCase()
              .includes(search.toLocaleLowerCase()))
        )
          return 1;
        return 0;
      }}
    >
      <CommandInput
        data-testid={id ? `${id}_search` : undefined}
        placeholder={searchPlaceholder || "Search..."}
        className="h-9"
        value={freeText ? search : undefined}
        onValueChange={freeText ? setSearch : undefined}
        aria-describedby={list?.length ? undefined : emptyId}
      />
      <CommandList
        className="w-full min-w-full max-w-full"
        onKeyDown={keepEnterFromCommand}
      >
        <CommandGroup>
          {list?.map((item: T, index) => (
            <CommandItem
              data-testid={id ? `${id}_${index}` : undefined}
              disabled={disabledItems?.some((disabledId) =>
                sameId(disabledId, item[selectIdentifier])
              )}
              onSelect={() => {
                handleValueChange(item);
                setOpen(false);
              }}
              key={JSON.stringify(item[selectIdentifier])}
              value={String(item[selectIdentifier])}
            >
              {sameId(
                item[selectIdentifier],
                currentValue?.[selectIdentifier]
              ) && <CheckIcon className={cn("h-4 w-4")} />}
              {customItemRenderer ? (
                customItemRenderer(item)
              ) : (
                <>
                  <span className={cn(classNames?.list?.label)}>
                    {item[selectLabel] as string}
                  </span>
                  {badges && (
                    <div className="ml-auto">
                      {Object.keys(badges).map((badgeKey) => {
                        const badgeOptions = badges[badgeKey as keyof T];
                        if (!badgeOptions) return null;
                        return (
                          <Badge
                            key={badgeKey}
                            variant="outline"
                            className={cn("ml-2", badgeOptions.className)}
                          >
                            {badgeOptions.label(item)}
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                  {link && (
                    <ComboboxLinks
                      item={item}
                      link={link}
                      location="item"
                      testIdPrefix={id ? `${id}_${index}` : `combobox_${index}`}
                    />
                  )}
                </>
              )}
            </CommandItem>
          ))}
          {showFreeText && freeText && (
            <CommandItem
              data-testid={id ? `${id}_free-text` : undefined}
              onSelect={() => {
                handleValueChange(freeText.toItem(freeTextValue));
                setOpen(false);
              }}
              value={FREE_TEXT_ITEM_VALUE}
            >
              {freeText.label
                ? freeText.label(freeTextValue)
                : `Use "${freeTextValue}"`}
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
      <CommandEmptyStatus
        id={emptyId}
        noItems={!list?.length}
        content={emptyContent ?? (searchResultLabel || "0 search result.")}
      />
    </Command>
  );
}
