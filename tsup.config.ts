import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, relative } from "node:path";
import { defineConfig, type Options } from "tsup";
import { withFileExtensions } from "./scripts/relative-imports.mjs";

// Files the JavaScript imports or the consumer's CSS pipeline reads, copied
// next to the emitted modules so relative paths keep working.
const STATIC_FILE = /\.(json|css|png|jpe?g|gif|svg|webp|woff2?|ttf|eot)$/;

function staticFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "test" && dir === "src" ? [] : staticFiles(full);
    }
    return STATIC_FILE.test(entry.name) ? [full] : [];
  });
}

function copy(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

// Node's ESM loader does not guess: `./theme-palettes` has to be
// `./theme-palettes.js` in dist. Done as esbuild loads each module, so esbuild
// writes the source maps for exactly the text they carry.
const relativeImports: NonNullable<Options["esbuildPlugins"]>[number] = {
  name: "relative-import-extensions",
  setup(build) {
    build.onLoad({ filter: /\.tsx?$/ }, async ({ path }) => ({
      contents: withFileExtensions(await readFile(path, "utf8"), path, [
        ".ts",
        ".tsx",
      ]),
      loader: extname(path) === ".tsx" ? "tsx" : "ts",
    }));
  },
};

export default defineConfig({
  // One output file per source module (no bundling), so every subpath export
  // maps to its own file and "use client" directives stay per module. A
  // `demo.tsx` is built too, because its parent module re-exports the demo;
  // scripts/exports.mjs keeps it out of the exports map.
  entry: [
    "src/{aria,components,custom,hooks,lib}/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.{test,spec}.{ts,tsx}",
    "!src/**/__tests__/**",
  ],
  format: ["esm"],
  bundle: false,
  dts: false,
  sourcemap: true,
  clean: true,
  splitting: false,
  target: "es2022",
  outDir: "dist",
  esbuildPlugins: [relativeImports],
  async onSuccess() {
    for (const file of staticFiles("src")) {
      copy(file, join("dist", relative("src", file)));
    }
    copy("postcss.config.mjs", join("dist", "postcss.config.mjs"));
  },
});
