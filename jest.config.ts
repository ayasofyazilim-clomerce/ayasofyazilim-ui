import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "<rootDir>/jest-environment.js",
  roots: ["<rootDir>/src"],
  testMatch: ["**/__tests__/**/*.{ts,tsx}", "**/*.{spec,test}.{ts,tsx}"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@ayasofyazilim-clomerce/ui/(.*)$": "<rootDir>/src/$1",
    "\\.(css|less|scss|sass)$": "identity-obj-proxy",
  },
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          jsx: "react-jsx",
          ignoreDeprecations: "6.0",
          rootDir: ".",
        },
      },
    ],
    "^.+\\.(js|jsx|mjs)$": [
      "ts-jest",
      {
        tsconfig: {
          allowJs: true,
          jsx: "react-jsx",
          ignoreDeprecations: "6.0",
          rootDir: ".",
        },
      },
    ],
  },
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.stories.{ts,tsx}",
    "!src/**/index.{ts,tsx}",
    // Tests, their helpers and fixtures are not library code. A fixture can also
    // be run as source in a fresh process, which coverage counters would break.
    "!src/test/**",
  ],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  coveragePathIgnorePatterns: ["/node_modules/", "/dist/"],
  // ESM-only packages must be transformed. pnpm nests them under
  // node_modules/.pnpm/<name>@<v>/node_modules/<name>, so skip ".pnpm" in the
  // first segment and let the package name decide at the inner one.
  // @x0k/json-schema-merge arrives with @rjsf/utils 6.11, d3-* with @xyflow/react.
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|react-doc-viewer|react-phone-number-input|lucide-react|culori|@x0k/json-schema-merge|@xyflow|d3-[a-z-]+)/)",
  ],
};

export default config;
