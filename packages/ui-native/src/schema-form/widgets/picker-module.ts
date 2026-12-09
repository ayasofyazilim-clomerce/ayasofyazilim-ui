/**
 * The optional peer `@react-native-community/datetimepicker`, required in its
 * own module so a test can replace it by path (`jest.mock` on this file), which
 * resolves the same on every machine. The `require` stays literal: Metro bundles
 * a literal `require` in a `try` block (`allowOptionalDependencies`), and a
 * missing module is a runtime null here, not a bundling error.
 */
export type PickerModule = { default?: unknown };

export function loadPickerModule(): PickerModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@react-native-community/datetimepicker") as PickerModule;
  } catch {
    return null;
  }
}
