/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { __unstable__loadDesignSystem, compile } from "tailwindcss";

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
  // The layout spacing tokens, and numeric classes a component sets on the same side.
  "gap-2",
  "gap-gutter",
  "space-y-gutter",
  "p-card",
  "py-6",
  "py-card-sm",
];
const APP = `@import "tailwindcss";\n@import "${LIBRARY}";\n`;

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

/** Where a rule starts in the output; fails the test when the rule is missing. */
function position(css: string, rule: string): number {
  const at = css.indexOf(rule);
  expect(at).toBeGreaterThanOrEqual(0);
  return at;
}

/**
 * The classes Tailwind already has whose CSS changes once `keys` join the
 * spacing namespace. A key K adds `<utility>-K` for every spacing utility, so
 * only an existing class ending in `-K` can be read again. Each is compiled
 * alone, with and without the keys, and the utilities layer compared.
 */
let tailwindClasses: Promise<string[]> | undefined;

async function reinterpreted(keys: string[]): Promise<string[]> {
  const plain = `@import "tailwindcss";\n`;
  const withKeys = `${plain}@theme {\n${keys.map((key) => `  --spacing-${key}: 1px;\n`).join("")}}\n`;
  tailwindClasses ??= __unstable__loadDesignSystem(plain, { base: ROOT, loadStylesheet }).then(
    (system) => system.getClassList().map(([name]) => name),
  );
  const existing = (await tailwindClasses).filter((name) =>
    keys.some((key) => name.endsWith(`-${key}`)),
  );
  const utilities = (css: string) => css.slice(css.indexOf("@layer utilities"));
  const changed: string[] = [];
  for (const name of existing) {
    const before = utilities(await build(plain, [name]));
    const after = utilities(await build(withKeys, [name]));
    if (before !== after) changed.push(name);
  }
  return changed;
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

  it("fails the build, instead of compiling without Tailwind, when the app does not import tailwindcss", async () => {
    await expect(build(`@import "${LIBRARY}";\n`)).rejects.toThrow(
      /Cannot apply unknown utility class/,
    );
  });
});

describe("globals.css layout spacing tokens", () => {
  it("gives gap-gutter, space-y-gutter and the card insets their values", async () => {
    const css = await build(APP);

    expect(count(css, /--spacing-gutter: 0\.5rem;/)).toBe(1);
    expect(count(css, /--spacing-card: 1\.5rem;/)).toBe(1);
    expect(count(css, /--spacing-card-sm: 1rem;/)).toBe(1);
    expect(css).toMatch(/\.gap-gutter \{\s*gap: var\(--spacing-gutter\);\s*\}/);
    expect(css).toMatch(
      /:where\(\.space-y-gutter > :not\(:last-child\)\) \{\s*--tw-space-y-reverse: 0;\s*margin-block-start: calc\(var\(--spacing-gutter\) \* var\(--tw-space-y-reverse\)\);\s*margin-block-end: calc\(var\(--spacing-gutter\) \* calc\(1 - var\(--tw-space-y-reverse\)\)\);\s*\}/,
    );
    expect(css).toMatch(/\.p-card \{\s*padding: var\(--spacing-card\);\s*\}/);
    expect(css).toMatch(/\.py-card-sm \{\s*padding-block: var\(--spacing-card-sm\);\s*\}/);
  });

  it("puts a token after the numeric class on the same side, so it overrides a component's own", async () => {
    const css = await build(APP);

    expect(position(css, ".gap-2 {")).toBeLessThan(position(css, ".gap-gutter {"));
    expect(position(css, ".py-6 {")).toBeLessThan(position(css, ".py-card-sm {"));
  });

  it("lets an app change a value in its own @theme", async () => {
    expect(count(await build(APP), /--spacing-gutter: 0\.5rem;/)).toBe(1);

    const css = await build(`${APP}@theme {\n  --spacing-gutter: 0.75rem;\n}\n`);

    expect(count(css, /--spacing-gutter: 0\.75rem;/)).toBe(1);
    expect(count(css, /--spacing-gutter: 0\.5rem;/)).toBe(0);
    expect(css).toMatch(/\.gap-gutter \{\s*gap: var\(--spacing-gutter\);\s*\}/);
  });

  it("changes no class Tailwind already has", async () => {
    const keys = [...readFileSync(GLOBALS, "utf8").matchAll(/^\s*--spacing-([a-z0-9-]+):/gm)].flatMap(
      ([, key]) => (key ? [key] : []),
    );

    expect(keys).toEqual(["gutter", "card", "card-sm"]);
    expect(await reinterpreted(keys)).toEqual([]);
    // Why the gap token is not "block": inline-block would also set inline-size.
    expect(await reinterpreted(["block"])).toEqual(["inline-block"]);
  }, 30_000);
});
