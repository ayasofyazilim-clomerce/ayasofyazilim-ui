import * as React from "react";
import { render } from "@testing-library/react";
import { Bar, BarChart as RechartsBarChart } from "recharts";
import { ChartContainer } from "../components/chart";
import { AreaChart } from "../custom/charts/area-chart";
import { BarChart } from "../custom/charts/bar-chart";
import { PieChart } from "../custom/charts/pie-chart";
import { RadarChart } from "../custom/charts/radar-chart";

// Records the props each ResponsiveContainer gets. It measures its parent, which is 0x0 in jsdom, so the chart gets a
// fixed size instead.
const mockResponsiveProps: Array<Record<string, unknown>> = [];
jest.mock("recharts", () => {
  const actual = jest.requireActual("recharts");
  const { cloneElement } = jest.requireActual("react");
  return {
    ...actual,
    ResponsiveContainer: ({
      children,
      ...props
    }: {
      children: React.ReactElement;
    }) => {
      mockResponsiveProps.push(props);
      return cloneElement(children, { width: 500, height: 300 });
    },
  };
});

const data = [
  { month: "Jan", sales: 10 },
  { month: "Feb", sales: 20 },
];
const config = { sales: { label: "Sales" } };
// The area chart's config names a colour for each series.
const areaConfig = { sales: { label: "Sales", color: "var(--chart-1)" } };
const emptyState = { icon: null, title: "No data", description: "" };

function lastProps() {
  return mockResponsiveProps[mockResponsiveProps.length - 1];
}

function renderContainer(resizeDelay?: number) {
  return render(
    <ChartContainer config={config} resizeDelay={resizeDelay}>
      <RechartsBarChart data={data}>
        <Bar dataKey="sales" />
      </RechartsBarChart>
    </ChartContainer>,
  );
}

beforeEach(() => {
  mockResponsiveProps.length = 0;
});

describe("ChartContainer resizeDelay", () => {
  it("passes no debounce and keeps the overflow when it is left out", () => {
    const { container } = renderContainer();
    expect(lastProps()).not.toHaveProperty("debounce");
    const chart = container.querySelector("[data-slot=chart]");
    expect(chart).not.toHaveClass("overflow-clip");
  });

  it("passes the delay as recharts' debounce and clips the old drawing", () => {
    const { container } = renderContainer(300);
    expect(lastProps()).toHaveProperty("debounce", 300);
    const chart = container.querySelector("[data-slot=chart]");
    expect(chart).toHaveClass("overflow-clip");
  });

  it("treats 0 as no delay", () => {
    const { container } = renderContainer(0);
    expect(lastProps()).not.toHaveProperty("debounce");
    const chart = container.querySelector("[data-slot=chart]");
    expect(chart).not.toHaveClass("overflow-clip");
  });
});

describe("the custom charts forward resizeDelay", () => {
  const cases: Array<[string, (delay?: number) => React.ReactElement]> = [
    [
      "area",
      (delay) => (
        <AreaChart
          data={data}
          config={areaConfig}
          emptyState={emptyState}
          resizeDelay={delay}
        />
      ),
    ],
    [
      "bar (vertical)",
      (delay) => (
        <BarChart
          data={data}
          config={config}
          xAxisKey="month"
          emptyState={emptyState}
          resizeDelay={delay}
        />
      ),
    ],
    [
      "bar (horizontal)",
      (delay) => (
        <BarChart
          data={data}
          config={config}
          xAxisKey="month"
          layout="horizontal"
          emptyState={emptyState}
          resizeDelay={delay}
        />
      ),
    ],
    [
      "pie",
      (delay) => (
        <PieChart
          data={data}
          config={config}
          valueKey="sales"
          nameKey="month"
          chartStyle="pie"
          emptyState={emptyState}
          resizeDelay={delay}
        />
      ),
    ],
    [
      "radar",
      (delay) => (
        <RadarChart
          data={data}
          config={config}
          polarKey="month"
          emptyState={emptyState}
          resizeDelay={delay}
        />
      ),
    ],
  ];

  it.each(cases)("%s", (_name, chart) => {
    render(chart(300));
    expect(lastProps()).toHaveProperty("debounce", 300);
    mockResponsiveProps.length = 0;
    render(chart());
    expect(lastProps()).not.toHaveProperty("debounce");
  });
});
