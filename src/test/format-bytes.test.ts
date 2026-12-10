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
