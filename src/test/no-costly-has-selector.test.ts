import fs from "fs";
import path from "path";

/*
 * Every app compiles Tailwind over ui's class names, so a selector here lands
 * in every app's stylesheet. The Timeline's `has-[+[data-completed]]:**:…`
 * compiled to `:is(.x:has(+ [data-completed]) *)[…]`: a `:has()` followed by a
 * bare `*`. Measured in Chromium, one such rule anywhere in the stylesheet
 * makes every `:has()` invalidation restyle the anchor's whole subtree; in a
 * large editor whose root has a `:has()` of its own, about half of each key's
 * time. A `has-…` variant followed by `*:` or `**:` produces that shape, so it
 * is kept out of src. Sibling `:has()` (`has-[+…]`, `has-[~…]`) is kept out
 * too: the Timeline's rule was one, and nothing in ui needs it.
 */

const src = path.join(__dirname, "..");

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

// A class token with a `has-…` variant and, after it, a `*:` or `**:` variant.
const hasThenStar = (line: string) =>
  line
    .split(/[\s"'`]+/)
    .some((token) => /has-.*?(?:^|:)\*{1,2}:/.test(token));

describe("no costly :has() in ui's selectors", () => {
  const sources = files(src);

  it("scans the library's sources", () => {
    expect(sources.some((f) => f.endsWith("timeline.tsx"))).toBe(true);
    expect(sources.some((f) => f.endsWith("core.css"))).toBe(true);
  });

  it("recognises the shape it keeps out", () => {
    expect(
      hasThenStar(
        '"has-[+[data-completed]]:**:data-[slot=timeline-separator]:bg-primary"',
      ),
    ).toBe(true);
    expect(hasThenStar("group-has-[.open]:*:hidden")).toBe(true);
    expect(hasThenStar("has-[>svg]:px-2.5 *:data-[slot=icon]:size-4")).toBe(
      false,
    );
    expect(
      hasThenStar(
        "data-next-completed:**:data-[slot=timeline-separator]:bg-primary",
      ),
    ).toBe(false);
  });

  it("has no has-… variant followed by *: or **:", () => {
    expect(hits(sources, hasThenStar)).toEqual([]);
  });

  it("has no CSS :has() followed by a bare *", () => {
    const css = sources.filter((f) => f.endsWith(".css"));
    expect(hits(css, (line) => /:has\([^)]*\)\s*>?\s*\*/.test(line))).toEqual(
      [],
    );
  });

  it.each([
    ["has-[+…] or has-[~…]", /has-\[\s*[+~]/],
    [":has(+ …) or :has(~ …)", /:has\(\s*[+~]/],
  ])("has no sibling %s", (_name, re) => {
    expect(hits(sources, (line) => re.test(line))).toEqual([]);
  });
});
