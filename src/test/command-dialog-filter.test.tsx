import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  CommandDialog,
  CommandInput,
  CommandItem,
  CommandList,
} from "../components/command";

const originalResizeObserver = window.ResizeObserver;
const originalScrollIntoView = Element.prototype.scrollIntoView;

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});

afterAll(() => {
  window.ResizeObserver = originalResizeObserver;
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

function searchFor(text: string, shouldFilter?: boolean) {
  render(
    <CommandDialog open shouldFilter={shouldFilter}>
      <CommandInput />
      <CommandList>
        <CommandItem>Orders</CommandItem>
        <CommandItem>Invoices</CommandItem>
      </CommandList>
    </CommandDialog>
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: text } });
  return screen.queryAllByRole("option").map((option) => option.textContent);
}

describe("CommandDialog shouldFilter", () => {
  it("filters its items by default", () => {
    expect(searchFor("invo")).toEqual(["Invoices"]);
  });

  it("leaves every item to the caller with shouldFilter={false}", () => {
    expect(searchFor("invo", false)).toEqual(["Orders", "Invoices"]);
  });
});
