import { readFile, writeFile } from "node:fs/promises";
import { defineConfig } from "tsup";

const PICKER = "@react-native-community/datetimepicker";

// ESM and CommonJS, one file per subpath. JSX is compiled with NativeWind's
// runtime (`jsxImportSource: "nativewind"`) so `className` keeps working in
// apps: their Babel does not rewrite JSX that is already compiled in
// node_modules. Dependencies and peers stay external.
export default defineConfig({
  entry: { "schema-form/index": "src/schema-form/index.tsx" },
  format: ["esm", "cjs"],
  dts: false, // declarations come from tsc (tsconfig.build.json)
  sourcemap: true,
  clean: true,
  target: "es2022",
  jsx: "automatic",
  esbuildOptions(options) {
    options.jsxImportSource = "nativewind";
  },
  outExtension: ({ format }) => ({ js: format === "cjs" ? ".cjs" : ".js" }),
  // esbuild turns a bundled ESM `require("<external>")` into `__require(...)`,
  // which Metro cannot see: it never bundles the optional picker, and the date
  // widget falls back to the text input on a device. Metro bundles a literal
  // `require("...")` (with `allowOptionalDependencies`, a missing one is a
  // runtime null), so the ESM build keeps the literal call.
  onSuccess: async () => {
    const file = "dist/schema-form/index.js";
    const code = await readFile(file, "utf8");
    await writeFile(file, code.replaceAll(`__require("${PICKER}")`, `require("${PICKER}")`));
  },
});
