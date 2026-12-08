import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Badge } from "@ayasofyazilim-clomerce/ui/components/badge";
import { Slider } from "@ayasofyazilim-clomerce/ui/components/slider";
import DateTooltip from "@ayasofyazilim-clomerce/ui/custom/date-tooltip";
import SelectTabs, {
  SelectTabsContent,
} from "@ayasofyazilim-clomerce/ui/custom/select-tabs";
import { RowLink } from "@ayasofyazilim-clomerce/ui/custom/master-data-grid/components/helpers/row-link";

const classTokens = (el: Element | null) =>
  (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

// A palette colour utility such as `bg-gray-100`, `dark:text-slate-600` or `hover:bg-white`.
const PALETTE =
  /^(?:[\w&>[\]-]+:)*!?(?:bg|text|border|fill|from|to|via|ring)-(?:gray|slate|blue|white|black)\b/;
const paletteClasses = (el: Element | null) =>
  classTokens(el).filter((t) => PALETTE.test(t));

describe("links and neutrals follow the theme tokens", () => {
  it("RowLink uses the link token", () => {
    render(<RowLink href="/x" label="Open" />);
    const link = screen.getByRole("link");
    expect(classTokens(link)).toContain("text-link");
    expect(paletteClasses(link)).toEqual([]);
  });

  it("Badge gray uses the muted tokens", () => {
    render(<Badge variant="gray">tag</Badge>);
    const badge = screen.getByText("tag");
    const tokens = classTokens(badge);
    expect(tokens).toContain("border-border");
    expect(tokens).toContain("bg-muted");
    expect(tokens).toContain("text-muted-foreground");
    expect(tokens).toContain("dark:bg-muted/60");
    expect(tokens).toContain("[a&]:hover:bg-muted/80");
    expect(paletteClasses(badge)).toEqual([]);
  });

  it("Slider thumb uses the background token", () => {
    const { container } = render(<Slider defaultValue={[10]} />);
    const thumb = container.querySelector('[data-slot="slider-thumb"]');
    expect(thumb).not.toBeNull();
    expect(classTokens(thumb)).toContain("bg-background");
    expect(paletteClasses(thumb)).toEqual([]);
  });

  it("DateTooltip content uses the popover tokens", async () => {
    render(
      <DateTooltip
        date="2024-05-01T10:00:00Z"
        localization={{ locale: "en", timeZone: "UTC", lang: "en" }}
      />,
    );
    await userEvent.hover(screen.getByText(/2024|May/i));
    const [utcLabel] = await screen.findAllByText(
      "UTC:",
      {},
      { timeout: 2000 },
    );
    if (!utcLabel) throw new Error("UTC label not found");
    const content = utcLabel.closest('[data-slot="tooltip-content"]');
    expect(content).not.toBeNull();
    const tokens = classTokens(content);
    expect(tokens).toContain("bg-popover");
    expect(tokens).toContain("text-popover-foreground");
    expect(tokens).toContain("border-border");
    expect(tokens).toContain("[&_svg]:fill-popover");
    // The arrow's own dark:fill-foreground would otherwise win in dark mode.
    expect(tokens).toContain("dark:[&_svg]:fill-popover");
    expect(paletteClasses(content)).toEqual([]);
  });

  it("SelectTabs option uses border and muted tokens", () => {
    render(
      <SelectTabs>
        <SelectTabsContent value="a">Option</SelectTabsContent>
      </SelectTabs>,
    );
    const option = screen.getByRole("button", { name: "Option" });
    const tokens = classTokens(option);
    expect(tokens).toContain("border-border");
    expect(tokens).toContain("text-muted-foreground");
    expect(paletteClasses(option)).toEqual([]);
  });
});
