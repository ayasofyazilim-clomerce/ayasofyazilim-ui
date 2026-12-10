import { render, screen } from "@testing-library/react";
import { Save } from "lucide-react";
import { ActionButton } from "../custom/action-button";

// Issue #1182: the text was rendered twice (an sr-only copy and a visible
// copy), so the button's accessible name read "Save Save".
describe("ActionButton", () => {
  it("has the text once as its accessible name", () => {
    render(<ActionButton loading={false} text="Save" icon={Save} />);

    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
});
