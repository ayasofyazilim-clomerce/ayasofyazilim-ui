import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeConfigurator } from "../custom/theme-configurator";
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

  it("lists 18 themes for zinc and none of the other base colours", async () => {
    const { user } = setup({
      ...DEFAULT_THEME_CONFIG,
      baseColor: "zinc",
      theme: "blue",
    });

    await user.click(screen.getByTestId("theme-configurator-theme"));

    expect(await screen.findAllByRole("option")).toHaveLength(18);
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

  it("labels every control", () => {
    render(
      <ThemeConfigurator value={DEFAULT_THEME_CONFIG} onChange={jest.fn()} />,
    );

    for (const name of ["Base colour", "Theme", "Chart colour", "Radius"]) {
      expect(screen.getByRole("combobox", { name })).toBeInTheDocument();
    }
    for (const name of ["Menu colour", "Menu appearance", "Menu accent"]) {
      expect(screen.getByRole("radiogroup", { name })).toBeInTheDocument();
    }
    for (const name of ["Shuffle", "Reset", "Copy CSS"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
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
