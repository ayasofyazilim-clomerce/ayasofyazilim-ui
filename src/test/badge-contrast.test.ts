/**
 * @jest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { formatHex, interpolate, parse, wcagContrast } from "culori";
import colors from "tailwindcss/colors";
import { badgeVariants } from "../components/badge";

/**
 * The text of every coloured Badge, at rest and as a hovered link, on the page
 * and on a card. The colours come from the classes Badge draws, the values in
 * the stylesheet and Tailwind's palette, so the numbers are the ones that ship.
 */

const STATUSES = ["destructive", "warning", "success", "info"] as const;
const PALETTE = [
  "purple",
  "emerald",
  "cyan",
  "orange",
  "lime",
  "teal",
  "blue",
  "indigo",
  "pink",
  "rose",
] as const;

const css = fs.readFileSync(
  path.join(__dirname, "../styles/globals.css"),
  "utf8",
);

function declarations(block: string): Record<string, string> {
  const start = css.search(
    new RegExp(`^${block.replace(/[.:]/g, "\\$&")} \\{`, "m"),
  );
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(
    css.indexOf("{", start) + 1,
    css.indexOf("\n}", start),
  );
  const found: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    found[name!] = value!.replace(/\s+/g, " ").trim();
  }
  return found;
}

type Mode = "light" | "dark";
type Vars = Record<string, string>;
type Colour = { hex: string; alpha: number };

function variables(mode: Mode): Vars {
  return {
    ...declarations(":root"),
    ...(mode === "dark" ? declarations(".dark") : {}),
    ...declarations("@theme inline"),
  };
}

/** Splits `a, b, c` at its top level. */
function parts(list: string): string[] {
  const out = [""];
  let depth = 0;
  for (const sign of list) {
    if (sign === "(") depth += 1;
    if (sign === ")") depth -= 1;
    if (sign === "," && depth === 0) out.push("");
    else out[out.length - 1] += sign;
  }
  return out.map((part) => part.trim());
}

/** The colour of a value made of `var()` and `color-mix(in oklab, a N%, b)`. */
function resolve(value: string, vars: Vars): Colour {
  const inner = /^[\w-]+\((.*)\)$/s.exec(value)?.[1] ?? "";
  if (value.startsWith("var(")) {
    const [name, ...fallback] = parts(inner);
    const next = vars[name!] ?? fallback.join(", ");
    if (!next) throw new Error(`no value for ${name}`);
    return resolve(next, vars);
  }
  if (value.startsWith("color-mix(")) {
    const [space, first, second] = parts(inner);
    expect(space).toBe("in oklab");
    const [, colour, amount] = /^(.*) (\d+%|var\(--[\w-]+\))$/.exec(first!)!;
    const share = parseFloat(
      amount!.startsWith("var(") ? vars[amount!.slice(4, -1)]! : amount!,
    );
    // Mixed with `transparent`, the colour keeps its value and takes the alpha.
    if (second === "transparent") {
      return { hex: resolve(colour!, vars).hex, alpha: share / 100 };
    }
    const mix = interpolate(
      [resolve(second!, vars).hex, resolve(colour!, vars).hex],
      "oklab",
    );
    return { hex: formatHex(mix(share / 100)!), alpha: 1 };
  }
  return { hex: formatHex(parse(value)!), alpha: 1 };
}

/** `purple-500`, `badge-info-text` or either with `/60`. */
function utilityColour(name: string, vars: Vars): Colour {
  const [token, opacity] = name.split("/");
  const shade = /^([a-z]+)-(\d+)$/.exec(token!);
  const colour = shade
    ? resolve(
        (colors as unknown as Record<string, Record<string, string>>)[
          shade[1]!
        ]![shade[2]!]!,
        vars,
      )
    : resolve(`var(--color-${token})`, vars);
  return opacity ? { ...colour, alpha: Number(opacity) / 100 } : colour;
}

/**
 * The class that wins: a hovered link's beats the dark one (its selector is
 * heavier), and the dark hover class beats both.
 */
function winner(
  classes: string[],
  utility: "bg" | "text",
  mode: Mode,
  hover: boolean,
): string {
  const prefixes = [
    ...(hover && mode === "dark" ? ["dark:[a&]:hover:"] : []),
    ...(hover ? ["[a&]:hover:"] : []),
    ...(mode === "dark" ? ["dark:"] : []),
    "",
  ];
  for (const prefix of prefixes) {
    const start = `${prefix}${utility}-`;
    const found = classes.find(
      (name) =>
        name.startsWith(start) &&
        !/^text-(xs|sm|\[)/.test(name.slice(prefix.length)),
    );
    if (found) return found.slice(start.length);
  }
  throw new Error(`no ${utility} class`);
}

function measure(
  variant: (typeof STATUSES)[number] | (typeof PALETTE)[number],
  vars: Vars,
  mode: Mode,
  surfaces: string[] = ["--background", "--card"],
) {
  const classes = badgeVariants({ variant }).split(" ");
  return surfaces.flatMap((surface) =>
    [false, true].map((hover) => {
      const under = resolve(`var(${surface})`, vars).hex;
      const fill = utilityColour(winner(classes, "bg", mode, hover), vars);
      const painted = formatHex(
        interpolate([under, fill.hex], "rgb")(fill.alpha)!,
      );
      const text = utilityColour(winner(classes, "text", mode, hover), vars);
      return {
        where: `${hover ? "hovered" : "resting"} on ${surface}`,
        ratio: Number(wcagContrast(text.hex, painted).toFixed(2)),
      };
    }),
  );
}

describe.each(["light", "dark"] as const)(
  "a coloured Badge's text in %s mode",
  (mode) => {
    it.each([...STATUSES, ...PALETTE])("reads in %s", (variant) => {
      const low = measure(variant, variables(mode), mode).filter(
        ({ ratio }) => ratio < 4.5,
      );
      expect(low).toEqual([]);
    });
  },
);

it.each(STATUSES)("keeps an app's own %s text colour", (status) => {
  for (const mode of ["light", "dark"] as const) {
    const vars = { ...variables(mode), [`--badge-${status}-text`]: "#123456" };
    expect(utilityColour(`badge-${status}-text`, vars).hex).toBe("#123456");
  }
});
