// Jest only (the build uses tsup). Expo's preset with NativeWind's JSX
// runtime, as in an app on NativeWind, so tests see `className` resolved to
// styles (test/styles.test.tsx). jest-expo looks for babel.config.js only, so
// jest.config.cjs names this file.
module.exports = {
  presets: [
    [require.resolve("expo/internal/babel-preset"), { jsxImportSource: "nativewind" }],
  ],
};
