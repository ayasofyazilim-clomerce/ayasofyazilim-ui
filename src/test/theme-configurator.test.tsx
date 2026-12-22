import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeConfigurator } from "../custom/theme-configurator";
import { cssColorToHex } from "../lib/theme-custom-color";
import {
  DEFAULT_THEME_CONFIG,
  parseThemeConfig,
  themeConfigToCss,
  type ThemeConfig,
  type ThemeFontName,
} from "../lib/theme";
import { THEME_PALETTES } from "../lib/theme-palettes";

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
});

const originalClipboard = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard",
);

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  } else {
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  }
});

function lightVar(palette: string, name: string): string | undefined {
  return THEME_PALETTES.find((candidate) => candidate.name === palette)?.light[
    name
  ];
}

function swatchOf(option: HTMLElement): HTMLElement {
  const swatch = option.querySelector<HTMLElement>("span[aria-hidden='true']");
  if (!swatch) throw new Error("option has no swatch");
  return swatch;
}

const CUSTOM: ThemeConfig = {
  ...DEFAULT_THEME_CONFIG,
  theme: "custom",
  customColor: "#14213d",
};

function setup(value: ThemeConfig) {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(<ThemeConfigurator value={value} onChange={onChange} />);
  return { user, onChange };
}

/** Picks `name` in the control `part`: an option of a select, or an item of a toggle group. */
async function choose(
  user: ReturnType<typeof userEvent.setup>,
  part: string,
  name: string,
) {
  const control = screen.getByTestId(`theme-configurator-${part}`);
  if (control.getAttribute("role") === "combobox") {
    await user.click(control);
    await user.click(await screen.findByRole("option", { name }));
  } else {
    await user.click(within(control).getByRole("radio", { name }));
  }
}

describe("ThemeConfigurator", () => {
  it("choosing Zinc in base-color calls onChange once with the new base colour", async () => {
    const value: ThemeConfig = { ...DEFAULT_THEME_CONFIG, theme: "blue" };
    const { user, onChange } = setup(value);

    await user.click(screen.getByTestId("theme-configurator-base-color"));
    await user.click(await screen.findByRole("option", { name: "Zinc" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ ...value, baseColor: "zinc" });
  });

  it("switching the base colour keeps a base-colour theme valid", async () => {
    const value = DEFAULT_THEME_CONFIG;
    expect(value.theme).toBe("neutral");
    const { user, onChange } = setup(value);

    await user.click(screen.getByTestId("theme-configurator-base-color"));
    await user.click(await screen.findByRole("option", { name: "Zinc" }));

    expect(onChange).toHaveBeenCalledWith({
      ...value,
      baseColor: "zinc",
      theme: "zinc",
    });
  });

  it("lists 19 themes (18 colours and Custom) for zinc and none of the other base colours", async () => {
    const { user } = setup({
      ...DEFAULT_THEME_CONFIG,
      baseColor: "zinc",
      theme: "blue",
    });

    await user.click(screen.getByTestId("theme-configurator-theme"));

    expect(await screen.findAllByRole("option")).toHaveLength(19);
    expect(screen.getByRole("option", { name: "Zinc" })).toBeInTheDocument();
    for (const name of [
      "Neutral",
      "Stone",
      "Mauve",
      "Olive",
      "Mist",
      "Taupe",
    ]) {
      expect(screen.queryByRole("option", { name })).not.toBeInTheDocument();
    }
  });

  it("draws a base colour's swatch from its light muted-foreground", async () => {
    const { user } = setup(DEFAULT_THEME_CONFIG);

    await user.click(screen.getByTestId("theme-configurator-base-color"));
    const option = await screen.findByRole("option", { name: "Stone" });

    expect(swatchOf(option).style.backgroundColor).toBe(
      lightVar("stone", "muted-foreground"),
    );
  });

  it("draws an accent's swatch from its light primary", async () => {
    const { user } = setup(DEFAULT_THEME_CONFIG);

    await user.click(screen.getByTestId("theme-configurator-theme"));
    const option = await screen.findByRole("option", { name: "Blue" });

    expect(swatchOf(option).style.backgroundColor).toBe(
      lightVar("blue", "primary"),
    );
  });

  it("choosing Inverted in menu-color sets menuColor", async () => {
    const value = DEFAULT_THEME_CONFIG;
    const { user, onChange } = setup(value);

    await user.click(
      within(screen.getByTestId("theme-configurator-menu-color")).getByRole(
        "radio",
        { name: "Inverted" },
      ),
    );

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ ...value, menuColor: "inverted" });
  });

  it.each<[string, string, Partial<ThemeConfig>]>([
    ["theme", "Blue", { theme: "blue" }],
    ["chart-color", "Amber", { chartColor: "amber" }],
    ["radius", "Large", { radius: "large" }],
    ["menu-appearance", "Translucent", { menuAppearance: "translucent" }],
    ["menu-accent", "Bold", { menuAccent: "bold" }],
  ])(
    "choosing %s %s calls onChange once with it",
    async (part, name, change) => {
      const value = DEFAULT_THEME_CONFIG;
      const { user, onChange } = setup(value);

      await choose(user, part, name);

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({ ...value, ...change });
    },
  );

  it("pressing the toggle item that is already pressed emits nothing", async () => {
    const { user, onChange } = setup(DEFAULT_THEME_CONFIG);

    await choose(user, "menu-color", "Default");
    await choose(user, "menu-appearance", "Solid");
    await choose(user, "menu-accent", "Subtle");

    expect(onChange).not.toHaveBeenCalled();
  });

  it("reset gives the default config", async () => {
    const { user, onChange } = setup({
      ...DEFAULT_THEME_CONFIG,
      baseColor: "zinc",
      theme: "blue",
      radius: "large",
    });

    await user.click(screen.getByTestId("theme-configurator-reset"));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(DEFAULT_THEME_CONFIG);
  });

  it("shuffle gives a config parseThemeConfig leaves unchanged", async () => {
    const { user, onChange } = setup(DEFAULT_THEME_CONFIG);

    await user.click(screen.getByTestId("theme-configurator-shuffle"));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as ThemeConfig;
    expect(parseThemeConfig(next)).toEqual(next);
  });

  it("shows labels passed in instead of the English ones", () => {
    render(
      <ThemeConfigurator
        value={DEFAULT_THEME_CONFIG}
        onChange={jest.fn()}
        labels={{ baseColor: "Temel renk" }}
      />,
    );

    expect(screen.getByText("Temel renk")).toBeInTheDocument();
    expect(screen.queryByText("Base colour")).not.toBeInTheDocument();
  });

  it("shows the custom colour labels passed in instead of the English ones", async () => {
    const user = userEvent.setup();
    render(
      <ThemeConfigurator
        value={CUSTOM}
        onChange={jest.fn()}
        labels={{
          custom: "Özel",
          customColor: "Özel renk",
          customColorArea: "Doygunluk ve parlaklık",
          customColorHue: "Ton",
          customColorHex: "Onaltılık",
          exactColor: "Tam rengi her yerde kullan",
          exactColorHint: "Koyu mod ve bağlantılar okunmaz olabilir.",
        }}
      />,
    );

    expect(screen.getByRole("group", { name: "Özel renk" })).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Onaltılık" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("theme-configurator-custom-color-area")).getByRole(
        "slider",
        { name: /Doygunluk ve parlaklık/ },
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("theme-configurator-custom-color-hue")).getByRole(
        "slider",
        { name: /Ton/ },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Tam rengi her yerde kullan" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Koyu mod ve bağlantılar okunmaz olabilir."),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("theme-configurator-theme"));
    expect(
      await screen.findByRole("option", { name: "Özel" }),
    ).toBeInTheDocument();
  });

  describe("custom colour", () => {
    it("lists Custom last in Theme", async () => {
      const { user } = setup({
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        theme: "blue",
      });

      await user.click(screen.getByTestId("theme-configurator-theme"));

      const options = await screen.findAllByRole("option");
      expect(options).toHaveLength(19);
      expect(options[options.length - 1]).toHaveTextContent("Custom");
    });

    it("choosing Custom starts from the current theme's light primary", async () => {
      const value: ThemeConfig = { ...DEFAULT_THEME_CONFIG, theme: "blue" };
      const { user, onChange } = setup(value);

      await choose(user, "theme", "Custom");

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({
        ...value,
        theme: "custom",
        customColor: cssColorToHex(lightVar("blue", "primary") ?? ""),
      });
    });

    it("shows the picker and the exact-colour box only while Theme is Custom", () => {
      const { unmount } = render(
        <ThemeConfigurator value={CUSTOM} onChange={jest.fn()} />,
      );
      expect(
        screen.getByTestId("theme-configurator-custom-color-area"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("theme-configurator-custom-color-hue"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("theme-configurator-custom-color-hex"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("theme-configurator-exact-color"),
      ).toBeInTheDocument();
      unmount();

      render(
        <ThemeConfigurator
          value={{ ...DEFAULT_THEME_CONFIG, theme: "blue" }}
          onChange={jest.fn()}
        />,
      );
      expect(
        screen.queryByTestId("theme-configurator-custom-color-hex"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("theme-configurator-exact-color"),
      ).not.toBeInTheDocument();
    });

    it("typing a hex in the picker sets customColor", async () => {
      const { user, onChange } = setup(CUSTOM);

      const field = screen.getByTestId("theme-configurator-custom-color-hex");
      await user.clear(field);
      await user.type(field, "#ffc300");
      await user.tab();

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({ ...CUSTOM, customColor: "#ffc300" });
    });

    it("ticking the box sets exactColor", async () => {
      const { user, onChange } = setup(CUSTOM);
      await user.click(screen.getByTestId("theme-configurator-exact-color"));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({ ...CUSTOM, exactColor: true });
    });

    it("unticking the box removes exactColor", async () => {
      const { user, onChange } = setup({ ...CUSTOM, exactColor: true });

      await user.click(screen.getByTestId("theme-configurator-exact-color"));

      expect(onChange).toHaveBeenCalledTimes(1);
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next).toEqual(CUSTOM);
      expect("exactColor" in next).toBe(false);
    });

    it("links the box to its hint and its label", () => {
      render(<ThemeConfigurator value={CUSTOM} onChange={jest.fn()} />);

      const box = screen.getByRole("checkbox", {
        name: "Use the exact colour everywhere",
      });
      expect(box).toHaveAccessibleDescription(
        "Dark mode and links may be hard to read.",
      );
    });

    it("lists Custom in Chart colour only while Theme is Custom", async () => {
      const { user } = setup(CUSTOM);
      await user.click(screen.getByTestId("theme-configurator-chart-color"));
      const options = await screen.findAllByRole("option");
      expect(options[options.length - 1]).toHaveTextContent("Custom");
      expect(options[0]).toHaveTextContent("Default");
    });

    it("does not list Custom in Chart colour when Theme is an accent", async () => {
      const { user } = setup({ ...DEFAULT_THEME_CONFIG, theme: "blue" });

      await user.click(screen.getByTestId("theme-configurator-chart-color"));

      await screen.findAllByRole("option");
      expect(
        screen.queryByRole("option", { name: "Custom" }),
      ).not.toBeInTheDocument();
    });

    it("changing the base colour keeps the custom colour", async () => {
      const value: ThemeConfig = { ...CUSTOM, exactColor: true };
      const { user, onChange } = setup(value);

      await choose(user, "base-color", "Zinc");

      expect(onChange).toHaveBeenCalledWith({ ...value, baseColor: "zinc" });
    });

    it("changing the menu accent keeps the custom colour", async () => {
      const value: ThemeConfig = { ...CUSTOM, exactColor: true };
      const { user, onChange } = setup(value);

      await choose(user, "menu-accent", "Bold");

      expect(onChange).toHaveBeenCalledWith({ ...value, menuAccent: "bold" });
    });

    it("changing the radius keeps the custom colour", async () => {
      const value: ThemeConfig = { ...CUSTOM, exactColor: true };
      const { user, onChange } = setup(value);

      await choose(user, "radius", "Large");

      expect(onChange).toHaveBeenCalledWith({ ...value, radius: "large" });
    });

    it("shuffle keeps a custom theme, its colour and exactColor", async () => {
      const value: ThemeConfig = { ...CUSTOM, exactColor: true };
      const { user, onChange } = setup(value);

      await user.click(screen.getByTestId("theme-configurator-shuffle"));

      expect(onChange).toHaveBeenCalledTimes(1);
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next).toMatchObject({
        theme: "custom",
        customColor: "#14213d",
        exactColor: true,
      });
      expect(parseThemeConfig(next)).toEqual(next);
    });

    it("shuffle of a base-colour theme adds no custom colour", async () => {
      const { user, onChange } = setup(DEFAULT_THEME_CONFIG);

      await user.click(screen.getByTestId("theme-configurator-shuffle"));

      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.theme).not.toBe("custom");
      expect("customColor" in next).toBe(false);
    });
  });

  describe("custom base colour", () => {
    const CUSTOM_BASE: ThemeConfig = {
      ...DEFAULT_THEME_CONFIG,
      baseColor: "custom",
      customBaseColor: "#172554",
      theme: "blue",
    };

    it("lists Custom last in Base colour", async () => {
      const { user } = setup(DEFAULT_THEME_CONFIG);

      await user.click(screen.getByTestId("theme-configurator-base-color"));

      const options = await screen.findAllByRole("option");
      expect(options).toHaveLength(8);
      expect(options[options.length - 1]).toHaveTextContent("Custom");
    });

    it("choosing Custom starts from the base colour's swatch and keeps an accent theme", async () => {
      const value: ThemeConfig = {
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        theme: "blue",
        chartColor: "teal",
      };
      const { user, onChange } = setup(value);

      await choose(user, "base-color", "Custom");

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({
        ...value,
        baseColor: "custom",
        customBaseColor: cssColorToHex(lightVar("zinc", "muted-foreground") ?? ""),
      });
    });

    it("choosing Custom turns the base colour's own theme into a custom one in its primary", async () => {
      const value: ThemeConfig = {
        ...DEFAULT_THEME_CONFIG,
        baseColor: "zinc",
        theme: "zinc",
        chartColor: "zinc",
      };
      const { user, onChange } = setup(value);

      await choose(user, "base-color", "Custom");

      expect(onChange).toHaveBeenCalledWith({
        ...value,
        baseColor: "custom",
        customBaseColor: cssColorToHex(lightVar("zinc", "muted-foreground") ?? ""),
        theme: "custom",
        customColor: cssColorToHex(lightVar("zinc", "primary") ?? ""),
        chartColor: "default",
      });
    });

    it("shows the base colour picker only while Base colour is Custom", () => {
      const { unmount } = render(
        <ThemeConfigurator value={CUSTOM_BASE} onChange={jest.fn()} />,
      );
      for (const part of ["area", "hue", "hex"]) {
        expect(
          screen.getByTestId(`theme-configurator-custom-base-color-${part}`),
        ).toBeInTheDocument();
      }
      expect(
        screen.getByRole("group", { name: "Custom base colour" }),
      ).toBeInTheDocument();
      unmount();

      render(
        <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
      );
      expect(
        screen.queryByTestId("theme-configurator-custom-base-color-hex"),
      ).not.toBeInTheDocument();
    });

    it("typing a hex in the base colour picker sets customBaseColor", async () => {
      const { user, onChange } = setup(CUSTOM_BASE);

      const field = screen.getByTestId(
        "theme-configurator-custom-base-color-hex",
      );
      await user.clear(field);
      await user.type(field, "#1E40AF");
      await user.tab();

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({
        ...CUSTOM_BASE,
        customBaseColor: "#1e40af",
      });
    });

    it("lists the accents and Custom in Theme, and no base colour", async () => {
      const { user } = setup(CUSTOM_BASE);

      await user.click(screen.getByTestId("theme-configurator-theme"));

      const options = await screen.findAllByRole("option");
      expect(options).toHaveLength(18);
      for (const name of ["Neutral", "Zinc", "Stone"]) {
        expect(
          screen.queryByRole("option", { name }),
        ).not.toBeInTheDocument();
      }
      expect(options[options.length - 1]).toHaveTextContent("Custom");
    });

    it("draws the Custom option's swatch in the base colour", async () => {
      const { user } = setup(CUSTOM_BASE);

      await user.click(screen.getByTestId("theme-configurator-base-color"));

      // The selected option's first hidden span is its check mark: find the swatch by its style.
      const custom = await screen.findByRole("option", { name: "Custom" });
      expect(custom.querySelector("span[style]")).toHaveStyle({
        backgroundColor: "#172554",
      });
    });

    it("choosing a named base colour drops customBaseColor", async () => {
      const { user, onChange } = setup(CUSTOM_BASE);

      await choose(user, "base-color", "Stone");

      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.baseColor).toBe("stone");
      expect("customBaseColor" in next).toBe(false);
      expect(next.theme).toBe("blue");
    });

    it("shuffle keeps a custom base colour", async () => {
      const { user, onChange } = setup(CUSTOM_BASE);

      await user.click(screen.getByTestId("theme-configurator-shuffle"));

      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.baseColor).toBe("custom");
      expect(next.customBaseColor).toBe("#172554");
      expect(parseThemeConfig(next)).toEqual(next);
    });

    it("shows the base colour picker's label passed in", () => {
      render(
        <ThemeConfigurator
          value={CUSTOM_BASE}
          onChange={jest.fn()}
          labels={{ customBaseColor: "Özel temel renk" }}
        />,
      );
      expect(
        screen.getByRole("group", { name: "Özel temel renk" }),
      ).toBeInTheDocument();
    });
  });

  describe("header and rail", () => {
    const PRIMARY: ThemeConfig = {
      ...DEFAULT_THEME_CONFIG,
      theme: "blue",
      chromeColor: "primary",
    };

    it("choosing Primary sets chromeColor", async () => {
      const value: ThemeConfig = { ...DEFAULT_THEME_CONFIG, theme: "blue" };
      const { user, onChange } = setup(value);

      await choose(user, "chrome-color", "Primary");

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({ ...value, chromeColor: "primary" });
    });

    it("choosing Default drops chromeColor and the highlight", async () => {
      const { user, onChange } = setup({ ...PRIMARY, chromeHighlight: "#eab308" });

      await choose(user, "chrome-color", "Default");

      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect("chromeColor" in next).toBe(false);
      expect("chromeHighlight" in next).toBe(false);
    });

    it("shows the highlight only with a primary chrome, and its picker only when custom", () => {
      const { unmount } = render(
        <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
      );
      expect(
        screen.queryByTestId("theme-configurator-chrome-highlight"),
      ).not.toBeInTheDocument();
      unmount();

      const second = render(
        <ThemeConfigurator value={PRIMARY} onChange={jest.fn()} />,
      );
      expect(
        screen.getByTestId("theme-configurator-chrome-highlight"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("theme-configurator-chrome-highlight-color-hex"),
      ).not.toBeInTheDocument();
      second.unmount();

      render(
        <ThemeConfigurator
          value={{ ...PRIMARY, chromeHighlight: "#eab308" }}
          onChange={jest.fn()}
        />,
      );
      expect(
        screen.getByRole("group", { name: "Highlight colour" }),
      ).toBeInTheDocument();
    });

    it("choosing a custom highlight starts from the stylesheet's light gray", async () => {
      const { user, onChange } = setup(PRIMARY);

      await choose(user, "chrome-highlight", "Custom");

      expect(onChange).toHaveBeenCalledWith({
        ...PRIMARY,
        chromeHighlight: "#e5e5e5",
      });
    });

    it("typing a hex in the highlight picker sets chromeHighlight", async () => {
      const value: ThemeConfig = { ...PRIMARY, chromeHighlight: "#e5e5e5" };
      const { user, onChange } = setup(value);

      const field = screen.getByTestId(
        "theme-configurator-chrome-highlight-color-hex",
      );
      await user.clear(field);
      await user.type(field, "#EAB308");
      await user.tab();

      expect(onChange).toHaveBeenCalledWith({
        ...value,
        chromeHighlight: "#eab308",
      });
    });

    it("shuffle keeps the header and rail", async () => {
      const value: ThemeConfig = { ...PRIMARY, chromeHighlight: "#eab308" };
      const { user, onChange } = setup(value);

      await user.click(screen.getByTestId("theme-configurator-shuffle"));

      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.chromeColor).toBe("primary");
      expect(next.chromeHighlight).toBe("#eab308");
    });
  });

  describe("card style", () => {
    it("shows the stylesheet's own small shadow and border for a config without them", () => {
      render(
        <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
      );
      expect(
        screen.getByTestId("theme-configurator-card-shadow"),
      ).toHaveTextContent("Small");
      expect(
        within(screen.getByTestId("theme-configurator-card-border")).getByRole(
          "radio",
          { name: "On" },
        ),
      ).toBeChecked();
    });

    it("choosing Large sets cardShadow", async () => {
      const { user, onChange } = setup(DEFAULT_THEME_CONFIG);
      await choose(user, "card-shadow", "Large");
      expect(onChange).toHaveBeenLastCalledWith({
        ...DEFAULT_THEME_CONFIG,
        cardShadow: "large",
      });
    });

    it("choosing Small drops cardShadow", async () => {
      const { user, onChange } = setup({
        ...DEFAULT_THEME_CONFIG,
        cardShadow: "none",
      });
      await choose(user, "card-shadow", "Small");
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect("cardShadow" in next).toBe(false);
    });

    it("choosing Off sets cardBorder", async () => {
      const { user, onChange } = setup(DEFAULT_THEME_CONFIG);
      await choose(user, "card-border", "Off");
      expect(onChange).toHaveBeenLastCalledWith({
        ...DEFAULT_THEME_CONFIG,
        cardBorder: "off",
      });
    });

    it("choosing On drops cardBorder", async () => {
      const { user, onChange } = setup({
        ...DEFAULT_THEME_CONFIG,
        cardBorder: "off",
      });
      await choose(user, "card-border", "On");
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect("cardBorder" in next).toBe(false);
    });

    it("shuffle keeps the card style", async () => {
      const { user, onChange } = setup({
        ...DEFAULT_THEME_CONFIG,
        cardShadow: "large",
        cardBorder: "off",
      });
      await user.click(screen.getByTestId("theme-configurator-shuffle"));
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.cardShadow).toBe("large");
      expect(next.cardBorder).toBe("off");
    });

    it("shows the card labels passed in", async () => {
      const user = userEvent.setup();
      render(
        <ThemeConfigurator
          value={DEFAULT_THEME_CONFIG}
          onChange={jest.fn()}
          labels={{
            cardShadow: "Kart gölgesi",
            cardShadowNone: "Yok",
            cardShadowSmall: "Küçük",
            cardShadowMedium: "Orta",
            cardShadowLarge: "Büyük",
            cardBorder: "Kart kenarlığı",
            cardBorderOn: "Açık",
            cardBorderOff: "Kapalı",
          }}
        />,
      );
      expect(
        screen.getByRole("combobox", { name: "Kart gölgesi" }),
      ).toHaveTextContent("Küçük");
      const border = screen.getByRole("radiogroup", { name: "Kart kenarlığı" });
      expect(within(border).getByRole("radio", { name: "Açık" })).toBeChecked();
      expect(
        within(border).getByRole("radio", { name: "Kapalı" }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("combobox", { name: "Kart gölgesi" }));
      for (const name of ["Yok", "Küçük", "Orta", "Büyük"]) {
        expect(
          await screen.findByRole("option", { name }),
        ).toBeInTheDocument();
      }
    });
  });

  describe("sidebar", () => {
    it("shows the defaults (Icons, Sidebar, Left) for a config without them", () => {
      render(
        <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
      );
      expect(
        screen.getByTestId("theme-configurator-sidebar-collapse"),
      ).toHaveTextContent("Icons");
      expect(
        screen.getByTestId("theme-configurator-sidebar-variant"),
      ).toHaveTextContent("Sidebar");
      expect(
        within(screen.getByTestId("theme-configurator-sidebar-side")).getByRole(
          "radio",
          { name: "Left" },
        ),
      ).toBeChecked();
    });

    it("choosing Off screen, Inset and back sets and drops the fields", async () => {
      const { user, onChange } = setup(DEFAULT_THEME_CONFIG);
      await choose(user, "sidebar-collapse", "Off screen");
      expect(onChange).toHaveBeenLastCalledWith({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "offcanvas",
      });
      await choose(user, "sidebar-variant", "Inset");
      expect(onChange).toHaveBeenLastCalledWith({
        ...DEFAULT_THEME_CONFIG,
        sidebarVariant: "inset",
      });
    });

    it("choosing Icons and Sidebar drops the fields", async () => {
      const { user, onChange } = setup({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "none",
        sidebarVariant: "floating",
      });
      await choose(user, "sidebar-collapse", "Icons");
      const collapsed = onChange.mock.calls[0][0] as ThemeConfig;
      expect("sidebarCollapse" in collapsed).toBe(false);
      await choose(user, "sidebar-variant", "Sidebar");
      const styled = onChange.mock.calls[1][0] as ThemeConfig;
      expect("sidebarVariant" in styled).toBe(false);
    });

    it("choosing Right switches Icons to Off screen", async () => {
      const { user, onChange } = setup(DEFAULT_THEME_CONFIG);
      await user.click(
        within(screen.getByTestId("theme-configurator-sidebar-side")).getByRole(
          "radio",
          { name: "Right" },
        ),
      );
      expect(onChange).toHaveBeenLastCalledWith({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "offcanvas",
        sidebarSide: "right",
      });
    });

    it("with Right, Icons is disabled and the others are not", async () => {
      const { user } = setup({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "offcanvas",
        sidebarSide: "right",
      });
      await user.click(
        screen.getByTestId("theme-configurator-sidebar-collapse"),
      );
      expect(
        await screen.findByRole("option", { name: "Icons" }),
      ).toHaveAttribute("aria-disabled", "true");
      expect(
        screen.getByRole("option", { name: "None" }),
      ).not.toHaveAttribute("aria-disabled", "true");
    });

    it("with Left, Icons can be chosen", async () => {
      const { user } = setup({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "none",
      });
      await user.click(
        screen.getByTestId("theme-configurator-sidebar-collapse"),
      );
      expect(
        await screen.findByRole("option", { name: "Icons" }),
      ).not.toHaveAttribute("aria-disabled", "true");
    });

    it("shuffle keeps the sidebar options", async () => {
      const { user, onChange } = setup({
        ...DEFAULT_THEME_CONFIG,
        sidebarCollapse: "none",
        sidebarVariant: "inset",
        sidebarSide: "right",
      });
      await user.click(screen.getByTestId("theme-configurator-shuffle"));
      const next = onChange.mock.calls[0][0] as ThemeConfig;
      expect(next.sidebarCollapse).toBe("none");
      expect(next.sidebarVariant).toBe("inset");
      expect(next.sidebarSide).toBe("right");
    });

    it("shows the sidebar labels passed in", async () => {
      const user = userEvent.setup();
      render(
        <ThemeConfigurator
          value={DEFAULT_THEME_CONFIG}
          onChange={jest.fn()}
          labels={{
            sidebarCollapse: "Kenar çubuğu daralması",
            sidebarCollapseIcon: "Simgeler",
            sidebarCollapseOffcanvas: "Ekran dışı",
            sidebarCollapseNone: "Yok",
            sidebarVariant: "Kenar çubuğu stili",
            sidebarVariantSidebar: "Kenar çubuğu",
            sidebarVariantFloating: "Yüzen",
            sidebarVariantInset: "İçe gömülü",
            sidebarSide: "Kenar çubuğu yeri",
            sidebarSideLeft: "Sol",
            sidebarSideRight: "Sağ",
          }}
        />,
      );
      const side = screen.getByRole("radiogroup", { name: "Kenar çubuğu yeri" });
      expect(within(side).getByRole("radio", { name: "Sol" })).toBeChecked();
      expect(within(side).getByRole("radio", { name: "Sağ" })).toBeInTheDocument();
      expect(
        screen.getByRole("combobox", { name: "Kenar çubuğu stili" }),
      ).toHaveTextContent("Kenar çubuğu");
      await user.click(
        screen.getByRole("combobox", { name: "Kenar çubuğu daralması" }),
      );
      for (const name of ["Simgeler", "Ekran dışı", "Yok"]) {
        expect(await screen.findByRole("option", { name })).toBeInTheDocument();
      }
      await user.keyboard("{Escape}");
      await user.click(
        screen.getByRole("combobox", { name: "Kenar çubuğu stili" }),
      );
      for (const name of ["Kenar çubuğu", "Yüzen", "İçe gömülü"]) {
        expect(await screen.findByRole("option", { name })).toBeInTheDocument();
      }
    });
  });

  it("labels every control", () => {
    render(
      <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
    );

    for (const name of [
      "Base colour",
      "Theme",
      "Chart colour",
      "Radius",
      "Card shadow",
      "Sidebar collapse",
      "Sidebar style",
    ]) {
      expect(screen.getByRole("combobox", { name })).toBeInTheDocument();
    }
    for (const name of [
      "Menu colour",
      "Menu appearance",
      "Menu accent",
      "Header and rail",
      "Card border",
      "Sidebar side",
    ]) {
      expect(screen.getByRole("radiogroup", { name })).toBeInTheDocument();
    }
    for (const name of ["Shuffle", "Reset", "Copy CSS"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("labels every control of a custom theme", () => {
    render(<ThemeConfigurator value={CUSTOM} onChange={jest.fn()} />);

    expect(screen.getByRole("group", { name: "Custom colour" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Hex" })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Use the exact colour everywhere" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Dark mode and links may be hard to read."),
    ).toBeInTheDocument();
  });

  it("shows colour names passed in instead of the palette titles", () => {
    render(
      <ThemeConfigurator
        value={{ ...DEFAULT_THEME_CONFIG, baseColor: "zinc", theme: "blue" }}
        onChange={jest.fn()}
        colorLabels={{ zinc: "Çinko" }}
      />,
    );

    expect(
      within(screen.getByTestId("theme-configurator-base-color")).getByText(
        "Çinko",
      ),
    ).toBeInTheDocument();
  });

  it("disables copy-css when the config needs no css", () => {
    render(
      <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
    );

    expect(themeConfigToCss(DEFAULT_THEME_CONFIG)).toBe("");
    expect(screen.getByTestId("theme-configurator-copy-css")).toBeDisabled();
  });

  it("enables copy-css for an accent theme", () => {
    render(
      <ThemeConfigurator
        value={{ ...DEFAULT_THEME_CONFIG, theme: "blue" }}
        onChange={jest.fn()}
      />,
    );

    expect(screen.getByTestId("theme-configurator-copy-css")).toBeEnabled();
  });

  it("copy-css puts the config's css on the clipboard", async () => {
    const value: ThemeConfig = {
      ...DEFAULT_THEME_CONFIG,
      baseColor: "zinc",
      theme: "blue",
      radius: "large",
    };
    const user = userEvent.setup();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<ThemeConfigurator value={value} onChange={jest.fn()} />);

    await user.click(screen.getByTestId("theme-configurator-copy-css"));

    const css = themeConfigToCss(value);
    expect(css).not.toBe("");
    expect(writeText).toHaveBeenCalledWith(css);
  });

  describe("font", () => {
    function setupFonts(value: ThemeConfig, fonts?: readonly ThemeFontName[]) {
      const user = userEvent.setup();
      const onChange = jest.fn();
      render(
        <ThemeConfigurator value={value} onChange={onChange} fonts={fonts} />,
      );
      return { user, onChange };
    }

    it("shows no font control without fonts, or with an empty list", () => {
      const { unmount } = render(
        <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
      );
      expect(
        screen.queryByTestId("theme-configurator-font"),
      ).not.toBeInTheDocument();
      unmount();

      render(
        <ThemeConfigurator
          value={DEFAULT_THEME_CONFIG}
          onChange={jest.fn()}
          fonts={[]}
        />,
      );
      expect(
        screen.queryByTestId("theme-configurator-font"),
      ).not.toBeInTheDocument();
    });

    it("lists Default and the given fonts under their group labels", async () => {
      const { user } = setupFonts(DEFAULT_THEME_CONFIG, ["inter", "lora"]);

      await user.click(screen.getByTestId("theme-configurator-font"));

      expect(
        (await screen.findAllByRole("option")).map((o) => o.textContent),
      ).toEqual(["Default", "Inter", "Lora"]);
      expect(screen.getByText("Sans")).toBeInTheDocument();
      expect(screen.getByText("Serif")).toBeInTheDocument();
      expect(screen.queryByText("Mono")).not.toBeInTheDocument();
    });

    it("lists fonts in the library's order, whatever order they are given in", async () => {
      const { user } = setupFonts(DEFAULT_THEME_CONFIG, [
        "lora",
        "jetbrains-mono",
        "inter",
      ]);

      await user.click(screen.getByTestId("theme-configurator-font"));

      expect(
        (await screen.findAllByRole("option")).map((o) => o.textContent),
      ).toEqual(["Default", "Inter", "JetBrains Mono", "Lora"]);
      for (const group of ["Sans", "Mono", "Serif"]) {
        expect(screen.getByText(group)).toBeInTheDocument();
      }
    });

    it("choosing Lora calls onChange with font lora", async () => {
      const { user, onChange } = setupFonts(DEFAULT_THEME_CONFIG, [
        "inter",
        "lora",
      ]);

      await choose(user, "font", "Lora");

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({
        ...DEFAULT_THEME_CONFIG,
        font: "lora",
      });
    });

    it("draws each font option in its own font", async () => {
      const { user } = setupFonts(DEFAULT_THEME_CONFIG, ["inter", "lora"]);

      await user.click(screen.getByTestId("theme-configurator-font"));

      const lora = await screen.findByRole("option", { name: "Lora" });
      const inter = screen.getByRole("option", { name: "Inter" });
      expect(lora.querySelector<HTMLElement>("[style]")?.style.fontFamily).toBe(
        "var(--font-lora)",
      );
      expect(
        inter.querySelector<HTMLElement>("[style]")?.style.fontFamily,
      ).toBe("var(--font-inter)");
    });

    it("still lists a value.font the app did not give", async () => {
      const { user } = setupFonts({ ...DEFAULT_THEME_CONFIG, font: "lora" }, [
        "inter",
      ]);

      await user.click(screen.getByTestId("theme-configurator-font"));

      expect(
        (await screen.findAllByRole("option")).map((o) => o.textContent),
      ).toEqual(["Default", "Inter", "Lora"]);
      expect(screen.getByTestId("theme-configurator-font")).toHaveTextContent(
        "Lora",
      );
    });

    it("shuffle keeps the chosen font", async () => {
      const { user, onChange } = setupFonts(
        { ...DEFAULT_THEME_CONFIG, font: "lora" },
        ["lora"],
      );

      await user.click(screen.getByTestId("theme-configurator-shuffle"));

      expect(onChange).toHaveBeenCalledTimes(1);
      expect((onChange.mock.calls[0][0] as ThemeConfig).font).toBe("lora");
    });

    it("reset gives font default", async () => {
      const { user, onChange } = setupFonts(
        { ...DEFAULT_THEME_CONFIG, font: "lora" },
        ["lora"],
      );

      await user.click(screen.getByTestId("theme-configurator-reset"));

      expect(onChange).toHaveBeenCalledWith(DEFAULT_THEME_CONFIG);
    });

    it("shows a font label passed in", () => {
      render(
        <ThemeConfigurator
          value={DEFAULT_THEME_CONFIG}
          onChange={jest.fn()}
          fonts={["inter"]}
          labels={{ font: "Yazı tipi" }}
        />,
      );

      expect(screen.getByText("Yazı tipi")).toBeInTheDocument();
      expect(screen.queryByText("Font")).not.toBeInTheDocument();
    });
  });
});

describe("ThemeConfigurator: linkColor", () => {
  const value: ThemeConfig = {
    ...DEFAULT_THEME_CONFIG,
    theme: "custom",
    customColor: "#14213d",
    linkColor: "#1d4ed8",
  };

  it.each([
    ["base-color", "Zinc"],
    ["theme", "Blue"],
    ["menu-color", "Inverted"],
    ["header-and-rail", "Primary"],
  ])("keeps it when %s changes", async (part, name) => {
    const { user, onChange } = setup(value);
    await choose(user, part === "header-and-rail" ? "chrome-color" : part, name);
    expect(onChange.mock.calls[0]![0].linkColor).toBe("#1d4ed8");
  });

  it("keeps it on shuffle", async () => {
    const { user, onChange } = setup(value);
    await user.click(screen.getByTestId("theme-configurator-shuffle"));
    expect(onChange.mock.calls[0]![0].linkColor).toBe("#1d4ed8");
  });
});
