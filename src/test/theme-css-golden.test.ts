import { createHash } from "node:crypto";
import {
  ACCENTS,
  BASE_COLORS,
  COMMAND_DIALOG_SURFACE,
  RADII,
  THEME_FONTS,
  themeConfigToCss,
  type ThemeConfig,
} from "../lib/theme";

/**
 * Every config a named base colour can make, rendered to CSS and hashed. The
 * hash was taken on main before the custom base colour existed (0.10.0), so a change
 * that alters the CSS of any old config fails here.
 */

/**
 * The command palette's rules came after 0.10.0 (the menu options reach it now),
 * each on a line of its own; everything else must still be what 0.10.0 rendered.
 */
function withoutPaletteRules(css: string): string {
  return css
    .split("\n")
    .filter((line) => !line.includes(COMMAND_DIALOG_SURFACE))
    .join("\n");
}
function oldConfigs(): unknown[] {
  const configs: unknown[] = [];
  const base = {
    version: 1,
    radius: "default",
    menuColor: "default",
    menuAppearance: "solid",
    menuAccent: "subtle",
    font: "default",
  };
  for (const baseColor of BASE_COLORS) {
    const themes = [baseColor, ...ACCENTS];
    for (const theme of themes) {
      for (const chartColor of ["default", ...themes]) {
        configs.push({ ...base, baseColor, theme, chartColor });
      }
    }
    for (const customColor of ["#14213d", "#ffc300", "#808080", "#1e40af"]) {
      for (const chartColor of ["default", "custom", "blue", baseColor]) {
        for (const exactColor of [undefined, true]) {
          configs.push({
            ...base,
            baseColor,
            theme: "custom",
            customColor,
            exactColor,
            chartColor,
          });
        }
      }
    }
    for (const menuColor of ["default", "inverted"]) {
      for (const menuAppearance of ["solid", "translucent"]) {
        for (const menuAccent of ["subtle", "bold"]) {
          for (const theme of [baseColor, "blue"]) {
            configs.push({
              ...base,
              baseColor,
              theme,
              chartColor: "default",
              menuColor,
              menuAppearance,
              menuAccent,
            });
          }
        }
      }
    }
    for (const { name } of RADII) {
      configs.push({
        ...base,
        baseColor,
        theme: baseColor,
        chartColor: "default",
        radius: name,
      });
    }
  }
  for (const { name } of THEME_FONTS) {
    configs.push({
      ...base,
      baseColor: "neutral",
      theme: "neutral",
      chartColor: "default",
      font: name,
    });
  }
  return configs;
}

describe("themeConfigToCss for configs without a custom base colour", () => {
  it("is byte for byte what 0.10.0 rendered", () => {
    const configs = oldConfigs();
    const hash = createHash("sha256");
    for (const config of configs) {
      hash.update(JSON.stringify(config));
      hash.update("\0");
      hash.update(withoutPaletteRules(themeConfigToCss(config as ThemeConfig)));
      hash.update("\0");
    }
    expect(configs).toHaveLength(2791);
    expect(hash.digest("hex")).toBe(
      "3369afbfc48beb7ef4ac0acc8f4c8b4810d60e9d05cb8fc5c756e0f91b4041b7",
    );
  });
});
