import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/**
 * SchemaForm's core (behaviour shared by the web SchemaForm and the React
 * Native registry) must not import anything tied to a platform: no DOM, no
 * Radix, no shadcn, no React Native, no Tailwind helpers. This walks its
 * import graph and allows only the packages below and files inside
 * `core/`, `utils/` and `types.ts`.
 */
const SRC = resolve(__dirname, "..");
const SCHEMA_FORM = join(SRC, "custom", "schema-form");
const ENTRY = join(SCHEMA_FORM, "core", "index.ts");

const ALLOWED_PACKAGES = new Set([
  "react",
  "@rjsf/core",
  "@rjsf/utils",
  "@rjsf/validator-ajv8",
  "lodash",
]);

function allowedFile(file: string): boolean {
  const rel = relative(SCHEMA_FORM, file).replace(/\\/g, "/");
  return (
    rel.startsWith("core/") || rel.startsWith("utils/") || rel === "types.ts"
  );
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
  const re = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g;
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
    if (!allowedFile(file)) {
      problems.push(`reaches ${relative(SRC, file)}`);
      continue;
    }
    for (const spec of specifiers(readFileSync(file, "utf8"))) {
      let target: string | null = null;
      if (spec.startsWith(".")) {
        target = resolveSource(resolve(dirname(file), spec));
      } else if (spec.startsWith("@ayasofyazilim-clomerce/ui/")) {
        target = resolveSource(join(SRC, spec.slice("@ayasofyazilim-clomerce/ui/".length)));
      } else if (!ALLOWED_PACKAGES.has(packageName(spec))) {
        problems.push(`${relative(SRC, file)} imports "${spec}"`);
        continue;
      } else {
        continue;
      }
      if (!target) problems.push(`${relative(SRC, file)}: cannot resolve "${spec}"`);
      else queue.push(target);
    }
  }
  expect(problems).toEqual([]);
  expect(seen.size).toBeGreaterThan(1);
});
