import fs from "fs";
import path from "path";

/*
 * Every app compiles Tailwind over ui's class names, so a selector here lands
 * in every app's stylesheet. A `:has()` that looks at siblings
 * (`has-[+…]`, `has-[~…]`, `:has(+ …)`, `:has(~ …)`) made Chrome restyle whole
 * unrelated subtrees on each DOM change: about half of each key's time in a
 * large editor. Mark the element from React instead.
 */

const src = path.join(__dirname, "..");

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "test" ? [] : files(full);
    return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

const siblingHas = [/has-\[\s*[+~]/, /:has\(\s*[+~]/];

describe("no sibling :has() in ui's selectors", () => {
  const sources = files(src);

  it("scans the library's sources", () => {
    expect(sources.some((f) => f.endsWith("timeline.tsx"))).toBe(true);
    expect(sources.some((f) => f.endsWith("core.css"))).toBe(true);
  });

  it.each(siblingHas.map((re) => [re.source, re] as const))(
    "has no %s",
    (_name, re) => {
      const hits = sources.flatMap((file) =>
        fs
          .readFileSync(file, "utf8")
          .split("\n")
          .flatMap((line, i) =>
            re.test(line) ? [`${path.relative(src, file)}:${i + 1}`] : [],
          ),
      );
      expect(hits).toEqual([]);
    },
  );
});
