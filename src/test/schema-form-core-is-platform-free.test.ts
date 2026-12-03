import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/**
 * @ayasofyazilim-clomerce/schema-form-core (behaviour shared by the web
 * SchemaForm and the React Native one) must not import anything tied to a
 * platform: no DOM, no Radix, no shadcn, no React Native, no Tailwind helpers.
 * This walks its import graph from src/index.ts and allows only the packages
 * below and files inside the package; its declared dependencies must stay
 * inside the same set.
 */
const SRC = resolve(__dirname, "..");
const PACKAGE = resolve(SRC, "..", "packages", "schema-form-core");
const PACKAGE_SRC = join(PACKAGE, "src");
const ENTRY = join(PACKAGE_SRC, "index.ts");

const ALLOWED_PACKAGES = new Set([
  "react",
  "@rjsf/core",
  "@rjsf/utils",
  "@rjsf/validator-ajv8",
  "lodash",
]);

function insidePackage(file: string): boolean {
  return !relative(PACKAGE_SRC, file).startsWith("..");
}

function resolveSource(base: string): string | null {
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ];
  return (
    candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null
  );
}

function specifiers(source: string): string[] {
  const out: string[] = [];
  const re =
    /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g;
  for (const m of source.matchAll(re)) out.push((m[1] ?? m[2])!);
  return out;
}

function packageName(spec: string): string {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
}

it("the schema-form core imports nothing platform-specific", () => {
  const problems: string[] = [];
  const seen = new Set<string>();
  const queue = [ENTRY];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!insidePackage(file)) {
      problems.push(`reaches ${relative(PACKAGE, file)}`);
      continue;
    }
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      if (spec.startsWith(".")) {
        const target = resolveSource(resolve(dirname(file), spec));
        if (target) queue.push(target);
        else problems.push(`${relative(PACKAGE, file)}: cannot resolve "${spec}"`);
      } else if (!ALLOWED_PACKAGES.has(packageName(spec))) {
        problems.push(`${relative(PACKAGE, file)} imports "${spec}"`);
      }
    }
  }
  expect(problems).toEqual([]);
  expect(seen.size).toBeGreaterThan(1);
});

it("the schema-form core declares only platform-free dependencies", () => {
  const pkg = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8"));
  const declared = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ];
  expect(declared.filter((name) => !ALLOWED_PACKAGES.has(name))).toEqual([]);
});
