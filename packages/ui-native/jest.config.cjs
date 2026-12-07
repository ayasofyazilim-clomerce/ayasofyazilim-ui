/** Jest for the native package: jest-expo (React Native, Hermes-like environment). */
const path = require("node:path");

module.exports = {
  preset: "jest-expo",
  roots: ["<rootDir>/test"],
  // The shared core is linked from the workspace; make it (and @rjsf/*) use
  // this package's React 19.1.0, the React Native renderer's version.
  moduleNameMapper: {
    "^react$": path.join(__dirname, "node_modules/react"),
    "^react/(.*)$": path.join(__dirname, "node_modules/react/$1"),
  },
  // pnpm nests packages under node_modules/.pnpm/<name>@<v>/node_modules/<name>:
  // skip ".pnpm" and let the inner package name decide.
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@rjsf/.*|@x0k/.*|markdown-to-jsx|nativewind|react-native-css-interop))",
  ],
};
