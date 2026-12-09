import { THEME_PALETTES, THEME_PALETTES_SOURCE } from "../lib/theme-palettes";

const BASE = ["neutral", "stone", "zinc", "mauve", "olive", "mist", "taupe"];
const ACCENTS = [
  "amber",
  "blue",
  "cyan",
  "emerald",
  "fuchsia",
  "green",
  "indigo",
  "lime",
  "orange",
  "pink",
  "purple",
  "red",
  "rose",
  "sky",
  "teal",
  "violet",
  "yellow",
];

const byName = (name: string) => {
  const palette = THEME_PALETTES.find((p) => p.name === name);
  if (!palette) throw new Error(`missing palette ${name}`);
  return palette;
};

describe("THEME_PALETTES", () => {
  it("has 24 palettes in shadcn's order", () => {
    expect(THEME_PALETTES).toHaveLength(24);
    expect(THEME_PALETTES.map((p) => p.name)).toEqual([...BASE, ...ACCENTS]);
  });

  it("keeps shadcn's values untouched", () => {
    expect(byName("neutral").light.primary).toBe("oklch(0.205 0 0)");
    expect(byName("neutral").dark["sidebar-primary"]).toBe(
      "oklch(0.488 0.243 264.376)",
    );
    expect(byName("amber").light.primary).toBe("oklch(0.555 0.163 48.998)");
  });

  // Two quirks of shadcn's source, kept as is: the seven base colours define `radius` only in light, and rose
  // defines `sidebar` only in dark. Every other key is in both blocks.
  const QUIRKS: Record<string, { lightOnly: string[]; darkOnly: string[] }> = {
    ...Object.fromEntries(
      BASE.map((n) => [n, { lightOnly: ["radius"], darkOnly: [] }]),
    ),
    rose: { lightOnly: [], darkOnly: ["sidebar"] },
  };

  it("gives light and dark the same keys, apart from the known quirks", () => {
    for (const p of THEME_PALETTES) {
      const light = Object.keys(p.light);
      const dark = Object.keys(p.dark);
      const q = QUIRKS[p.name] ?? { lightOnly: [], darkOnly: [] };
      expect(light.filter((k) => !dark.includes(k)).sort()).toEqual(
        q.lightOnly,
      );
      expect(dark.filter((k) => !light.includes(k)).sort()).toEqual(q.darkOnly);
    }
  });

  it("gives every accent chart-1 to chart-5", () => {
    for (const name of ACCENTS) {
      for (const mode of ["light", "dark"] as const) {
        for (let i = 1; i <= 5; i++) {
          expect(byName(name)[mode][`chart-${i}`]).toEqual(expect.any(String));
        }
      }
    }
  });

  it("records its source", () => {
    expect(THEME_PALETTES_SOURCE).toContain(
      "c666d3cf934de461faf5ebfb24717cf06ab3bbd5",
    );
  });
});
