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
/** The library's stylesheet without its layout spacing block, as it was before the keys. */
const LIBRARY_WITHOUT_SPACING = `${LIBRARY}#without-spacing`;
const SPACING_BLOCK = /@theme \{[^}]*--spacing-[^}]*\}/;

function packageStylesheet(name: string): string {
  const dir = join(ROOT, "node_modules", name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return join(dir, pkg.exports["."].style);
}

async function loadStylesheet(id: string, base: string) {
  if (id === LIBRARY_WITHOUT_SPACING) {
    const content = readFileSync(GLOBALS, "utf8");
    const without = content.replace(SPACING_BLOCK, "");
    if (without === content) throw new Error("globals.css has no layout spacing block");
    return { path: GLOBALS, base: dirname(GLOBALS), content: without };
  }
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
 * The classes an app already has, from Tailwind and the library's stylesheet
 * (its colours make bg-card, border-card, inset-shadow-card …), whose CSS
 * changes once `keys` join the spacing namespace. A key K adds `<utility>-K`
 * for every spacing utility, so only a class ending in `-K` can be read again.
 * They are compiled together, with and without the keys; when the utilities
 * differ, each is compiled alone to name the ones that changed.
 */
const BEFORE = `@import "tailwindcss";\n@import "${LIBRARY_WITHOUT_SPACING}";\n`;
let classesBefore: Promise<string[]> | undefined;

async function reinterpreted(keys: string[]): Promise<{ checked: string[]; changed: string[] }> {
  const withKeys = `${BEFORE}@theme {\n${keys.map((key) => `  --spacing-${key}: 1px;\n`).join("")}}\n`;
  classesBefore ??= __unstable__loadDesignSystem(BEFORE, { base: ROOT, loadStylesheet }).then(
    (system) => system.getClassList().map(([name]) => name),
  );
  const checked = (await classesBefore).filter((name) =>
    keys.some((key) => name.endsWith(`-${key}`)),
  );
  const utilities = (css: string) => css.slice(css.indexOf("@layer utilities"));
  if (utilities(await build(BEFORE, checked)) === utilities(await build(withKeys, checked))) {
    return { checked, changed: [] };
  }
  const changed: string[] = [];
  for (const name of checked) {
    const before = utilities(await build(BEFORE, [name]));
    const after = utilities(await build(withKeys, [name]));
    if (before !== after) changed.push(name);
  }
  return { checked, changed };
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

  it("builds the classes AppShell's header gives way in order with", async () => {
    // GIVES_WAY_FIRST, GIVES_WAY_SECOND and MAKES_ROOM in src/custom/app-shell/index.tsx,
    // pinned in the markup by app-shell-header-narrow.test.tsx. Tailwind skips
    // a candidate it cannot build (`shrink-1.5`) without an error, so a rename
    // to one would only show as a narrow header that no longer cuts its text
    // first.
    const css = await build(`@import "tailwindcss";\n@import "${LIBRARY}";\n`, [
      "shrink-1000000000000",
      "shrink-10000000",
      "sm:grow-10000000",
      "lg:shrink-10000",
      "sm:shrink-1000",
      "shrink-(--crumb-shrink)",
      "h-[1lh]",
    ]);

    expect(css).toMatch(
      /\.shrink-1000000000000 \{\s*flex-shrink: 1000000000000;\s*\}/,
    );
    expect(css).toMatch(/\.shrink-10000000 \{\s*flex-shrink: 10000000;\s*\}/);
    expect(css).toMatch(/flex-grow: 10000000;/);
    expect(css).toMatch(/flex-shrink: 10000;/);
    expect(css).toMatch(/flex-shrink: 1000;/);
    expect(css).toMatch(/flex-shrink: var\(--crumb-shrink\);/);
    expect(css).toMatch(/height: 1lh;/);
  });

  it("fails the build, instead of compiling without Tailwind, when the app does not import tailwindcss", async () => {
    await expect(build(`@import "${LIBRARY}";\n`)).rejects.toThrow(
      /Cannot apply unknown utility class/,
    );
  });
});

describe("globals.css filled chrome", () => {
  /** The body of the utility `name`, with the blocks nested in it. */
  const rule = (css: string, name: string) => {
    const body = new RegExp(`^  \\.${name} \\{\\n([\\s\\S]*?)^  \\}`, "m").exec(css);
    expect(body).not.toBeNull();
    return body![1]!;
  };

  it("gives the tree's sidebar its own base, text colour and scrollbar, and no background", async () => {
    const css = await build(APP, ["chrome-surface", "chrome-sidebar"]);

    const sidebar = rule(css, "chrome-sidebar");
    expect(sidebar).toContain("--chrome-base: var(--chrome-rail, var(--chrome));");
    expect(sidebar).toMatch(/^\s*color: var\(--chrome-foreground\);/m);
    expect(sidebar).toMatch(/scrollbar-color: /);
    expect(sidebar).not.toContain("background-color");
    // Its own muted text comes after the shared one, so it is the one that holds.
    expect(
      [...sidebar.matchAll(/--muted-foreground: [^;]*?(\d+)%/g)].at(-1)?.[1],
    ).toBe("88");

    const surface = rule(css, "chrome-surface");
    expect(surface).toContain("--chrome-base: var(--chrome);");
    expect(surface).toContain("background-color: var(--chrome);");
  });

  it("draws a status badge as before where no surface sets its tokens", async () => {
    for (const status of ["destructive", "warning", "success", "info"]) {
      const names = ["", "-strong", "-line", "-line-strong"].map(
        (part) => `--color-badge-${status}${part}`,
      );
      const source = readFileSync(GLOBALS, "utf8");
      // The tints Badge drew: fill 10%, 20% in dark and on hover, border 30%, 40% in dark.
      [10, 20, 30, 40].forEach((share, index) => {
        expect(source).toContain(
          `${names[index]}: var(--badge-${status}, color-mix(in oklab, var(--${status}) ${share}%, transparent));`,
        );
      });
      expect(source).toContain(
        `--color-badge-${status}-text: var(--badge-${status}-text, color-mix(in oklab, var(--${status}) var(--badge-text-share), var(--foreground)));`,
      );
      const css = await build(APP, [
        `bg-badge-${status}`,
        `dark:bg-badge-${status}-strong`,
        `border-badge-${status}-line`,
        `text-badge-${status}-text`,
      ]);
      expect(css).toMatch(
        new RegExp(`\\.bg-badge-${status} \\{\\s*background-color: var\\(--badge-${status}, `),
      );
      expect(css).toContain(`color: var(--badge-${status}-text, `);
      expect(css).toContain(`border-color: var(--badge-${status}, `);
    }
  });

  it("outweighs the sidebar wrapper's own inset background, on the root and under an app's wrapper", async () => {
    const own = "has-data-[variant=inset]:bg-sidebar";
    const fill = "has-data-[variant=inset]:bg-[var(--chrome-rail,var(--chrome))]";
    const onRoot = `data-[app-shell-chrome=filled]:${fill}`;
    const underWrapper = `in-data-[app-shell-chrome=filled]:${fill}`;
    const css = await build(APP, [own, onRoot, underWrapper]);

    const at = (name: string) =>
      position(css, `.${name.replace(/[^\w-]/g, (sign) => `\\${sign}`)}`);
    // The root's selector has one attribute more. The wrapper's has the same
    // weight (`:where()` adds none), so it must come later.
    expect(css.slice(at(onRoot))).toMatch(
      /^[^{]*\[data-app-shell-chrome="?filled"?\]/,
    );
    expect(at(underWrapper)).toBeGreaterThan(at(own));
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

  it("changes no class Tailwind or the library's colours already make", async () => {
    const keys = [...readFileSync(GLOBALS, "utf8").matchAll(/^\s*--spacing-([a-z0-9-]+):/gm)].flatMap(
      ([, key]) => (key ? [key] : []),
    );
    const { checked, changed } = await reinterpreted(keys);

    expect(keys).toEqual(["gutter", "card", "card-sm"]);
    // The library's colour classes that end in a key's name are compared.
    expect(checked).toEqual(expect.arrayContaining(["bg-card", "border-card", "inset-shadow-card"]));
    expect(changed).toEqual([]);
  }, 30_000);

  it("would catch a key that changes an existing class", async () => {
    // Why the gap token is not "block": inline-block would also set inline-size.
    expect((await reinterpreted(["block"])).changed).toEqual(["inline-block"]);
    // A key named after a library colour class: inset-shadow-card would also set inset.
    expect((await reinterpreted(["shadow-card"])).changed).toEqual(["inset-shadow-card"]);
  }, 30_000);
});
