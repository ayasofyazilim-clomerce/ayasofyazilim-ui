import { fireEvent, render, screen, within } from "@testing-library/react";
// Before the list, so that its module mocks reach the grid (see the helper).
import { setupGridMocks } from "./helpers/grid-test-setup";
import {
  FeedbackList,
  FeedbackViewSwitch,
  feedbackListGridConfig,
  type FeedbackListProps,
} from "@ayasofyazilim-clomerce/ui/custom/feedback-list";
import {
  MasterDataGridResourcesProvider,
  type MasterDataGridResources,
} from "@ayasofyazilim-clomerce/ui/custom/master-data-grid";
import {
  feedbackAccess,
  type FeedbackView,
} from "@ayasofyazilim-clomerce/ui/lib/feedback-access";
import type { FeedbackListItem } from "@ayasofyazilim-clomerce/ui/lib/feedback-item";
import type { FeedbackListQuery } from "@ayasofyazilim-clomerce/ui/lib/feedback-list-query";

setupGridMocks();

const ME = "aaaaaaaa-0000-4000-8000-000000000001";
const SAM = "aaaaaaaa-0000-4000-8000-000000000002";
const ORGANISATION = "bbbbbbbb-0000-4000-8000-000000000001";
const ITEM = "cccccccc-0000-4000-8000-000000000001";

const BASE = { canList: true, canOpen: true };
const ACCESS = {
  sender: feedbackAccess({ ...BASE, canSeeOwn: true }),
  admin: feedbackAccess({ ...BASE, canSeeOrganisation: true }),
  host: feedbackAccess({ ...BASE, canSeeAll: true }),
  hostSender: feedbackAccess({
    ...BASE,
    canSeeAll: true,
    canSeeOwn: true,
    canSend: true,
  }),
};
/** Someone who has each view. */
const ACCESS_OF: Record<FeedbackView, FeedbackListProps["access"]> = {
  mine: ACCESS.sender,
  shared: ACCESS.sender,
  organisation: ACCESS.admin,
  all: ACCESS.host,
};

const item = (values: Partial<FeedbackListItem> = {}): FeedbackListItem => ({
  id: ITEM,
  title: "The grid freezes",
  text: "The grid freezes when I sort by date.",
  status: "New",
  visibility: "Private",
  module: "reports",
  creatorUserRef: SAM,
  creatorDisplayName: "Sam",
  tenantName: "North",
  imageCount: 2,
  creationTime: "2026-12-16T14:12:00Z",
  ...values,
});

type Options = Partial<Omit<FeedbackListProps, "query">> & {
  query?: Partial<FeedbackListQuery>;
};

function propsOf({ query, ...options }: Options = {}): FeedbackListProps {
  const view = options.view ?? "organisation";
  return {
    items: [item()],
    totalCount: 1,
    access: ACCESS_OF[view],
    view,
    query: { skipCount: 0, maxResultCount: 10, ...query },
    basePath: "/en/feedback",
    currentUserRef: ME,
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
    ...options,
  };
}

const renderList = (options?: Options) =>
  render(<FeedbackList {...propsOf(options)} />);

const filterKeys = (options?: Options) =>
  feedbackListGridConfig(propsOf(options)).serverFilters?.map(({ key }) => key);

const headers = () =>
  screen.getAllByRole("columnheader").map((header) => header.textContent);

const modules = [{ value: "reports", label: "Reports" }];
const organisations = [{ value: ORGANISATION, label: "North" }];

describe("FeedbackList: the columns", () => {
  it.each<[FeedbackView, string[]]>([
    ["mine", []],
    ["shared", ["Sender"]],
    ["organisation", ["Sender"]],
    ["all", ["Sender", "Organisation"]],
  ])("of %s", (view, own) => {
    renderList({ view });
    expect(headers()).toEqual([
      "Status",
      "Message",
      ...own,
      "Module",
      "Who can see it",
      "Images",
      "Sent",
    ]);
  });

  it("change with the view, in one mounted list", () => {
    const { rerender } = renderList({
      view: "mine",
      access: ACCESS.hostSender,
    });
    expect(headers()).not.toContain("Sender");
    rerender(
      <FeedbackList {...propsOf({ view: "all", access: ACCESS.hostSender })} />
    );
    expect(headers()).toEqual(
      expect.arrayContaining(["Sender", "Organisation"])
    );
  });
});

describe("FeedbackList: a row", () => {
  it("shows the item in words, with its module's name", () => {
    renderList({ view: "all", moduleOptions: modules });
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("Private")).toBeInTheDocument();
    expect(screen.getByText("Reports")).toBeInTheDocument();
    expect(screen.getByText("North")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows the raw module when it is not an option", () => {
    renderList();
    expect(screen.getByText("reports")).toBeInTheDocument();
  });

  it("links to the item, or not when the user cannot open it", () => {
    const { unmount } = renderList();
    expect(
      screen.getByRole("link", { name: "The grid freezes" })
    ).toHaveAttribute("href", `/en/feedback/${ITEM}`);
    unmount();

    renderList({
      access: feedbackAccess({ canList: true, canSeeOrganisation: true }),
    });
    expect(screen.getByText("The grid freezes")).toBeInTheDocument();
    expect(screen.queryByTestId("feedback-open")).not.toBeInTheDocument();
  });

  it("says a message once when it is its own title", () => {
    const { unmount } = renderList();
    expect(
      screen.getByText("The grid freezes when I sort by date.")
    ).toBeInTheDocument();
    unmount();

    renderList({ items: [item({ text: " The grid freezes\n" })] });
    expect(screen.getAllByText(/The grid freezes/)).toHaveLength(1);
  });

  it("says You for the user's own item, without a link", () => {
    renderList({
      items: [item({ creatorUserRef: ME, creatorDisplayName: "Alex" })],
      currentUserRef: ME.toUpperCase(),
    });
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.queryByText("Alex")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("feedback-sender-link")
    ).not.toBeInTheDocument();
  });

  it("cuts a long sender and organisation, and has the full text as a title", () => {
    const long = "A very long name ".repeat(8).trim();
    renderList({
      view: "all",
      items: [
        item({ creatorDisplayName: long, tenantName: `${long} Ltd` }),
        item({ id: "2", creatorDisplayName: `${long} Jr`, creatorUserRef: "x" }),
      ],
    });
    for (const text of [long, `${long} Ltd`, `${long} Jr`]) {
      const cell = screen.getByText(text);
      expect(cell).toHaveClass("truncate", "w-fit", "max-w-56");
      expect(cell).toHaveAttribute("title", expect.stringContaining(text));
    }
  });

  it("links a sender to their items and keeps the other filters", () => {
    renderList({
      view: "all",
      query: {
        status: "New",
        module: "reports",
        visibility: "Private",
        filterTenantId: ORGANISATION,
        skipCount: 20,
      },
    });
    const link = screen.getByRole("link", {
      name: "Show only feedback from Sam",
    });
    expect(link).toHaveTextContent("Sam");
    expect(link).toHaveAttribute(
      "href",
      `/en/feedback?view=all&status=New&module=reports&visibility=Private&filterTenantId=${ORGANISATION}&filterCreatorUserId=${SAM}`
    );
  });

  it("leaves the visibility out of a sender's link in Shared, which sets its own", () => {
    renderList({ view: "shared", query: { visibility: "Public" } });
    expect(screen.getByTestId("feedback-sender-link")).toHaveAttribute(
      "href",
      `/en/feedback?view=shared&filterCreatorUserId=${SAM}`
    );
  });

  it.each([null, undefined, "sam@example"])(
    "shows a sender as plain text when the reference is %s",
    (creatorUserRef) => {
      renderList({ items: [item({ creatorUserRef })] });
      expect(screen.getByText("Sam")).toBeInTheDocument();
      expect(
        screen.queryByTestId("feedback-sender-link")
      ).not.toBeInTheDocument();
    }
  );

  it("does not read a name again as a text with placeholders", () => {
    renderList({ items: [item({ creatorDisplayName: "$& {0}" })] });
    expect(
      screen.getByRole("link", { name: "Show only feedback from $& {0}" })
    ).toBeInTheDocument();
  });

  it("shows a hostile title, message and name as text", () => {
    const html = '<img src="x" onerror="alert(1)">';
    const { container } = renderList({
      items: [
        item({ title: html, text: `${html}!`, creatorDisplayName: html }),
      ],
    });
    expect(screen.getAllByText(html)).toHaveLength(2);
    expect(screen.getByText(`${html}!`)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("lets each text choose its own direction", () => {
    renderList();
    for (const text of [
      "The grid freezes",
      "The grid freezes when I sort by date.",
      "Sam",
    ]) {
      expect(screen.getByText(text)).toHaveAttribute("dir", "auto");
    }
  });

  it("shows an unknown status and visibility by their raw names, the status in gray", () => {
    renderList({ items: [item({ status: "OnHold", visibility: "Team" })] });
    expect(screen.getByText("OnHold")).toHaveClass("bg-muted");
    expect(screen.getByText("OnHold")).not.toHaveClass("bg-primary");
    expect(screen.getByText("Team")).toBeInTheDocument();
  });

  it("shows a raw status and visibility that are names of every object", () => {
    renderList({
      items: [item({ status: "constructor", visibility: "toString" })],
    });
    expect(screen.getByText("constructor")).toHaveClass("bg-muted");
    expect(screen.getByText("toString")).toBeInTheDocument();
  });
});

describe("FeedbackList: the views", () => {
  it("are links that start without filters, with the current one marked", () => {
    renderList({ query: { status: "New" } });
    const nav = screen.getByRole("navigation", { name: "View" });
    const mine = within(nav).getByRole("link", { name: "Mine" });
    const organisation = within(nav).getByRole("link", {
      name: "Whole organisation",
    });
    expect(mine).toHaveAttribute("href", "/en/feedback?view=mine");
    expect(mine).not.toHaveAttribute("aria-current");
    expect(organisation).toHaveAttribute("aria-current", "page");
  });

  it("are not shown when there is only one", () => {
    renderList({ view: "all" });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("have a line that says what the current one holds", () => {
    renderList({ view: "shared" });
    expect(
      screen.getByText(
        "What people in your organisation made public, yours included."
      )
    ).toBeInTheDocument();
  });

  it("can be drawn alone", () => {
    render(
      <FeedbackViewSwitch
        access={ACCESS.sender}
        view="mine"
        basePath="/feedback"
        labels={{ views: { mine: "My items" } }}
      />
    );
    expect(screen.getByRole("link", { name: "My items" })).toHaveAttribute(
      "aria-current",
      "page"
    );
  });
});

describe("FeedbackList: the filters", () => {
  it("offers the module only with options", () => {
    expect(filterKeys()).toEqual(["status", "visibility"]);
    expect(filterKeys({ moduleOptions: [] })).not.toContain("module");
    expect(filterKeys({ moduleOptions: modules })).toEqual([
      "status",
      "module",
      "visibility",
    ]);
  });

  it("offers the visibility in every view but Shared", () => {
    expect(filterKeys({ view: "shared" })).toEqual(["status"]);
    for (const view of ["mine", "organisation", "all"] as const) {
      expect(filterKeys({ view })).toContain("visibility");
    }
  });

  it("offers the organisation only with options and to a user who sees them all", () => {
    const organisationOptions = organisations;
    expect(filterKeys({ view: "all", organisationOptions })).toContain(
      "filterTenantId"
    );
    expect(filterKeys({ view: "all" })).not.toContain("filterTenantId");
    expect(filterKeys({ organisationOptions })).not.toContain("filterTenantId");
  });

  it("has none in a column's menu, which would search the loaded page only", () => {
    renderList();
    const message = screen.getByRole("columnheader", { name: /Message/ });
    fireEvent.keyDown(within(message).getByRole("button"), { key: "Enter" });
    expect(
      screen.getByRole("menuitem", { name: /Pin to left/ })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("menu")).queryByText("Filter")
    ).not.toBeInTheDocument();
  });

  it("stay on screen when nothing matches", () => {
    renderList({ items: [], totalCount: 0, query: { status: "Done" } });
    expect(
      screen.getByText("No feedback matches these filters.")
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("server-filter-add"));
    expect(
      screen.getByTestId("server-filter-option-status")
    ).toBeInTheDocument();
  });
});

describe("FeedbackList: the empty text", () => {
  const empty = (options: Options) =>
    feedbackListGridConfig(propsOf(options)).t?.["table.noResults"];
  const NO_MATCH = "No feedback matches these filters.";

  it("depends on the view", () => {
    expect(empty({})).toBe("No feedback here yet.");
    expect(empty({ view: "mine", query: { filterCreatorUserId: ME } })).toBe(
      "You have not sent any feedback yet. The Feedback button sends it."
    );
    // Shared always has this visibility: it is not a filter the user chose.
    expect(empty({ view: "shared", query: { visibility: "Public" } })).toBe(
      "No feedback here yet."
    );
  });

  it.each<Partial<FeedbackListQuery>>([
    { status: "New" },
    { module: "reports" },
    { visibility: "Public" },
    { filterTenantId: ORGANISATION },
    { filterCreatorUserId: SAM },
  ])("speaks of the filters with %j", (query) => {
    expect(empty({ view: "all", query })).toBe(NO_MATCH);
  });
});

describe("FeedbackList: the chosen sender", () => {
  const query = { filterCreatorUserId: SAM, status: "New" } as const;

  it("is named from a row, with a link that keeps the other filters", () => {
    renderList({ query });
    expect(screen.getByText("Sent by Sam")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Show every sender" })
    ).toHaveAttribute("href", "/en/feedback?view=organisation&status=New");
  });

  it("is told in general words when no row gives the name", () => {
    renderList({ query, items: [], totalCount: 0 });
    expect(screen.getByText("Sent by the chosen person")).toBeInTheDocument();
  });

  it("is You for the user, as in the rows", () => {
    renderList({
      items: [item({ creatorUserRef: ME, creatorDisplayName: "Alex" })],
      query: { filterCreatorUserId: ME },
    });
    expect(screen.getByText("Sent by You")).toBeInTheDocument();
  });

  it("is absent in Mine and without a sender", () => {
    const { unmount } = renderList({ view: "mine", query });
    expect(
      screen.queryByTestId("feedback-clear-sender")
    ).not.toBeInTheDocument();
    unmount();
    renderList();
    expect(
      screen.queryByTestId("feedback-clear-sender")
    ).not.toBeInTheDocument();
  });
});

describe("FeedbackList: the slots", () => {
  it("draws the actions, also without views, and the notice before the table", () => {
    renderList({
      view: "all",
      actions: <button type="button">Connect</button>,
      notice: <p>Closed for the holidays</p>,
    });
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
    const notice = screen.getByText("Closed for the holidays");
    expect(
      notice.compareDocumentPosition(screen.getByRole("table")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});

describe("FeedbackList: the grid's texts", () => {
  const renderIn = (
    resources: Record<string, string>,
    gridResources?: Partial<MasterDataGridResources>
  ) =>
    render(
      <MasterDataGridResourcesProvider
        resources={resources as MasterDataGridResources}
      >
        <FeedbackList {...propsOf({ gridResources })} />
      </MasterDataGridResourcesProvider>
    );

  it("keep the provider's, with the list's column names over them", () => {
    renderIn({ "pagination.totalItems": "Toplam", "column.status": "x" });
    expect(screen.getByTestId("row-count-summary")).toHaveTextContent(
      "Toplam: 1"
    );
    expect(headers()).toContain("Status");
  });

  it("take gridResources over the provider's", () => {
    renderIn(
      { "pagination.totalItems": "Toplam" },
      { "pagination.totalItems": "Items" }
    );
    expect(screen.getByTestId("row-count-summary")).toHaveTextContent(
      "Items: 1"
    );
  });

  it("add no English label to the count of a provider without one", () => {
    renderIn({ "toolbar.filters": "Filtreler" });
    expect(screen.getByTestId("row-count-summary").textContent).toBe("1");
  });
});

describe("FeedbackList: the labels", () => {
  it("replace the English, in part and level by level", () => {
    renderList({
      query: { filterCreatorUserId: SAM },
      labels: {
        views: { mine: "Benim" },
        statuses: { New: "Yeni", Done: undefined },
        columns: { status: "Durum", message: undefined },
        filters: undefined,
        hints: { organisation: "Hepsi" },
        filterBySender: "Yalnız {0}",
        sentBy: "Gönderen: {0}",
        clearSender: undefined,
      },
    });
    expect(screen.getByRole("link", { name: "Benim" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Whole organisation" })
    ).toBeInTheDocument();
    expect(screen.getByText("Yeni")).toBeInTheDocument();
    expect(headers().slice(0, 2)).toEqual(["Durum", "Message"]);
    expect(screen.getByText("Hepsi")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Yalnız Sam" })
    ).toBeInTheDocument();
    expect(screen.getByText("Gönderen: Sam")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Show every sender" })
    ).toBeInTheDocument();
  });

  it("name the filters and their options", () => {
    const filters = feedbackListGridConfig(
      propsOf({
        labels: {
          filters: { status: "Durum", any: "Hepsi" },
          statuses: { Done: "Bitti" },
        },
      })
    ).serverFilters;
    expect(filters?.[0]).toMatchObject({
      label: "Durum",
      placeholder: "Hepsi",
      options: expect.arrayContaining([
        { value: "New", label: "New" },
        { value: "Done", label: "Bitti" },
      ]),
    });
  });
});
