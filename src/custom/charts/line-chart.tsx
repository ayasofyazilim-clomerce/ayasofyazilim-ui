"use client";

import * as React from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Customized,
  Line,
  XAxis,
  YAxis,
  type YAxisProps,
} from "recharts";

import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@ayasofyazilim-clomerce/ui/components/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@ayasofyazilim-clomerce/ui/components/table";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

import type { EmptyConfig } from ".";
import { CardClassNames, ChartCard } from "./chart-card";
import {
  HitArea,
  LABEL_HEIGHT,
  Marks,
  type MarkLine,
} from "./line-chart-marks.internal";
import { buildChartData, type Reading } from "./line-chart-rows.internal";
import { timeTicks, type TickUnit } from "./line-chart-ticks.internal";

/** A reading: `x` is a `Date`, milliseconds or an ISO string (`2026-07-03` is that day), `y: null` a missing value. */
export type LineChartPoint = { x: string | number | Date; y: number | null };
export type LineChartBandPoint = {
  x: string | number | Date;
  min: number | null;
  max: number | null;
};
export type LineChartLine<P extends LineChartPoint = LineChartPoint> = {
  /** Unique among the lines. */
  key: string;
  label: string;
  points: P[];
  /** Any CSS colour, used as it is. By default the theme's chart colours, darkened or lightened to stand out. */
  color?: string;
};
export type LineChartBand = { label: string; points: LineChartBandPoint[] };
export type LineChartView = "chart" | "table";

export type LineChartLabels = {
  showTable: string;
  showChart: string;
  date: string;
  lowest: string;
  highest: string;
  legend: string;
  /** Shown in the table where a line has no reading. */
  missing: string;
};

const DEFAULT_LABELS: LineChartLabels = {
  showTable: "Show as table",
  showChart: "Show as chart",
  date: "Date",
  lowest: "lowest",
  highest: "highest",
  legend: "Legend",
  missing: "–",
};

type PointRef<P> = { lineKey: string; point: P };

export type LineChartProps<P extends LineChartPoint = LineChartPoint> = {
  lines: LineChartLine<P>[];
  /** A filled range from a lowest to a highest value. */
  band?: LineChartBand;
  title?: React.ReactNode;
  description?: React.ReactNode;
  period?: React.ReactNode;
  footer?: React.ReactNode;
  caption?: React.ReactNode;
  /** Names the chart when it has no `title`. */
  "aria-label"?: string;
  /** Join a line, and the band, over a `null` value. True by default; false leaves a gap. */
  connectGaps?: boolean;
  /** The y axis. By default it covers the values, not from 0. */
  yDomain?: YAxisProps["domain"];
  /** The text of a number beside the y axis. */
  yAxisTickFormatter?: YAxisProps["tickFormatter"];
  yLabel?: string;
  valuePrefix?: string;
  valueSuffix?: string;
  /** The text of a number; prefix and suffix go around it. */
  formatValue?: (value: number) => string;
  /** The text of a date in the tooltip and the table. Format it in the same `timeZone`. */
  formatX?: (date: Date) => string;
  /** The text of a date under the x axis. Format it in the same `timeZone`. */
  xAxisTickFormatter?: (date: Date, index: number) => string;
  locale?: string;
  /** IANA time zone of the ticks, the texts and the dates without a time. By default the browser's. */
  timeZone?: string;
  /** Each line's name at its end, from 480 px of width. True by default. */
  lineLabels?: boolean;
  /** True by default. When false it still shows if lines can't otherwise be named or brought back. */
  showLegend?: boolean;
  defaultHiddenKeys?: string[];
  /** Makes each reading a target: a click in the chart, a button in the table. */
  onPointClick?: (ref: PointRef<P>) => void;
  /** Draws a reading's table cell, e.g. a link. `text` is the formatted value. */
  renderTableCell?: (ref: PointRef<P> & { text: string }) => React.ReactNode;
  defaultView?: LineChartView;
  /** The "Show as table" button. True by default. */
  showViewSwitch?: boolean;
  labels?: Partial<LineChartLabels>;
  classNames?: {
    chart?: {
      container?: string;
      legend?: string;
      table?: string;
    };
    card?: CardClassNames;
  };
  /** Passed to `ChartContainer`: milliseconds to wait before the chart redraws while its container resizes. */
  resizeDelay?: number;
} & EmptyConfig;

const COLORS = 5;
// The first is solid. Lines 6 to 10 repeat the colours with the next dash, and so on: 25 different pairs.
const DASHES = ["", "6 3", "2 3", "9 3 2 3", "12 4"];

const lineColor = (i: number) =>
  `color-mix(in oklab, var(--chart-${(i % COLORS) + 1}) var(--line-chart-share, 65%), var(--foreground))`;
const lineDash = (i: number) =>
  DASHES[(i + Math.floor(i / COLORS)) % DASHES.length]!;

/** Pixels below which the ends of the lines have no names. */
const NARROW = 480;

function Swatch({ line }: { line?: Pick<MarkLine, "color" | "dash"> }) {
  return (
    <svg aria-hidden width={20} height={10} className="shrink-0">
      {line ? (
        <path
          d="M0 5H20"
          strokeWidth={2}
          strokeDasharray={line.dash || undefined}
          style={{ stroke: line.color }}
        />
      ) : (
        <rect
          x={0.5}
          y={0.5}
          width={19}
          height={9}
          className="fill-muted-foreground/15 stroke-muted-foreground"
        />
      )}
    </svg>
  );
}

function useSize() {
  const [element, ref] = React.useState<HTMLDivElement | null>(null);
  const [size, setSize] = React.useState({ width: 640, height: 360 });
  React.useEffect(() => {
    if (!element) return;
    const read = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      if (width && height)
        setSize((old) =>
          old.width === width && old.height === height
            ? old
            : { width, height },
        );
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [ref, size] as const;
}

function tickFormat(
  unit: TickUnit,
  ticks: number[],
  withTime: boolean,
  locale: string | undefined,
  timeZone: string | undefined,
) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone, ...options });
  const year = format({ year: "numeric" });
  const oneYear =
    !ticks.length || year.format(ticks[0]) === year.format(ticks.at(-1));
  if (unit === "year") return year;
  if (unit === "month")
    return format({ month: "short", year: oneYear ? undefined : "numeric" });
  const date: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (unit === "day" || !withTime) return format(date);
  const day = format(date);
  const time: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  };
  return format(
    day.format(ticks[0]) === day.format(ticks.at(-1))
      ? time
      : { ...date, ...time },
  );
}

export function LineChart<P extends LineChartPoint = LineChartPoint>({
  lines,
  band,
  title,
  description,
  period,
  footer,
  caption,
  "aria-label": ariaLabel,
  connectGaps = true,
  yDomain = ["auto", "auto"],
  yAxisTickFormatter,
  yLabel,
  valuePrefix = "",
  valueSuffix = "",
  formatValue,
  formatX,
  xAxisTickFormatter,
  locale,
  timeZone,
  lineLabels = true,
  showLegend = true,
  defaultHiddenKeys,
  onPointClick,
  renderTableCell,
  defaultView = "chart",
  showViewSwitch = true,
  labels: labelProps,
  classNames,
  emptyState,
  resizeDelay,
}: LineChartProps<P>) {
  const labels = { ...DEFAULT_LABELS, ...labelProps };
  const id = React.useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const captionId = `${id}-caption`;

  const data = React.useMemo(
    () => buildChartData(lines, band, timeZone),
    [lines, band, timeZone],
  );
  const [hidden, setHidden] = React.useState(
    () => new Set(defaultHiddenKeys ?? []),
  );
  const [bandHidden, setBandHidden] = React.useState(false);
  const [view, setView] = React.useState<LineChartView>(defaultView);
  // After the focus leaves, recharts would keep its tooltip, cursor and active dots.
  const [closed, setClosed] = React.useState(false);
  // It closes a moment after the blur: removed at once, its nodes go while `body` has the focus, and a dialog takes the
  // focus back.
  const closing = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const open = () => {
    clearTimeout(closing.current);
    setClosed(false);
  };
  const [boxRef, size] = useSize();
  // Recharts takes the y axis' width as a number, so `Marks` reports how wide the widest tick text is.
  const [tickWidth, setTickWidth] = React.useState(0);
  // Recharts selects its own date, at first the first one, when the chart takes the focus. After a press, the date
  // there is wanted instead, so this keeps where the pointer went down.
  const pointer = React.useRef<{ clientX: number; clientY: number }>(null);
  const chartRef = React.useRef<React.ComponentRef<typeof ComposedChart>>(null);
  const followPointer = () => {
    // Inner parts of recharts: should an update drop them, the arrow keys only start from recharts' own date.
    const chart = chartRef.current;
    const index = chart?.state?.activeTooltipIndex;
    if (chart?.state?.isTooltipActive && index !== undefined)
      chart.accessibilityManager?.setIndex?.(index);
  };
  React.useEffect(() => {
    // A press that ends in no click leaves its position kept; a key, such as the next Tab, drops it.
    const end = () => (pointer.current = null);
    window.addEventListener("keydown", end, true);
    return () => {
      window.removeEventListener("keydown", end, true);
      clearTimeout(closing.current);
    };
  }, []);

  const marks: MarkLine[] = lines.map((line, i) => ({
    id: `l${i}`,
    label: line.label,
    color: line.color ?? lineColor(i),
    dash: lineDash(i),
    hidden: hidden.has(line.key),
    readings: data.series[i]!,
  }));

  // Kept: the table writes thousands of numbers, and a new formatter for each one doubles its time.
  const formats = React.useMemo(() => new Map<string, Intl.NumberFormat>(), []);
  // Three decimals, and more where the values are so small or close that they would read alike.
  const number = (value: number) => {
    const size = Math.abs(value);
    const digits = Math.max(
      3,
      Math.ceil(-Math.log10(data.span)) + 3,
      size > 0 && size < 1 ? Math.ceil(-Math.log10(size)) + 2 : 0,
    );
    const key = `${locale} ${digits}`;
    let format = formats.get(key);
    if (!format)
      formats.set(
        key,
        (format = new Intl.NumberFormat(locale, {
          maximumFractionDigits: Math.min(digits, 20),
        })),
      );
    return format.format(value);
  };
  const text = (value: number) =>
    `${valuePrefix}${formatValue ? formatValue(value) : number(value)}${valueSuffix}`;
  const dateFormat = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone,
        dateStyle: "medium",
        timeStyle: data.withTime ? "short" : undefined,
      }),
    [locale, timeZone, data.withTime],
  );
  const dateText = (t: number) =>
    formatX ? formatX(new Date(t)) : dateFormat.format(t);

  // Recharts gives each word of a text that is too long its own line, and a tick has room for one.
  const yText = (value: number, i: number) =>
    String(
      yAxisTickFormatter ? yAxisTickFormatter(value, i) : number(value),
    ).replace(/[ \f\n\r\t\v\u2028\u2029]+/g, "\u00a0");

  const narrow = size.width < NARROW;
  const endLabels = lineLabels && !narrow;
  const longest = Math.max(0, ...lines.map((line) => line.label.length));
  const nameRoom = endLabels
    ? Math.min(size.width * 0.3, longest * 7 + 20)
    : 12;
  // What the x axis and the margins leave of the box.
  const plotHeight = size.height - 38;
  const legend =
    showLegend ||
    !!defaultHiddenKeys?.length ||
    (lineLabels && (narrow || lines.length * LABEL_HEIGHT > plotHeight));

  const labelRoom = yLabel ? 20 : 0;
  const yWidth = Math.max(
    52 + labelRoom,
    Math.min(Math.ceil(tickWidth) + 14 + labelRoom, size.width / 2),
  );
  const first = data.rows[0]?.x;
  const last = data.rows.at(-1)?.x;
  const tickCount = Math.max(
    2,
    Math.floor((size.width - yWidth - nameRoom) / 72),
  );
  const { ticks, unit } = React.useMemo(
    () =>
      first === undefined
        ? { ticks: [], unit: "day" as const }
        : timeTicks(first, last!, tickCount, timeZone),
    [first, last, tickCount, timeZone],
  );
  const axisFormat = tickFormat(unit, ticks, data.withTime, locale, timeZone);
  const xText = (t: number, i: number) =>
    xAxisTickFormatter
      ? xAxisTickFormatter(new Date(t), i)
      : axisFormat.format(t);
  // Half of the last date's text may stand right of the plot: about 3.5 px a character.
  const lastText = ticks.length ? xText(ticks.at(-1)!, ticks.length - 1) : "";
  const margin = {
    top: 8,
    bottom: 0,
    left: 0,
    right: Math.max(
      nameRoom,
      Math.min(Math.ceil(lastText.length * 3.5) + 4, size.width / 4),
    ),
  };

  const named = title
    ? { "aria-labelledby": titleId }
    : { "aria-label": ariaLabel };
  const described =
    [description && descriptionId, caption && captionId]
      .filter(Boolean)
      .join(" ") || undefined;
  const table = view === "table" && !data.empty;
  // Left out, not `undefined`, while open: recharts reads an explicit `undefined` as "no dot".
  const activeDot = closed ? { activeDot: false } : {};

  const toggle = (key: string) =>
    setHidden((old) => {
      const next = new Set(old);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <ChartCard
      title={title ? <span id={titleId}>{title}</span> : undefined}
      description={
        description ? <span id={descriptionId}>{description}</span> : undefined
      }
      period={period}
      footer={footer}
      // Else a grid, flex or dialog parent gives the card its content's width, such as a wide table's.
      classNames={{
        ...classNames?.card,
        container: cn("max-w-full min-w-0", classNames?.card?.container),
      }}
      emptyState={data.empty ? emptyState : undefined}
    >
      <div className="flex min-w-0 flex-col gap-2 pb-4 [--line-chart-share:65%] dark:[--line-chart-share:75%]">
        {showViewSwitch && !data.empty && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-end print:hidden"
            onClick={() => setView(table ? "chart" : "table")}
          >
            {table ? labels.showChart : labels.showTable}
          </Button>
        )}
        {table ? (
          <DataTable
            data={data}
            lines={lines}
            marks={marks}
            band={band}
            labels={labels}
            named={named}
            text={text}
            dateText={dateText}
            onPointClick={onPointClick}
            renderTableCell={renderTableCell}
            className={classNames?.chart?.table}
          />
        ) : (
          <>
            <div
              ref={boxRef}
              onFocus={(event) => {
                open();
                // Runs after recharts' own handler. Recharts hears the press again as a move, and takes the date there;
                // beside the dates it shows none.
                if (pointer.current)
                  event.target.dispatchEvent(
                    new MouseEvent("mousemove", {
                      ...pointer.current,
                      bubbles: true,
                    }),
                  );
              }}
              onPointerMove={open}
              onPointerDown={({ clientX, clientY }) =>
                (pointer.current = { clientX, clientY })
              }
              // A tap takes the focus only after the pointer is up, so the click ends it, not the release.
              onClick={() => (pointer.current = null)}
              onPointerCancel={() => (pointer.current = null)}
              onKeyDownCapture={followPointer}
              onBlur={() => {
                // Recharts would otherwise give its own date to a window that gets the focus back.
                followPointer();
                clearTimeout(closing.current);
                closing.current = setTimeout(() => setClosed(true));
                pointer.current = null;
              }}
            >
              <ChartContainer
                config={{}}
                resizeDelay={resizeDelay}
                className={cn(
                  "min-h-64 w-full [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-solid [&_.recharts-surface:focus-visible]:outline-ring",
                  // In a right-to-left page SVG text anchors flip, and the y axis texts would lie on the plot.
                  "[&_.recharts-surface]:[direction:ltr]",
                  classNames?.chart?.container,
                )}
              >
                <ComposedChart
                  ref={chartRef}
                  accessibilityLayer
                  data={data.rows}
                  margin={margin}
                  role="img"
                  {...named}
                  aria-describedby={described}
                >
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="x"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    ticks={ticks}
                    interval={0}
                    tickMargin={4}
                    tickFormatter={xText}
                  />
                  <YAxis
                    domain={yDomain}
                    includeHidden
                    width={yWidth}
                    tickFormatter={yText}
                    label={
                      yLabel
                        ? {
                            value: yLabel,
                            angle: -90,
                            position: "insideLeft",
                            style: { textAnchor: "middle" },
                          }
                        : undefined
                    }
                  />
                  <ChartTooltip
                    active={closed ? false : undefined}
                    isAnimationActive={false}
                    content={
                      <ChartTooltipContent
                        labelFormatter={(_, payload) =>
                          payload[0] && dateText(payload[0].payload.x)
                        }
                        formatter={(value, name, item) => (
                          <>
                            <Swatch
                              line={marks.find((m) => m.id === item.dataKey)}
                            />
                            <span className="text-muted-foreground">
                              {name}
                            </span>
                            <span className="text-foreground ml-auto pl-2 font-mono font-medium tabular-nums">
                              {Array.isArray(value)
                                ? `${text(Number(value[0]))} – ${text(Number(value[1]))}`
                                : text(Number(value))}
                            </span>
                          </>
                        )}
                      />
                    }
                  />
                  {/* The band and the lines here give scale, tooltip and keys; `Marks` draws them, each from its own
                      points. `fill="none"` also hides the dot recharts draws when there is a single date. */}
                  {band && (
                    <Area
                      dataKey="band"
                      name={band.label}
                      stroke="var(--muted-foreground)"
                      strokeOpacity={0}
                      fill="none"
                      dot={false}
                      {...activeDot}
                      hide={bandHidden}
                      isAnimationActive={false}
                    />
                  )}
                  <Customized
                    component={
                      <Marks
                        lines={marks}
                        band={band && !bandHidden ? data.band : null}
                        connectGaps={connectGaps}
                        lineLabels={endLabels}
                        onTickWidth={setTickWidth}
                      />
                    }
                  />
                  {marks.map((mark) => (
                    <Line
                      key={mark.id}
                      dataKey={mark.id}
                      name={mark.label}
                      stroke={mark.color}
                      strokeOpacity={0}
                      fill="none"
                      dot={false}
                      {...activeDot}
                      hide={mark.hidden}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}
                  {onPointClick && (
                    <Customized
                      component={
                        <HitArea
                          lines={marks}
                          onHit={(i, reading) =>
                            onPointClick({
                              lineKey: lines[i]!.key,
                              point: reading.point as P,
                            })
                          }
                        />
                      }
                    />
                  )}
                </ComposedChart>
              </ChartContainer>
            </div>
            {legend && !data.empty && (
              <div
                role="group"
                aria-label={labels.legend}
                className={cn(
                  "flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs",
                  classNames?.chart?.legend,
                )}
              >
                {band && (
                  <LegendButton
                    label={band.label}
                    pressed={!bandHidden}
                    onClick={() => setBandHidden((old) => !old)}
                  />
                )}
                {marks.map((mark, i) => (
                  <LegendButton
                    key={mark.id}
                    line={mark}
                    label={mark.label}
                    pressed={!mark.hidden}
                    onClick={() => toggle(lines[i]!.key)}
                  />
                ))}
              </div>
            )}
          </>
        )}
        {caption && (
          <p id={captionId} className="text-muted-foreground text-xs">
            {caption}
          </p>
        )}
      </div>
    </ChartCard>
  );
}

function LegendButton({
  line,
  label,
  pressed,
  onClick,
}: {
  line?: MarkLine;
  label: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "focus-visible:ring-ring/50 flex min-h-6 items-center gap-1.5 rounded-sm px-1 outline-none focus-visible:ring-[3px]",
        !pressed && "text-muted-foreground line-through",
      )}
    >
      <span className={cn("flex", !pressed && "opacity-40")}>
        <Swatch line={line} />
      </span>
      {label}
    </button>
  );
}

function DataTable<P extends LineChartPoint>({
  data,
  lines,
  marks,
  band,
  labels,
  named,
  text,
  dateText,
  onPointClick,
  renderTableCell,
  className,
}: {
  data: ReturnType<typeof buildChartData<P>>;
  lines: LineChartLine<P>[];
  marks: MarkLine[];
  band: LineChartBand | undefined;
  labels: LineChartLabels;
  named: React.AriaAttributes;
  text: (value: number) => string;
  dateText: (t: number) => string;
  onPointClick: LineChartProps<P>["onPointClick"];
  renderTableCell: LineChartProps<P>["renderTableCell"];
  className?: string;
}) {
  const readings = React.useMemo(
    () =>
      data.series.map(
        (series) => new Map<number, Reading<P>>(series.map((r) => [r.t, r])),
      ),
    [data],
  );

  const cell = (i: number, t: number, date: string) => {
    const reading = readings[i]!.get(t);
    if (!reading || reading.v === null) return labels.missing;
    const value = text(reading.v);
    const ref = { lineKey: lines[i]!.key, point: reading.point };
    if (renderTableCell) return renderTableCell({ ...ref, text: value });
    if (!onPointClick) return value;
    return (
      <button
        type="button"
        aria-label={`${lines[i]!.label}, ${date}, ${value}`}
        className="focus-visible:ring-ring/50 min-h-6 rounded-sm underline underline-offset-2 outline-none focus-visible:ring-[3px]"
        onClick={() => onPointClick(ref)}
      >
        {value}
      </button>
    );
  };

  return (
    // The box scrolls and takes the focus, so it can be read with the keyboard. In print it shows every row.
    <div
      role="region"
      {...named}
      tabIndex={0}
      className={cn(
        "focus-visible:ring-ring/50 max-h-96 overflow-auto rounded-md border outline-none focus-visible:ring-[3px] print:max-h-none print:overflow-visible",
        className,
      )}
    >
      <Table
        wrap={false}
        className="tabular-nums print:text-[10px] print:[&_td]:px-1 print:[&_td]:whitespace-normal print:[&_th]:px-1 print:[&_tbody_th]:whitespace-nowrap print:[&_th]:whitespace-normal"
      >
        <TableHeader className="[&_th]:bg-card [&_th]:sticky [&_th]:top-0 print:[&_th]:static">
          <TableRow>
            <TableHead scope="col">{labels.date}</TableHead>
            {marks.map((mark) => (
              <TableHead key={mark.id} scope="col">
                <span className="flex items-center gap-1.5">
                  <Swatch line={mark} />
                  {mark.label}
                </span>
              </TableHead>
            ))}
            {band && (
              <>
                <TableHead scope="col">{`${band.label}, ${labels.lowest}`}</TableHead>
                <TableHead scope="col">{`${band.label}, ${labels.highest}`}</TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.rows.map((row) => {
            const date = dateText(row.x);
            return (
              <TableRow key={row.x} className="break-inside-avoid">
                <TableHead scope="row" className="font-normal">
                  {date}
                </TableHead>
                {lines.map((line, i) => (
                  <TableCell key={line.key}>{cell(i, row.x, date)}</TableCell>
                ))}
                {band && (
                  <>
                    <TableCell>
                      {row.band ? text(row.band[0]) : labels.missing}
                    </TableCell>
                    <TableCell>
                      {row.band ? text(row.band[1]) : labels.missing}
                    </TableCell>
                  </>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
