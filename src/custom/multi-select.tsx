"use client";

// src/components/multi-select.tsx
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  CheckIcon,
  XCircle,
  ChevronDown,
  XIcon,
  WandSparkles,
} from "lucide-react";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import { Separator } from "@ayasofyazilim-clomerce/ui/components/separator";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@ayasofyazilim-clomerce/ui/components/command";
import {
  CommandEmptyStatus,
  keepEnterFromCommand,
} from "../lib/command-empty.internal";

/**
 * The check box in an option. On the highlighted row it takes the row's colours, as a menu's check icon does: with the
 * theme's bold menu accent, the row itself is `primary`, and a `primary` box would vanish into it.
 */
const CHECK_BOX =
  "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary in-data-[selected=true]:border-accent-foreground";
const CHECK_BOX_CHECKED =
  "bg-primary text-primary-foreground in-data-[selected=true]:bg-accent-foreground in-data-[selected=true]:text-accent";

/**
 * A remove or clear button on the trigger. The chip layer it sits in lets clicks through to the trigger below, so the
 * button takes them back.
 */
const CHIP_BUTTON =
  "pointer-events-auto inline-flex cursor-pointer rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none";

/**
 * Variants for the multi-select component to handle different styles.
 * Uses class-variance-authority (cva) to define different styles based on "variant" prop.
 */
const multiSelectVariants = cva(
  "m-1 transition ease-in-out delay-150 hover:-translate-y-1 hover:scale-110 duration-300",
  {
    variants: {
      variant: {
        default:
          "border-foreground/10 text-foreground bg-card hover:bg-card/80",
        secondary:
          "border-foreground/10 bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
        inverted: "inverted",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

/**
 * Props for MultiSelect component
 */
export interface MultiSelectProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof multiSelectVariants> {
  /**
   * Animation duration in seconds for the visual effects (e.g., bouncing badges).
   * Optional, defaults to 0 (no animation).
   */
  animation?: number;

  /**
   * If true, renders the multi-select component as a child of another component.
   * Optional, defaults to false.
   */
  asChild?: boolean;

  /**
   * Additional class names to apply custom styles to the multi-select component.
   * Optional, can be used to add custom styles.
   */
  className?: string;

  /** The default selected values when the component mounts. */
  defaultValue?: string[];

  /**
   * Maximum number of items to display. Extra selected items will be summarized.
   * Optional, defaults to 3.
   */
  maxCount?: number;

  /**
   * The modality of the popover. When set to true, interaction with outside elements
   * will be disabled and only popover content will be visible to screen readers.
   * Optional, defaults to false.
   */
  modalPopover?: boolean;

  /**
   * Callback function triggered when the selected values change.
   * Receives an array of the new selected values.
   */
  onValueChange?: (value: string[]) => void;

  /**
   * An array of option objects to be displayed in the multi-select component.
   * Each option object has a label, value, and an optional icon.
   */
  options: {
    /** Optional icon component to display alongside the option. */
    icon?: React.ComponentType<{ className?: string }>;
    /** The text to display for the option. */
    label: string;
    /** The unique value associated with the option. */
    value: string;
    /** Optional badge component to display alongside the option. */
    children?: React.ReactNode;
    disabled?: boolean;
  }[];

  /**
   * Placeholder text to be displayed when no values are selected.
   * Optional, defaults to "Select options".
   */
  placeholder?: string;

  /**
   * selectAllLabel text to be displayed for select all option.
   * Optional, defaults to "Select all".
   */
  selectAllLabel?: string;

  /**
   * If true, the multi-select component will be disabled.
   * Optional, defaults to false.
   */
  disabled?: boolean;

  /** Placeholder of the search input. Defaults to "Search...". */
  searchPlaceholder?: string;

  /** Text shown when no option matches the search. Defaults to "No results found.". */
  emptyText?: string;

  /**
   * Shown instead of `emptyText` when there is no option, or none matches the
   * search: a text, a link such as "Manage list", or a function of the trimmed
   * search text.
   */
  emptyContent?: React.ReactNode | ((search: string) => React.ReactNode);

  /** Text of the clear item in the list. Defaults to "Clear". */
  clearText?: string;

  /** Text of the close item in the list. Defaults to "Close". */
  closeText?: string;

  /** Text of the badge that counts the selections past `maxCount`. Defaults to `+ ${count} more`. */
  moreText?: (count: number) => string;

  /** Accessible name of a chip's remove button. Defaults to `Remove ${label}`. */
  removeLabel?: (label: string) => string;

  /** Accessible name of the button that removes the selections past `maxCount`. Defaults to `Remove ${count} more`. */
  removeMoreLabel?: (count: number) => string;

  /** Accessible name of the button that clears every selection. Defaults to "Clear all". */
  clearAllLabel?: string;

  /** Accessible name of the button that toggles the chip animation. Defaults to "Toggle animation". */
  animationLabel?: string;
}

/** The English defaults of the label functions, kept stable across renders. */
const defaultMoreText = (count: number) => `+ ${count} more`;
const defaultRemoveLabel = (label: string) => `Remove ${label}`;
const defaultRemoveMoreLabel = (count: number) => `Remove ${count} more`;

export const MultiSelect = React.forwardRef<
  HTMLButtonElement,
  MultiSelectProps
>(
  (
    {
      options,
      onValueChange,
      variant,
      defaultValue = [],
      placeholder = "Select options",
      selectAllLabel = "Select all",
      animation = 0,
      maxCount = 3,
      modalPopover = false,
      className,
      disabled,
      searchPlaceholder = "Search...",
      emptyText = "No results found.",
      emptyContent,
      clearText = "Clear",
      closeText = "Close",
      moreText = defaultMoreText,
      removeLabel = defaultRemoveLabel,
      removeMoreLabel = defaultRemoveMoreLabel,
      clearAllLabel = "Clear all",
      animationLabel = "Toggle animation",
      ...props
    },
    ref
  ) => {
    const baseId = React.useId();
    const emptyId = `${baseId}-empty`;
    const triggerId = props.id ?? `${baseId}-trigger`;
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    const setTriggerRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref]
    );
    // A remove button goes away with its chip, so focus returns to the trigger.
    const focusTrigger = () => triggerRef.current?.focus();
    const [selectedValues, setSelectedValues] =
      React.useState<string[]>(defaultValue);
    const previousDefaultValue = React.useRef<string[]>(defaultValue);
    React.useEffect(() => {
      if (
        JSON.stringify(previousDefaultValue.current) !==
        JSON.stringify(defaultValue)
      ) {
        setSelectedValues(defaultValue);
        previousDefaultValue.current = defaultValue;
      }
    }, [defaultValue]);
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
    const [isAnimating, setIsAnimating] = React.useState(false);

    // A disabled option can't be ticked or unticked, and Select all, Clear and Backspace leave its value as it is. Only
    // a value whose option is there and disabled is locked: a value with no option still has a chip with a remove button.
    const lockedValues = new Set(
      options.filter((option) => option.disabled).map((option) => option.value)
    );
    const enabledValues = options
      .filter((option) => !option.disabled)
      .map((option) => option.value);
    // Every enabled option is selected. A count would be thrown off by a selected disabled option.
    const allSelected =
      enabledValues.length > 0 &&
      enabledValues.every((value) => selectedValues.includes(value));

    const handleInputKeyDown = (
      event: React.KeyboardEvent<HTMLInputElement>
    ) => {
      if (event.key === "Enter") {
        setIsPopoverOpen(true);
      } else if (event.key === "Backspace" && !event.currentTarget.value) {
        const removable = selectedValues.filter(
          (value) => !lockedValues.has(value)
        );
        const last = removable[removable.length - 1];
        if (last !== undefined) toggleOption(last);
      }
    };

    const toggleOption = (option: string) => {
      const newSelectedValues = selectedValues.includes(option)
        ? selectedValues.filter((value) => value !== option)
        : [...selectedValues, option];
      setSelectedValues(newSelectedValues);
      if (onValueChange) onValueChange(newSelectedValues);
    };

    const handleClear = () => {
      const newSelectedValues = selectedValues.filter((value) =>
        lockedValues.has(value)
      );
      setSelectedValues(newSelectedValues);
      if (onValueChange) onValueChange(newSelectedValues);
    };

    const handleTogglePopover = () => {
      setIsPopoverOpen((prev) => !prev);
    };

    const clearExtraOptions = () => {
      const newSelectedValues = selectedValues.slice(0, maxCount);
      setSelectedValues(newSelectedValues);
      if (onValueChange) onValueChange(newSelectedValues);
    };

    const toggleAll = () => {
      if (allSelected) {
        handleClear();
      } else {
        // What is selected stays, in its order, the disabled options' values with it; the enabled ones follow.
        const allValues = [
          ...selectedValues,
          ...enabledValues.filter((value) => !selectedValues.includes(value)),
        ];
        setSelectedValues(allValues);
        if (onValueChange) onValueChange(allValues);
      }
    };

    const hasChips = selectedValues.length > 0;
    const shownValues = selectedValues.slice(0, maxCount);
    const extraCount = selectedValues.length - maxCount;
    const chipLabelId = (index: number) => `${baseId}-chip-${index}`;
    const moreId = `${baseId}-more`;
    // With chips the trigger is empty: it takes its own label (if any) and the
    // chips' text as its name, leaving the remove buttons' names out.
    const triggerLabelledBy = hasChips
      ? [
          triggerId,
          ...shownValues.map((_, index) => chipLabelId(index)),
          ...(extraCount > 0 ? [moreId] : []),
        ].join(" ")
      : undefined;

    return (
      <Popover
        open={isPopoverOpen}
        onOpenChange={setIsPopoverOpen}
        modal={modalPopover}
      >
        <div className="grid w-full">
          <PopoverTrigger asChild className="w-full">
            <Button
              ref={setTriggerRef}
              id={triggerId}
              data-testid={props.id}
              type="button"
              disabled={disabled}
              onClick={handleTogglePopover}
              aria-labelledby={triggerLabelledBy}
              className={cn(
                "col-start-1 row-start-1 flex w-full p-1 rounded-md border min-h-9 h-auto items-center justify-between bg-field hover:bg-field",
                className
              )}
            >
              {!hasChips && (
                <div className="flex items-center justify-between w-full mx-auto">
                  <span className="text-sm text-foreground mx-3 font-normal">
                    {placeholder}
                  </span>
                  <ChevronDown className="h-4 cursor-pointer text-muted-foreground mx-2" />
                </div>
              )}
            </Button>
          </PopoverTrigger>
          {hasChips && (
            // The chips lie over the trigger in the same grid cell, outside the
            // trigger button: a click on a label falls through to the trigger,
            // and the remove and clear buttons are buttons of their own.
            <div
              className={cn(
                "pointer-events-none relative col-start-1 row-start-1 flex w-full min-h-9 items-center justify-between rounded-md border border-transparent p-1 text-sm font-medium",
                disabled && "opacity-50"
              )}
            >
              <div className="flex flex-wrap items-center">
                {shownValues.map((value, index) => {
                  const option = options.find((o) => o.value === value);
                  const IconComponent = option?.icon;
                  return (
                    <Badge
                      key={value}
                      className={cn(
                        isAnimating ? "animate-bounce" : "",
                        multiSelectVariants({ variant })
                      )}
                      style={{ animationDuration: `${animation}s` }}
                    >
                      {IconComponent && (
                        <IconComponent className="h-4 w-4 mr-2" />
                      )}
                      <span id={chipLabelId(index)}>{option?.label}</span>
                      {!option?.disabled && (
                        <button
                          type="button"
                          aria-label={removeLabel(option?.label ?? value)}
                          disabled={disabled}
                          onClick={() => {
                            toggleOption(value);
                            focusTrigger();
                          }}
                          className={cn("ml-2", CHIP_BUTTON)}
                        >
                          <XCircle className="h-4 w-4" aria-hidden />
                        </button>
                      )}
                    </Badge>
                  );
                })}
                {extraCount > 0 && (
                  <Badge
                    className={cn(
                      "bg-transparent text-foreground border-foreground/1 hover:bg-transparent",
                      isAnimating ? "animate-bounce" : "",
                      multiSelectVariants({ variant })
                    )}
                    style={{ animationDuration: `${animation}s` }}
                  >
                    <span id={moreId}>{moreText(extraCount)}</span>
                    <button
                      type="button"
                      aria-label={removeMoreLabel(extraCount)}
                      disabled={disabled}
                      onClick={() => {
                        clearExtraOptions();
                        focusTrigger();
                      }}
                      className={cn("ml-2", CHIP_BUTTON)}
                    >
                      <XCircle className="h-4 w-4" aria-hidden />
                    </button>
                  </Badge>
                )}
              </div>
              <div className="flex items-center justify-between">
                {options.filter((x) => x.disabled).length !==
                  options.length && (
                  <button
                    type="button"
                    aria-label={clearAllLabel}
                    disabled={disabled}
                    onClick={() => {
                      handleClear();
                      focusTrigger();
                    }}
                    className={cn(
                      "mx-2 text-muted-foreground hover:text-foreground",
                      CHIP_BUTTON
                    )}
                  >
                    <XIcon className="size-4" aria-hidden />
                  </button>
                )}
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
          onEscapeKeyDown={() => setIsPopoverOpen(false)}
        >
          <Command className="w-full">
            <CommandInput
              data-testid={`${props.id}_search`}
              placeholder={searchPlaceholder}
              onKeyDown={handleInputKeyDown}
              aria-describedby={options.length ? undefined : emptyId}
            />
            <CommandList onKeyDown={keepEnterFromCommand}>
              <CommandGroup>
                <CommandItem
                  data-testid={`${props.id}_select_all`}
                  key="all"
                  onSelect={toggleAll}
                  className="cursor-pointer"
                  disabled={
                    options.filter((x) => x.disabled).length === options.length
                  }
                >
                  <div
                    className={cn(
                      CHECK_BOX,
                      allSelected
                        ? CHECK_BOX_CHECKED
                        : "opacity-50 [&_svg]:invisible"
                    )}
                  >
                    <CheckIcon className="h-4 w-4" />
                  </div>
                  <span>({selectAllLabel})</span>
                </CommandItem>
                {options.map((option) => {
                  const isSelected = selectedValues.includes(option.value);
                  return (
                    <CommandItem
                      data-testid={`${props.id}_${option.value}`}
                      key={option.value}
                      onSelect={() => toggleOption(option.value)}
                      className="cursor-pointer"
                      disabled={option.disabled}
                    >
                      <div
                        className={cn(
                          CHECK_BOX,
                          isSelected
                            ? CHECK_BOX_CHECKED
                            : "opacity-50 [&_svg]:invisible"
                        )}
                      >
                        <CheckIcon className="h-4 w-4" />
                      </div>
                      {option.icon && (
                        <option.icon className="mr-2 h-4 w-4 text-muted-foreground" />
                      )}
                      <span>{option.label}</span>
                      {option.children}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <div className="flex items-center justify-between">
                  {selectedValues.length > 0 && (
                    <>
                      <CommandItem
                        data-testid={`${props.id}_clear`}
                        onSelect={handleClear}
                        className="flex-1 justify-center cursor-pointer"
                        disabled={
                          options.filter((x) => x.disabled).length ===
                          options.length
                        }
                      >
                        {clearText}
                      </CommandItem>
                      <Separator
                        orientation="vertical"
                        className="flex min-h-6 h-full"
                      />
                    </>
                  )}
                  <CommandItem
                    data-testid={`${props.id}_close`}
                    onSelect={() => setIsPopoverOpen(false)}
                    className="flex-1 justify-center cursor-pointer max-w-full"
                  >
                    {closeText}
                  </CommandItem>
                </div>
              </CommandGroup>
            </CommandList>
            <CommandEmptyStatus
              id={emptyId}
              noItems={options.length === 0}
              otherItems={[
                `(${selectAllLabel})`,
                ...(selectedValues.length > 0 ? [clearText] : []),
                closeText,
              ]}
              content={emptyContent ?? emptyText}
            />
          </Command>
        </PopoverContent>
        {animation > 0 && selectedValues.length > 0 && (
          <button
            type="button"
            aria-label={animationLabel}
            aria-pressed={isAnimating}
            onClick={() => setIsAnimating(!isAnimating)}
            className="my-2 inline-flex cursor-pointer rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <WandSparkles
              className={cn(
                "text-foreground bg-background w-3 h-3",
                isAnimating ? "" : "text-muted-foreground"
              )}
              aria-hidden
            />
          </button>
        )}
      </Popover>
    );
  }
);

MultiSelect.displayName = "MultiSelect";
