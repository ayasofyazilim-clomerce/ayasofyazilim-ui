import { formatBytes } from "../lib/utils";

describe("formatBytes", () => {
  it("names the unit for a size in each range", () => {
    expect(formatBytes(512)).toBe("512 Bytes");
    expect(formatBytes(1024 * 1024 * 2)).toBe("2 MB");
    expect(formatBytes(1536, { decimals: 1, sizeType: "accurate" })).toBe(
      "1.5 KiB"
    );
  });

  it("says zero in the same unit as every other small size", () => {
    expect(formatBytes(0)).toBe("0 Bytes");
  });

  it("stays in the largest unit past it instead of an unrelated one", () => {
    const pib = 1024 ** 5;
    expect(formatBytes(pib)).toBe("1024 TB");
    expect(formatBytes(pib, { sizeType: "accurate" })).toBe("1024 TiB");
  });

  it("takes the caller's unit names", () => {
    const units = ["Bayt", "KB", "MB", "GB", "TB"];
    expect(formatBytes(0, { units })).toBe("0 Bayt");
    expect(formatBytes(100, { units })).toBe("100 Bayt");
    expect(formatBytes(1024 * 1024 * 2, { units })).toBe("2 MB");
  });
});

describe("formatBytes with a locale", () => {
  const size = (bytes: number, locale: string) =>
    formatBytes(bytes, { locale, decimals: 1, units: ["B", "KB", "MB"] });

  it("has one decimal at most, and none on whole bytes", () => {
    expect(size(0, "en")).toBe("0 B");
    expect(size(153, "en")).toBe("153 B");
    expect(size(1023, "en")).toBe("1,023 B");
    expect(size(1024, "en")).toBe("1 KB");
    expect(size(1536, "en")).toBe("1.5 KB");
    expect(size(361024, "en")).toBe("352.6 KB");
    expect(size(1024 * 1024, "en")).toBe("1 MB");
    expect(size(10 * 1024 * 1024, "en")).toBe("10 MB");
  });

  it("writes the number the way the language does", () => {
    expect(size(1536, "tr")).toBe("1,5 KB");
    expect(size(1536, "de")).toBe("1,5 KB");
  });

  it("falls back to English for a language it cannot read", () => {
    expect(size(1536, "not a locale!")).toBe("1.5 KB");
    expect(size(1536, "")).toBe("1.5 KB");
  });

  it("changes nothing without one", () => {
    expect(formatBytes(1024, { decimals: 1 })).toBe("1.0 KB");
    expect(formatBytes(Number.NaN)).toBe("NaN Bytes");
    expect(formatBytes(-5)).toBe("-5 Bytes");
  });
});
