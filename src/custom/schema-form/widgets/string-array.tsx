import { ButtonProps } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@ayasofyazilim-clomerce/ui/components/input-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ayasofyazilim-clomerce/ui/components/tooltip";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  ariaDescribedByIds,
  TranslatableString,
  WidgetProps,
} from "@rjsf/utils";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

interface StringArrayWidgetConfig {
  classNames?: {
    container?: string;
    listContainer?: string;
    listItem?: string;
    listItemText?: string;
    removeButton?: string;
    inputContainer?: string;
    input?: string;
    addButton?: string;
  };
  icons?: {
    add?: React.ComponentType<{ className?: string }>;
    remove?: React.ComponentType<{ className?: string }>;
  };
  iconSizes?: {
    add?: string;
    remove?: string;
  };
  buttonVariants?: {
    add?: ButtonProps["variant"];
    remove?: ButtonProps["variant"];
  };
  buttonSizes?: {
    add?: "icon-xs" | "sm" | "icon-sm" | "xs";
    remove?: "icon-xs" | "sm" | "icon-sm" | "xs";
  };
  maxItems?: number;
  maxHeight?: string;
  allowDuplicates?: boolean;
  trimValues?: boolean;
  validateValue?: (value: string) => boolean | string;
  transformValue?: (value: string) => string;
  renderItem?: (
    value: string,
    index: number,
    onRemove: () => void
  ) => React.ReactNode;
  emptyState?: React.ReactNode;
  placeholder?: string;
  /** Name of the add button; the form's translateString for AddItemButton ("Add Item") by default. */
  addButtonLabel?: string;
  /** Name of each remove button; the form's translateString for RemoveButton ("Remove") by default. */
  removeButtonLabel?: string;
  errorMessages?: {
    duplicate?: string;
    invalid?: string;
    maxItems?: (max: number) => string;
  };
  messages?: {
    maxReached?: (max: number) => string;
  };
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
  onAdd?: (value: string) => void;
  onRemove?: (value: string, index: number) => void;
  disabled?: boolean;
}

export function CustomStringArrayWidget(config: StringArrayWidgetConfig = {}) {
  const {
    classNames = {},
    icons = {},
    iconSizes = { add: "icon-xs", remove: "icon-xs" },
    buttonVariants = { add: "default", remove: "secondary" },
    buttonSizes = { add: "icon-xs", remove: undefined },
    maxItems,
    maxHeight = "max-h-52",
    allowDuplicates = false,
    trimValues = true,
    validateValue,
    transformValue,
    renderItem,
    emptyState,
    placeholder,
    addButtonLabel,
    removeButtonLabel,
    errorMessages = {},
    messages = {},
    inputProps = {},
    onAdd,
    onRemove,
    disabled = false,
  } = config;

  const AddIcon = icons.add || PlusIcon;
  const RemoveIcon = icons.remove || Trash2Icon;

  const Widget = (props: WidgetProps) => {
    const [inputValue, setInputValue] = useState("");
    const [error, setError] = useState<string>("");

    const currentValues = useMemo(() => props.value || [], [props.value]);
    // readonly locks the field like disabled; declared before the handlers so
    // Enter cannot add a value to a locked field either.
    const isDisabled = disabled || props.disabled || props.readonly;
    const { translateString } = props.registry;
    const addLabel =
      addButtonLabel ?? translateString(TranslatableString.AddItemButton);
    const removeLabel =
      removeButtonLabel ?? translateString(TranslatableString.RemoveButton);
    // The duplicate / invalid / max-items message is shown in a tooltip; this
    // id ties it to the input so screen readers announce it too.
    const errorId = `${props.id}__value-error`;
    // Without a form the widget may have no id.
    const fieldDescribedBy = props.id
      ? ariaDescribedByIds(props.id)
      : undefined;

    const handleValue = useCallback(
      (value: string) => {
        if (isDisabled) return;
        const processedValue = trimValues ? value.trim() : value;

        if (!processedValue) {
          return;
        }
        const finalValue = transformValue
          ? transformValue(processedValue)
          : processedValue;
        if (!allowDuplicates && currentValues.includes(finalValue)) {
          if (errorMessages.duplicate) {
            setError(errorMessages.duplicate);
          }
          return;
        }
        if (validateValue) {
          const validationResult = validateValue(finalValue);
          if (validationResult === false) {
            if (errorMessages.invalid) {
              setError(errorMessages.invalid);
            }
            return;
          }
          if (typeof validationResult === "string") {
            setError(validationResult);
            return;
          }
        }
        if (maxItems && currentValues.length >= maxItems) {
          if (errorMessages.maxItems) {
            setError(errorMessages.maxItems(maxItems));
          }
          return;
        }
        setError("");
        props.onChange([...currentValues, finalValue]);
        setInputValue("");
        if (onAdd) {
          onAdd(finalValue);
        }
      },
      [currentValues, props, isDisabled]
    );

    const handleRemove = useCallback(
      (index: number) => {
        const valueToRemove = currentValues[index];
        const newValues = currentValues.filter(
          (_: string, i: number) => i !== index
        );
        props.onChange(newValues);
        if (onRemove) {
          onRemove(valueToRemove, index);
        }
      },
      [currentValues, props]
    );

    const isMaxReached = !!(maxItems && currentValues.length >= maxItems);

    return (
      <InputGroup
        className={cn(
          "p-1.5",
          currentValues.length === 0 && "p-0",
          classNames.container
        )}
      >
        <InputGroupAddon
          align="block-end"
          className={cn(
            "flex-col gap-1.5",
            maxHeight,
            "overflow-auto p-0",
            classNames.listContainer || ""
          )}
        >
          {currentValues.length === 0 && emptyState
            ? emptyState
            : currentValues.map((value: string, index: number) => {
                if (renderItem) {
                  return renderItem(value, index, () => handleRemove(index));
                }

                return (
                  <InputGroupText
                    className={cn(
                      "bg-accent relative w-full overflow-hidden pl-2 pr-1 min-h-8 h-8 rounded-md",
                      classNames.listItem || ""
                    )}
                    key={`${value}-${index}`}
                  >
                    <span
                      className={cn(
                        "truncate text-ellipsis",
                        classNames.listItemText || ""
                      )}
                    >
                      {value}
                    </span>
                    <InputGroupButton
                      className={cn(
                        "rounded-md ml-auto",
                        classNames.removeButton || ""
                      )}
                      variant={buttonVariants.remove}
                      size={buttonSizes.remove}
                      onClick={() => handleRemove(index)}
                      disabled={isDisabled}
                      aria-label={removeLabel}
                    >
                      <RemoveIcon className={iconSizes.remove} />
                    </InputGroupButton>
                  </InputGroupText>
                );
              })}
        </InputGroupAddon>
        <InputGroupAddon
          align="block-end"
          className={cn(
            "p-0 justify-between",
            currentValues.length === 0 && "pr-1.5 ",
            classNames.inputContainer || ""
          )}
        >
          <Tooltip open={!!error}>
            <TooltipTrigger asChild>
              <div>
                <InputGroupInput
                  className={cn(
                    "pl-2",
                    error && "text-destructive",
                    classNames.input || ""
                  )}
                  id={props.id}
                  disabled={isDisabled}
                  aria-invalid={
                    !!error || (props.rawErrors ?? []).length > 0 || undefined
                  }
                  aria-describedby={
                    [error && errorId, fieldDescribedBy]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  aria-errormessage={error ? errorId : undefined}
                  placeholder={placeholder || props.options.placeholder}
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleValue(inputValue);
                    }
                  }}
                  {...inputProps}
                />
              </div>
            </TooltipTrigger>
            {error && <TooltipContent>{error}</TooltipContent>}
          </Tooltip>
          <span id={errorId} role="alert" className="sr-only">
            {error}
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <div>
                <InputGroupButton
                  type="button"
                  variant={buttonVariants.add}
                  className={cn(
                    "rounded-md ml-auto",
                    classNames.addButton || ""
                  )}
                  size={buttonSizes.add}
                  onClick={() => handleValue(inputValue)}
                  disabled={isDisabled || isMaxReached || !inputValue}
                  aria-label={addLabel}
                >
                  <AddIcon className={iconSizes.add} />
                  <span className="sr-only">{addLabel}</span>
                </InputGroupButton>
              </div>
            </TooltipTrigger>
            {isMaxReached && messages.maxReached && (
              <TooltipContent side="bottom">
                {messages.maxReached(maxItems!)}
              </TooltipContent>
            )}
          </Tooltip>
        </InputGroupAddon>
      </InputGroup>
    );
  };

  return Widget;
}
