import { defineConfig } from "tsup";

// One bundle, ESM and CommonJS. Dependencies and the react
// peer stay external. Consumed by web bundlers (through
// @ayasofyazilim-clomerce/ui) and by Metro in React Native apps.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: false, // declarations come from tsc (tsconfig.build.json), as in the root package
  sourcemap: true,
  clean: true,
  target: "es2022",
  outExtension: ({ format }) => ({ js: format === "cjs" ? ".cjs" : ".js" }),
});
