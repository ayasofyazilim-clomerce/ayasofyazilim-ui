/**
 * The theme's colours come from the app's tokens, light and dark. Tailwind
 * compiles the package's classes with NativeWind's preset and Reusables'
 * tokens, react-native-css-interop registers the CSS, and the tests read the
 * resolved props, as on a device.
 *
 * Fixes from step 3a: the placeholder colour (a `placeholderClassName` is not
 * mapped by NativeWind 4.2, so the system colour stayed, unreadable in dark
 * mode) and the off track of the switch (React Native's Switch ignored the
 * tokens).
 */
import path from "node:path";
import type { RJSFSchema } from "@rjsf/utils";
import { cssToReactNativeRuntimeOptions } from "nativewind/dist/metro/common";
import postcss from "postcss";
import {
  act,
  colorScheme,
  render,
  screen,
  setupAllComponents,
} from "react-native-css-interop/test";
import { Platform, StyleSheet } from "react-native";
import tailwindcss from "tailwindcss";
import { NativeSchemaForm } from "../src/schema-form";
import { tailwindTheme, tokensCss } from "./tailwind-theme";

let css = "";

beforeAll(async () => {
  // NativeWind's preset builds the native variants (`placeholder:` moves the
  // colour to placeholderTextColor) only when it knows the platform, as
  // Metro tells it in an app. It reads the platform when it loads.
  process.env.NATIVEWIND_OS = Platform.OS;
  const result = await postcss([
    tailwindcss({
      darkMode: "class",
      content: [path.join(__dirname, "../src/**/*.tsx")],
      // a CommonJS config without types, loaded after NATIVEWIND_OS is set
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      presets: [require("nativewind/preset")],
      theme: tailwindTheme,
    }),
  ]).process(tokensCss, { from: undefined });
  css = result.css;
  // Tailwind scans every source file: slow on a loaded machine, past Jest's 5 s
}, 60_000);

// css-interop's test setup clears its registry before each test; register
// React Native's components again, as NativeWind's runtime does in an app.
beforeEach(() => setupAllComponents());
afterEach(() => act(() => colorScheme.set("light")));

const schema: RJSFSchema = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name" },
    notes: { type: "string", title: "Notes" },
    newsletter: { type: "boolean", title: "Newsletter" },
  },
};

const uiSchema = {
  name: { "ui:placeholder": "Jane Doe" },
  notes: { "ui:widget": "textarea", "ui:placeholder": "Anything else" },
  newsletter: { "ui:widget": "switch" },
};

function renderForm(formData: Record<string, unknown> = {}) {
  return render(
    <NativeSchemaForm schema={schema} uiSchema={uiSchema} formData={formData} />,
    { css, cssOptions: cssToReactNativeRuntimeOptions }
  );
}

const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};

/** The token's colour as the runtime writes it, e.g. "hsl(130, 30%, 64%)"; spacing ignored. */
const hsl = (h: number, s: number, l: number, alpha?: number) => {
  // the alpha comes back as a float32 (0.800000011920929)
  const a = alpha === undefined ? [] : [`${alpha}`.replace(".", String.raw`\.`) + String.raw`\d*`];
  const parts = [`${h}`, `${s}%`, `${l}%`, ...a];
  return new RegExp(String.raw`^hsla?\(\s*` + parts.join(String.raw`\s*[,/ ]\s*`) + String.raw`\s*\)$`);
};

describe("placeholder colour", () => {
  it("is the muted-foreground token in light mode", () => {
    renderForm();
    expect(screen.getByTestId("root_name").props.placeholderTextColor).toMatch(
      hsl(20, 20, 45)
    );
    expect(screen.getByTestId("root_notes").props.placeholderTextColor).toMatch(
      hsl(20, 20, 45)
    );
  });

  it("follows the dark token", () => {
    renderForm();
    act(() => colorScheme.set("dark"));
    expect(screen.getByTestId("root_name").props.placeholderTextColor).toMatch(
      hsl(130, 30, 64)
    );
    expect(screen.getByTestId("root_notes").props.placeholderTextColor).toMatch(
      hsl(130, 30, 64)
    );
  });
});

describe("switch colours", () => {
  it("draws the off track with the input token, light and dark", () => {
    renderForm({ newsletter: false });
    expect(styleOf("root_newsletter").backgroundColor).toMatch(hsl(40, 40, 90));
    act(() => colorScheme.set("dark"));
    expect(styleOf("root_newsletter").backgroundColor).toMatch(
      hsl(150, 50, 15, 0.8)
    );
  });

  it("draws the on track with the primary token", () => {
    renderForm({ newsletter: true });
    expect(styleOf("root_newsletter").backgroundColor).toMatch(hsl(60, 60, 9));
    act(() => colorScheme.set("dark"));
    expect(styleOf("root_newsletter").backgroundColor).toMatch(hsl(170, 70, 98));
  });
});
