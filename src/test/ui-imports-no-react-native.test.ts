import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/**
 * @ayasofyazilim-clomerce/ui is web-only. React Native lives in
 * packages/ui-native, which depends on the shared core, never the other way
 * round: nothing under src/ may import react-native or the native package.
 */
const SRC = resolve(__dirname, "..");
const FORBIDDEN = /from\s+["'](react-native(\/[^"']*)?|@ayasofyazilim-clomerce\/ui-native(\/[^"']*)?|nativewind(\/[^"']*)?)["']/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

it("the web library imports nothing from React Native", () => {
  const self = resolve(__filename);
  const offenders = files(SRC)
    .filter((file) => resolve(file) !== self)
    .filter((file) => FORBIDDEN.test(readFileSync(file, "utf8")))
    .map((file) => relative(SRC, file));
  expect(offenders).toEqual([]);
});
