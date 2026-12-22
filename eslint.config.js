import js from "@eslint/js";
import eslintConfigPrettier from "eslint-config-prettier";
import onlyWarn from "eslint-plugin-only-warn";
import pluginReact from "eslint-plugin-react";
import pluginReactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * ESLint configuration for this React library. It inlines the monorepo's
 * former `@workspace/eslint-config/react-internal` preset so the package
 * lints on its own.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  js.configs.recommended,
  eslintConfigPrettier,
  ...tseslint.configs.recommended,
  {
    plugins: {
      onlyWarn,
    },
  },
  pluginReact.configs.flat.recommended,
  {
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      globals: {
        ...globals.serviceworker,
        ...globals.browser,
      },
    },
  },
  {
    plugins: {
      "react-hooks": pluginReactHooks,
    },
    settings: { react: { version: "detect" } },
    rules: {
      ...pluginReactHooks.configs.recommended.rules,
      // React scope no longer necessary with new JSX transform.
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
    },
  },
  {
    // Only a message in the editor (`only-warn` above): `pnpm type-check` fails
    // on `@radix-ui/*`, and `pnpm build` on the root of `radix-ui`.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@radix-ui/.+|radix-ui)$",
              message:
                'Import the primitive from the umbrella\'s subpath: `import * as DialogPrimitive from "radix-ui/dialog"`.',
            },
          ],
        },
      ],
    },
  },
  {
    // CommonJS config files (Jest, Babel, Metro, Tailwind) run in Node
    files: ["**/*.cjs", "packages/ui-native/example/*.config.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    ignores: [
      "**/dist/**",
      "coverage/**",
      "**/*.tgz",
      // the example app's generated native projects and Expo cache
      "packages/ui-native/example/android/**",
      "packages/ui-native/example/ios/**",
      "packages/ui-native/example/.expo/**",
    ],
  },
];
