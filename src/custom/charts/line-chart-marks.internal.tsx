import * as React from "react";
import { Curve } from "recharts";

import type { BandReading, Reading } from "./line-chart-rows.internal";

export const LABEL_HEIGHT = 16;
/** Pixels on screen within which a click opens a reading: a target of 24 px. */
const HIT_RADIUS = 12;
const DOT_RADIUS = 2.5;

export type MarkLine = {
  id: string;
  label: string;
  color: string;
  dash: string;
  hidden: boolean;
  readings: Reading<unknown>[];
};

/** What recharts hands to a `Customized` component, as far as this layer reads it. */
type Axis = { scale: { domain(): unknown[]; range(): number[] } };
export type PlotProps = {
  xAxisMap?: Record<string, Axis>;
  yAxisMap?: Record<string, Axis>;
  offset?: { top: number; left: number; width: number; height: number };
  width?: number;
};

// Both axes are linear, so a position needs only four numbers; unlike recharts' scale functions, which are new on
// every render, numbers let a line's path be memoised.
type Frame = {
  d0: number;
  d1: number;
  r0: number;
  r1: number;
  e0: number;
  e1: number;
  s0: number;
  s1: number;
};

const linear = (v: number, d0: number, d1: number, r0: number, r1: number) =>
  d0 === d1 ? (r0 + r1) / 2 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
const px = (f: Frame, t: number) => linear(t, f.d0, f.d1, f.r0, f.r1);
const py = (f: Frame, v: number) => linear(v, f.e0, f.e1, f.s0, f.s1);

function frameOf({ xAxisMap, yAxisMap }: PlotProps): Frame | null {
  const x = Object.values(xAxisMap ?? {})[0]?.scale;
  const y = Object.values(yAxisMap ?? {})[0]?.scale;
  if (!x || !y) return null;
  const [d, r, e, s] = [x.domain(), x.range(), y.domain(), y.range()];
  const frame = {
    d0: Number(d[0]),
    d1: Number(d.at(-1)),
    r0: r[0]!,
    r1: r.at(-1)!,
    e0: Number(e[0]),
    e1: Number(e.at(-1)),
    s0: s[0]!,
    s1: s.at(-1)!,
  };
  return Object.values(frame).every(Number.isFinite) ? frame : null;
}

type PathProps = Frame & { connectGaps: boolean };

const BandPath = React.memo(function BandPath({
  readings,
  connectGaps,
  ...f
}: PathProps & { readings: BandReading[] }) {
  const at = (end: "min" | "max") =>
    readings.map((r) => ({
      x: px(f, r.t),
      y: (r[end] === null ? null : py(f, r[end])) as number,
    }));
  return (
    <Curve
      data-line-chart="band"
      type="linear"
      layout="horizontal"
      points={at("max")}
      baseLine={at("min")}
      connectNulls={connectGaps}
      className="fill-muted-foreground/15 stroke-muted-foreground"
      strokeWidth={1}
    />
  );
});

const LinePath = React.memo(function LinePath({
  readings,
  color,
  dash,
  connectGaps,
  ...f
}: PathProps & Pick<MarkLine, "readings" | "color" | "dash">) {
  const points = readings.map((r) => ({
    x: px(f, r.t),
    y: (r.v === null ? null : py(f, r.v)) as number,
  }));
  // One path for all dots of a line: hundreds of readings cost one element.
  const dots = points
    .filter((p) => p.y !== null)
    .map(
      (p) =>
        `M${p.x - DOT_RADIUS},${p.y}a${DOT_RADIUS},${DOT_RADIUS} 0 1,0 ${2 * DOT_RADIUS},0a${DOT_RADIUS},${DOT_RADIUS} 0 1,0 ${-2 * DOT_RADIUS},0`,
    )
    .join("");
  return (
    <g>
      <Curve
        data-line-chart="line"
        type="linear"
        points={points}
        connectNulls={connectGaps}
        fill="none"
        strokeWidth={2}
        strokeDasharray={dash || undefined}
        style={{ stroke: color }}
      />
      <path data-line-chart="dots" d={dots} style={{ fill: color }} />
    </g>
  );
});

/**
 * Centres for labels that want to stand at `ys`, in the same order: labels that would touch move apart in order of
 * height and all stay between `top` and `bottom`. The caller passes no more labels than fit.
 */
export function placeLabels(
  ys: number[],
  top: number,
  bottom: number,
  height: number,
): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!);
  const placed = [...ys];
  let edge = top + height / 2;
  for (const i of order) {
    placed[i] = Math.max(ys[i]!, edge);
    edge = placed[i]! + height;
  }
  edge = bottom - height / 2;
  for (const i of order.reverse()) {
    placed[i] = Math.min(placed[i]!, edge);
    edge = placed[i]! - height;
  }
  return placed;
}

function EndLabels({
  frame,
  lines,
  offset,
  width,
}: {
  frame: Frame;
  lines: MarkLine[];
  offset: NonNullable<PlotProps["offset"]>;
  width: number;
}) {
  const right = offset.left + offset.width;
  const ends = lines
    .flatMap((line) => {
      const last = line.readings.filter((r) => r.v !== null).at(-1);
      if (line.hidden || !last) return [];
      const x = px(frame, last.t);
      // A name stands beside its line's own reading at the last date, which is mid-plot when there is only one
      // date; every other name stands at the right of the plot.
      const at = last.t === frame.d1 ? x : right;
      return [{ line, x, at, y: py(frame, last.v!) }];
    })
    .slice(0, Math.floor(offset.height / LABEL_HEIGHT));
  const placed = placeLabels(
    ends.map((end) => end.y),
    offset.top,
    offset.top + offset.height,
    LABEL_HEIGHT,
  );
  return ends.map((end, i) => {
    const y = placed[i]!;
    const left = end.at + 12;
    return (
      <g key={end.line.id} data-line-chart="label">
        {(end.x < end.at - 1 || Math.abs(y - end.y) > 1) && (
          <path
            data-line-chart="leader"
            d={`M${end.x},${end.y}L${end.at + 4},${y}H${left - 2}`}
            fill="none"
            strokeWidth={1}
            strokeDasharray={end.line.dash || undefined}
            style={{ stroke: end.line.color }}
          />
        )}
        <foreignObject
          x={left}
          y={y - LABEL_HEIGHT / 2}
          width={Math.max(0, width - left)}
          height={LABEL_HEIGHT}
        >
          <div
            className="text-foreground truncate text-xs leading-4"
            title={end.line.label}
          >
            {end.line.label}
          </div>
        </foreignObject>
      </g>
    );
  });
}

/**
 * The width of a tick's text on one line. Recharts breaks a text that is too long into a line per word, and the spaces
 * between are then not measured. Where nothing can be measured, 7 px a character.
 */
function textWidth(text: SVGTextElement): number {
  const spaces = Math.max(0, text.children.length - 1);
  return (
    (text.getComputedTextLength?.() ?? text.textContent!.length * 7) +
    spaces * 4
  );
}

/** The band, the lines with their dots and the names at the ends, each drawn from its own points. */
export function Marks({
  lines,
  band,
  connectGaps,
  lineLabels,
  onTickWidth,
  ...plot
}: PlotProps & {
  lines: MarkLine[];
  band: BandReading[] | null;
  connectGaps: boolean;
  lineLabels: boolean;
  /** Told the width of the widest text beside the y axis. */
  onTickWidth: (width: number) => void;
}) {
  const group = React.useRef<SVGGElement>(null);
  React.useLayoutEffect(() => {
    const texts =
      group.current?.ownerSVGElement?.querySelectorAll<SVGTextElement>(
        ".recharts-yAxis .recharts-cartesian-axis-tick-value",
      );
    if (texts?.length) onTickWidth(Math.max(...[...texts].map(textWidth)));
  });
  const frame = frameOf(plot);
  if (!frame) return null;
  return (
    <g ref={group}>
      {band && (
        <BandPath {...frame} readings={band} connectGaps={connectGaps} />
      )}
      {lines.map(
        (line) =>
          !line.hidden && (
            <LinePath
              key={line.id}
              {...frame}
              readings={line.readings}
              color={line.color}
              dash={line.dash}
              connectGaps={connectGaps}
            />
          ),
      )}
      {lineLabels && plot.offset && plot.width && (
        <EndLabels
          frame={frame}
          lines={lines}
          offset={plot.offset}
          width={plot.width}
        />
      )}
    </g>
  );
}

/** A transparent area over the plot that opens the reading under the pointer. */
export function HitArea({
  lines,
  onHit,
  ...plot
}: PlotProps & {
  lines: MarkLine[];
  onHit: (line: number, reading: Reading<unknown>) => void;
}) {
  const frame = frameOf(plot);
  const { offset } = plot;
  if (!frame || !offset) return null;

  const find = (event: React.MouseEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement!;
    const box = svg.getBoundingClientRect();
    // The drawing can be scaled on screen, while a delayed resize is pending.
    const scale = box.width / Number(svg.getAttribute("width")) || 1;
    const x = (event.clientX - box.left) / scale;
    const y = (event.clientY - box.top) / scale;
    let best: { line: number; reading: Reading<unknown> } | undefined;
    let distance = HIT_RADIUS / scale;
    lines.forEach((line, i) => {
      if (line.hidden) return;
      for (const reading of line.readings) {
        if (reading.v === null) continue;
        const found = Math.hypot(
          px(frame, reading.t) - x,
          py(frame, reading.v) - y,
        );
        if (found <= distance) {
          distance = found;
          best = { line: i, reading };
        }
      }
    });
    return best;
  };

  return (
    <rect
      data-line-chart="hit"
      x={offset.left - HIT_RADIUS}
      y={offset.top - HIT_RADIUS}
      width={offset.width + 2 * HIT_RADIUS}
      height={offset.height + 2 * HIT_RADIUS}
      fill="transparent"
      onPointerMove={(event) => {
        event.currentTarget.style.cursor = find(event) ? "pointer" : "";
      }}
      onClick={(event) => {
        const hit = find(event);
        if (hit) onHit(hit.line, hit.reading);
      }}
    />
  );
}
