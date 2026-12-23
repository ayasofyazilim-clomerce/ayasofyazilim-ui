import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_ERROR_COMPONENT_LABELS,
  ErrorComponent,
} from "../custom/error-component";

// Shared by every test: jest.setup.ts runs jest.clearAllMocks() before each
// one, so the call counts below do not depend on the order.
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRefresh = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
    prefetch: jest.fn(),
  }),
}));

// Like next/link: a click that its own onClick did not cancel navigates.
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href, onClick, ...props }: React.ComponentProps<"a">) => (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) mockPush(href);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));

describe("ErrorComponent", () => {
  it("shows the message with Try again and Go home, in English by default", () => {
    render(<ErrorComponent message="The list could not be loaded." />);
    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByText(DEFAULT_ERROR_COMPONENT_LABELS.title)
    ).toBeInTheDocument();
    expect(
      within(alert).getByText("The list could not be loaded.")
    ).toBeInTheDocument();
    expect(
      within(alert).getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
    expect(within(alert).getByRole("link", { name: "Go home" })).toHaveAttribute(
      "href",
      "/"
    );
    // No sign-out link unless the app has a route for it.
    expect(
      within(alert).queryByRole("link", { name: "Sign out" })
    ).not.toBeInTheDocument();
  });

  it("says the error is unknown when there is no message", () => {
    render(<ErrorComponent />);
    expect(
      screen.getByText(DEFAULT_ERROR_COMPONENT_LABELS.unknownError)
    ).toBeInTheDocument();
  });

  it("uses the labels passed in, and keeps a default for a label passed as undefined", () => {
    render(
      <ErrorComponent
        labels={{
          title: "Bir hata oluştu",
          unknownError: "Bilinmeyen hata",
          tryAgain: "Tekrar dene",
          goHome: undefined,
          signOut: "Çıkış yap",
        }}
        signOutHref="/tr/logout"
      />
    );
    expect(screen.getByText("Bir hata oluştu")).toBeInTheDocument();
    expect(screen.getByText("Bilinmeyen hata")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tekrar dene" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Çıkış yap" })).toHaveAttribute(
      "href",
      "/tr/logout"
    );
  });

  it("refreshes the route on Try again, or runs onRetry when given", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ErrorComponent />);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(mockRefresh).toHaveBeenCalledTimes(1);

    const onRetry = jest.fn();
    rerender(<ErrorComponent onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it("links home to homeHref, and hides the link with showHomeButton={false}", () => {
    const { rerender } = render(<ErrorComponent homeHref="/en" />);
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute(
      "href",
      "/en"
    );
    rerender(<ErrorComponent homeHref="/en" showHomeButton={false} />);
    expect(
      screen.queryByRole("link", { name: "Go home" })
    ).not.toBeInTheDocument();
  });

  it("lists missing permissions under an accessible name", () => {
    render(
      <ErrorComponent
        missingPolicies={["Orders.Create", "Orders.Edit"]}
        labels={{ missingPolicies: "Eksik izinler" }}
      />
    );
    const list = screen.getByRole("list", { name: "Eksik izinler" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByText("Orders.Create")).toBeInTheDocument();
  });

  describe("with signOut (the session ended)", () => {
    it("signs out once on mount, even in StrictMode, then goes to loginHref", async () => {
      const signOut = jest.fn().mockResolvedValue(undefined);
      render(
        <React.StrictMode>
          <ErrorComponent signOut={signOut} loginHref="/en/login" />
        </React.StrictMode>
      );
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith("/en/login")
      );
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(signOut).toHaveBeenCalledWith({ redirectTo: "/en/login" });
    });

    it("still goes to loginHref when signing out fails", async () => {
      const signOut = jest.fn().mockRejectedValue(new Error("offline"));
      render(<ErrorComponent signOut={signOut} />);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    });

    it("shows the session-expired view with a log-in link instead of Try again", async () => {
      const signOut = jest.fn(() => new Promise<never>(() => {}));
      render(
        <ErrorComponent
          signOut={signOut}
          message="Unauthorized"
          signOutHref="/logout"
          loginHref="/en/login"
          labels={{ sessionExpiredTitle: "Oturumunuz sona erdi" }}
        />
      );
      expect(screen.getByText("Oturumunuz sona erdi")).toBeInTheDocument();
      expect(
        screen.getByText(
          DEFAULT_ERROR_COMPONENT_LABELS.sessionExpiredDescription
        )
      ).toBeInTheDocument();
      expect(screen.queryByText("Unauthorized")).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Log in again" })
      ).toHaveAttribute("href", "/en/login");
      expect(
        screen.queryByRole("button", { name: "Try again" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Sign out" })
      ).not.toBeInTheDocument();
    });

    it("signs out towards homeHref on Go home instead of following the link", async () => {
      const user = userEvent.setup();
      const signOut = jest
        .fn()
        .mockImplementationOnce(() => new Promise<never>(() => {}))
        .mockRejectedValueOnce(new Error("offline"));
      render(<ErrorComponent signOut={signOut} homeHref="/en" />);
      await user.click(screen.getByRole("link", { name: "Go home" }));
      expect(signOut).toHaveBeenLastCalledWith({ redirectTo: "/en" });
      expect(mockPush).not.toHaveBeenCalled();
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/en"));
    });
  });

  describe("reference", () => {
    const line = () => screen.queryByTestId("error-component-reference");
    const writeText = jest.fn();
    beforeEach(() => {
      writeText.mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });
    });

    it("shows the code, the label and the id, and copies the id", async () => {
      render(
        <ErrorComponent
          reference={{ code: "Orders:0042", requestId: "4f1c9a" }}
        />
      );
      expect(line()).toHaveTextContent("Orders:0042Request ID 4f1c9a");
      fireEvent.click(screen.getByRole("button", { name: "Copy request ID" }));
      expect(
        await screen.findByRole("button", { name: "Copied" })
      ).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith("4f1c9a");
    });

    it("shows an id without a code", () => {
      render(<ErrorComponent reference={{ requestId: "4f1c9a", code: null }} />);
      expect(line()).toHaveTextContent(/^Request ID 4f1c9a$/);
    });

    it("shows a code without an id, without the id's label, and copies the code", async () => {
      render(<ErrorComponent reference={{ code: "Orders:0042" }} />);
      expect(line()).toHaveTextContent(/^Orders:0042$/);
      fireEvent.click(screen.getByRole("button", { name: "Copy error code" }));
      await screen.findByRole("button", { name: "Copied" });
      expect(writeText).toHaveBeenCalledWith("Orders:0042");
    });

    it.each([undefined, {}, { code: "", requestId: "" }, { code: null, requestId: null }])(
      "shows nothing for %j",
      (reference) => {
        render(<ErrorComponent reference={reference} />);
        expect(line()).toBeNull();
        expect(screen.getAllByRole("button")).toHaveLength(1);
      }
    );

    it("uses the labels passed in, and keeps a default for undefined", async () => {
      render(
        <ErrorComponent
          reference={{ requestId: "4f1c9a" }}
          labels={{
            requestId: "İstek no",
            copyRequestId: "İstek numarasını kopyala",
            copied: undefined,
          }}
        />
      );
      expect(line()).toHaveTextContent("İstek no 4f1c9a");
      fireEvent.click(
        screen.getByRole("button", { name: "İstek numarasını kopyala" })
      );
      expect(
        await screen.findByRole("button", { name: "Copied" })
      ).toBeInTheDocument();
    });

    it("leaves the session-expired view alone", async () => {
      const signOut = jest.fn().mockResolvedValue(undefined);
      render(
        <ErrorComponent signOut={signOut} reference={{ requestId: "4f1c9a" }} />
      );
      expect(line()).toBeNull();
      await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    });
  });
});
