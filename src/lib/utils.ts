import { clsx, type ClassValue } from "clsx";
import { JSX } from "react";
import { extendTailwindMerge } from "tailwind-merge";
import _ from "lodash";
export const lodash = _;
export * from "class-variance-authority";

/**
 * tailwind-merge that also knows the layout spacing keys globals.css adds to
 * Tailwind's spacing scale, so a class using one of them replaces a numeric
 * spacing class on the same property, as any other spacing value does. No
 * class or variable names in this comment: an app that uses the library's
 * source has Tailwind scan this file, and they would become CSS rules.
 */
const twMerge = extendTailwindMerge({
  extend: { theme: { spacing: ["gutter", "card", "card-sm"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function formatNumber(value: number, locale: string, decimals: number) {
  const options = { maximumFractionDigits: decimals };
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    // Not a locale.
    return new Intl.NumberFormat("en", options).format(value);
  }
}

export function formatBytes(
  bytes: number,
  opts: {
    decimals?: number;
    sizeType?: "accurate" | "normal";
    /**
     * Unit names from bytes upwards, one per power of 1024, replacing the
     * English defaults (`Bytes`, `KB` … or `Bytes`, `KiB` … for `accurate`).
     * Sizes past the last unit stay in the last unit.
     * @example units={["Bayt", "KB", "MB", "GB", "TB"]}
     */
    units?: readonly string[];
    /**
     * Writes the number as this language does, with at most `decimals`
     * decimals ("1,5"). An invalid one gives English. Without it the number has
     * a point and exactly `decimals` decimals.
     */
    locale?: string;
  } = {}
) {
  const { decimals = 0, sizeType = "normal", locale } = opts;

  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const accurateSizes = ["Bytes", "KiB", "MiB", "GiB", "TiB"];
  const units = opts.units?.length
    ? opts.units
    : sizeType === "accurate"
      ? accurateSizes
      : sizes;
  const i =
    bytes > 0
      ? Math.min(
          Math.max(Math.floor(Math.log(bytes) / Math.log(1024)), 0),
          units.length - 1
        )
      : 0;
  const value = bytes / Math.pow(1024, i);
  const number =
    locale === undefined
      ? value.toFixed(decimals)
      : formatNumber(value, locale, decimals);
  return `${number} ${units[i]}`;
}

export function replacePlaceholders(
  string: string,
  replacements: { holder: string; replacement: string | React.ReactNode }[]
): (string | React.ReactNode | JSX.Element)[] {
  if (!string || !replacements || replacements.length === 0) {
    return [];
  }

  let result: (string | React.ReactNode | JSX.Element)[] = [string];

  replacements.forEach(({ holder, replacement }) => {
    const updatedResult: (string | React.ReactNode)[] = [];

    result.forEach((element) => {
      if (typeof element === "string") {
        const parts: string[] = (element as string).split(holder);
        parts.forEach((part, i) => {
          if (i !== parts.length - 1) {
            updatedResult.push(part, replacement);
          } else {
            updatedResult.push(part);
          }
        });
      } else {
        updatedResult.push(element);
      }
    });

    result = updatedResult;
  });

  return result;
}
