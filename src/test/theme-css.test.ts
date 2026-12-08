import { THEME_PALETTES, type ThemePalette } from "../lib/theme-palettes";
import {
  BASE_COLORS,
  DEFAULT_THEME_CONFIG,
  MENU_SURFACES,
  type ThemeConfig,
  themeColorsFor,
  themeConfigToCss,
} from "../lib/theme";

const LIGHT = ":root:root";
const DARK = ":root.dark";

const withConfig = (overrides: Partial<ThemeConfig>): ThemeConfig => ({
  ...DEFAULT_THEME_CONFIG,
  ...overrides,
});

const palette = (name: string): ThemePalette => {
  const found = THEME_PALETTES.find((p) => p.name === name);
  if (!found) throw new Error(`missing palette ${name}`);
  return found;
};

const surface = (slot: string) => `[data-slot="${slot}"]`;

interface Rule {
  selectors: string[];
  declarations: [string, string][];
}

/** The output's rules, one per line: the selector list and the declarations in order. */
function rules(css: string): Rule[] {
  return css.split("\n").map((line) => {
    const open = line.indexOf("{");
    return {
      selectors: line.slice(0, open).split(","),
      declarations: line
        .slice(open + 1, -1)
        .split(";")
        .map((declaration) => {
          const colon = declaration.indexOf(":");
          return [declaration.slice(0, colon), declaration.slice(colon + 1)];
        }),
    };
  });
}

/** The declarations of the rule whose whole selector is `selector` (empty when there is none). */
function block(css: string, selector: string): Map<string, string> {
  const found = rules(css).find(
    (rule) => rule.selectors.length === 1 && rule.selectors[0] === selector,
  );
  return new Map(found?.declarations);
}

describe("themeConfigToCss", () => {
  it("gives an empty string for the default config", () => {
    expect(themeConfigToCss(DEFAULT_THEME_CONFIG)).toBe("");
  });

  it("emits a non-neutral base colour as both blocks, without charts, radius or link", () => {
    const css = themeConfigToCss(
      withConfig({ baseColor: "zinc", theme: "zinc" }),
    );

    expect(css).toContain(`${LIGHT}{`);
    expect(css).toContain(`${DARK}{`);
    expect(block(css, LIGHT).get("--background")).toBe(
      palette("zinc").light.background,
    );
    expect(block(css, DARK).get("--background")).toBe(
      palette("zinc").dark.background,
    );
    expect(css).not.toContain("--chart-1:");
    expect(css).not.toContain("--radius:");
    expect(css).not.toContain("--link:");
  });

  it("lays an accent over the base colour and points the link at it", () => {
    const css = themeConfigToCss(
      withConfig({ baseColor: "neutral", theme: "blue" }),
    );
    const light = block(css, LIGHT);

    expect(light.get("--primary")).toBe(palette("blue").light.primary);
    expect(light.get("--background")).toBe(palette("neutral").light.background);
    expect(block(css, DARK).get("--primary")).toBe(
      palette("blue").dark.primary,
    );
    expect(css).toContain("--link:var(--primary)");
    expect(css).not.toContain("--chart-1:");
  });

  /** A variable set in the light block but not the dark one would beat the stylesheet's `.dark` value in dark mode. */
  const lightOnly = (config: ThemeConfig) => {
    const css = themeConfigToCss(config);
    const dark = block(css, DARK);
    return [...block(css, LIGHT).keys()].filter(
      (name) => name !== "--radius" && name !== "--link" && !dark.has(name),
    );
  };

  it("sets every light variable in the dark block too", () => {
    expect(
      lightOnly(
        withConfig({
          baseColor: "zinc",
          theme: "blue",
          chartColor: "amber",
          radius: "large",
        }),
      ),
    ).toEqual([]);
  });

  it("sets every light variable in the dark block too, for every base colour and theme", () => {
    const configs = BASE_COLORS.flatMap((baseColor) =>
      themeColorsFor(baseColor).map((theme) =>
        withConfig({ baseColor, theme, chartColor: theme }),
      ),
    );

    for (const config of configs) {
      expect({ ...config, lightOnly: lightOnly(config) }).toEqual({
        ...config,
        lightOnly: [],
      });
    }
  });

  it("takes the chart colours from the chart colour's palette in both blocks", () => {
    const css = themeConfigToCss(withConfig({ chartColor: "amber" }));

    expect(css).toContain(`${LIGHT}{--chart-1:oklch(0.879 0.169 91.605)`);
    expect(block(css, DARK).get("--chart-1")).toBe("oklch(0.879 0.169 91.605)");
    expect(block(css, LIGHT).get("--chart-5")).toBe(
      palette("amber").light["chart-5"],
    );
  });

  it("sets the radius in the light block only", () => {
    expect(themeConfigToCss(withConfig({ radius: "large" }))).toBe(
      `${LIGHT}{--radius:0.875rem}`,
    );
    expect(themeConfigToCss(withConfig({ radius: "none" }))).toBe(
      `${LIGHT}{--radius:0rem}`,
    );
  });

  it("gives every menu surface the other mode's colours when inverted", () => {
    const css = themeConfigToCss(withConfig({ menuColor: "inverted" }));

    expect(MENU_SURFACES).toEqual([
      "dropdown-menu-content",
      "dropdown-menu-sub-content",
      "context-menu-content",
      "context-menu-sub-content",
      "menubar-content",
      "menubar-sub-content",
      "select-content",
    ]);
    for (const slot of MENU_SURFACES) {
      const light = `${LIGHT} ${surface(slot)}`;
      const dark = `${DARK} ${surface(slot)}`;

      expect(css).toContain(`${light}{`);
      expect([...block(css, light).keys()]).toEqual([
        "--popover",
        "--popover-foreground",
        "--accent",
        "--accent-foreground",
        "--muted-foreground",
        "--border",
      ]);
      expect(block(css, light).get("--popover")).toBe("oklch(0.205 0 0)");
      expect(block(css, dark).get("--popover")).toBe("oklch(1 0 0)");
      // Same specificity, and `:root:root` matches in dark mode too: the dark rule has to come later.
      expect(css.indexOf(`${dark}{`)).toBeGreaterThan(css.indexOf(`${light}{`));
    }
  });

  it("makes the menu surfaces see-through when translucent", () => {
    const css = themeConfigToCss(withConfig({ menuAppearance: "translucent" }));

    expect(css).toContain("backdrop-filter:blur(12px)");
    for (const slot of MENU_SURFACES) {
      expect(css).toContain(
        `${surface(slot)}{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}`,
      );
    }
  });

  it("points the menu accent at the primary colour when bold", () => {
    const css = themeConfigToCss(withConfig({ menuAccent: "bold" }));

    expect(css).toContain("--accent:var(--primary)");
    for (const slot of MENU_SURFACES) {
      expect(css).toContain(
        `${LIGHT} ${surface(slot)},${DARK} ${surface(slot)}{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}`,
      );
    }
  });

  it("lets bold win over inverted", () => {
    const css = themeConfigToCss(
      withConfig({ menuColor: "inverted", menuAccent: "bold" }),
    );
    const selector = `${LIGHT} ${surface("dropdown-menu-content")}`;
    const accents = rules(css)
      .filter((rule) => rule.selectors.includes(selector))
      .flatMap((rule) =>
        rule.declarations.filter(([name]) => name === "--accent"),
      );

    expect(accents.length).toBeGreaterThan(1);
    expect(accents.at(-1)).toEqual(["--accent", "var(--primary)"]);
  });

  it("gives the same string for the same config", () => {
    const config = withConfig({
      baseColor: "zinc",
      theme: "blue",
      chartColor: "amber",
      radius: "large",
      menuColor: "inverted",
      menuAppearance: "translucent",
      menuAccent: "bold",
    });

    expect(themeConfigToCss({ ...config })).toBe(themeConfigToCss(config));
    expect(themeConfigToCss(config)).toMatchInlineSnapshot(`
":root:root{--background:oklch(1 0 0);--foreground:oklch(0.141 0.005 285.823);--card:oklch(1 0 0);--card-foreground:oklch(0.141 0.005 285.823);--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--primary:oklch(0.488 0.243 264.376);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.967 0.001 286.375);--secondary-foreground:oklch(0.21 0.006 285.885);--muted:oklch(0.967 0.001 286.375);--muted-foreground:oklch(0.552 0.016 285.938);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--destructive:oklch(0.577 0.245 27.325);--border:oklch(0.92 0.004 286.32);--input:oklch(0.92 0.004 286.32);--ring:oklch(0.705 0.015 286.067);--sidebar:oklch(0.985 0 0);--sidebar-foreground:oklch(0.141 0.005 285.823);--sidebar-primary:oklch(0.546 0.245 262.881);--sidebar-primary-foreground:oklch(0.97 0.014 254.604);--sidebar-accent:oklch(0.967 0.001 286.375);--sidebar-accent-foreground:oklch(0.21 0.006 285.885);--sidebar-border:oklch(0.92 0.004 286.32);--sidebar-ring:oklch(0.705 0.015 286.067);--chart-1:oklch(0.879 0.169 91.605);--chart-2:oklch(0.769 0.188 70.08);--chart-3:oklch(0.666 0.179 58.318);--chart-4:oklch(0.555 0.163 48.998);--chart-5:oklch(0.473 0.137 46.201);--radius:0.875rem;--link:var(--primary)}
:root.dark{--background:oklch(0.141 0.005 285.823);--foreground:oklch(0.985 0 0);--card:oklch(0.21 0.006 285.885);--card-foreground:oklch(0.985 0 0);--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--primary:oklch(0.424 0.199 265.638);--primary-foreground:oklch(0.97 0.014 254.604);--secondary:oklch(0.274 0.006 286.033);--secondary-foreground:oklch(0.985 0 0);--muted:oklch(0.274 0.006 286.033);--muted-foreground:oklch(0.705 0.015 286.067);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--destructive:oklch(0.704 0.191 22.216);--border:oklch(1 0 0 / 10%);--input:oklch(1 0 0 / 15%);--ring:oklch(0.552 0.016 285.938);--sidebar:oklch(0.21 0.006 285.885);--sidebar-foreground:oklch(0.985 0 0);--sidebar-primary:oklch(0.623 0.214 259.815);--sidebar-primary-foreground:oklch(0.97 0.014 254.604);--sidebar-accent:oklch(0.274 0.006 286.033);--sidebar-accent-foreground:oklch(0.985 0 0);--sidebar-border:oklch(1 0 0 / 10%);--sidebar-ring:oklch(0.552 0.016 285.938);--chart-1:oklch(0.879 0.169 91.605);--chart-2:oklch(0.769 0.188 70.08);--chart-3:oklch(0.666 0.179 58.318);--chart-4:oklch(0.555 0.163 48.998);--chart-5:oklch(0.473 0.137 46.201)}
:root:root [data-slot="dropdown-menu-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="dropdown-menu-sub-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="context-menu-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="context-menu-sub-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="menubar-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="menubar-sub-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root:root [data-slot="select-content"]{--popover:oklch(0.21 0.006 285.885);--popover-foreground:oklch(0.985 0 0);--accent:oklch(0.274 0.006 286.033);--accent-foreground:oklch(0.985 0 0);--muted-foreground:oklch(0.705 0.015 286.067);--border:oklch(1 0 0 / 10%)}
:root.dark [data-slot="dropdown-menu-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="dropdown-menu-sub-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="context-menu-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="context-menu-sub-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="menubar-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="menubar-sub-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
:root.dark [data-slot="select-content"]{--popover:oklch(1 0 0);--popover-foreground:oklch(0.141 0.005 285.823);--accent:oklch(0.967 0.001 286.375);--accent-foreground:oklch(0.21 0.006 285.885);--muted-foreground:oklch(0.552 0.016 285.938);--border:oklch(0.92 0.004 286.32)}
[data-slot="dropdown-menu-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="dropdown-menu-sub-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="context-menu-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="context-menu-sub-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="menubar-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="menubar-sub-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
[data-slot="select-content"]{background-color:color-mix(in oklch,var(--popover) 80%,transparent);backdrop-filter:blur(12px)}
:root:root [data-slot="dropdown-menu-content"],:root.dark [data-slot="dropdown-menu-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="dropdown-menu-sub-content"],:root.dark [data-slot="dropdown-menu-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="context-menu-content"],:root.dark [data-slot="context-menu-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="context-menu-sub-content"],:root.dark [data-slot="context-menu-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="menubar-content"],:root.dark [data-slot="menubar-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="menubar-sub-content"],:root.dark [data-slot="menubar-sub-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}
:root:root [data-slot="select-content"],:root.dark [data-slot="select-content"]{--accent:var(--primary);--accent-foreground:var(--primary-foreground)}"
`);
  });
});
