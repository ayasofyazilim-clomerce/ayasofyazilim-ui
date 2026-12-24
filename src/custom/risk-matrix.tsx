"use client";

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
