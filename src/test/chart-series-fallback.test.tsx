import * as React from "react";
import { render, waitFor } from "@testing-library/react";
import { BarChart } from "../custom/charts/bar-chart";
import { RadarChart } from "../custom/charts/radar-chart";

// ResponsiveContainer measures its parent, which is 0x0 in jsdom, so give the chart a fixed size instead.
jest.mock("recharts", () => {
  const actual = jest.requireActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      React.cloneElement(children, { width: 500, height: 300 } as object),
  };
});

const data = [
  { month: "Jan", sales: 10, costs: 5 },
  { month: "Feb", sales: 20, costs: 8 },
  { month: "Mar", sales: 15, costs: 6 },
];
// No colours: the series must fall back to the theme's chart colours.
const emptyState = { icon: null, title: "No data", description: "" };
const config = { sales: { label: "Sales" }, costs: { label: "Costs" } };

describe("series without a configured colour", () => {
  it("bar-chart fills the second series with var(--chart-2)", async () => {
    const { container } = render(
      <BarChart
        data={data}
        config={config}
        xAxisKey="month"
        emptyState={emptyState}
      />,
    );
    const bars = container.querySelectorAll(".recharts-bar");
    expect(bars).toHaveLength(2);
    // The bars draw once recharts' entry animation has started.
    const paths = () =>
      [...bars].map((bar) => bar.querySelector(".recharts-bar-rectangle path"));
    await waitFor(() => expect(paths().every(Boolean)).toBe(true));
    const fills = paths().map((path) => path?.getAttribute("fill"));
    expect(fills).toEqual([
      "var(--color-sales, var(--chart-1))",
      "var(--color-costs, var(--chart-2))",
    ]);
  });

  it("radar-chart fills and strokes the second series with var(--chart-2)", () => {
    const { container } = render(
      <RadarChart
        data={data}
        config={config}
        polarKey="month"
        emptyState={emptyState}
      />,
    );
    const polygons = container.querySelectorAll(".recharts-radar-polygon");
    expect(polygons).toHaveLength(2);
    const second = polygons[1]?.querySelector("path, polygon");
    expect(second?.getAttribute("fill")).toBe(
      "var(--color-costs, var(--chart-2))",
    );
    expect(second?.getAttribute("stroke")).toBe(
      "var(--color-costs, var(--chart-2))",
    );
  });
});
