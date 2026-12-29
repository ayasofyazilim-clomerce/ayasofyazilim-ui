import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WidgetProps } from "@rjsf/utils";
import { CustomComboboxWidget } from "../custom/schema-form/widgets/combobox";

jest.mock("../hooks/use-media-query", () => ({
  useMediaQuery: () => true,
}));

type Model = { id: string; name: string };

it("CustomComboboxWidget passes emptyContent to the combobox", async () => {
  const Widget = CustomComboboxWidget<Model>({
    languageData: {
      "Select.Placeholder": "Search...",
      "Select.ResultLabel": "Nothing",
      "Select.EmptyValue": "Pick one",
    },
    list: [{ id: "1", name: "Alpha" }],
    selectIdentifier: "id",
    selectLabel: "name",
    emptyContent: (text) => <a href="#manage">Add {text}</a>,
  });
  const onChange = jest.fn();
  const user = userEvent.setup();
  const props = { id: "m", options: {}, onChange } as unknown as WidgetProps;
  render(<Widget {...props} />);
  await user.click(screen.getByRole("combobox"));
  await user.type(screen.getByPlaceholderText("Search..."), "zzz");

  expect(screen.getByRole("link", { name: "Add zzz" })).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
});
