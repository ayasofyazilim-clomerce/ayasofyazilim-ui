"use client";

import { Check, ChevronDown, ChevronsUpDown, XIcon } from "lucide-react";

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "../components/collapsible";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../components/command";
import { Popover, PopoverContent, PopoverTrigger } from "../components/popover";
import { Skeleton } from "../components/skeleton";
import { useDebounce } from "../hooks/use-debounce";
import {
  FieldAriaContext,
  NO_FIELD_ARIA,
  useFieldAria,
} from "../lib/field-aria.internal";
import { cn } from "../lib/utils";

export type SelectableProps<T> = {
  id?: string;
  className?: string;
  disabled?: boolean;
  options?: T[];
  defaultValue?: T[];
  getKey: (option: T) => string;
  getLabel: (option: T) => string;
  getGroup?: (option: T) => string;
  getDisabled?: (option: T) => boolean;
  onSearch?: (search: string) => Promise<T[]>;
  onChange: (value: T[]) => void;
  singular?: boolean;
  singleLine?: boolean;
  selectedText?: string;
  noResult?: string;
  searchPlaceholderText?: string;
  makeAChoiceText?: string;
  typeToSearchText?: string;
  /** Accessible name of a chip's remove button. Defaults to `Remove ${label}`. */
  removeLabel?: (label: string) => string;
  renderOption?: (option: T) => React.ReactNode;
  /**
   * Draws the control that opens the list. Hooks in it belong to this
   * `Selectable`, so to switch between two functions while it is mounted, pass
   * one function that returns `<A {...props} />` or `<B {...props} />`. A `key`
   * per function also works, but it resets the selection to `defaultValue`.
   */
  renderTrigger?: ({
    children,
    disabled,
  }: {
    children: React.ReactNode;
    disabled: boolean;
  }) => React.ReactNode;
};

/** The English default of `removeLabel`, kept stable across renders. */
const defaultRemoveLabel = (label: string) => `Remove ${label}`;

/** Focuses the first control in `container` that Tab reaches and that takes focus. */
function focusFirst(container: HTMLElement | null) {
  const controls = container?.querySelectorAll<HTMLElement>(
    "button, a[href], input, select, textarea, [tabindex]"
  );
  for (const control of controls ?? []) {
    if (control.tabIndex < 0) continue;
    // Does nothing on a disabled or hidden control.
    control.focus();
    if (document.activeElement === control) return;
  }
}

/**
 * Calls `renderTrigger`. As the component itself, an inline function would be
 * a new type on every render and remount the button; called by `Selectable`,
 * hooks in it would run or not with the prop. A `memo` or `lazy` component also
 * fits the prop's type, but is an object that only React can render.
 */
function CustomTrigger({
  render,
  children,
  disabled,
}: {
  render: NonNullable<SelectableProps<unknown>["renderTrigger"]>;
  children: React.ReactNode;
  disabled: boolean;
}) {
  if (typeof render !== "function") {
    const Render = render as React.ComponentType<{
      children: React.ReactNode;
      disabled: boolean;
    }>;
    return <Render disabled={disabled}>{children}</Render>;
  }
  return render({ children, disabled });
}

export function Selectable<T>({
  id,
  className,
  options,
  defaultValue,
  getKey,
  getLabel,
  getGroup,
  getDisabled,
  onSearch,
  onChange,
  singular = false,
  singleLine,
  selectedText = "Selected",
  noResult = "Nothing to show.",
  searchPlaceholderText = "Search...",
  makeAChoiceText = "Make a choice...",
  typeToSearchText = "Type to search...",
  removeLabel = defaultRemoveLabel,
  disabled = false,
  renderOption,
  renderTrigger,
}: SelectableProps<T>) {
  const [open, setOpen] = useState(false);
  const baseId = useId();
  const fieldAria = useFieldAria();
  const triggerId = id ?? `${baseId}-trigger`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const customTriggerRef = useRef<HTMLSpanElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const interactedOutsideRef = useRef(false);

  const [searchInput, setSearchInput] = useState("");
  const searchValue = useDebounce(searchInput, 500);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<T[] | undefined>([]);

  const [selectedOptions, setSelectedOptions] = useState<T[] | undefined>(
    defaultValue
  );

  const selectableOptions = useMemo(() => {
    const sourceOptions = onSearch && searchValue ? searchResults : options;
    const selectableOptions =
      sourceOptions?.filter(
        (option) =>
          !selectedOptions?.some(
            (selected) => getKey(selected) === getKey(option)
          )
      ) || [];

    if (!getGroup)
      return { groupedOptions: { "": selectableOptions }, sortedTypes: [""] };
    const groupedOptions: Record<string, T[]> = {};
    selectableOptions.forEach((option) => {
      const type = getGroup(option);
      if (!groupedOptions[type]) {
        groupedOptions[type] = [];
      }
      groupedOptions[type].push(option);
    });
    const sortedTypes = Object.keys(groupedOptions).sort();

    return { groupedOptions, sortedTypes };
  }, [
    selectedOptions,
    searchResults,
    options,
    searchValue,
    getKey,
    getGroup,
    onSearch,
  ]);

  const toggleSelection = useCallback(
    (option: T, isSelected: boolean) => {
      // Prevent selection of disabled options
      if (getDisabled?.(option)) return;

      if (singular) {
        const newSelection = isSelected ? [option] : [];
        setSelectedOptions(newSelection);
        onChange(newSelection);
        setOpen(false);
        return;
      }
      const newSelection = isSelected
        ? [...(selectedOptions || []), option]
        : selectedOptions?.filter((item) => getKey(item) !== getKey(option)) ||
          [];
      setSelectedOptions(newSelection);
      onChange(newSelection);
    },
    [singular, selectedOptions, getKey, getDisabled, onChange]
  );

  const handleSearchChange = useCallback((search: string) => {
    setSearching(!!search);
    setSearchInput(search);
  }, []);

  useEffect(() => {
    if (!onSearch) {
      setSearching(false);
      setSearchResults([]);
      return;
    }
    if (searchValue !== searchInput) return;

    setSearching(true);
    setSearchResults([]);
    onSearch(searchValue)
      .then((fetchedOptions) => {
        setSearchResults(fetchedOptions);
      })
      .finally(() => {
        setSearching(false);
      });
  }, [onSearch, searchValue, searchInput]);

  const onPopoverOpenChange = useCallback(
    (isOpen: boolean) => {
      if (disabled) return;
      setOpen(isOpen);
      setSearchInput("");
    },
    [disabled]
  );

  const TriggerContent = (
    <>
      {selectedOptions?.length ? (
        <div className={"flex flex-wrap gap-1 overflow-hidden w-full"}>
          {!singleLine &&
            selectedOptions.map((option) => {
              const key = getKey(option);
              const label = getLabel(option);
              if (singular) {
                return <Fragment key={key}>{label}</Fragment>;
              }

              const locked = getDisabled?.(option) ?? false;
              return (
                <Badge
                  key={key}
                  variant={"secondary"}
                  className={locked ? undefined : "hover:animate-pulse"}
                  onClick={(e) => {
                    if (disabled) return;
                    e.stopPropagation();
                    toggleSelection(option, false);
                  }}
                >
                  {label}
                  {!locked && <XIcon className="size-4" aria-hidden />}
                </Badge>
              );
            })}
          {singleLine && (
            <span className="truncate">
              {selectedOptions.map((option) => getLabel(option)).join(", ")}
            </span>
          )}
        </div>
      ) : (
        <span className="text-muted-foreground font-normal truncate">
          {makeAChoiceText}
        </span>
      )}
      <ChevronsUpDown className="opacity-50" />
    </>
  );
  // The default trigger shows the chips in a layer over it (below), outside the
  // trigger button, so each chip can be a remove button of its own.
  const chips =
    !renderTrigger && !singular && !singleLine && selectedOptions?.length
      ? selectedOptions
      : undefined;
  const chipLabelId = (index: number) => `${baseId}-chip-${index}`;
  // With chips the trigger is empty: it takes its own label (if any) and the
  // chips' text as its name, leaving the remove buttons' names out.
  const triggerLabelledBy = chips
    ? [triggerId, ...chips.map((_, index) => chipLabelId(index))].join(" ")
    : undefined;

  return (
    <Popover open={open} onOpenChange={onPopoverOpenChange}>
      {renderTrigger ? (
        <PopoverTrigger
          id={id}
          className={cn(
            "w-full justify-between h-max hover:bg-accent/30",
            className
          )}
          disabled={disabled}
          asChild
        >
          <span ref={customTriggerRef}>
            <CustomTrigger render={renderTrigger} disabled={disabled}>
              {TriggerContent}
            </CustomTrigger>
          </span>
        </PopoverTrigger>
      ) : (
        <div className="grid w-full">
          <PopoverTrigger
            id={triggerId}
            className={cn(
              "col-start-1 row-start-1 w-full justify-between h-max hover:bg-accent/30",
              chips && "h-auto min-h-9",
              className
            )}
            disabled={disabled}
            asChild
          >
            <Button
              ref={triggerRef}
              variant="outline"
              disabled={disabled}
              {...fieldAria}
              aria-labelledby={triggerLabelledBy}
            >
              {chips ? null : TriggerContent}
            </Button>
          </PopoverTrigger>
          {chips && (
            <div
              className={cn(
                "pointer-events-none relative col-start-1 row-start-1 flex w-full items-center justify-between gap-2 rounded-md border border-transparent px-3 py-2 text-sm font-medium",
                disabled && "opacity-50"
              )}
            >
              <div className="flex flex-wrap gap-1 overflow-hidden w-full">
                {chips.map((option, index) => {
                  const label = getLabel(option);
                  if (getDisabled?.(option)) {
                    return (
                      <Badge key={getKey(option)} variant={"secondary"}>
                        <span id={chipLabelId(index)}>{label}</span>
                      </Badge>
                    );
                  }
                  return (
                    <Badge
                      key={getKey(option)}
                      asChild
                      variant={"secondary"}
                      className="pointer-events-auto cursor-pointer hover:animate-pulse outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none"
                    >
                      <button
                        type="button"
                        aria-label={removeLabel(label)}
                        disabled={disabled}
                        onClick={() => {
                          toggleSelection(option, false);
                          // The chip goes away, so focus returns to the trigger.
                          triggerRef.current?.focus();
                        }}
                      >
                        <span id={chipLabelId(index)}>{label}</span>
                        <XIcon className="size-4" aria-hidden />
                      </button>
                    </Badge>
                  );
                })}
              </div>
              <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
            </div>
          )}
        </div>
      )}
      <PopoverContent
        className="p-0"
        // The control that opened the list still has focus here. Safari does
        // not focus a clicked button, so there may be none.
        onOpenAutoFocus={() => {
          const active = document.activeElement;
          openerRef.current =
            active instanceof HTMLElement &&
            customTriggerRef.current?.contains(active)
              ? active
              : null;
        }}
        onInteractOutside={() => {
          interactedOutsideRef.current = true;
        }}
        // Radix focuses its trigger, here a span that cannot take focus. Like
        // Radix, leave focus alone after a click or a move outside.
        onCloseAutoFocus={() => {
          if (!interactedOutsideRef.current) {
            if (openerRef.current?.isConnected) openerRef.current.focus();
            else focusFirst(customTriggerRef.current);
          }
          openerRef.current = null;
          interactedOutsideRef.current = false;
        }}
      >
        <Command shouldFilter={!onSearch}>
          <CommandInput
            placeholder={searchPlaceholderText}
            className="h-9"
            onValueChange={(search) => handleSearchChange(search)}
          />
          <CommandList>
            {searching && (
              <div className="p-1 text-sm">
                <Skeleton className="h-7 w-full mb-1" />
                <Skeleton className="h-7 w-full mb-1" />
                <Skeleton className="h-7 w-full mb-1" />
              </div>
            )}
            {!searching && !!selectedOptions?.length && !singular && (
              <Collapsible className="border-b">
                <CollapsibleTrigger asChild>
                  <CommandGroup
                    className="[&[data-state=open]_svg]:-rotate-90 cursor-pointer"
                    heading={
                      <div className="flex justify-between">
                        {selectedText}
                        <ChevronDown className="size-4 transition-all" />
                      </div>
                    }
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="px-1">
                  {selectedOptions.map((option) => {
                    const key = getKey(option);
                    const isDisabled = getDisabled?.(option) ?? false;
                    return (
                      <CommandItem
                        id={"option-" + key}
                        key={key}
                        value={key}
                        disabled={isDisabled}
                        onSelect={() => toggleSelection(option, false)}
                      >
                        {renderOption ? (
                          <FieldAriaContext.Provider value={NO_FIELD_ARIA}>
                            {renderOption(option)}
                          </FieldAriaContext.Provider>
                        ) : (
                          <>
                            {getLabel(option)}
                            <Check className="ml-auto opacity-100" />
                          </>
                        )}
                      </CommandItem>
                    );
                  })}
                </CollapsibleContent>
              </Collapsible>
            )}
            {!searching && (
              <CommandEmpty id="no-result-text">
                {onSearch && !options?.length && !searchValue
                  ? typeToSearchText
                  : noResult}
              </CommandEmpty>
            )}
            {!searching &&
              selectableOptions.sortedTypes?.map((group) => (
                <CommandGroup key={group} heading={group}>
                  {selectableOptions.groupedOptions[group]?.map((option) => {
                    const key = getKey(option);
                    const isDisabled = getDisabled?.(option) ?? false;
                    return (
                      <CommandItem
                        id={"option-" + key}
                        key={key}
                        value={getLabel(option)}
                        disabled={isDisabled}
                        onSelect={() => toggleSelection(option, true)}
                      >
                        {getLabel(option)}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
