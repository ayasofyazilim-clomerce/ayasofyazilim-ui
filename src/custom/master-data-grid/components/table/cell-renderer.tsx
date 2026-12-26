import { Switch } from "@ayasofyazilim-clomerce/ui/components/switch";
import { type ReactNode, useCallback, useId, useMemo, useRef, useState } from "react";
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
import { type FieldAria, FieldAriaContext } from "../../../../lib/field-aria.internal";
import type { DateEntry } from "../../../date-picker";
import { fillDateText } from "../../../date-picker/entry-check.internal";
import { LazyDatePicker as DatePicker } from "../../../date-picker/lazy";
import DateTooltip from "../../../date-tooltip";
import { DEFAULT_MASTER_DATA_GRID_RESOURCES } from "../../default-resources";
import { useCellEditor } from "../../hooks/use-cell-editor.internal";
import type { CellRendererProps } from "../../types";
import {
  getColumnName,
  getTranslations,
} from "../../utils/translation-utils";
import { createCellValidator } from "../../utils/cell-validation";
import { dateFilterDay } from "../../utils/server-filter-utils";
import { EmptyCell } from "../helpers/empty-cell";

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

const DATE_MESSAGES = {
  incomplete: "validation.dateIncomplete",
  impossible: "validation.dateImpossible",
  adjusted: "validation.dateAdjusted",
} as const;

interface EditorBoxProps {
  ref: (box: HTMLElement | null) => void;
  error: string | null;
  /** The id of the error's text, for the control's `aria-describedby`. */
  errorId: string;
  mode: "tooltip" | "inline" | "both";
  className: string;
  onBlur?: () => void;
  children: ReactNode;
}

/**
 * The box around an editor, with its error. The editor keeps its place in the
 * tree when an error comes or goes: mounted anew, it would lose the focus, and
 * a date what is typed so far.
 */
function EditorBox({
  ref,
  error,
  errorId,
  mode,
  className,
  onBlur,
  children,
}: EditorBoxProps) {
  // The pointer or the focus is in the box.
  const [isActive, setIsActive] = useState(false);
  const isInline = mode !== "tooltip";
  const tooltip = error !== null && mode !== "inline" && (
    <Tooltip open={isActive} onOpenChange={setIsActive}>
      <TooltipTrigger asChild>
        <span aria-hidden className="pointer-events-none absolute inset-0" />
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        className="max-w-xs"
        // A click in the cell is no reason to hide its error.
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        {error}
      </TooltipContent>
    </Tooltip>
  );
  const box = (
    <div
      ref={ref}
      className={cn(className, tooltip && !isInline && "relative")}
      onPointerEnter={() => setIsActive(true)}
      onPointerLeave={({ currentTarget }) =>
        setIsActive(currentTarget.contains(document.activeElement))
      }
      onFocus={() => setIsActive(true)}
      onBlur={() => {
        setIsActive(false);
        onBlur?.();
      }}
    >
      {children}
      {error !== null && !isInline && (
        <span id={errorId} className="sr-only">
          {error}
        </span>
      )}
      {!isInline && tooltip}
    </div>
  );
  if (!isInline) return box;
  return (
    <div className={cn("flex flex-col w-full h-full", tooltip && "relative")}>
      {box}
      {error !== null && (
        <span
          id={errorId}
          className="text-[10px] text-destructive px-2 py-0.5 leading-tight animate-in fade-in slide-in-from-top-1"
        >
          {error}
        </span>
      )}
      {tooltip}
    </div>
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
  editing,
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
  const datePickerIdRef = useRef<string>(
    `date-${schemaProperty?.title || "field"}-${Date.now()}`
  );
  const errorId = useId();
  const isDateTime = schemaProperty?.format === "date-time";

  const validate = useMemo(
    () => createCellValidator(schemaProperty, t),
    [schemaProperty, t]
  );
  const dateMessage = (entry: DateEntry) => {
    const status = entry.status as keyof typeof DATE_MESSAGES;
    const key =
      isDateTime && status === "incomplete"
        ? "validation.dateTimeIncomplete"
        : DATE_MESSAGES[status];
    // A blank text would stop the save without a word.
    const text = t?.[key]?.trim()
      ? t[key]
      : DEFAULT_MASTER_DATA_GRID_RESOURCES[key];
    return fillDateText(text, entry);
  };

  const {
    editor,
    shown: localValue,
    error: validationError,
    pickerKey,
    inputKey,
  } = useCellEditor({
    value,
    initialError: error,
    editable,
    isEditing,
    onUpdate,
    validate,
    dateMessage,
    editing,
  });
  // What a number cell is typed as, until the focus leaves it: "1.0" and "-0"
  // on the way to 1.05 and -0.5 are not how the number itself is written.
  const [numberText, setNumberText] = useState("");
  const setBox = useCallback(
    (box: HTMLElement | null) => {
      editor.box = box;
    },
    [editor]
  );

  const isBoolean =
    schemaProperty?.type === "boolean" || typeof value === "boolean";

  // A moment from `onChange` (date-time), or the picked day as `yyyy-MM-dd`
  // from `onCalendarDateChange` (date). Without `useTime`, `onChange` gives
  // midnight in the tenant's zone, which is the day before in UTC for a zone
  // ahead of UTC. The picker sends nothing on mount (`emitOnMount={false}`).
  const handleDateChange = useCallback(
    (date: Date | string) =>
      editor.change(typeof date === "string" ? date : date?.toISOString()),
    [editor]
  );

  const inputClassName = useMemo(
    () =>
      cn(
        "h-full px-2 shadow-none border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0",
        validationError && "border border-destructive"
      ),
    [validationError]
  );

  const fieldAria = useMemo<FieldAria>(
    () =>
      validationError === null
        ? {}
        : { "aria-invalid": true, "aria-describedby": errorId },
    [validationError, errorId]
  );
  const boxProps = {
    ref: setBox,
    error: validationError,
    errorId,
    mode: errorDisplayMode,
  };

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
            onUpdate: (val: unknown) => editor.changeNow(val),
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
            onCheckedChange={(checked) => editor.changeNow(checked === true)}
          />
        </div>
      );
    }

    if (isBoolean) {
      return (
        <EditorBox {...boxProps} className="flex items-center px-2">
          <Switch
            {...fieldAria}
            aria-label={fieldLabel}
            checked={!!localValue}
            disabled={disabled}
            onCheckedChange={(checked) => editor.changeNow(checked)}
            className={validationError ? "border-destructive" : ""}
          />
        </EditorBox>
      );
    }

    if (schemaProperty?.enum && Array.isArray(schemaProperty.enum)) {
      const options: unknown[] = schemaProperty.enum;
      return (
        <EditorBox
          {...boxProps}
          className="w-full h-full flex items-center"
          onBlur={editor.flush}
        >
          <Select
            value={String(localValue)}
            // The options may be numbers; the control gives their text.
            onValueChange={(picked) => {
              const index = options.findIndex(
                (option) => String(option) === picked
              );
              editor.change(index < 0 ? picked : options[index]);
            }}
            disabled={disabled}
          >
            <SelectTrigger
              {...fieldAria}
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
              {options.map((option) => (
                <SelectItem key={String(option)} value={String(option)}>
                  {String(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </EditorBox>
      );
    }

    if (
      schemaProperty?.type === "number" ||
      schemaProperty?.type === "integer"
    ) {
      const handleNumberChange = ({
        currentTarget: { value: text, validity },
      }: React.SyntheticEvent<HTMLInputElement>) => {
        setNumberText(text);
        editor.change(text === "" ? text : Number(text), validity.badInput);
      };
      const shownNumber = String(localValue ?? "");
      const isTyped =
        numberText !== "" &&
        shownNumber !== "" &&
        Number(numberText) === Number(shownNumber);

      return (
        <EditorBox
          {...boxProps}
          className="w-full h-full flex items-center"
          onBlur={() => {
            editor.flush();
            setNumberText("");
          }}
        >
          <Input
            key={inputKey}
            {...fieldAria}
            type="number"
            aria-label={fieldLabel}
            value={isTyped ? numberText : shownNumber}
            disabled={disabled}
            onChange={handleNumberChange}
            // A lone "-" reads as an empty text, so in an empty cell nothing
            // has changed for React.
            onInput={(e) => {
              if (e.currentTarget.value === "") handleNumberChange(e);
            }}
            className={inputClassName}
          />
        </EditorBox>
      );
    }

    if (
      schemaProperty?.format === "date" ||
      schemaProperty?.format === "date-time"
    ) {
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
        <EditorBox
          {...boxProps}
          className="w-full h-full"
          onBlur={editor.flush}
        >
          <FieldAriaContext value={fieldAria}>
            <DatePicker
              key={pickerKey}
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
              onEntryChange={editor.changeEntry}
              classNames={{
                dateInput: cn(
                  "shadow-none border-0 h-8! rounded-none",
                  validationError && "border border-destructive"
                ),
              }}
              useTime={isDateTime}
            />
          </FieldAriaContext>
        </EditorBox>
      );
    }

    const inputType = schemaProperty?.format === "email" ? "email" : "text";

    return (
      <EditorBox
        {...boxProps}
        className="w-full h-full flex items-center"
        onBlur={editor.flush}
      >
        <Input
          {...fieldAria}
          type={inputType}
          aria-label={fieldLabel}
          value={String(localValue ?? "")}
          disabled={disabled}
          onChange={(e) => editor.change(e.target.value)}
          className={inputClassName}
        />
      </EditorBox>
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
