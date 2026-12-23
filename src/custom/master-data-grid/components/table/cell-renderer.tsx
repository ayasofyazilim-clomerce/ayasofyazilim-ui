import { Switch } from "@ayasofyazilim-clomerce/ui/components/switch";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "../../../../components/badge";
import { Checkbox } from "../../../../components/checkbox";
import { Input } from "../../../../components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../../components/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../../../../components/tooltip";
import { cn } from "../../../../lib/utils";
import { LazyDatePicker as DatePicker } from "../../../date-picker/lazy";
import DateTooltip from "../../../date-tooltip";
import type { CellRendererProps } from "../../types";
import {
  getColumnName,
  getTranslations,
} from "../../utils/translation-utils";
import { createCellValidator } from "../../utils/cell-validation";
import { dateFilterDay } from "../../utils/server-filter-utils";
import { EmptyCell } from "../helpers/empty-cell";

const DEBOUNCE_DELAY = 150;
const MAX_STRING_LENGTH = 100;
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const BADGE_VARIANT_MAP: Record<
  string,
  "default" | "secondary" | "outline" | "destructive"
> = {
  active: "default",
  inactive: "secondary",
  pending: "outline",
  success: "default",
  warning: "destructive",
  error: "destructive",
};

interface ErrorWrapperProps {
  error: string | null;
  mode: "tooltip" | "inline" | "both";
  children: React.ReactNode;
}

function ErrorWrapper({ error, mode, children }: ErrorWrapperProps) {
  if (!error) return <>{children}</>;

  const showTooltip = mode === "tooltip" || mode === "both";
  const showInline = mode === "inline" || mode === "both";

  const inlineError = showInline && (
    <span className="text-[10px] text-destructive px-2 py-0.5 leading-tight animate-in fade-in slide-in-from-top-1">
      {error}
    </span>
  );

  if (showTooltip && !showInline) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          {error}
        </TooltipContent>
      </Tooltip>
    );
  }

  if (showInline && !showTooltip) {
    return (
      <div className="flex flex-col w-full h-full">
        {children}
        {inlineError}
      </div>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex flex-col w-full h-full">
          {children}
          {inlineError}
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-xs">
        {error}
      </TooltipContent>
    </Tooltip>
  );
}

export function CellRenderer<TData = unknown>({
  value,
  row,
  column,
  columnId,
  schemaProperty,
  editable = false,
  isEditing,
  disabled = false,
  onUpdate,
  t,
  error,
  className,
  dateOptions,
  localization,
  fieldName,
  customRenderers,
  errorDisplayMode = "tooltip",
  booleanEditor = "switch",
  ariaLabel,
}: CellRendererProps<TData>) {
  const [localValue, setLocalValue] = useState(value);
  // The last value this cell sent up. While the cell stays editable, a `value`
  // that differs from it came from outside (Cancel, a save, new data), so the
  // editor follows it; the echo of the cell's own change does not reset it.
  const sentValueRef = useRef<unknown>(value);
  const seenValueRef = useRef<unknown>(value);
  const [validationError, setValidationError] = useState<string | null>(
    error || null
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const updateTimeoutRef = useRef<NodeJS.Timeout>(null);
  const datePickerIdRef = useRef<string>(
    `date-${schemaProperty?.title || "field"}-${Date.now()}`
  );
  // What the debounce will send, so a blur can send it at once.
  const pendingValueRef = useRef<unknown>(undefined);
  // The date picker reads its value only when it mounts, so a value from
  // outside mounts a new one.
  const [datePickerKey, setDatePickerKey] = useState(0);

  const validate = useMemo(
    () => createCellValidator(schemaProperty, t),
    [schemaProperty, t]
  );

  useEffect(() => {
    const sameValue = Object.is(value, seenValueRef.current);
    seenValueRef.current = value;
    if (!editable) {
      setLocalValue(value);
      sentValueRef.current = value;
    } else if (
      !Object.is(value, sentValueRef.current) &&
      !(isEditing && sameValue)
    ) {
      // A value from outside (Cancel, a save, new data) wins over a keystroke
      // still waiting to be sent. Cancel can drop a change before it was ever
      // rendered: `value` is then the same, but the row is no longer editing.
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
        updateTimeoutRef.current = null;
      }
      setLocalValue(value);
      sentValueRef.current = value;
      setDatePickerKey((key) => key + 1);
    }
  }, [value, editable, isEditing]);

  useEffect(() => {
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, []);

  const debouncedUpdate = useCallback(
    (newValue: unknown) => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
      pendingValueRef.current = newValue;
      updateTimeoutRef.current = setTimeout(() => {
        updateTimeoutRef.current = null;
        if (onUpdate) {
          sentValueRef.current = newValue;
          onUpdate(newValue);
        }
      }, DEBOUNCE_DELAY);
    },
    [onUpdate]
  );

  // Leaving the editor sends what is still waiting, so a Save clicked right
  // after typing (which blurs the editor first) takes the last keystroke.
  const flushPendingUpdate = useCallback(() => {
    if (!updateTimeoutRef.current) return;
    clearTimeout(updateTimeoutRef.current);
    updateTimeoutRef.current = null;
    if (onUpdate) {
      sentValueRef.current = pendingValueRef.current;
      onUpdate(pendingValueRef.current);
    }
  }, [onUpdate]);

  // A toggle is one deliberate change: it goes up at once, so a Save clicked
  // right after it can't miss it.
  const handleToggle = useCallback(
    (checked: boolean) => {
      setLocalValue(checked);
      sentValueRef.current = checked;
      onUpdate?.(checked);
    },
    [onUpdate]
  );

  const isBoolean =
    schemaProperty?.type === "boolean" || typeof value === "boolean";

  const handleChange = useCallback(
    (newValue: unknown) => {
      setLocalValue(newValue);

      const err = validate(newValue);

      setValidationError(err);

      if (!err) {
        debouncedUpdate(newValue);
      }
    },
    [validate, debouncedUpdate]
  );

  // A moment from `onChange` (date-time), or the picked day as `yyyy-MM-dd`
  // from `onCalendarDateChange` (date). Without `useTime`, `onChange` gives
  // midnight in the tenant's zone, which is the day before in UTC for a zone
  // ahead of UTC. The picker sends nothing on mount (`emitOnMount={false}`).
  const handleChangeRef = useRef(handleChange);
  handleChangeRef.current = handleChange;
  const handleDateChange = useCallback((date: Date | string) => {
    handleChangeRef.current(
      typeof date === "string" ? date : date?.toISOString()
    );
  }, []);

  const inputClassName = useMemo(
    () =>
      cn(
        "h-full px-2 shadow-none border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0",
        validationError && "border border-destructive"
      ),
    [validationError]
  );

  // Each edit control is named after its column, as the header shows it,
  // unless `editing.cellLabel` names it.
  const fieldLabel =
    ariaLabel ?? getColumnName(columnId, t, schemaProperty?.title ?? columnId);

  if (editable && !schemaProperty?.readOnly) {
    if (fieldName && customRenderers?.[fieldName]) {
      const customRenderer = customRenderers?.[fieldName];
      return (
        <>
          {customRenderer({
            value: localValue,
            row,
            column,
            onUpdate: (val: unknown) => {
              setLocalValue(val);
              sentValueRef.current = val;
              onUpdate?.(val);
            },
            disabled,
            error: validationError || undefined,
            schemaProperty,
            t,
          })}
        </>
      );
    }

    if (isBoolean && booleanEditor === "checkbox") {
      return (
        <div className="flex items-center px-2">
          <Checkbox
            aria-label={fieldLabel}
            checked={!!localValue}
            disabled={disabled}
            onCheckedChange={(checked) => handleToggle(checked === true)}
          />
        </div>
      );
    }

    if (isBoolean) {
      return (
        <ErrorWrapper error={validationError} mode={errorDisplayMode}>
          <div className="flex items-center px-2">
            <Switch
              aria-label={fieldLabel}
              checked={!!localValue}
              disabled={disabled}
              onCheckedChange={handleToggle}
              className={validationError ? "border-destructive" : ""}
            />
          </div>
        </ErrorWrapper>
      );
    }

    if (schemaProperty?.enum && Array.isArray(schemaProperty.enum)) {
      return (
        <ErrorWrapper error={validationError} mode={errorDisplayMode}>
          <div
            className="w-full h-full flex items-center"
            onBlur={flushPendingUpdate}
          >
            <Select
              value={String(localValue)}
              onValueChange={handleChange}
              disabled={disabled}
            >
              <SelectTrigger
                size="sm"
                aria-label={fieldLabel}
                className={cn(
                  "h-[35px]! px-2 w-full shadow-none border-0 rounded-none focus:ring-0 focus:ring-offset-0",
                  validationError && "border border-destructive"
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {schemaProperty.enum.map((option) => (
                  <SelectItem key={String(option)} value={String(option)}>
                    {String(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </ErrorWrapper>
      );
    }

    if (
      schemaProperty?.type === "number" ||
      schemaProperty?.type === "integer"
    ) {
      const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val =
          schemaProperty.type === "integer"
            ? parseInt(e.target.value)
            : parseFloat(e.target.value);
        handleChange(isNaN(val) ? e.target.value : val);
      };

      return (
        <ErrorWrapper error={validationError} mode={errorDisplayMode}>
          <div
            className="w-full h-full flex items-center"
            onBlur={flushPendingUpdate}
          >
            <Input
              ref={inputRef}
              type="number"
              aria-label={fieldLabel}
              value={String(localValue ?? "")}
              disabled={disabled}
              onChange={handleNumberChange}
              className={inputClassName}
            />
          </div>
        </ErrorWrapper>
      );
    }

    if (
      schemaProperty?.format === "date" ||
      schemaProperty?.format === "date-time"
    ) {
      const isDateTime = schemaProperty?.format === "date-time";

      // The picker reads `defaultValue` in the browser's zone. A `yyyy-MM-dd`
      // value is a calendar day, so it goes in as the browser's midnight of
      // that day: `new Date("2026-12-10")` is UTC midnight, the day before in
      // a browser behind UTC. Other forms are read as before.
      const day =
        !isDateTime &&
        typeof localValue === "string" &&
        DAY_ONLY.test(localValue)
          ? dateFilterDay(localValue)
          : undefined;
      const dateValue =
        localValue instanceof Date
          ? localValue
          : day
            ? new Date(day.year, day.month - 1, day.day)
            : localValue
              ? new Date(String(localValue))
              : undefined;

      return (
        <ErrorWrapper error={validationError} mode={errorDisplayMode}>
          {/* A block around the picker hears its blur and anchors the error tooltip. */}
          <div className="w-full h-full" onBlur={flushPendingUpdate}>
            <DatePicker
              key={datePickerKey}
              id={datePickerIdRef.current}
              disabled={disabled}
              emitOnMount={false}
              showIcon={false}
              translations={{ "DatePicker.label": fieldLabel }}
              defaultValue={
                dateValue instanceof Date && !Number.isNaN(dateValue.getTime())
                  ? dateValue
                  : undefined
              }
              onChange={isDateTime ? handleDateChange : undefined}
              onCalendarDateChange={isDateTime ? undefined : handleDateChange}
              classNames={{
                dateInput: cn(
                  "shadow-none border-0 h-8! rounded-none",
                  validationError && "border border-destructive"
                ),
              }}
              useTime={isDateTime}
            />
          </div>
        </ErrorWrapper>
      );
    }

    const inputType = schemaProperty?.format === "email" ? "email" : "text";

    return (
      <ErrorWrapper error={validationError} mode={errorDisplayMode}>
        <div
          className="w-full h-full flex items-center"
          onBlur={flushPendingUpdate}
        >
          <Input
            ref={inputRef}
            type={inputType}
            aria-label={fieldLabel}
            value={String(localValue ?? "")}
            disabled={disabled}
            onChange={(e) => handleChange(e.target.value)}
            className={inputClassName}
          />
        </div>
      </ErrorWrapper>
    );
  }

  if (fieldName && customRenderers?.[fieldName]) {
    const customRenderer = customRenderers![fieldName];
    return (
      <>
        {customRenderer({
          value: localValue,
          row,
          column,
          onUpdate: undefined,
          error: undefined,
          schemaProperty,
          t,
        })}
      </>
    );
  }
  // A checkbox column reads as one even where it can't be edited.
  if (booleanEditor === "checkbox" && schemaProperty?.type === "boolean") {
    return (
      <div className={cn("flex items-center px-2", className)}>
        <Checkbox aria-label={fieldLabel} checked={value === true} disabled />
      </div>
    );
  }

  if (value === null || value === undefined) {
    return <EmptyCell />;
  }

  if (schemaProperty?.type === "boolean" || typeof value === "boolean") {
    const yesLabel = getTranslations("cell.boolean.yes", t);
    const noLabel = getTranslations("cell.boolean.no", t);
    return (
      <Badge variant={value ? "success" : "destructive"} className={className}>
        {value ? yesLabel : noLabel}
      </Badge>
    );
  }

  if (
    schemaProperty?.format === "date" ||
    schemaProperty?.format === "date-time"
  ) {
    try {
      // Pass a string through: `formatToLocalizedDate` shows a date-only
      // string as its calendar day, which a parsed `Date` no longer is.
      const date =
        value instanceof Date || typeof value === "string"
          ? value
          : new Date(value as string);

      const defaultLocalization = localization || {
        locale: "en-US",
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        lang: "en",
      };

      const defaultDateOptions =
        dateOptions ||
        (schemaProperty.format === "date"
          ? {
              day: "2-digit",
              month: "short",
              year: "numeric",
            }
          : {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            });

      return (
        <DateTooltip
          date={date}
          localization={defaultLocalization}
          dateOptions={defaultDateOptions}
        />
      );
    } catch {
      return <span className={className}>{String(value)}</span>;
    }
  }

  if (schemaProperty?.enum && Array.isArray(schemaProperty.enum)) {
    const label = String(value);
    return (
      <Badge variant="secondary" className={cn("font-normal", className)}>
        {t?.[`column.${fieldName}.${label}`] || label}
      </Badge>
    );
  }

  if (schemaProperty?.format === "badge") {
    const variant = BADGE_VARIANT_MAP[String(value).toLowerCase()] || "outline";
    const label = String(value);
    return (
      <Badge variant={variant} className={className}>
        {t?.[`column.${fieldName}.${label}`] || label}
      </Badge>
    );
  }

  if (schemaProperty?.format === "uri") {
    return (
      <a
        href={String(value)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("text-primary hover:underline", className)}
        onClick={(e) => e.stopPropagation()}
      >
        {String(value)}
      </a>
    );
  }

  if (schemaProperty?.format === "uuid") {
    const uuid = String(value);
    return (
      <Badge variant="secondary" className={cn("font-normal", className)}>
        {uuid.slice(0, 8)}...
      </Badge>
    );
  }

  if (Array.isArray(value)) {
    const arrayString = value.map((item) => String(item)).join(", ");
    return <span className={className}>{arrayString}</span>;
  }

  if (typeof value === "object") {
    return (
      <code className={cn("text-xs bg-muted rounded-[min(4px,var(--radius))]", className)}>
        {JSON.stringify(value)}
      </code>
    );
  }

  const strValue = String(value);

  if (strValue.length > MAX_STRING_LENGTH) {
    return (
      <span title={strValue} className={className}>
        {strValue.slice(0, MAX_STRING_LENGTH)}...
      </span>
    );
  }

  return <span className={className}>{strValue}</span>;
}
