/**
 * Writes the file extension on relative imports, for the files in dist.
 *
 * The build emits one file per module and leaves import paths as src has them,
 * and src has none of the extensions Node's ESM loader requires. Neither tsup,
 * esbuild (`bundle: false` never resolves a path) nor TypeScript
 * (`rewriteRelativeImportExtensions` only replaces a `.ts` that is there) has
 * an option that adds them. TypeScript's parser gives the positions, so text in
 * comments, strings and JSX is left alone.
 */
import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

const isFile = (path) =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** The string literals that name a module in static, re-exporting and dynamic imports. */
function moduleSpecifiers(sourceFile) {
  const found = [];
  const visit = (node) => {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      specifier = node.arguments[0];
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument)
    ) {
      specifier = node.argument.literal;
    }
    if (specifier && ts.isStringLiteralLike(specifier)) found.push(specifier);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

/**
 * Every module that a dist file names, also with `require("x")` and
 * `/// <reference types="x" />`. Text in comments and strings names none.
 *
 * @param {string} code
 * @param {string} fileName tells the parser whether it is JavaScript or a declaration
 */
export function importedModules(code, fileName) {
  const sourceFile = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
  );
  const names = [
    ...moduleSpecifiers(sourceFile).map((specifier) => specifier.text),
    ...sourceFile.typeReferenceDirectives.map((directive) => directive.fileName),
  ];
  const visit = (node) => {
    let required;
    if (ts.isExternalModuleReference(node)) required = node.expression;
    else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    ) {
      required = node.arguments[0];
    }
    if (required && ts.isStringLiteralLike(required)) names.push(required.text);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return names;
}

/**
 * `code` with `./x` written as `./x.js`, or as `./x/index.js` for a folder. A
 * path that names a file as it is (`./x.json`, `./x.css`, `./x.js`) stays, and
 * so does one that names no module: the dist check reports it.
 *
 * @param {string} code
 * @param {string} fileName the path of the file `code` is from; its imports are looked up next to it
 * @param {string[]} extensions what a module's file ends with there: `.ts` and `.tsx` in src, `.d.ts` in dist
 */
export function withFileExtensions(code, fileName, extensions) {
  const sourceFile = ts.createSourceFile(
    fileName,
    code,
    ts.ScriptTarget.Latest,
  );
  let result = "";
  let end = 0;
  for (const specifier of moduleSpecifiers(sourceFile)) {
    if (!/^\.{1,2}(\/|$)/.test(specifier.text)) continue;
    const target = join(dirname(fileName), specifier.text);
    let suffix = "";
    if (isFile(target)) continue;
    else if (extensions.some((ext) => isFile(target + ext))) suffix = ".js";
    else if (extensions.some((ext) => isFile(join(target, `index${ext}`)))) {
      suffix = specifier.text.endsWith("/") ? "index.js" : "/index.js";
    } else continue;
    // Just before the closing quote.
    const position = specifier.getEnd() - 1;
    result += code.slice(end, position) + suffix;
    end = position;
  }
  return result + code.slice(end);
}
