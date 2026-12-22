/**
 * @jest-environment node
 */
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import {
  DEFAULT_THEME_CONFIG,
  themeConfigToCss,
} from "@ayasofyazilim-clomerce/ui/lib/theme";

/*
 * Every app compiles Tailwind over ui's sources (globals.css has an `@source`
 * for them), so a selector here lands in every app's stylesheet. The
 * Timeline's separator class compiled to `:is(.x:has(+ [data-completed]) *)…`.
 * Measured in Chromium, one such rule anywhere in the stylesheet makes every
 * `:has()` invalidation restyle the anchor's whole subtree; in a large editor
 * whose root has a `:has()` of its own, about half of each key's time.
 *
 * The shape is a `:has()` and, after it through a descendant or child
 * combinator, a last compound that names no id, class, attribute or type:
 * `*`, `:hover`, `:first-child`, `::before`, `:not(.x)`. It may sit inside
 * `:is()`, with other compounds in between (`:has(.a) .b > *`). A sibling
 * combinator before it (`~ *`) and a named last compound (`*[data-x]`, `.b`)
 * are cheap.
 *
 * The check compiles ui the widest way an app can, with Tailwind's own postcss
 * plugin, and reads every selector in the result: ui's sources, its docs and
 * the changelog. globals.css leaves this folder out for apps, so it is not
 * read. A costly class written out whole in a doc would land in the
 * stylesheet: describe it by its variants there. Fixtures here are built at
 * run time all the same, so this file is safe to scan.
 */

const repo = path.join(__dirname, "..", "..");
const src = path.join(repo, "src");

// Visits each character, saying whether it is outside brackets and quotes.
function walk(s: string, visit: (c: string, i: number, top: boolean) => void) {
  let depth = 0;
  let quote = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    visit(c, i, depth === 0 && !quote);
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
  }
}

/** A selector list's selectors. */
function splitList(list: string) {
  const out: string[] = [];
  let start = 0;
  walk(list, (c, i, top) => {
    if (top && c === ",") {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  });
  out.push(list.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

/** A complex selector's compounds and the combinators between them. */
function compounds(complex: string) {
  const parts: string[] = [];
  const combinators: string[] = [];
  let current = "";
  let combinator = " ";
  walk(complex.trim(), (c, _i, top) => {
    if (top && /[\s>+~]/.test(c)) {
      if (current) {
        parts.push(current);
        current = "";
        combinator = " ";
      }
      if (!/\s/.test(c)) combinator = c;
      return;
    }
    if (!current && parts.length) combinators.push(combinator);
    current += c;
  });
  if (current) parts.push(current);
  return { parts, combinators };
}

/** A compound's functional pseudo-classes, and what is left without them. */
function functional(compound: string) {
  const calls: { name: string; args: string }[] = [];
  let rest = "";
  for (let i = 0; i < compound.length;) {
    const call = /^::?([\w-]+)\(/.exec(compound.slice(i));
    const open = call ? call[0].length : compound[i] === "[" ? 1 : 0;
    if (!open) {
      rest += compound[i++];
      continue;
    }
    // The bracket that closes this one.
    let end = compound.length;
    walk(compound.slice(i + open), (c, j, top) => {
      if (top && (c === ")" || c === "]") && end === compound.length)
        end = i + open + j;
    });
    if (call)
      calls.push({ name: call[1]!, args: compound.slice(i + open, end) });
    else rest += compound.slice(i, end + 1); // an attribute selector
    i = end + 1;
  }
  return { calls, rest };
}

/** Whether a compound names an id, a class, an attribute or a type. */
function named(compound: string): boolean {
  const { calls, rest } = functional(compound);
  const plain = rest.replace(/::?[\w-]+/g, "").replace(/^\*/, "");
  if (/[#.[]/.test(plain) || /^[a-zA-Z_-]/.test(plain)) return true;
  // `:is()` and `:where()` name what all their selectors name; `:not()` does not.
  return calls.some(
    ({ name, args }) =>
      (name === "is" || name === "where") &&
      splitList(args).every((s) => named(compounds(s).parts.at(-1) ?? "")),
  );
}

const SELECTOR_LISTS = new Set([
  "is",
  "where",
  "not",
  "matches",
  "-webkit-any",
]);

function costlyComplex(complex: string): boolean {
  const { parts, combinators } = compounds(complex);
  const nested = parts.some((part) =>
    functional(part).calls.some(
      ({ name, args }) =>
        SELECTOR_LISTS.has(name) && splitList(args).some(costlyComplex),
    ),
  );
  if (nested) return true;
  const last = parts.at(-1);
  return (
    last !== undefined &&
    [" ", ">"].includes(combinators.at(-1) ?? "") &&
    parts.slice(0, -1).some((part) => part.includes(":has(")) &&
    !named(last)
  );
}

/** Each escape in a class name (`\:`, `\[`, `\31 `) read as a plain letter. */
const unescape = (selector: string) =>
  selector.replace(/\\[0-9a-fA-F]{1,6}\s?/g, "_").replace(/\\./g, "_");

/** The costly selectors among a stylesheet's rules, escapes read as letters. */
function costly(css: string) {
  return Array.from(css.matchAll(/([^{};]+)\{/g), (m) => m[1]!.trim())
    .filter((prelude) => !prelude.startsWith("@"))
    .flatMap((prelude) => splitList(unescape(prelude)))
    .filter(costlyComplex);
}

/** A class as Tailwind writes it in a selector. */
const classSelector = (parts: string[]) =>
  `.${parts.join(":").replace(/[^\w-]/g, (c) => `\\${c}`)}`;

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
    // The widest an app can compile ui: one that has ui as a folder of its
    // own (a git submodule) and uses Tailwind's automatic detection reads
    // every file in it, docs and the changelog too, on top of globals.css's
    // `@source`.
    '@import "tailwindcss";',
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

describe("what the check counts as costly", () => {
  it.each([
    ":is(.x:has(+ [data-completed]) *)[data-slot=y]",
    ":is(.x:has(+[data-completed]) *)[data-slot=y]",
    ":is(:where(.group):has(.open) *)",
    ":is(.x:has(:is(.a, .b)) > *)",
    ":is(:is(:where(.group):has(.open) .x)>*)",
    ".x:has(> svg) > *",
    ".x:has(.open)>:first-child",
    ".x:has(.open) :hover",
    ".x:has(.open)>*:hover",
    ".x:has(.open) :before",
    ".x:has(.open) *::before",
    ".x:has(.open) :not(.y)",
    ":is(.x:has([data-a]), .y) *",
    ".a, :is(.b, .x:has(.c) *)",
    `${classSelector(["[&:has(.open)_*]", "hidden"])}:has(.open) *`,
  ])("%s", (selector) => {
    expect(costly(`${selector}{color:red}`)).toHaveLength(1);
  });

  it.each([
    ".x:has(+ [data-completed]) [data-slot=y]",
    ":is(:where(.peer):has(.a) ~ *)",
    ":is(:where(.peer):has(.a)~*)",
    ".x:has(> svg)",
    "*:has(> .y)",
    ".x:has(.a), .y > *",
    ".x:has(.a) *[data-y]",
    ".x:has(.a) .b",
    ".x:has(.a) svg",
    ".x:has(.a) :is(.b, .c)",
    ":is(.x[data-a] *)[data-slot=y]",
    // A class whose name says `:has(` is not a `:has()`.
    `${classSelector(["[&:has(.open)]", "hidden"])} *`,
  ])("not %s", (selector) => {
    expect(costly(`${selector}{color:red}`)).toEqual([]);
  });
});

describe("no costly :has() in any stylesheet an app compiles from ui", () => {
  let css = "";
  beforeAll(() => {
    css = compile();
  }, 120_000);

  it("compiles the Timeline's classes", () => {
    // The class's own name, ending in `bg-primary`: the docs' recolour example
    // compiles to the same selector with another colour.
    expect(css).toMatch(
      /\\:bg-primary\[data-next-completed\] \*\)\[data-slot="?timeline-separator"?\]/,
    );
  });

  it("leaves out the classes that only the tests name", () => {
    // The class is written out here, in the tests' folder, and nowhere else.
    const only = "[--only-the-tests-name-this:1]";
    expect(css).not.toContain(only.slice(1, -3));
  });

  it("catches each way a class can say it", () => {
    const classes = [
      ["has-[+[data-completed]]", "**", "bg-primary"],
      ["group-has-[.open]", "*", "hidden"],
      ["has-[.open]", "[&_*]", "hidden"],
      ["has-[.open]", "[&>*]", "hidden"],
      ["[&:has(.open)_*]", "hidden"],
      ["has-[>svg]", "*", "hidden"],
      ["has-[.open]", "[&>:first-child]", "hidden"],
      ["has-[.open]", "[&_:hover]", "hidden"],
      ["has-[.open]", "[&>*:hover]", "hidden"],
      ["has-[.open]", "[&_*:not(.x)]", "hidden"],
      ["[&:has(.open)_*]", "hover", "underline"],
      ["[&:has(.open)_*]", "before", "content-['x']"],
    ];
    const found = costly(
      compile(
        `@source inline(${JSON.stringify(classes.map((c) => c.join(":")).join(" "))});`,
      ),
    );
    const missed = classes
      .map((parts) => unescape(classSelector(parts)))
      .filter((name) => !found.some((selector) => selector.includes(name)));
    expect(missed).toEqual([]);
  }, 120_000);

  it("has no costly :has()", () => {
    expect(costly(css)).toEqual([]);
  });
});

describe("no costly :has() in the CSS ui writes at run time", () => {
  const menus = (["default", "inverted"] as const).flatMap((menuColor) =>
    (["solid", "translucent"] as const).flatMap((menuAppearance) =>
      (["subtle", "bold"] as const).map((menuAccent) => ({
        menuColor,
        menuAppearance,
        menuAccent,
      })),
    ),
  );

  it.each(menus)("theme menus %j", (config) => {
    const css = themeConfigToCss({ ...DEFAULT_THEME_CONFIG, ...config });
    expect(costly(css)).toEqual([]);
  });

  it("reads theme CSS that has :has()", () => {
    const css = themeConfigToCss({
      ...DEFAULT_THEME_CONFIG,
      menuColor: "inverted",
      menuAppearance: "translucent",
      menuAccent: "bold",
    });
    expect(css).toContain(":has(");
  });
});

/*
 * Sibling `:has()` is kept out of the class names too: the Timeline's rule was
 * one, and nothing in ui needs it. This is a rule of the library, not a cost.
 */
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : files(full);
    return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

describe("no sibling :has() in ui's sources", () => {
  const sources = files(src);

  it("reads the library's sources", () => {
    expect(sources.some((f) => f.endsWith("timeline.tsx"))).toBe(true);
    expect(sources.some((f) => f.endsWith("core.css"))).toBe(true);
  });

  it.each([
    ["has-[+…] or has-[~…]", /has-\[\s*[+~]/],
    [":has(+ …) or :has(~ …)", /:has\(\s*[+~]/],
  ])("has no %s", (_name, re) => {
    const hits = sources.flatMap((file) =>
      fs
        .readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) =>
          re.test(line) ? [`${path.relative(src, file)}:${i + 1}`] : [],
        ),
    );
    expect(hits).toEqual([]);
  });
});
