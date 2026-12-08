const CHART_COLOR_COUNT = 5;

/**
 * The fill/stroke for a chart series: its configured colour, or the series'
 * `--color-<key>` variable, falling back to the theme's `--chart-1..5` colours
 * (cycled by the series' index).
 */
export function chartSeriesColor(
  color: string | undefined,
  key: string,
  index: number,
): string {
  if (color) return color;
  const fallback = `var(--chart-${(index % CHART_COLOR_COUNT) + 1})`;
  // A key that is not a CSS identifier (a space, a dot) makes an invalid var() name.
  return /^[\w-]+$/.test(key) ? `var(--color-${key}, ${fallback})` : fallback;
}
