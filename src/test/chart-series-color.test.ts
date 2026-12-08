import { chartSeriesColor } from "@ayasofyazilim-clomerce/ui/lib/chart-series-color";

describe("chartSeriesColor", () => {
  it("keeps a configured colour", () => {
    expect(chartSeriesColor("red", "sales", 0)).toBe("red");
  });

  it("falls back to the series colour variable, then the chart colour", () => {
    expect(chartSeriesColor(undefined, "sales", 0)).toBe(
      "var(--color-sales, var(--chart-1))",
    );
    expect(chartSeriesColor(undefined, "x", 1)).toBe(
      "var(--color-x, var(--chart-2))",
    );
  });

  it("cycles through the five chart colours", () => {
    expect(chartSeriesColor(undefined, "x", 5)).toBe(
      "var(--color-x, var(--chart-1))",
    );
  });

  it("treats an empty colour as missing", () => {
    expect(chartSeriesColor("", "x", 2)).toBe("var(--color-x, var(--chart-3))");
  });

  it("skips the key variable when the key is not a CSS identifier", () => {
    expect(chartSeriesColor(undefined, "Net revenue", 1)).toBe(
      "var(--chart-2)",
    );
    expect(chartSeriesColor(undefined, "a.b", 0)).toBe("var(--chart-1)");
  });
});
