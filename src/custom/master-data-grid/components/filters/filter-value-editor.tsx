"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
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
import type {
  DateEntry,
  DateRangeEntry,
} from "../../../date-picker/entry.internal";
import {
  datePartToFocus,
  fillDateText,
  isDatePart,
  isDateUnfinished,
} from "../../../date-picker/entry-check.internal";
import {
  FieldAriaContext,
  NO_FIELD_ARIA,
  type FieldAria,
} from "../../../../lib/field-aria.internal";
import { Selectable } from "../../../selectable";
import { X, XCircle } from "lucide-react";
import { DEFAULT_MASTER_DATA_GRID_RESOURCES } from "../../default-resources";
import type { MasterDataGridResources, ServerFilterConfig } from "../../types";
import {
  dateFilterDay,
  type ServerFilterValue,
} from "../../utils/server-filter-utils";
import { getTranslations } from "../../utils/translation-utils";

/** Why a date can't be applied, and how to take the user there. */
export interface FilterDateProblem {
  message: string;
  /** Puts the focus on the part to go on with. */
  focus: () => void;
}

export interface FilterValueEditorProps {
  filter: ServerFilterConfig;
  value: ServerFilterValue | undefined;
  locale?: string;
  error?: string;
  resetSignal?: number;
  commitOnBlur?: boolean;
  /** The grid's resources: the clear and remove buttons read their names here. */
  t?: MasterDataGridResources;
  /**
   * A date or a range is reported while it is typed too, but only when it can
   * be applied (see `onDateProblem`).
   */
  onChange: (value: ServerFilterValue | undefined) => void;
  /**
   * The user is done with the value. For a `date` or a `date-range`: a pick in
   * the calendar, Enter in the box, or the clear button; not each date the box
   * passes through while the user types.
   */
  onCommit?: (value: ServerFilterValue | undefined) => void;
  /**
   * Whether the box of a `date` or a `date-range` holds something that can't be
   * applied: a date that is unfinished or does not exist, one end only, or an
   * end before the start. Then the value from before no longer counts, and
   * `onChange` is not called: drop the value here, or the box and the value
   * disagree. Called with undefined when there is no problem (any more), also
   * for an empty box.
   *
   * With `isCorrection` the picker solved it by changing a day that does not
   * exist, as the user left the box: keep a message that is shown for now, so
   * that nothing moves under a press that is just being made.
   */
  onDateProblem?: (
    problem: FilterDateProblem | undefined,
    isCorrection: boolean
  ) => void;
}

/** Why a date can't be applied, before it is put into words. */
type DateFault = {
  key:
    | "validation.dateIncomplete"
    | "validation.dateImpossible"
    | "filter.dateRangeIncomplete"
    | "filter.dateRangeReversed";
  entry?: DateEntry;
  /** The box of a range to go on with. */
  end?: "start" | "end";
};

const faultOf = (entry: DateEntry, end?: DateFault["end"]): DateFault => ({
  key:
    entry.status === "impossible"
      ? "validation.dateImpossible"
      : "validation.dateIncomplete",
  entry,
  end,
});

/** Tells `onDateProblem`; an editor that goes away takes its problem with it. */
function useDateProblem(
  onDateProblem: FilterValueEditorProps["onDateProblem"],
  t: MasterDataGridResources | undefined
) {
  const boxRef = useRef<HTMLDivElement>(null);
  const hasProblem = useRef(false);
  const latest = useRef(onDateProblem);
  useLayoutEffect(() => {
    latest.current = onDateProblem;
  });
  useEffect(() => () => latest.current?.(undefined, false), []);

  const tell = (fault: DateFault | undefined, isCorrection = false) => {
    hasProblem.current = !!fault;
    if (!fault) {
      latest.current?.(undefined, isCorrection);
      return;
    }
    const { key, entry, end } = fault;
    // A blank text would refuse the date without a word.
    const own = t?.[key];
    const text = own?.trim()
      ? own
      : (DEFAULT_MASTER_DATA_GRID_RESOURCES[key] ?? key);
    latest.current?.(
      {
        message: entry ? fillDateText(text, entry) : text,
        focus: () => {
          const box = boxRef.current;
          datePartToFocus(
            end ? box?.querySelector(`[slot="${end}"]`) : box
          )?.focus();
        },
      },
      false
    );
  };
  return { boxRef, hasProblem, tell };
}

type DateEditorProps<TValue> = Pick<
  FilterValueEditorProps,
  "filter" | "locale" | "t" | "onChange" | "onCommit" | "onDateProblem"
> & { value: TValue | undefined };

/** The picker of a `date`. What it remembers is about one box, so it goes when that one is mounted anew. */
function DateValueEditor({
  filter,
  locale,
  t,
  value,
  onChange,
  onCommit,
  onDateProblem,
}: DateEditorProps<string>) {
  const { boxRef, hasProblem, tell } = useDateProblem(onDateProblem, t);
  const entry = useRef<DateEntry | undefined>(undefined);
  const lastDate = useRef(value);
  // The picker writes midnight in its own zone but reads `defaultValue` in
  // the browser's, so it gets the stored day as the browser's midnight.
  const day = value ? dateFilterDay(value) : undefined;

  const readEntry = (next: DateEntry) => {
    const wasUnfinished = isDateUnfinished(entry.current);
    entry.current = next;
    if (isDateUnfinished(next)) {
      tell(faultOf(next));
      return;
    }
    tell(undefined, next.status === "adjusted");
    if (next.status === "empty") {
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
      ref={boxRef}
      onKeyDownCapture={(event) => {
        if (event.key !== "Enter" || !isDatePart(event.target)) return;
        if (!hasProblem.current) onCommit?.(value);
      }}
    >
      <DatePicker
        id={filter.key}
        locale={locale}
        translations={{ "DatePicker.label": filter.label }}
        defaultValue={
          day ? new Date(day.year, day.month - 1, day.day) : undefined
        }
        onChange={(date) => {
          // The year 2 on the way to 2026.
          if (isDateUnfinished(entry.current)) return;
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
        emitOnMount={false}
        onEntryChange={readEntry}
        // Lets the box be emptied; `readEntry` reports it, also the second time.
        onClear={() => {}}
      />
    </div>
  );
}

type RangeValue = { from?: string; to?: string };

/** The picker of a `date-range`; see `DateValueEditor`. */
function RangeValueEditor({
  filter,
  locale,
  t,
  value,
  onChange,
  onCommit,
  onDateProblem,
}: DateEditorProps<RangeValue>) {
  const { boxRef, hasProblem, tell } = useDateProblem(onDateProblem, t);
  const entry = useRef<DateRangeEntry | undefined>(undefined);
  /** What the picker reported last, also while the other end is unfinished. */
  const lastRange = useRef(value);
  // The focus is on nothing while it goes from one box to the other, so it
  // can't be asked when the picker reports.
  const isTyping = useRef(false);
  /** The picker reported a range since the last look: a pick does. */
  const hasNewRange = useRef(false);
  /** What the last look saw, and whether the picker had just corrected it. */
  const seen = useRef<{ entry?: DateRangeEntry; isCorrection: boolean }>({
    isCorrection: false,
  });

  const judge = () => {
    const { start, end } = entry.current ?? {};
    const isRangeNew = hasNewRange.current;
    hasNewRange.current = false;
    // A day corrected earlier stays `adjusted` while the user changes the other
    // end. The range alone can come after its entries: still that correction.
    if (seen.current.entry !== entry.current) {
      const before = seen.current.entry;
      const isJustCorrected = (box: "start" | "end") =>
        entry.current?.[box].status === "adjusted" &&
        before?.[box].status !== "adjusted";
      seen.current = {
        entry: entry.current,
        isCorrection: isJustCorrected("start") || isJustCorrected("end"),
      };
    }
    if (isDateUnfinished(start)) return tell(faultOf(start!, "start"));
    if (isDateUnfinished(end)) return tell(faultOf(end!, "end"));
    if (start?.status === "empty" && end?.status === "empty") {
      lastRange.current = undefined;
      tell(undefined);
      onChange(undefined);
      return;
    }
    if (start?.status === "empty" || end?.status === "empty") {
      return tell({
        key: "filter.dateRangeIncomplete",
        end: start?.status === "empty" ? "start" : "end",
      });
    }
    const range = lastRange.current;
    if (!range?.from || !range.to) return;
    if (range.from > range.to)
      return tell({ key: "filter.dateRangeReversed", end: "end" });
    const { isCorrection } = seen.current;
    tell(undefined, isCorrection);
    onChange(range);
    // Without a new range the calendar has only confirmed a corrected day, and
    // the picked range is still to come.
    if (isRangeNew && !isCorrection && !isTyping.current) onCommit?.(range);
  };

  // One change can come as an entry per box and a range, and the entries come
  // first. React runs the effect that brings the range before it renders for
  // the entries, so this sees them all.
  const [changes, judgeSoon] = useReducer((count: number) => count + 1, 0);
  const judged = useRef(0);
  useLayoutEffect(() => {
    if (judged.current === changes) return;
    judged.current = changes;
    judge();
  });

  return (
    <div
      ref={boxRef}
      onFocusCapture={(event) => {
        isTyping.current = isDatePart(event.target);
      }}
      onKeyDownCapture={(event) => {
        if (event.key !== "Enter" || !isDatePart(event.target)) return;
        if (!hasProblem.current) onCommit?.(value);
      }}
    >
      <DateRangePicker
        id={filter.key}
        locale={locale}
        translations={{ "DatePicker.label": filter.label }}
        defaultValues={{
          start: value?.from ? new Date(value.from) : undefined,
          end: value?.to ? new Date(value.to) : undefined,
        }}
        onChange={({ start, end }) => {
          lastRange.current = {
            from: start?.toISOString(),
            to: end?.toISOString(),
          };
          hasNewRange.current = true;
          judgeSoon();
        }}
        emitOnMount={false}
        onEntryChange={(next) => {
          entry.current = next;
          judgeSoon();
        }}
        // Lets an end be emptied; its entry says so.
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
  onDateProblem,
}: FilterValueEditorProps) {
  const [clearCount, setClearCount] = useState(0);
  const errorId = useId();
  const errorAria = useMemo<FieldAria>(
    () => ({ "aria-invalid": true, "aria-describedby": errorId }),
    [errorId]
  );
  const label = <FieldLabel htmlFor={filter.key}>{filter.label}</FieldLabel>;
  const err = error ? <FieldError id={errorId}>{error}</FieldError> : null;
  const clearLabel = getTranslations("filter.clearFilter", t);

  if (filter.type === "date" || filter.type === "date-range") {
    const range = value as RangeValue | undefined;
    const hasValue =
      filter.type === "date" ? !!value : !!(range?.from || range?.to);
    const editorProps = {
      filter,
      locale,
      t,
      onChange,
      onCommit,
      onDateProblem,
    };
    return (
      <Field
        key={`${filter.key}-${resetSignal}-${clearCount}`}
        className="gap-1"
      >
        {label}
        <FieldAriaContext value={error ? errorAria : NO_FIELD_ARIA}>
          <div className="relative">
            {filter.type === "date" ? (
              <DateValueEditor
                {...editorProps}
                value={value as string | undefined}
              />
            ) : (
              <RangeValueEditor {...editorProps} value={range} />
            )}
            {hasValue && (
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
        </FieldAriaContext>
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
