import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import ts from "typescript";

/**
 * A module whose directive prologue holds "use client" is a client boundary.
 * Next.js cannot re-export through `export *` there: the webpack build stops
 * with "It's currently unsupported to use "export *" in a client boundary.
 * Please use named exports instead.", and Turbopack drops the names it cannot
 * list ahead of time. Name them instead: `export { … } from "…"` for values
 * and `export type { … } from "…"` for types.
 */
const SRC = join(__dirname, "..");
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return SOURCE_EXTENSIONS.has(extname(name)) && !name.endsWith(".d.ts")
      ? [path]
      : [];
  });
}

function parse(fileName: string, text: string): ts.SourceFile {
  return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
}

/** The leading run of string statements (the directive prologue) holds "use client". */
function isClientBoundary(file: ts.SourceFile): boolean {
  for (const statement of file.statements) {
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isStringLiteral(statement.expression)
    ) {
      return false;
    }
    if (statement.expression.text === "use client") return true;
  }
  return false;
}

/** Line numbers of `export * from`, `export * as x from` and `export type * from`. */
function starExportLines(file: ts.SourceFile): number[] {
  return file.statements
    .filter(
      (statement) =>
        ts.isExportDeclaration(statement) &&
        (!statement.exportClause || ts.isNamespaceExport(statement.exportClause))
    )
    .map(
      (statement) =>
        file.getLineAndCharacterOfPosition(statement.getStart(file)).line + 1
    );
}

function offenders(fileName: string, text: string): number[] {
  const file = parse(fileName, text);
  return isClientBoundary(file) ? starExportLines(file) : [];
}

it("no client boundary in src re-exports with export *", () => {
  const found = sourceFiles(SRC).flatMap((path) =>
    offenders(path, readFileSync(path, "utf8")).map(
      (line) => `${relative(SRC, path).split("\\").join("/")}:${line}`
    )
  );
  expect(found).toEqual([]);
});

it("scans the client boundaries in src", () => {
  const boundaries = sourceFiles(SRC)
    .filter((path) => isClientBoundary(parse(path, readFileSync(path, "utf8"))))
    .map((path) => relative(SRC, path).split("\\").join("/"));
  expect(boundaries).toEqual(
    expect.arrayContaining(["components/form.tsx", "custom/tree.tsx"])
  );
});

it.each([
  ['"use client";\nexport * from "x";', [2]],
  ['"use client";\nexport * as x from "x";', [2]],
  ['"use client";\nexport type * from "x";', [2]],
  ['// note\n"use client";\n\nexport * from "x";', [4]],
  ['"use no memo";\n"use client";\nexport * from "x";', [3]],
  ['"use client";\n"use no memo";\nexport * from "x";', [3]],
  ['"use client";\nexport { a } from "x";\nexport type { B } from "x";', []],
  ['export * from "x";', []],
  ['import "y";\n"use client";\nexport * from "x";', []],
  ['"use server";\nexport * from "x";', []],
])("flags the star re-exports of a client boundary: %j", (text, lines) => {
  expect(offenders("example.ts", text)).toEqual(lines);
});
