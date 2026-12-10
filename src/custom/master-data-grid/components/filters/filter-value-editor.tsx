"use client";

import {
  fromDate,
  getLocalTimeZone,
  parseDate,
  toCalendarDate,
} from "@internationalized/date";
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
import { Selectable } from "../../../selectable";
import { X, XCircle } from "lucide-react";
import type { ServerFilterConfig } from "../../types";
import type { ServerFilterValue } from "../../utils/server-filter-utils";

/** The zone DatePicker's `onChange` writes a picked day in. */
function pickerTimeZone(): string {
  return (
    (typeof localStorage !== "undefined" &&
      localStorage.getItem("tenantTimeZone")) ||
    "UTC"
  );
}

/**
 * The calendar day `value` falls on in `timeZone`, as local midnight, which
 * DatePicker shows as that day. Reading the moment in the browser's zone
 * instead showed the day before whenever the browser was behind `timeZone`.
 */
function dayInZone(value: string, timeZone: string): Date | undefined {
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return undefined;
  return toCalendarDate(fromDate(moment, timeZone)).toDate(getLocalTimeZone());
}

export interface FilterValueEditorProps {
  filter: ServerFilterConfig;
  value: ServerFilterValue | undefined;
  locale?: string;
  /**
   * The zone a `date` filter's value is written and read back in: midnight of
   * the picked day there, as an ISO moment. Pass the grid's
   * `localization.timeZone`, which the filter chip formats in. Omitted, it is
   * the zone DatePicker writes in (`localStorage.tenantTimeZone`, else UTC).
   */
  timeZone?: string;
  error?: string;
  resetSignal?: number;
  commitOnBlur?: boolean;
  onChange: (value: ServerFilterValue | undefined) => void;
  onCommit?: (value: ServerFilterValue | undefined) => void;
}

export function FilterValueEditor({
  filter,
  value,
  locale,
  timeZone,
  error,
  resetSignal = 0,
  commitOnBlur = false,
  onChange,
  onCommit,
}: FilterValueEditorProps) {
  const [clearCount, setClearCount] = useState(0);
  const userInteracted = useRef(false);
  const armInteraction = () => {
    userInteracted.current = true;
  };
  const label = <FieldLabel htmlFor={filter.key}>{filter.label}</FieldLabel>;
  const err = error ? <FieldError>{error}</FieldError> : null;

  if (filter.type === "date") {
    const current = value as string | undefined;
    // Write and read the day in one zone. DatePicker's `onChange` writes in
    // the tenant's zone but reads `defaultValue` in the browser's, so a value
    // passed back through it reopened on the day before.
    const zone = timeZone || pickerTimeZone();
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
          <DatePicker
            id={filter.key}
            locale={locale}
            defaultValue={current ? dayInZone(current, zone) : undefined}
            onCalendarDateChange={(day) => {
              if (!userInteracted.current) return;
              const next = parseDate(day).toDate(zone).toISOString();
              onChange(next);
              onCommit?.(next);
            }}
          />
          {current && (
            <button
              type="button"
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
            <InputGroupButton onClick={() => onChange(undefined)}>
              <XCircle />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      {err}
    </Field>
  );
}
