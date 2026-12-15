import fs from "node:fs";
import path from "node:path";
import React from "react";
import { render } from "@testing-library/react";
import { formatHex, interpolate, parse, wcagContrast } from "culori";
import { Badge } from "../components/badge";
import { Checkbox } from "../components/checkbox";
import { Input } from "../components/input";
import { InputGroup } from "../components/input-group";
import { RadioGroup, RadioGroupItem } from "../components/radio-group";
import { Select, SelectTrigger } from "../components/select";
import { Table } from "../components/table";
import { Textarea } from "../components/textarea";
import { Toggle } from "../components/toggle";
import { BASE_COLORS } from "../lib/theme";
import { customBaseVars } from "../lib/theme-custom-color";
import { THEME_PALETTES } from "../lib/theme-palettes";

/**
 * The filled AppShell's gray page canvas (light mode): its scope in `globals.css` re-points the theme's gray fills
 * one step away from the canvas and gives the form fields, the table and the outline badge a surface through the
 * `--field` token. These tests read the stylesheet itself, so the numbers they check are the ones that ship.
 */

const css = fs
  .readFileSync(path.join(__dirname, "../styles/globals.css"), "utf8")
  // One line per rule, so a selector that wraps can be found as written.
  .replace(/\s+/g, " ");

const ROOT = '[data-app-shell-chrome="filled"]';
const CANVAS = `${ROOT}:not(.dark *) [data-slot="sidebar-inset"]:not([data-slot="sidebar-inset"] *)`;
const SURFACES = `${ROOT}:not(.dark *) [data-slot="sidebar-inset"] :is([data-slot="sidebar-inset"], [data-slot="card"], .bg-card, .bg-background)`;

function declarationsOf(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const declarations: Record<string, string> = {};
  for (const match of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    declarations[match[1]!] = match[2]!.trim();
  }
  return declarations;
}

/** `color-mix(in oklab, var(--a) 94%, var(--b))` as its two variables and the share of the first. */
function parseMix(value: string) {
  const match =
    /^color-mix\(in oklab, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/.exec(
      value
    );
  expect(match).not.toBeNull();
  return { first: match![1]!, share: Number(match![2]) / 100, second: match![3]! };
}

/** CSS `color-mix(in oklab, a share, b)`. */
const mixColours = (a: string, b: string, share: number) =>
  formatHex(interpolate([a, b], "oklab")(1 - share)!);

const hex = (value: string) => formatHex(parse(value)!);

interface Palette {
  name: string;
  light: Record<string, string>;
}

function palettes(): Palette[] {
  const base: Palette[] = THEME_PALETTES.filter((palette) =>
    BASE_COLORS.some((name) => name === palette.name)
  ).map((palette) => ({
    name: palette.name,
    light: { ...palette.light },
  }));
  const picks = [
    "#0b2a5b",
    "#16a34a",
    "#dc2626",
    "#f5c518",
    "#808080",
    "#ffffff",
    "#000000",
  ];
  // A hue sweep at full chroma, for the tints the picker can make.
  for (let h = 0; h < 360; h += 30) {
    picks.push(formatHex({ mode: "oklch", l: 0.6, c: 0.3, h }));
  }
  const custom = picks.map((pick) => ({
    name: `custom ${pick}`,
    light: { ...customBaseVars(pick).light },
  }));
  return [...base, ...custom];
}

describe("the filled canvas scope in globals.css", () => {
  const declarations = declarationsOf(CANVAS);

  it("re-points the gray fills and gives fields the card colour", () => {
    expect(Object.keys(declarations).sort()).toEqual([
      "--accent",
      "--field",
      "--muted",
      "--muted-foreground",
      "--secondary",
    ]);
    expect(declarations["--field"]).toBe("var(--card)");
    expect(declarations["--muted"]).toBe(declarations["--accent"]);
    expect(declarations["--muted"]).toBe(declarations["--secondary"]);
  });

  it("never defines a token in terms of itself (a custom property cycle)", () => {
    for (const [name, value] of Object.entries(declarations)) {
      expect(value).not.toContain(`var(${name})`);
    }
  });

  it("is limited to light mode, to the filled chrome and to the outermost page area", () => {
    expect(CANVAS).toContain(":not(.dark *)");
    expect(CANVAS).toContain(ROOT);
    expect(CANVAS).toContain(':not([data-slot="sidebar-inset"] *)');
  });

  it("keeps --field transparent outside it, as a theme colour", () => {
    expect(css).toMatch(/:root \{[^}]*--field: transparent;/);
    expect(css).toContain("--color-field: var(--field);");
  });

  it("copies the theme's gray fills on the shell's root, where nothing re-points them", () => {
    expect(declarationsOf(ROOT)).toEqual({
      "--page-muted": "var(--muted)",
      "--page-accent": "var(--accent)",
      "--page-secondary": "var(--secondary)",
      "--page-muted-foreground": "var(--muted-foreground)",
    });
  });

  it("gives a card, a nested page area and a bg-card or bg-background element the theme's own fills back", () => {
    expect(declarationsOf(SURFACES)).toEqual({
      "--muted": "var(--page-muted)",
      "--accent": "var(--page-accent)",
      "--secondary": "var(--page-secondary)",
      "--muted-foreground": "var(--page-muted-foreground)",
      "--field": "transparent",
    });
  });

  it("fills the radio buttons of a third-party form theme with the field colour, in the base layer, in light mode on the canvas only", () => {
    const rule = `${ROOT}:not(.dark *) [data-slot="sidebar-inset"] [data-slot="radio-group-item"] { background-color: var(--field); }`;
    const at = css.indexOf(rule);
    expect(at).toBeGreaterThan(-1);
    // Unlayered CSS beats every Tailwind utility, so an app's own fill on an item would lose to this rule.
    const layer = css.lastIndexOf("@layer base {", at);
    expect(layer).toBeGreaterThan(-1);
    expect(css.slice(layer, at)).not.toContain("}}");
    expect(css.indexOf("@layer", layer + 1)).toBeGreaterThan(at);
  });

  it("derives from the canvas, the text colour and the theme's muted text only", () => {
    const fill = parseMix(declarations["--muted"]!);
    const text = parseMix(declarations["--muted-foreground"]!);
    expect([fill.first, fill.second]).toEqual([
      "--chrome-canvas",
      "--foreground",
    ]);
    expect([text.first, text.second]).toEqual([
      "--page-muted-foreground",
      "--foreground",
    ]);
  });

  describe("for every base colour and a sweep of custom picks", () => {
    const fillMix = parseMix(declarations["--muted"]!);
    const textMix = parseMix(declarations["--muted-foreground"]!);

    it.each(palettes())("$name: the fill shows and the text reads", (palette) => {
      const { light } = palette;
      // The theme paints the canvas with the base's own `muted`.
      const canvas = hex(light.muted!);
      const foreground = hex(light.foreground!);
      const fill = mixColours(canvas, foreground, fillMix.share);
      const text = mixColours(
        hex(light["muted-foreground"]!),
        foreground,
        textMix.share
      );
      // A tab track, a selected toggle or a hover stands out from the canvas.
      expect(wcagContrast(fill, canvas)).toBeGreaterThanOrEqual(1.1);
      // The muted text keeps 4.5:1 on the fill, on the canvas and on a card.
      expect(wcagContrast(text, fill)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(text, canvas)).toBeGreaterThanOrEqual(4.5);
      expect(wcagContrast(text, hex(light.card!))).toBeGreaterThanOrEqual(4.5);
      // The main text still reads on the fill.
      expect(wcagContrast(foreground, fill)).toBeGreaterThanOrEqual(7);
    });
  });
});

describe("the field token on the primitives", () => {
  it("fills the form fields, the table and the outline badge and toggle with it", () => {
    const { container } = render(
      <div>
        <Input data-testid="input" />
        <Textarea data-testid="textarea" />
        <Select>
          <SelectTrigger data-testid="select" />
        </Select>
        <InputGroup data-testid="group" />
        <Checkbox data-testid="checkbox" />
        <RadioGroup>
          <RadioGroupItem data-testid="radio" value="a" />
        </RadioGroup>
        <Table data-testid="table" />
        <Badge variant="outline" data-testid="badge">
          x
        </Badge>
        <Toggle variant="outline" data-testid="toggle">
          x
        </Toggle>
      </div>
    );
    for (const id of [
      "input",
      "textarea",
      "select",
      "group",
      "checkbox",
      "radio",
      "table",
      "badge",
      "toggle",
    ]) {
      const element = container.querySelector(`[data-testid="${id}"]`);
      expect(element).toHaveClass("bg-field");
      expect(element).not.toHaveClass("bg-transparent");
    }
  });

  it("leaves the coloured badge and the plain toggle alone", () => {
    const { container } = render(
      <div>
        <Badge data-testid="badge">x</Badge>
        <Toggle data-testid="toggle">x</Toggle>
      </div>
    );
    expect(container.querySelector('[data-testid="badge"]')).not.toHaveClass(
      "bg-field"
    );
    expect(container.querySelector('[data-testid="toggle"]')).toHaveClass(
      "bg-transparent"
    );
  });

  it("lets an app's own background class win over it", () => {
    const { container } = render(
      <div>
        <Input className="bg-muted" data-testid="input" />
        <Table className="bg-card" data-testid="table" />
      </div>
    );
    const input = container.querySelector('[data-testid="input"]');
    expect(input).toHaveClass("bg-muted");
    expect(input).not.toHaveClass("bg-field");
    const table = container.querySelector('[data-testid="table"]');
    expect(table).toHaveClass("bg-card");
    expect(table).not.toHaveClass("bg-field");
  });
});

describe("the field token on the composed fields", () => {
  const read = (file: string) =>
    fs.readFileSync(path.join(__dirname, "..", file), "utf8");

  // These components draw their own field-like surface. They must use the token, so a theme's gray page does not show
  // through them. A source check, because most of them need a browser to render.
  it.each([
    ["custom/date-picker/index.tsx"],
    ["custom/date-picker/lazy.tsx"],
    ["custom/tag-input.tsx"],
    ["custom/multi-select.tsx"],
    ["custom/async-select.tsx"],
    ["custom/rich-text-editor.tsx"],
    ["custom/schema-form/widgets/boolean.tsx"],
    ["components/input-otp.tsx"],
    ["components/checkbox.tsx"],
    ["components/radio-group.tsx"],
  ])("%s paints its field with bg-field", (file) => {
    expect(read(file)).toMatch(/\bbg-field\b/);
  });

  it("has no select trigger that inherits its parent's background", () => {
    for (const file of ["custom/multi-select.tsx", "custom/async-select.tsx"]) {
      expect(read(file)).not.toMatch(/\bbg-inherit\b/);
    }
  });
});
