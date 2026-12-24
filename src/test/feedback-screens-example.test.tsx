import { render, screen } from "@testing-library/react";
// Before the example, so that its module mocks reach the grid (see the helper).
import { setupGridMocks } from "./helpers/grid-test-setup";
import { feedbackAccess } from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import {
  FeedbackPage,
  feedbackCapabilities,
  showFeedbackButton,
} from "./examples/feedback-screens.example";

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

  it("has no link to an item page, which it does not have", async () => {
    await open("/en/feedback");
    expect(screen.queryByTestId("feedback-open")).not.toBeInTheDocument();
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
