import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";

/**
 * A raw NUL character typed into a string literal works at runtime but makes
 * git treat the whole file as binary: its diffs show only "Binary files
 * differ", so a review cannot see the change. Write "\u0000" instead.
 */
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".css"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return SOURCE_EXTENSIONS.has(extname(name)) ? [path] : [];
  });
}

it("no source file contains a NUL byte", () => {
  const offenders = sourceFiles(join(__dirname, "..")).filter((path) =>
    readFileSync(path).includes(0)
  );
  expect(offenders).toEqual([]);
});
