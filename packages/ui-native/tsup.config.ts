import { defineConfig } from "tsup";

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
});
