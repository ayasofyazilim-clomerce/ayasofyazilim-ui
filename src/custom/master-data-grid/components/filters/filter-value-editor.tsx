"use client";

import { useRef, useState } from "react";
import { Badge } from "../../../../components/badge";
import { Field, FieldError, FieldLabel } from "../../../../components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../../../../components/input-group";
import {
  LazyDatePicker as DatePicker,
  LazyDateRangePicker as DateRangePicker,
} from "../../../date-picker/lazy";
import type { DateEntry } from "../../../date-picker/entry.internal";
import { Selectable } from "../../../selectable";
import { X, XCircle } from "lucide-react";
import type { MasterDataGridResources, ServerFilterConfig } from "../../types";
import {
  dateFilterDay,
  type ServerFilterValue,
} from "../../utils/server-filter-utils";
import { getTranslations } from "../../utils/translation-utils";

export interface FilterValueEditorProps {
  filter: ServerFilterConfig;
  value: ServerFilterValue | undefined;
  locale?: string;
  error?: string;
  resetSignal?: number;
  commitOnBlur?: boolean;
  /** The grid's resources: the clear and remove buttons read their names here. */
  t?: MasterDataGridResources;
  /** A date is reported while it is typed too, but not while it is unfinished. */
  onChange: (value: ServerFilterValue | undefined) => void;
  /**
   * The user is done with the value. For a `date`: a day picked in the
   * calendar, Enter in the box, or the clear button; not each date the box
   * passes through while the user types.
   */
  onCommit?: (value: ServerFilterValue | undefined) => void;
  /** The box of a `date` holds no whole date (any more), so its last one no longer counts. */
  onDateUnfinished?: () => void;
}

const isUnfinished = (entry: DateEntry | undefined) =>
  entry?.status === "incomplete" || entry?.status === "impossible";

/** Whether an element is a part of a date box: the day, the month or the year. */
const isDatePart = (element: Element | null) =>
  !!element?.closest("[data-type]");

/** The picker of a `date`. What it remembers is about one box, so it goes when that one is mounted anew. */
function DateValueEditor({
  id,
  locale,
  value,
  hasInteracted,
  onChange,
  onCommit,
  onUnfinished,
}: {
  id: string;
  locale?: string;
  value: string | undefined;
  hasInteracted: () => boolean;
  onChange: FilterValueEditorProps["onChange"];
  onCommit: FilterValueEditorProps["onCommit"];
  onUnfinished: (() => void) | undefined;
}) {
  const entry = useRef<DateEntry | undefined>(undefined);
  const lastDate = useRef(value);
  // The picker writes midnight in its own zone but reads `defaultValue` in
  // the browser's, so it gets the stored day as the browser's midnight.
  const day = value ? dateFilterDay(value) : undefined;

  const readEntry = (next: DateEntry) => {
    const wasUnfinished = isUnfinished(entry.current);
    entry.current = next;
    if (isUnfinished(next)) {
      onUnfinished?.();
    } else if (next.status === "empty") {
      lastDate.current = undefined;
      onChange(undefined);
    } else if (wasUnfinished && lastDate.current) {
      // The same date typed again is no change to the picker, so it may not
      // report it; a new one follows through its `onChange`.
      onChange(lastDate.current);
    }
  };

  return (
    <div
      onKeyDownCapture={(event) => {
        if (event.key !== "Enter" || !isDatePart(event.target as Element))
          return;
        if (!isUnfinished(entry.current)) onCommit?.(value);
      }}
    >
      <DatePicker
        id={id}
        locale={locale}
        defaultValue={
          day ? new Date(day.year, day.month - 1, day.day) : undefined
        }
        onChange={(date) => {
          if (!hasInteracted()) return;
          // The year 2 on the way to 2026.
          if (isUnfinished(entry.current)) return;
          const next = date.toISOString();
          lastDate.current = next;
          onChange(next);
          // While the user types, the focus is on a part of the date. A day the
          // picker corrected was not picked either. No entry: the box shows
          // what it did, so the day it was mounted with was picked.
          const isCorrected = entry.current?.status === "adjusted";
          if (!isCorrected && !isDatePart(document.activeElement))
            onCommit?.(next);
        }}
        onEntryChange={readEntry}
        // Lets the box be emptied; `readEntry` reports it, also the second time.
        onClear={() => {}}
      />
    </div>
  );
}

export function FilterValueEditor({
  filter,
  value,
  locale,
  error,
  resetSignal = 0,
  commitOnBlur = false,
  t,
  onChange,
  onCommit,
  onDateUnfinished,
}: FilterValueEditorProps) {
  const [clearCount, setClearCount] = useState(0);
  const userInteracted = useRef(false);
  const armInteraction = () => {
    userInteracted.current = true;
  };
  const label = <FieldLabel htmlFor={filter.key}>{filter.label}</FieldLabel>;
  const err = error ? <FieldError>{error}</FieldError> : null;
  const clearLabel = getTranslations("filter.clearFilter", t);

  if (filter.type === "date") {
    const current = value as string | undefined;
    return (
      <Field
        key={`${filter.key}-${resetSignal}-${clearCount}`}
        className="gap-1"
      >
        {label}
        <div
          className="relative"
          onPointerDownCapture={armInteraction}
          onKeyDownCapture={armInteraction}
        >
          <DateValueEditor
            id={filter.key}
            locale={locale}
            value={current}
            hasInteracted={() => userInteracted.current}
            onChange={onChange}
            onCommit={onCommit}
            onUnfinished={onDateUnfinished}
          />
          {current && (
            <button
              type="button"
              aria-label={clearLabel}
              className="absolute right-9 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setClearCount((prev) => prev + 1);
                onChange(undefined);
                onCommit?.(undefined);
              }}
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
        </div>
        {err}
      </Field>
    );
  }

  if (filter.type === "date-range") {
    const range = (value as { from?: string; to?: string } | undefined) ?? {};
    return (
      <Field
        key={`${filter.key}-${resetSignal}-${clearCount}`}
        className="gap-1"
      >
        {label}
        <div
          className="relative"
          onPointerDownCapture={armInteraction}
          onKeyDownCapture={armInteraction}
        >
          <DateRangePicker
            id={filter.key}
            locale={locale}
            defaultValues={{
              start: range.from ? new Date(range.from) : undefined,
              end: range.to ? new Date(range.to) : undefined,
            }}
            onChange={(next) => {
              if (!userInteracted.current) return;
              const nextRange = {
                from: next.start?.toISOString(),
                to: next.end?.toISOString(),
              };
              onChange(nextRange);
              onCommit?.(nextRange);
            }}
          />
          {(range.from || range.to) && (
            <button
              type="button"
              aria-label={clearLabel}
              className="absolute right-9 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setClearCount((prev) => prev + 1);
                onChange(undefined);
                onCommit?.(undefined);
              }}
            >
              <XCircle className="h-4 w-4" />
            </button>
          )}
        </div>
        {err}
      </Field>
    );
  }

  if (filter.type === "string-array") {
    const tags = (value as string[] | undefined) ?? [];
    return (
      <Field className="gap-1">
        {label}
        <InputGroup>
          <InputGroupInput
            id={filter.key}
            type="text"
            placeholder={filter.placeholder}
            className={error ? "border-destructive" : ""}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const input = event.currentTarget;
              const trimmed = input.value.trim();
              if (trimmed && !tags.includes(trimmed)) {
                const next = [...tags, trimmed];
                onChange(next);
                onCommit?.(next);
              }
              input.value = "";
            }}
          />
        </InputGroup>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="gap-1 pr-1">
                {tag}
                <button
                  type="button"
                  aria-label={getTranslations("filter.removeValue", t, {
                    value: tag,
                  })}
                  className="ml-1 rounded-full hover:bg-muted"
                  onClick={() => {
                    const next = tags.filter((t) => t !== tag);
                    onChange(next);
                    onCommit?.(next);
                  }}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}
        {err}
      </Field>
    );
  }

  if (
    filter.type === "select" ||
    filter.type === "array" ||
    filter.type === "boolean"
  ) {
    const selected = filter.options.filter((option) =>
      Array.isArray(value)
        ? value.some((entry) => String(entry) === String(option.value))
        : String(value) === String(option.value)
    );
    return (
      <Field className="gap-1">
        {label}
        <Selectable
          id={filter.key}
          key={`${filter.key}-${resetSignal}`}
          singular={filter.type !== "array"}
          options={filter.options}
          defaultValue={selected}
          getKey={(option) => String(option.value)}
          getLabel={(option) => option.label}
          onChange={(picked) => {
            const values = picked.map((option) => option.value);
            const next =
              filter.type === "array"
                ? (values as string[])
                : (values[0] as ServerFilterValue | undefined);
            onChange(next);
            onCommit?.(next);
          }}
          searchPlaceholderText={filter.placeholder}
          makeAChoiceText={filter.placeholder}
        />
        {err}
      </Field>
    );
  }

  const text =
    typeof value === "string" || typeof value === "number" ? value : "";
  return (
    <Field className="gap-1">
      {label}
      <InputGroup>
        <InputGroupInput
          id={filter.key}
          type={filter.type === "number" ? "number" : "text"}
          value={text}
          placeholder={filter.placeholder}
          onChange={(event) =>
            onChange(
              event.target.value === "" ? undefined : event.target.value
            )
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onCommit?.(value);
            }
          }}
          onBlur={() => commitOnBlur && onCommit?.(value)}
          className={error ? "border-destructive" : ""}
        />
        {text !== "" && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              aria-label={clearLabel}
              onClick={() => onChange(undefined)}
            >
              <XCircle />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      {err}
    </Field>
  );
}
