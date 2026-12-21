import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import { Toaster, toast } from "../components/sonner";
import {
  DEFAULT_TOAST_ON_SUBMIT_LABELS,
  toastOnSubmit,
} from "../custom/toast-on-submit";

// sonner reads the colour scheme on mount; jsdom has no matchMedia.
beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      }) as unknown as MediaQueryList);
});

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
});

describe("toastOnSubmit", () => {
  it("shows the values as JSON with a copy button and a note, in English by default", async () => {
    render(<Toaster />);
    act(() => {
      toastOnSubmit({ name: "Main warehouse", active: true });
    });
    const title = await screen.findByText(DEFAULT_TOAST_ON_SUBMIT_LABELS.title);
    const toastElement = title.closest("[data-sonner-toast]") as HTMLElement;
    expect(toastElement).not.toBeNull();
    const code = toastElement.querySelector("pre code");
    expect(code?.textContent).toBe(
      JSON.stringify({ name: "Main warehouse", active: true }, null, 2)
    );
    expect(
      within(toastElement).getByRole("button", { name: "Copy" })
    ).toBeInTheDocument();
    expect(
      within(toastElement).getByText(DEFAULT_TOAST_ON_SUBMIT_LABELS.note)
    ).toBeInTheDocument();
  });

  it("uses the labels passed in; an empty note hides it", async () => {
    render(<Toaster />);
    act(() => {
      toastOnSubmit(
        { id: 1 },
        { labels: { title: "Gönderilen değerler", note: "", copy: "Kopyala" } }
      );
    });
    const title = await screen.findByText("Gönderilen değerler");
    const toastElement = title.closest("[data-sonner-toast]") as HTMLElement;
    expect(
      within(toastElement).getByRole("button", { name: "Kopyala" })
    ).toBeInTheDocument();
    expect(
      within(toastElement).queryByText(DEFAULT_TOAST_ON_SUBMIT_LABELS.note)
    ).not.toBeInTheDocument();
  });

  it("shows values JSON cannot encode as text instead of throwing", async () => {
    render(<Toaster />);
    const circular: Record<string, unknown> = { a: 1 };
    circular.self = circular;
    act(() => {
      toastOnSubmit(circular);
      toastOnSubmit(undefined);
    });
    expect(
      await screen.findByText("[object Object]", { selector: "code" })
    ).toBeInTheDocument();
    expect(
      await screen.findByText("undefined", { selector: "code" })
    ).toBeInTheDocument();
  });
});
