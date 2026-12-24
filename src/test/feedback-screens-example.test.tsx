import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Before the example, so that its module mocks reach the grid (see the helper).
import {
  mockRouterPush,
  mockRouterRefresh,
  setupGridMocks,
} from "./helpers/grid-test-setup";
import { feedbackAccess } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  FeedbackItemPage,
  FeedbackPage,
  feedbackCapabilities,
  showFeedbackButton,
} from "./examples/feedback-screens.example";
import * as service from "./examples/feedback-service.example";
import { pendingCallback } from "./helpers/feedback-answers";

// Slow on a busy machine.
jest.setTimeout(30_000);

setupGridMocks();

/** Opens an address of the example, as Next.js does with a server page. */
async function open(address: string) {
  const { pathname, searchParams } = new URL(address, "https://app.example");
  expect(pathname).toBe("/en/feedback");
  return render(
    await FeedbackPage({
      params: Promise.resolve({ lang: "en" }),
      searchParams: Promise.resolve(Object.fromEntries(searchParams)),
    })
  );
}

const hrefOf = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href") ?? "";

describe("the feedback screens example", () => {
  it("opens on the organisation's feedback", async () => {
    await open("/en/feedback");
    expect(
      screen.getByText("The report opens on the wrong month")
    ).toBeInTheDocument();
    expect(screen.getByText("Add a dark mode")).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("follows a view's link", async () => {
    const page = await open("/en/feedback");
    const mine = hrefOf("Mine");
    page.unmount();
    await open(mine);
    expect(screen.getByRole("link", { name: "Mine" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByText("Add a dark mode")).toBeInTheDocument();
    expect(
      screen.queryByText("The report opens on the wrong month")
    ).not.toBeInTheDocument();
  });

  it("follows a sender's link and the one that removes the sender", async () => {
    const page = await open("/en/feedback?visibility=Public");
    const sam = hrefOf("Show only feedback from Sam");
    page.unmount();
    const narrowed = await open(sam);
    expect(screen.getByText("Sent by Sam")).toBeInTheDocument();
    const all = hrefOf("Show every sender");
    narrowed.unmount();
    await open(all);
    expect(screen.queryByText("Sent by Sam")).not.toBeInTheDocument();
    expect(all).toBe("/en/feedback?view=organisation&visibility=Public");
  });

  it("maps no permission to no access, also without the base one", () => {
    expect(feedbackAccess(feedbackCapabilities([])).canList).toBe(false);
    expect(
      feedbackAccess(feedbackCapabilities(["feedback.all", "feedback.send"]))
        .scope
    ).toBeNull();
  });

  it("asks the gate", async () => {
    await expect(showFeedbackButton()).resolves.toBe(true);
  });
});

describe("the item page of the example", () => {
  async function openItem(id: string) {
    const page = () =>
      FeedbackItemPage({ params: Promise.resolve({ lang: "en", id }) });
    const { rerender, unmount } = render(await page());
    // As Next.js does after `router.refresh()`.
    mockRouterRefresh.mockImplementation(async () => rerender(await page()));
    return { user: userEvent.setup(), leave: unmount };
  }

  it("opens from the list", async () => {
    const list = await open("/en/feedback");
    const href = hrefOf("The report opens on the wrong month");
    list.unmount();
    expect(href).toMatch(/^\/en\/feedback\/[^/]+$/);
    await openItem(href.split("/").pop()!);
    expect(
      screen.getByRole("heading", {
        name: "The report opens on the wrong month",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^Download file/ })
    ).toHaveAttribute("href", expect.stringMatching(/^\/api\/feedback\//));
  });

  const ID = "cccccccc-0000-4000-8000-000000000001";

  it("answers, reads and removes a file, and shows what was loaded again", async () => {
    const { user } = await openItem(ID);
    await user.type(screen.getByRole("textbox"), "Fixed.");
    await user.click(screen.getByRole("button", { name: "Send reply" }));
    expect(await screen.findByText("Fixed.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Read file/ }));
    expect(await screen.findByText(/December,12/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Remove file/ }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(screen.queryByText("report.csv")).not.toBeInTheDocument()
    );
  });

  it("does not take a user back who has left while the delete ran", async () => {
    const remove = pendingCallback<[string], { status: number }>();
    const deleteItem = jest
      .spyOn(service, "deleteItem")
      .mockImplementation(remove.callback);
    const { user, leave } = await openItem(ID);
    mockRouterRefresh.mockReset();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    leave();
    mockRouterPush.mockClear();
    await remove.answer({ status: 200 });
    expect(mockRouterRefresh).toHaveBeenCalledTimes(1);
    expect(mockRouterPush).not.toHaveBeenCalled();
    deleteItem.mockRestore();
  });

  it("goes to the list after a delete", async () => {
    const { user } = await openItem(ID);
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith("/en/feedback")
    );
    expect(
      await screen.findByText("There is no such feedback.")
    ).toBeInTheDocument();
  });

  it("says that there is no such item for anything else", async () => {
    await openItem("..");
    expect(screen.getByText("There is no such feedback.")).toBeInTheDocument();
  });
});
