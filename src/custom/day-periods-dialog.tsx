"use client";

import * as React from "react";
import { PlusIcon, XIcon } from "lucide-react";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@ayasofyazilim-clomerce/ui/components/dialog";
import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ayasofyazilim-clomerce/ui/components/select";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  mergePeriods,
  periodsToRows,
  validatePeriodRows,
  type DayBlockMinutes,
  type DayPeriod,
  type DayPeriodRowError,
  type DayPeriodRowErrorCode,
} from "@ayasofyazilim-clomerce/ui/lib/day-periods";
import {
  DayStripSwatch,
  type DayStripKind,
} from "@ayasofyazilim-clomerce/ui/custom/day-strip";
import { resolveDayStripKinds } from "./day-strip.internal";

export type DayPeriodsDialogLabels = {
  title?: string;
  description?: string;
  start?: string;
  end?: string;
  kind?: string;
  /** Shown in an empty start field. */
  startPlaceholder?: string;
  /** Shown in an empty end field. */
  endPlaceholder?: string;
  kindPlaceholder?: string;
  add?: string;
  remove?: (row: number) => string;
  /** The name of a row's group, for screen readers. */
  row?: (row: number) => string;
  /** The dialog's close button. */
  close?: string;
  cancel?: string;
  apply?: string;
  /** Shown when there are no rows: the day is empty. */
  empty?: string;
  /** The text under a row's field for each kind of mistake. */
  errors?: Partial<
    Record<DayPeriodRowErrorCode, string | ((blockMinutes: number) => string)>
  >;
};

const DEFAULT_ERRORS: Record<
  DayPeriodRowErrorCode,
  string | ((blockMinutes: number) => string)
> = {
  "invalid-time": "Type a time as 06:00 (24:00 ends the day).",
  "off-grid": (blockMinutes) =>
    `Times must be on ${blockMinutes}-minute steps.`,
  "not-after-start": "The end must be after the start.",
  overlap: "This period overlaps another one.",
  "missing-kind": "Pick a kind.",
  "unknown-kind": "Pick a kind from the list.",
};

const DEFAULT_LABELS = {
  title: "Times",
  description: "",
  start: "Start",
  end: "End",
  kind: "Kind",
  startPlaceholder: "06:00",
  endPlaceholder: "12:00",
  kindPlaceholder: "Pick a kind",
  add: "Add period",
  remove: (row: number) => `Remove period ${row}`,
  row: (row: number) => `Period ${row}`,
  close: "Close",
  cancel: "Cancel",
  apply: "Apply",
  empty: "No periods: the whole day is empty.",
};

export type DayPeriodsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The periods the rows start from each time the dialog opens. */
  value: readonly DayPeriod[];
  /** Called with the checked periods (sorted, neighbours of one kind joined). The owner saves. */
  onApply: (periods: DayPeriod[]) => void;
  kinds: readonly DayStripKind[];
  /** The block size times must sit on. Default 30. */
  blockMinutes?: DayBlockMinutes;
  /** Under the rows, before the buttons: a comment field, say. */
  children?: React.ReactNode;
  labels?: DayPeriodsDialogLabels;
  /**
   * Where focus goes when the dialog closes. By default it returns to what had
   * focus when the dialog opened, which is wrong when the dialog was opened from
   * a menu item (the menu closes first). Return the button that owns the menu.
   * Called when the dialog closes; `null` or `undefined` keeps the default.
   */
  returnFocusTo?: () => HTMLElement | null | undefined;
};

type Row = { id: number; start: string; end: string; kind: string };

/**
 * Rows of start, end and kind in a dialog: the typed way to set a day. Times
 * are `HH:mm` text, so `24:00` can end the day. Apply checks every row (format,
 * block size, order, overlap) and shows what is wrong under the field.
 */
export function DayPeriodsDialog({
  open,
  onOpenChange,
  value,
  onApply,
  kinds,
  blockMinutes = 30,
  children,
  labels,
  returnFocusTo,
}: DayPeriodsDialogProps) {
  const text = { ...DEFAULT_LABELS, ...defined(labels) };
  // The dialog opens from code, not from a Radix trigger, so Radix has nowhere
  // to give focus back to: remember who had it and return it on close.
  const returnFocus = React.useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => {
          returnFocus.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          const remembered = returnFocus.current;
          returnFocus.current = null;
          // The page's choice first; when it cannot take focus (removed,
          // disabled, hidden) fall back to the opener. Focus is also kept
          // when it landed inside the target (a wrapper that passes it to a
          // child, an open shadow root). If the opener is gone too, as when
          // a menu item opened the dialog, focus ends on the body.
          for (const target of [returnFocusTo?.(), remembered]) {
            if (!target?.isConnected) continue;
            event.preventDefault();
            target.focus();
            const active = (target.getRootNode() as Document | ShadowRoot)
              .activeElement;
            if (active && target.contains(active)) break;
          }
        }}
        data-slot="day-periods-dialog"
        closeLabel={text.close}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription
            className={text.description ? undefined : "sr-only"}
          >
            {text.description || text.title}
          </DialogDescription>
        </DialogHeader>
        <DayPeriodsForm
          value={value}
          kinds={kinds}
          blockMinutes={blockMinutes}
          labels={labels}
          onCancel={() => onOpenChange(false)}
          onApply={(periods) => {
            onApply(periods);
            onOpenChange(false);
          }}
        >
          {children}
        </DayPeriodsForm>
      </DialogContent>
    </Dialog>
  );
}

function DayPeriodsForm({
  value,
  kinds,
  blockMinutes,
  labels,
  children,
  onApply,
  onCancel,
}: {
  value: readonly DayPeriod[];
  kinds: readonly DayStripKind[];
  blockMinutes: DayBlockMinutes;
  labels?: DayPeriodsDialogLabels;
  children?: React.ReactNode;
  onApply: (periods: DayPeriod[]) => void;
  onCancel: () => void;
}) {
  const text = { ...DEFAULT_LABELS, ...defined(labels) };
  const resolved = React.useMemo(() => resolveDayStripKinds(kinds), [kinds]);
  const emptyId = resolved.empty.id;
  const choices = resolved.kinds.filter((kind) => kind.id !== emptyId);

  const nextId = React.useRef(0);
  const [rows, setRows] = React.useState<Row[]>(() =>
    // The same day the strip shows: overlaps resolved, the empty kind dropped.
    periodsToRows(mergePeriods(value, emptyId)).map((row) => ({
      ...row,
      id: nextId.current++,
    })),
  );
  const [errors, setErrors] = React.useState<DayPeriodRowError[]>([]);
  const [checked, setChecked] = React.useState(false);
  const focusNew = React.useRef<number | null>(null);
  const addRef = React.useRef<HTMLButtonElement>(null);
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (focusNew.current === null) return;
    const id = focusNew.current;
    focusNew.current = null;
    formRef.current
      ?.querySelector<HTMLElement>(`[data-row-id="${id}"] input`)
      ?.focus();
  });

  const check = (next: Row[]) =>
    validatePeriodRows(next, {
      blockMinutes,
      kinds: choices.map((kind) => kind.id),
      emptyKind: emptyId,
    });

  const update = (id: number, patch: Partial<Row>) => {
    const next = rows.map((row) =>
      row.id === id ? { ...row, ...patch } : row,
    );
    setRows(next);
    if (checked) setErrors(check(next).errors);
  };

  const add = () => {
    const last = rows[rows.length - 1];
    const id = nextId.current++;
    focusNew.current = id;
    const next = [
      ...rows,
      {
        id,
        start: last?.end && last.end !== "24:00" ? last.end : "",
        end: "",
        kind: "",
      },
    ];
    setRows(next);
    if (checked) setErrors(check(next).errors);
  };

  const remove = (id: number) => {
    const next = rows.filter((row) => row.id !== id);
    setRows(next);
    if (checked) setErrors(check(next).errors);
    requestAnimationFrame(() => addRef.current?.focus());
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const result = check(rows);
    setChecked(true);
    setErrors(result.errors);
    if (result.periods) {
      onApply(result.periods);
      return;
    }
    const first = result.errors[0];
    const row = first ? rows[first.row] : undefined;
    if (!first || !row) return;
    formRef.current
      ?.querySelector<HTMLElement>(
        `[data-row-id="${row.id}"] [data-field="${first.field}"]`,
      )
      ?.focus();
  };

  const message = (error: DayPeriodRowError) => {
    const entry = text.errors?.[error.code] ?? DEFAULT_ERRORS[error.code];
    return typeof entry === "function" ? entry(blockMinutes) : entry;
  };

  const errorFor = (index: number, field: DayPeriodRowError["field"]) =>
    errors.find((error) => error.row === index && error.field === field);

  return (
    <form
      ref={formRef}
      noValidate
      data-slot="day-periods-form"
      onSubmit={submit}
      className="grid gap-4"
    >
      <div className="grid gap-2">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{text.empty}</p>
        ) : null}
        {rows.map((row, index) => {
          const startError = errorFor(index, "start");
          const endError = errorFor(index, "end");
          const kindError = errorFor(index, "kind");
          return (
            <div
              key={row.id}
              data-row-id={row.id}
              data-slot="day-periods-row"
              role="group"
              aria-label={text.row(index + 1)}
              className="grid grid-cols-[1fr_1fr_auto] items-start gap-2 sm:grid-cols-[1fr_1fr_1.5fr_auto]"
            >
              <Field
                id={`${row.id}-start`}
                label={text.start}
                error={startError ? message(startError) : undefined}
              >
                {(props) => (
                  <Input
                    {...props}
                    data-field="start"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={text.startPlaceholder}
                    value={row.start}
                    onChange={(event) =>
                      update(row.id, { start: event.target.value })
                    }
                  />
                )}
              </Field>
              <Field
                id={`${row.id}-end`}
                label={text.end}
                error={endError ? message(endError) : undefined}
              >
                {(props) => (
                  <Input
                    {...props}
                    data-field="end"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={text.endPlaceholder}
                    value={row.end}
                    onChange={(event) =>
                      update(row.id, { end: event.target.value })
                    }
                  />
                )}
              </Field>
              <Field
                id={`${row.id}-kind`}
                className="order-last col-span-3 sm:order-none sm:col-span-1"
                label={text.kind}
                error={kindError ? message(kindError) : undefined}
              >
                {(props) => (
                  <Select
                    value={row.kind}
                    onValueChange={(kind) => update(row.id, { kind })}
                  >
                    <SelectTrigger
                      {...props}
                      data-field="kind"
                      className="w-full"
                    >
                      <SelectValue placeholder={text.kindPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {choices.map((kind) => (
                        <SelectItem key={kind.id} value={kind.id}>
                          <DayStripSwatch tone={kind.tone} />
                          {kind.label}
                        </SelectItem>
                      ))}
                      {row.kind && !choices.some((kind) => kind.id === row.kind) ? (
                        // A kind this list does not know: show its id, so the
                        // field is not empty; Apply still reports it.
                        <SelectItem value={row.kind}>{row.kind}</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={text.remove(index + 1)}
                className="mt-6"
                onClick={() => remove(row.id)}
              >
                <XIcon />
              </Button>
            </div>
          );
        })}
        <div>
          <Button
            ref={addRef}
            type="button"
            variant="outline"
            size="sm"
            onClick={add}
          >
            <PlusIcon />
            {text.add}
          </Button>
        </div>
      </div>
      {children}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {text.cancel}
        </Button>
        <Button type="submit">{text.apply}</Button>
      </DialogFooter>
    </form>
  );
}

function Field({
  id,
  label,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: (props: {
    id: string;
    "aria-label": string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => React.ReactNode;
}) {
  const uid = React.useId();
  const fieldId = `${uid}-${id}`;
  const errorId = `${fieldId}-error`;
  return (
    <div className={cn("grid gap-1", className)}>
      <label htmlFor={fieldId} className="text-muted-foreground text-xs">
        {label}
      </label>
      {children({
        id: fieldId,
        "aria-label": label,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error ? errorId : undefined,
      })}
      {error ? (
        <span id={errorId} role="alert" className="text-destructive text-xs">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function defined<T extends object>(value: T | undefined): Partial<T> {
  if (!value) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}
