/**
 * @jest-environment node
 */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

/*
 * Every app compiles Tailwind over ui's sources (globals.css has an `@source`
 * for them), so a selector here lands in every app's stylesheet. The
 * Timeline's separator class compiled to `:is(.x:has(+ [data-completed]) *)…`:
 * a `:has()` and, after it, a bare `*`. Measured in Chromium, one such rule
 * anywhere in the stylesheet makes every `:has()` invalidation restyle the
 * anchor's whole subtree; in a large editor whose root has a `:has()` of its
 * own, about half of each key's time. The same holds with a compound in
 * between (`:has(.a) .b > *`) and for `:has(> svg) > *`; a sibling `~ *` is
 * not affected.
 *
 * The check compiles the stylesheet an app gets from ui, the way an app does,
 * and reads the selectors, so no spelling of a class gets past it. Fixtures
 * here are built at run time: the `@source` scans this folder too, and a
 * class written out whole would land in the stylesheet it checks.
 */

const repo = path.join(__dirname, "..", "..");
const src = path.join(repo, "src");

/** Empties each `:has(…)`, nested brackets included, to `:has()`. */
function emptyHas(selector: string) {
  let out = "";
  for (let i = 0; i < selector.length; i++) {
    out += selector[i];
    if (!out.endsWith(":has(")) continue;
    let depth = 1;
    while (depth > 0 && ++i < selector.length) {
      if (selector[i] === "(") depth++;
      else if (selector[i] === ")") depth--;
    }
    out += ")";
  }
  return out;
}

/**
 * True for a selector with a `:has()` and, later in the same complex selector,
 * a bare `*` reached by a descendant or child combinator: `:has(…) *)`,
 * `:has(…) .b > *` or `:has(…)>*,`.
 */
function costlySelector(selector: string) {
  return /:has\(\)(?:[^,{]*?[^~+\s,{])?(?:\s+|\s*>\s*)\*(?=\s*(?:[),{]|$))/.test(
    emptyHas(selector),
  );
}

// Tailwind's compiler is an ES module that Jest's module system cannot load,
// so a plain node process runs it: the postcss plugin an app's build uses,
// with the postcss it is built against.
const COMPILER = `
const path = require("path");
const tailwind = require("@tailwindcss/postcss");
const postcss = require(require.resolve("postcss", {
  paths: [path.dirname(require.resolve("@tailwindcss/postcss"))],
}));
let input = "";
process.stdin.on("data", (d) => (input += d)).on("end", async () => {
  const result = await postcss([tailwind({ base: process.cwd(), optimize: true })])
    .process(input, { from: path.join(process.cwd(), "costly-has-check.css") });
  process.stdout.write(result.css);
});
`;

function compile(extra = "") {
  const input = [
    // Only what ui brings: globals.css's own `@source`, not the whole repo.
    '@import "tailwindcss" source(none);',
    '@import "./src/styles/globals.css";',
    extra,
  ].join("\n");
  return execFileSync(process.execPath, ["-e", COMPILER], {
    cwd: repo,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** The selectors of the stylesheet's rules that are costly. */
function costly(css: string) {
  return Array.from(css.matchAll(/([^{};]+)\{/g), (m) => m[1]!.trim())
    .filter((prelude) => !prelude.startsWith("@"))
    .filter(costlySelector);
}

describe("no costly :has() in the stylesheet ui gives apps", () => {
  let css = "";
  beforeAll(() => {
    css = compile();
  }, 120_000);

  it("compiles ui's classes, the Timeline's among them", () => {
    expect(css).toMatch(
      /\[data-next-completed\] \*\)\[data-slot="?timeline-separator"?\]/,
    );
  });

  it("recognises the shapes it keeps out", () => {
    const star = "*";
    for (const selector of [
      `:is(.x:has(+ [data-completed]) ${star})[data-slot=y]`,
      `:is(.x:has(+[data-completed]) ${star})[data-slot=y]`,
      `:is(:where(.group):has(.open) ${star})`,
      `:is(.x:has(:is(.a, .b)) > ${star})`,
      `:is(.x:has(.a)>${star})`,
      `:is(:is(:where(.group):has(.open) .x)>${star})`,
      `.x:has(> svg) > ${star}`,
      `.x:has(.a) ${star} {`,
    ]) {
      expect([selector, costlySelector(selector)]).toEqual([selector, true]);
    }
    for (const selector of [
      ".x:has(+ [data-completed]) [data-slot=y]",
      `:is(:where(.peer):has(.a) ~ ${star})`,
      `:is(:where(.peer):has(.a)~${star})`,
      ".x:has(> svg)",
      `.x:has(.a), .y > ${star}`,
      `:is(.x[data-a] ${star})[data-slot=y]`,
    ]) {
      expect([selector, costlySelector(selector)]).toEqual([selector, false]);
    }
  });

  it("catches each way a class can say it", () => {
    // Each is a `:has()` and then any descendant or any child.
    const classes = [
      ["has-[+[data-completed]]", "**", "bg-primary"],
      ["group-has-[.open]", "*", "hidden"],
      ["has-[.open]", "[&_*]", "hidden"],
      ["has-[.open]", "[&>*]", "hidden"],
      ["[&:has(.open)_*]", "hidden"],
      ["has-[>svg]", "*", "hidden"],
    ].map((parts) => parts.join(":"));
    const already = new Set(costly(css));
    const found = costly(
      compile(`@source inline(${JSON.stringify(classes.join(" "))});`),
    ).filter((selector) => !already.has(selector));
    expect(found).toHaveLength(classes.length);
  }, 120_000);

  it("has no :has() followed by a bare *", () => {
    expect(costly(css)).toEqual([]);
  });
});

/*
 * Some of ui writes CSS from TypeScript at run time (themes), which no compile
 * sees, so the sources are read for the same shape. Sibling `:has()` is kept
 * out of the class names too: the Timeline's rule was one, and nothing in ui
 * needs it.
 */
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : files(full);
    return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

function hits(sources: string[], test: (line: string) => boolean) {
  return sources.flatMap((file) =>
    fs
      .readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, i) =>
        test(line) ? [`${path.relative(src, file)}:${i + 1}`] : [],
      ),
  );
}

describe("no costly :has() in ui's sources", () => {
  const sources = files(src);

  it("reads the library's sources", () => {
    expect(sources.some((f) => f.endsWith("timeline.tsx"))).toBe(true);
    expect(sources.some((f) => f.endsWith("theme.ts"))).toBe(true);
  });

  it("has no CSS :has() followed by a bare *", () => {
    expect(hits(sources, costlySelector)).toEqual([]);
  });

  it.each([
    ["has-[+…] or has-[~…]", /has-\[\s*[+~]/],
    [":has(+ …) or :has(~ …)", /:has\(\s*[+~]/],
  ])("has no sibling %s", (_name, re) => {
    expect(hits(sources, (line) => re.test(line))).toEqual([]);
  });
});
