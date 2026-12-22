/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { compile } from "tailwindcss";

/**
 * Compiles an app's stylesheet with Tailwind's own `compile()`, the step
 * `@tailwindcss/postcss` runs. `@import`s resolve like the app's bundler
 * would: a package by its "style" export, the library by its `./globals.css`
 * export, a relative path from the importing file. The candidates stand in for
 * the class names Tailwind's scanner would find in the app and the library.
 */
const ROOT = join(__dirname, "..", "..");
const LIBRARY = "@ayasofyazilim-clomerce/ui/globals.css";
const GLOBALS = join(__dirname, "..", "styles", "globals.css");
const CANDIDATES = [
  "bg-background",
  "text-foreground",
  "px-4",
  "dark:bg-card",
  "chrome-surface",
  "animate-in",
];

function packageStylesheet(name: string): string {
  const dir = join(ROOT, "node_modules", name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return join(dir, pkg.exports["."].style);
}

async function loadStylesheet(id: string, base: string) {
  const file = id.startsWith(".")
    ? resolve(base, id)
    : id === LIBRARY
      ? GLOBALS
      : packageStylesheet(id);
  return { path: file, base: dirname(file), content: readFileSync(file, "utf8") };
}

async function build(appCss: string, candidates = CANDIDATES): Promise<string> {
  const compiler = await compile(appCss, { base: ROOT, loadStylesheet });
  return compiler.build(candidates);
}

function count(css: string, pattern: RegExp): number {
  return css.match(new RegExp(pattern.source, "g"))?.length ?? 0;
}

describe("globals.css compiled in an app", () => {
  it("gives the utilities, tokens and Preflight once when the app imports tailwindcss first", async () => {
    const css = await build(`@import "tailwindcss";\n@import "${LIBRARY}";\n`);

    expect(count(css, /@layer theme, base, components, utilities;/)).toBe(1);
    // Preflight's reset of every element, from tailwindcss/preflight.css.
    expect(
      count(css, /box-sizing: border-box;\s*margin: 0;\s*padding: 0;\s*border: 0 solid;/),
    ).toBe(1);
    // Tailwind's default theme, emitted because px-4 reads it.
    expect(count(css, /--spacing: 0\.25rem;/)).toBe(1);
    // The library's own tokens, its utility, its dark variant and tw-animate-css.
    expect(count(css, /--background: oklch\(1 0 0\);/)).toBe(1);
    expect(count(css, /\.bg-background \{/)).toBe(1);
    expect(count(css, /\.px-4 \{/)).toBe(1);
    expect(count(css, /\.chrome-surface \{/)).toBe(1);
    expect(count(css, /\.dark\\:bg-card:is\(\.dark \*\) \{/)).toBe(1);
    expect(count(css, /@keyframes enter \{/)).toBe(1);
    // Tailwind's layer order comes before any of the library's rules.
    expect(css.indexOf("@layer theme, base, components, utilities;")).toBeLessThan(
      css.indexOf("--background: oklch(1 0 0);"),
    );
  });

  it("builds the class AppShell's header text gives way with", async () => {
    // GIVES_WAY_FIRST in src/custom/app-shell/index.tsx, pinned in the markup by
    // app-shell-header-narrow.test.tsx. Tailwind skips a candidate it cannot
    // build (`shrink-1.5`) without an error, so a rename to one would only
    // show as a narrow header that no longer cuts its text first.
    const css = await build(`@import "tailwindcss";\n@import "${LIBRARY}";\n`, [
      "shrink-100000",
    ]);

    expect(css).toMatch(/\.shrink-100000 \{\s*flex-shrink: 100000;\s*\}/);
  });

  it("fails the build, instead of compiling without Tailwind, when the app does not import tailwindcss", async () => {
    await expect(build(`@import "${LIBRARY}";\n`)).rejects.toThrow(
      /Cannot apply unknown utility class/,
    );
  });
});
