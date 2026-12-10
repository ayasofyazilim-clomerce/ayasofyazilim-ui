import { render, screen } from "@testing-library/react";
import * as fromComponents from "../components/card-brand-icon";
import * as fromCustom from "../custom/card-brand-icon";

const { CardBrandIcon } = fromComponents;

// An unknown brand falls back to a generic card glyph. It was named with a fixed English "Card", carried no
// role, and dropped the props it was given, so an app could neither translate the name nor pass its own.

describe("CardBrandIcon", () => {
  it("names the fallback glyph Card by default, as an image", () => {
    render(<CardBrandIcon brand="unknown" />);
    expect(screen.getByRole("img", { name: "Card" })).toBeInTheDocument();
  });

  it("takes the fallback name from unknownBrandLabel", () => {
    render(<CardBrandIcon cardNumber="9999" unknownBrandLabel="Kart" />);
    expect(screen.getByRole("img", { name: "Kart" })).toBeInTheDocument();
  });

  it("lets aria-label replace the name of the fallback and of a known brand", () => {
    render(
      <>
        <CardBrandIcon brand="unknown" aria-label="Unbekannte Karte" />
        <CardBrandIcon brand="visa" aria-label="Visa-Karte" />
      </>
    );
    expect(
      screen.getByRole("img", { name: "Unbekannte Karte" })
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Visa-Karte" })).toBeInTheDocument();
  });

  it("passes its other props to the fallback glyph", () => {
    render(<CardBrandIcon brand="unknown" id="card-glyph" />);
    expect(screen.getByRole("img", { name: "Card" })).toHaveAttribute(
      "id",
      "card-glyph"
    );
  });

  it("keeps the brand name for a known brand", () => {
    render(<CardBrandIcon cardNumber="4111 1111" />);
    expect(screen.getByRole("img", { name: "Visa" })).toBeInTheDocument();
  });

  it("serves one module from both import paths", () => {
    expect(fromCustom.CardBrandIcon).toBe(fromComponents.CardBrandIcon);
    expect(fromCustom.getCardBrand).toBe(fromComponents.getCardBrand);
    expect(fromCustom.CARD_BRAND_LABELS).toBe(fromComponents.CARD_BRAND_LABELS);
  });
});
