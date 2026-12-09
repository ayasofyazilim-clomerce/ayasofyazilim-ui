// React Native code cannot be loaded in Node, so this checks the built files:
// both formats exist for every subpath, JSX goes through NativeWind's runtime
// (so `className` styles in apps), and nothing is imported beyond the
// package's declared dependencies and peers.
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const allowed = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
]);
const subpaths = Object.values(pkg.publishConfig.exports);
const problems = [];

const packageName = (spec) =>
  spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];

for (const entry of subpaths) {
  for (const file of [entry.import, entry.require, entry.types]) {
    const url = new URL(`../${file}`, import.meta.url);
    if (!existsSync(url)) {
      problems.push(`${file} is missing`);
      continue;
    }
    if (file === entry.types) continue;
    const code = readFileSync(url, "utf8");
    if (!code.includes("nativewind/jsx-runtime")) {
      problems.push(`${file} does not use nativewind/jsx-runtime`);
    }
    if (/["']react\/jsx(-dev)?-runtime["']/.test(code)) {
      problems.push(`${file} imports react/jsx-runtime (className would not style)`);
    }
    // esbuild's `__require` is invisible to Metro: an optional module would never be bundled
    if (/__require\(\s*["']/.test(code)) {
      problems.push(`${file} calls __require on a module: Metro cannot bundle it (use a literal require)`);
    }
    const specs = [
      ...code.matchAll(/\bfrom\s*["']([^"'.][^"']*)["']/g),
      ...code.matchAll(/\brequire\(\s*["']([^"'.][^"']*)["']\s*\)/g),
    ].map((m) => m[1]);
    for (const spec of new Set(specs)) {
      if (!allowed.has(packageName(spec))) problems.push(`${file} imports "${spec}", not a dependency`);
    }
  }
}

if (problems.length) {
  console.error(`dist check:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
console.log(`dist check: ok (${subpaths.length} subpath, esm + cjs)`);
