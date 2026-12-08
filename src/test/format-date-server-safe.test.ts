/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatToLocalizedDate } from "@ayasofyazilim-clomerce/ui/lib/format-date";

/**
 * `formatToLocalizedDate` is called from Next.js server components. Every
 * export of a "use client" module reaches a server component as a client
 * reference, and calling one throws, so the helper lives in a module without
 * the directive. Jest ignores directives, so the second test reads the source.
 */
const SOURCE = join(__dirname, "..", "lib", "format-date.ts");

describe("lib/format-date on the server", () => {
  it("formats a date without a DOM", () => {
    expect(typeof window).toBe("undefined");
    const formatted = formatToLocalizedDate({
      date: "2026-09-29T08:11:00Z",
      timeZone: "UTC",
      localization: {
        lang: "en",
        locale: "tr-TR",
        timeZone: "UTC",
        dateLocale: "en-GB",
      },
    });
    expect(formatted.startsWith("29 September 2026")).toBe(true);
  });

  it("is not a client module and imports nothing at runtime", () => {
    const source = readFileSync(SOURCE, "utf8");
    expect(source).not.toMatch(/^\s*["']use client["']/m);
    expect(source).not.toMatch(/^\s*import\s+(?!type\s)/m);
  });
});
