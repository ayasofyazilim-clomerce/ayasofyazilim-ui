"use client";

import { useSearchParams } from "next/navigation";
import { useLayoutEffect } from "react";
import type { ServerFilterConfig } from "../types";
import { readFilterValue } from "../utils/server-filter-utils";

/**
 * Reports the Search box's text in the URL. A child, so that a grid which gains
 * or loses its Search box stays mounted, and a grid without one reads no URL.
 */
export function ReadAddressSearch({
  filter,
  onChange,
}: {
  filter: ServerFilterConfig;
  onChange: (text: string) => void;
}) {
  const params = useSearchParams();
  const text = String(
    readFilterValue(filter, new URLSearchParams(params?.toString())) ?? ""
  );
  // Before paint: the rows of this text are already drawn.
  useLayoutEffect(() => onChange(text), [onChange, text]);
  return null;
}
