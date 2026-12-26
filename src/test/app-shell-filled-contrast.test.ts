import fs from "node:fs";
import path from "node:path";
import { formatHex, interpolate, parse, wcagContrast } from "culori";
import { chromeVars, cssColorToHex } from "../lib/theme-custom-color";
import { THEME_PALETTES } from "../lib/theme-palettes";

/**
 * The tree layout's filled sidebar, over the fill every theme palette gives it.
 * The values are resolved from the stylesheet itself (`chrome-tokens` and
 * `chrome-sidebar`), so the numbers checked are the ones that ship.
 */

const css = fs.readFileSync(
  path.join(__dirname, "../styles/globals.css"),
  "utf8"
);

function declarations(block: string): Record<string, string> {
  const start = css.search(
    new RegExp(`^${block.replace(/[.:]/g, "\\$&")} \\{`, "m")
  );
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start));
  const found: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    found[name!] = value!.replace(/\s+/g, " ").trim();
  }
  return found;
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
function resolve(value: string, vars: Record<string, string>): string {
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
    const [, colour, share] = /^(.*) (\d+)%$/.exec(first!)!;
    const mix = interpolate(
      [resolve(second!, vars), resolve(colour!, vars)],
      "oklab"
    );
    return formatHex(mix(Number(share) / 100)!);
  }
  return formatHex(parse(value)!);
}

const FILLS = THEME_PALETTES.map(
  ({ name, light }) => [name, cssColorToHex(light.primary!)!] as const
).concat([["a dark navy", "#0b2a5b"]]);

function sidebarVars(fill: string, mode: "light" | "dark") {
  const chrome = Object.fromEntries(
    Object.entries(chromeVars(fill)).map(([name, value]) => [
      `--${name}`,
      value!,
    ])
  );
  return {
    ...declarations(":root"),
    ...(mode === "dark" ? declarations(".dark") : {}),
    ...chrome,
    ...declarations("@utility chrome-tokens"),
    ...declarations("@utility chrome-sidebar"),
  };
}

describe.each(["light", "dark"] as const)(
  "the filled sidebar's contrast in %s mode",
  (mode) => {
    it.each(FILLS)("reads on %s", (_name, fill) => {
      const vars = sidebarVars(fill, mode);
      const colour = (token: string) => resolve(`var(${token})`, vars);
      const row = colour("--sidebar");
      const current = colour("--sidebar-accent");
      // Text on a resting row, and on a hovered or the current one.
      for (const surface of [row, current]) {
        for (const text of ["--sidebar-foreground", "--muted-foreground"]) {
          expect(wcagContrast(colour(text), surface)).toBeGreaterThanOrEqual(
            4.5
          );
        }
        expect(
          wcagContrast(colour("--sidebar-ring"), surface)
        ).toBeGreaterThanOrEqual(3);
      }
      // A group's heading is the text at 70% (`text-sidebar-foreground/70`).
      const heading = formatHex(
        interpolate([row, colour("--sidebar-foreground")], "rgb")(0.7)!
      );
      expect(wcagContrast(heading, row)).toBeGreaterThanOrEqual(4.5);
      // The filter field: its placeholder on `--background`.
      expect(
        wcagContrast(colour("--muted-foreground"), colour("--background"))
      ).toBeGreaterThanOrEqual(4.5);
      // A status badge is solid here, whatever row it sits on.
      for (const status of ["destructive", "warning", "success", "info"]) {
        expect(
          wcagContrast(
            colour(`--badge-${status}-text`),
            colour(`--badge-${status}`)
          )
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
);
