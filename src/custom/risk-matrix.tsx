"use client";

import * as React from "react";
import Link from "next/link";

import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import {
  itemFit,
  layOut,
  levelColor,
  type RiskMatrixFit,
} from "./risk-matrix.internal";

export type RiskMatrixValue = {
  /** Unique on its axis. */
  id: string;
  label: string;
};

export type RiskMatrixAxis = {
  title: string;
  /** From low to high. */
  values: RiskMatrixValue[];
};

export type RiskMatrixLevel = {
  id: string;
  /** The word, such as "High". */
  label: string;
  /** One or two letters for a narrow cell, such as "H". Unlike the other levels' marks. */
  mark: string;
};

/** The level of one cell. `x` and `y` are ids of values. */
export type RiskMatrixCell = { x: string; y: string; level: string };

export type RiskMatrixItem = {
  /** Unique in the list. */
  id: string;
  /** Short, such as "12". A cell has room for numbers of up to 3 digits. */
  label: string;
  /** What it is, for the list, the tooltip and screen readers. */
  description?: string;
  x?: string;
  y?: string;
  /** Makes the item a link. */
  href?: string;
};

export type RiskMatrixLabels = {
  /** The start of a count's name; the cell follows. Default: "1 item", `${count} items`. Keep the number in it. */
  items?: (count: number) => string;
  /** The legend's text beside the sample count. Default: "Number of items" */
  count?: string;
  /** The sample count in the legend; screen readers skip it. Default: "n" */
  countMark?: string;
  /** A cell without a level. Default: "No level" */
  noLevel?: string;
  /** Heading of the items that have no cell. Default: "Not in the matrix" */
  outside?: string;
};

export type RiskMatrixProps<T extends RiskMatrixItem = RiskMatrixItem> = {
  /** The vertical axis; its last value is at the top. */
  yAxis: RiskMatrixAxis;
  /** The horizontal axis; its last value is at the right (at the left in right-to-left pages). */
  xAxis: RiskMatrixAxis;
  /** From low to high: the order sets the colours. */
  levels: RiskMatrixLevel[];
  cells: RiskMatrixCell[];
  items: T[];
  /** Called when an item is clicked; a link still opens. */
  onSelect?: (item: T) => void;
  labels?: RiskMatrixLabels;
  className?: string;
} & (
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never }
);

const DEFAULT_LABELS: Required<RiskMatrixLabels> = {
  items: (count) => (count === 1 ? "1 item" : `${count} items`),
  count: "Number of items",
  countMark: "n",
  noLevel: "No level",
  outside: "Not in the matrix",
};

/** The labels given, so that an undefined one keeps its default. */
function defined<T extends object>(value: T | undefined): Partial<T> {
  if (!value) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined)
  ) as Partial<T>;
}

const NO_LEVEL_MARK = "–";

// Not the usual ring: it is below 3:1 on every level's fill, and a shadow is
// not drawn in forced colours.
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground";

// One opaque mix, so the text on it keeps its contrast on any surface.
const FILL =
  "bg-[color-mix(in_srgb,var(--risk-level)_30%,var(--background))]";

// An item is 24px wide with 2px between two. A cell shows its items from the
// width they need, and else their count. Both are in the HTML, so nothing is
// measured and the server's HTML is right at every width.
const FIT_CLASSES: Partial<
  Record<RiskMatrixFit, { items: string; count: string }>
> = {
  one: { items: "flex", count: "" },
  two: {
    items: "hidden @[3.25rem]/cell:flex",
    count: "@[3.25rem]/cell:hidden",
  },
  three: {
    items: "hidden @[4.875rem]/cell:flex",
    count: "@[4.875rem]/cell:hidden",
  },
  long: { items: "hidden @[5.5rem]/cell:flex", count: "@[5.5rem]/cell:hidden" },
};

type ItemProps<T> = {
  item: T;
  onSelect: ((item: T) => void) | undefined;
};

/** A link, a button or plain text: a small square in a cell, or a row of a list. */
function Item<T extends RiskMatrixItem>({
  item,
  onSelect,
  inList = false,
  describedBy,
}: ItemProps<T> & { inList?: boolean; describedBy?: string }) {
  const { label, description, href } = item;
  const isLong = itemFit([item]) === "long";
  const shared = {
    className: cn(
      inList
        ? "block w-full rounded-sm px-2 py-1 text-start text-sm wrap-anywhere"
        : "border-foreground/50 bg-background text-foreground relative block h-6 overflow-hidden rounded-[2px] border text-center text-[0.6875rem] leading-[1.375rem] tabular-nums",
      !inList && (isLong ? "max-w-full truncate px-1" : "w-6 whitespace-nowrap"),
      (href || onSelect) && ["hover:underline", FOCUS]
    ),
    "data-slot": "risk-matrix-item",
    title: inList || !(description || isLong)
      ? undefined
      : [label, description].filter(Boolean).join(" "),
  };
  const content = (
    <>
      <span className={inList ? "font-medium tabular-nums" : undefined}>
        {label}
      </span>
      {description && (
        <>
          {" "}
          <span className={inList ? undefined : "sr-only"}>{description}</span>
        </>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        {...shared}
        aria-describedby={describedBy}
        href={href}
        onClick={() => onSelect?.(item)}
      >
        {content}
      </Link>
    );
  }
  if (onSelect) {
    return (
      <button
        {...shared}
        aria-describedby={describedBy}
        onClick={() => onSelect(item)}
        type="button"
      >
        {content}
      </button>
    );
  }
  return <span {...shared}>{content}</span>;
}

function ItemList<T extends RiskMatrixItem>({
  items,
  onSelect,
  className,
  ...props
}: { items: T[]; onSelect: ItemProps<T>["onSelect"] } & Omit<
  React.ComponentProps<"ul">,
  "onSelect"
>) {
  return (
    <ul className={cn("flex flex-col gap-0.5", className)} {...props}>
      {items.map((item) => (
        <li key={item.id}>
          <Item inList item={item} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}

/** Ids that names and descriptions point at. `place` is both titles with their values. */
type CellIds = {
  place: string;
  level: string;
  count: string;
};

type CountProps<T> = {
  items: T[];
  onSelect: ItemProps<T>["onSelect"];
  ids: CellIds;
  label: string;
  /** Names the list: the cell in words. */
  heading: React.ReactNode;
  className: string | undefined;
};

/** The number of items of a cell; opens their list. */
function Count<T extends RiskMatrixItem>({
  items,
  onSelect,
  ids,
  label,
  heading,
  className,
}: CountProps<T>) {
  const headingId = `${ids.count}-heading`;
  const isPlain = !onSelect && !items.some(({ href }) => href);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-describedby={ids.level}
          aria-label={label}
          aria-labelledby={`${ids.count} ${ids.place}`}
          className={cn(
            "border-foreground bg-foreground text-background h-6 max-w-full min-w-6 overflow-hidden rounded-full border px-px text-[0.6875rem] font-medium tabular-nums",
            FOCUS,
            className
          )}
          data-slot="risk-matrix-count"
          id={ids.count}
          type="button"
        >
          {items.length}
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-labelledby={headingId}
        className="max-h-(--radix-popover-content-available-height) max-w-[calc(100vw-1rem)] gap-0 p-0"
        collisionPadding={8}
        data-slot="risk-matrix-list"
        // Radix passes over links and would focus the popover itself, which
        // shows no focus.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const content = event.currentTarget as HTMLElement;
          const first =
            content.querySelector<HTMLElement>("a[href], button") ??
            content.querySelector<HTMLElement>("ul");
          first?.focus({ preventScroll: true });
        }}
      >
        <p
          className="border-b px-3 py-2 text-sm wrap-anywhere"
          id={headingId}
        >
          {heading}
        </p>
        <ItemList
          aria-labelledby={headingId}
          className={cn(
            "max-h-72 min-h-0 overflow-y-auto p-1",
            isPlain && [FOCUS, "rounded-b-lg focus-visible:-outline-offset-2"]
          )}
          items={items}
          onSelect={onSelect}
          // In a wider cell the items take the count's place. The focus goes
          // to them, and Radix closes a list that the focus has left.
          ref={(list) => {
            const count = document.getElementById(ids.count);
            if (!list || !count || typeof ResizeObserver === "undefined") return;
            const observer = new ResizeObserver(([entry]) => {
              if (entry?.contentRect.width !== 0) return;
              const next = isPlain
                ? count.closest<HTMLElement>('[role="group"]')
                : count.parentElement?.querySelector<HTMLElement>("a[href], button");
              next?.focus({ preventScroll: true });
            });
            observer.observe(count);
            return () => observer.disconnect();
          }}
          tabIndex={isPlain ? 0 : undefined}
        />
      </PopoverContent>
    </Popover>
  );
}

/** What a cell holds: its level, and its items or their count, by its own width. */
function CellContent<T extends RiskMatrixItem>({
  level,
  ...countProps
}: { level: Pick<RiskMatrixLevel, "label" | "mark"> } & Omit<
  CountProps<T>,
  "className"
>) {
  const { items, ids, onSelect } = countProps;
  const fit = itemFit(items);
  const classes = FIT_CLASSES[fit];
  return (
    <div className="@container/cell relative">
      <div className="flex min-h-12 flex-col items-center gap-0.5 py-0.5 text-xs leading-4">
        <span aria-hidden className="@[5.5rem]/cell:hidden">
          {level.mark}
        </span>
        <span
          className="sr-only text-center wrap-anywhere @[5.5rem]/cell:not-sr-only"
          id={ids.level}
        >
          {level.label}
        </span>
        {classes && (
          <div
            className={cn("max-w-full gap-0.5", classes.items)}
            data-slot="risk-matrix-items"
          >
            {items.map((item) => (
              <Item
                key={item.id}
                describedBy={`${ids.place} ${ids.level}`}
                item={item}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
        {fit !== "none" && fit !== "one" && (
          <Count {...countProps} className={classes?.count} />
        )}
      </div>
    </div>
  );
}

/** The fill of a level, or the neutral one. In forced colours an outline takes its place. */
const fillOf = (level: number | undefined, count: number) => ({
  className: cn(
    "forced-colors:outline",
    level === undefined ? "bg-muted" : FILL
  ),
  style:
    level === undefined
      ? undefined
      : ({ "--risk-level": levelColor(level, count) } as React.CSSProperties),
});

/** Brings an item that gets the focus by keyboard out from under the sticky labels. */
function revealFocused(event: React.FocusEvent<HTMLElement>) {
  const { currentTarget: scroller, target } = event;
  // React also sends the focus events of a count's list, which is elsewhere on
  // the page. A click must not move the item: it would miss it.
  if (target === scroller || !scroller.contains(target)) return;
  if (!target.matches(":focus-visible")) return;
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/**
 * Items on a grid of two scales, such as severity by likelihood. Each cell has
 * a level, and shows its items or, when they don't fit, their count, which
 * opens a list. Items without a cell are listed under the matrix.
 */
function RiskMatrix<T extends RiskMatrixItem = RiskMatrixItem>({
  yAxis,
  xAxis,
  levels,
  cells,
  items,
  onSelect,
  labels: labelsProp,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: RiskMatrixProps<T>) {
  const id = React.useId();
  const labels = { ...DEFAULT_LABELS, ...defined(labelsProp) };
  const { ys, xs, grid, outside } = layOut({
    yValues: yAxis.values,
    xValues: xAxis.values,
    levels,
    cells,
    items,
  });
  const noLevel = { label: labels.noLevel, mark: NO_LEVEL_MARK };
  const places = grid.flat();
  const name = { "aria-label": ariaLabel, "aria-labelledby": ariaLabelledby };
  const yTitle = `${id}-yt`;
  const xTitle = `${id}-xt`;
  const corner = "bg-background sticky start-0 z-10";

  const legend = levels.map(({ mark, label }, index) => ({
    mark,
    text: label,
    ...fillOf(index, levels.length),
  }));
  if (places.some(({ level }) => level === undefined)) {
    legend.push({ mark: NO_LEVEL_MARK, text: labels.noLevel, ...fillOf(undefined, 0) });
  }
  // A cell shows its count at some width: whether it does now, only CSS knows.
  if (places.some((place) => !["none", "one"].includes(itemFit(place.items)))) {
    legend.push({
      mark: labels.countMark,
      text: labels.count,
      className: "border-foreground bg-foreground text-background rounded-full border leading-[1.375rem]",
      style: undefined,
    });
  }

  const rows = ys.map((y, yi) => (
    <tr key={y.id}>
      <th
        className={cn(
          corner,
          "pe-1 text-start text-xs font-normal wrap-anywhere hyphens-auto"
        )}
        id={`${id}-y${yi}`}
        scope="row"
      >
        {y.label}
      </th>
      {grid[yi]?.map((place, xi) => {
        const level =
          (place.level === undefined ? undefined : levels[place.level]) ??
          noLevel;
        const key = `${yi}-${xi}`;
        return (
          <td
            key={xs[xi]?.id}
            headers={`${id}-y${yi} ${id}-x${xi}`}
            {...fillOf(place.level, levels.length)}
          >
            <CellContent
              heading={
                <>
                  {yAxis.title} <b className="font-medium">{y.label}</b>
                  {" · "}
                  {xAxis.title} <b className="font-medium">{xs[xi]?.label}</b>
                  {" · "}
                  {level.label}
                </>
              }
              ids={{
                place: `${yTitle} ${id}-y${yi} ${xTitle} ${id}-x${xi}`,
                level: `${id}-l${key}`,
                count: `${id}-c${key}`,
              }}
              items={place.items}
              label={labels.items(place.items.length)}
              level={level}
              onSelect={onSelect}
            />
          </td>
        );
      })}
    </tr>
  ));

  return (
    <div
      className={cn(
        "@container/risk-matrix text-foreground flex w-full flex-col gap-3 text-sm",
        className
      )}
      data-slot="risk-matrix"
    >
      {places.length > 0 && (
        <>
          {/* The scroller runs against the page's direction, so it opens at the
              high end without a script; the div in it turns the direction back.
              The nearest `dir` counts: `rtl:` also matches a left-to-right block
              in a right-to-left page, and Next.js's CSS build turns `:dir()`
              into a list of languages. */}
          <div
            {...name}
            className={cn(
              "isolate overflow-x-auto [direction:rtl]",
              "[&:is([dir=rtl]_*):not([dir=rtl]_[dir=ltr]_*)]:[direction:ltr]",
              "[--risk-labels:4.5rem]",
              xs.length > 5
                ? "@5xl/risk-matrix:[--risk-labels:8rem]"
                : "@xl/risk-matrix:[--risk-labels:8rem]",
              "[scroll-padding-inline-end:calc(var(--risk-labels)+4px)]",
              FOCUS
            )}
            data-slot="risk-matrix-scroller"
            onFocus={revealFocused}
            role="group"
            tabIndex={0}
          >
            <div
              // The space at the end is for the outline of an item in the last column.
              className="[direction:ltr] pe-px [&:is([dir=rtl]_*):not([dir=rtl]_[dir=ltr]_*)]:[direction:rtl]"
              style={{
                minWidth: `calc(var(--risk-labels) + ${xs.length * 1.625}rem + ${xs.length + 3}px)`,
              }}
            >
              <table
                {...name}
                className="w-full table-fixed border-separate border-spacing-px [&_td]:p-0 [&_td]:align-top"
              >
                <colgroup>
                  <col className="w-(--risk-labels)" />
                  {xs.map((x) => (
                    <col key={x.id} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <td colSpan={xs.length + 1}>
                      <span
                        className="sticky start-0 inline-block max-w-[calc(100cqw-4px)] pb-1 text-xs font-medium wrap-anywhere"
                        id={yTitle}
                      >
                        {yAxis.title}
                      </span>
                    </td>
                  </tr>
                </thead>
                <tbody>{rows.reverse()}</tbody>
                <tfoot>
                  <tr>
                    <td className={corner} />
                    {xs.map((x, xi) => (
                      <th
                        key={x.id}
                        className="p-0 align-top text-xs leading-[0.8125rem] font-normal"
                        id={`${id}-x${xi}`}
                        scope="col"
                        title={x.label}
                      >
                        <div className="@container/label flex justify-center">
                          <span className="max-h-32 max-w-full overflow-hidden py-1 wrap-anywhere hyphens-auto [writing-mode:vertical-rl] @[5.5rem]/label:max-h-none @[5.5rem]/label:[writing-mode:horizontal-tb]">
                            {x.label}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <td className={corner} />
                    <td className="text-center" colSpan={xs.length}>
                      <span
                        className="sticky start-(--risk-labels) end-0 inline-block max-w-[calc(100cqw-var(--risk-labels)-4px)] text-xs font-medium wrap-anywhere"
                        id={xTitle}
                      >
                        {xAxis.title}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          <ul
            className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
            data-slot="risk-matrix-legend"
          >
            {legend.map(({ mark, text, className: markClass, style }, index) => (
              <li key={index} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn(
                    "min-w-6 shrink-0 px-1 text-center leading-5",
                    markClass
                  )}
                  style={style}
                >
                  {mark}
                </span>
                <span className="wrap-anywhere">{text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {outside.length > 0 && (
        <div data-slot="risk-matrix-outside">
          <p className="pb-1 font-medium" id={`${id}-outside`}>
            {labels.outside}
          </p>
          <ItemList
            aria-labelledby={`${id}-outside`}
            items={outside}
            onSelect={onSelect}
          />
        </div>
      )}
    </div>
  );
}

export { RiskMatrix };
