import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  ChangeList,
  groupChangesByDay,
  type ChangeListDatedEntry,
  type ChangeListDay,
} from "@ayasofyazilim-clomerce/ui/custom/change-list";
import { groupChangesByDay as groupChangesByDayOnServer } from "@ayasofyazilim-clomerce/ui/lib/change-list-days";

/** An item that must exist: the tests index lists the render has just made. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const days: ChangeListDay[] = [
  {
    id: "2026-12-16",
    heading: "16 Dec 2026",
    dateTime: "2026-12-16",
    entries: [
      {
        id: "e3",
        who: "sam",
        action: "changed 2 fields",
        time: "14:12",
        dateTime: "2026-12-16T14:12:00Z",
        tone: "primary",
        fields: [
          { label: "Status", from: "Draft", to: "Approved" },
          { label: "Reviewer note", from: null, to: "Checked twice\nlooks fine" },
        ],
      },
      {
        id: "e2",
        who: "sam",
        action: "added a file",
        time: "09:31",
        tone: "success",
        detail: "plan.pdf · Scan · PDF · 1.2 MB",
      },
    ],
  },
  {
    id: "2026-11-14",
    heading: "14 Nov 2026",
    dateTime: "2026-11-14",
    entries: [
      {
        id: "e1",
        who: "System",
        action: "created the record",
        time: "10:57",
        summary: "with 2 fields filled",
        firstValues: [
          { label: "Title", value: "Quarterly plan" },
          { label: "Owner", value: null },
        ],
      },
    ],
  },
];

describe("ChangeList", () => {
  it("lists the days under their headings, each with its entries", () => {
    const { container } = render(<ChangeList days={days} />);
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      "16 Dec 2026",
      "14 Nov 2026",
    ]);
    expect(at(headings, 0).querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-12-16",
    );
    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(2);
    expect(within(at(lists, 0)).getAllByRole("listitem")).toHaveLength(2);
    expect(within(at(lists, 1)).getAllByRole("listitem")).toHaveLength(1);
    expect(
      container.querySelector('[data-slot="change-list"]'),
    ).toBeInTheDocument();
  });

  it("uses another heading level when asked", () => {
    render(<ChangeList days={days} headingLevel={4} />);
    expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(2);
    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);
  });

  it("says who did what and when, with the time machine-readable", () => {
    render(<ChangeList days={days} />);
    const item = at(screen.getAllByRole("listitem"), 0);
    expect(item).toHaveTextContent("sam changed 2 fields");
    const time = item.querySelector("time");
    expect(time).toHaveTextContent("14:12");
    expect(time).toHaveAttribute("datetime", "2026-12-16T14:12:00Z");
  });

  it("strikes the old value through and marks old and new for readers", () => {
    render(<ChangeList days={days} />);
    const item = at(screen.getAllByRole("listitem"), 0);
    const del = item.querySelector("del");
    const ins = item.querySelector("ins");
    expect(del).toHaveTextContent("Previous value: Draft");
    expect(ins).toHaveTextContent("New value: Approved");
    expect(within(del as HTMLElement).getByText("Draft")).toHaveClass(
      "line-through",
    );
    expect(within(ins as HTMLElement).getByText("Approved")).not.toHaveClass(
      "line-through",
    );
    expect(within(item).getAllByText("→")[0]).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("writes an unset value as the empty word, not struck through", () => {
    render(<ChangeList days={days} />);
    const item = at(screen.getAllByRole("listitem"), 0);
    const dels = item.querySelectorAll("del");
    const empty = within(at([...dels], 1) as HTMLElement).getByText("empty");
    expect(empty).not.toHaveClass("line-through");
    expect(empty).toHaveClass("italic");
  });

  it("keeps the line breaks of a multi-line value and lets long ones wrap", () => {
    render(<ChangeList days={days} />);
    const value = screen.getByText(/Checked twice/);
    expect(value).toHaveClass("whitespace-pre-line");
    expect(value).toHaveClass("break-words");
    expect(value.textContent).toBe("Checked twice\nlooks fine");
  });

  it("shows a detail line", () => {
    render(<ChangeList days={days} />);
    expect(screen.getByText("plan.pdf · Scan · PDF · 1.2 MB")).toHaveAttribute(
      "data-slot",
      "change-list-detail",
    );
  });

  it("folds the first values and opens them from the toggle", () => {
    render(<ChangeList days={days} />);
    const toggle = screen.getByRole("button", { name: "Show first values" });
    expect(screen.getByText("with 2 fields filled")).toBeInTheDocument();
    const region = document.getElementById(
      toggle.getAttribute("aria-controls") as string,
    ) as HTMLElement;
    expect(region).toBeInTheDocument();
    expect(region).toHaveAttribute("hidden");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Quarterly plan")).not.toBeVisible();

    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent("Hide first values");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(region).not.toHaveAttribute("hidden");
    expect(screen.getByText("Quarterly plan")).toBeVisible();
    expect(within(region).getByText("empty")).toBeVisible();
    // A first value has no old value to strike through.
    expect(region.querySelector("del")).toBeNull();

    fireEvent.click(toggle);
    expect(region).toHaveAttribute("hidden");
  });

  it("opens one entry's first values without opening the others", () => {
    const two: ChangeListDay[] = [
      {
        id: "d",
        heading: "Day",
        entries: [
          { id: "a", who: "a", action: "created", time: "1", firstValues: [{ label: "L", value: "first" }] },
          { id: "b", who: "b", action: "created", time: "2", firstValues: [{ label: "L", value: "second" }] },
        ],
      },
    ];
    render(<ChangeList days={two} />);
    fireEvent.click(at(screen.getAllByRole("button"), 0));
    expect(screen.getByText("first")).toBeVisible();
    expect(screen.getByText("second")).not.toBeVisible();
  });

  it("has no toggle for an entry without first values", () => {
    render(<ChangeList days={[{ ...at(days, 0), entries: [at(at(days, 0).entries, 0)] }]} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("takes the texts from props, one at a time", () => {
    render(
      <ChangeList
        days={days}
        texts={{
          emptyValue: "boş",
          showFirstValues: "İlk değerleri göster",
          previousValue: "Önceki değer",
        }}
      />,
    );
    expect(
      screen.getByRole("button", { name: "İlk değerleri göster" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("boş").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Önceki değer:/).length).toBeGreaterThan(0);
    // The texts that were not passed keep their English default.
    expect(screen.getAllByText(/New value:/).length).toBeGreaterThan(0);
  });

  it("shows the empty text for no days, and the footer under it", () => {
    render(
      <ChangeList
        days={[]}
        footer={<p data-testid="footer">0 changes</p>}
        texts={{ empty: "Nothing changed here yet." }}
      />,
    );
    expect(screen.getByText("Nothing changed here yet.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByTestId("footer")).toBeInTheDocument();
  });

  it("shows the footer under a list too, and passes section attributes on", () => {
    render(
      <ChangeList
        aria-label="Changes"
        days={days}
        footer={<p data-testid="footer">3 changes</p>}
      />,
    );
    const root = screen.getByLabelText("Changes");
    expect(root).toHaveAttribute("data-slot", "change-list");
    expect(root.lastElementChild).toBe(screen.getByTestId("footer"));
  });

  it("colours the indicator from the entry's tone", () => {
    const { container } = render(<ChangeList days={days} />);
    const tones = [
      ...container.querySelectorAll('[data-slot="timeline-indicator"]'),
    ].map((el) => el.getAttribute("data-tone"));
    expect(tones).toEqual(["primary", "success", null]);
  });

  describe("from entries", () => {
    // In random order, as an app may get them; 22:30 UTC is already the 17th in Istanbul. Readonly, as data from a
    // cache or a frozen store is.
    const entries: readonly ChangeListDatedEntry[] = [
      { id: "nov", who: "System", action: "created the record", dateTime: "2026-11-14T10:57:00Z" },
      { id: "dec-morning", who: "sam", action: "added a file", dateTime: "2026-12-16T09:31:00Z" },
      { id: "late", who: "sam", action: "changed 1 field", dateTime: "2026-12-16T22:30:00Z" },
      { id: "dec-afternoon", who: "sam", action: "changed 2 fields", dateTime: "2026-12-16T14:12:00Z" },
    ];

    function rendered() {
      return {
        headings: screen.getAllByRole("heading", { level: 3 }).map((h) => ({
          text: h.textContent,
          dateTime: h.querySelector("time")?.getAttribute("datetime"),
        })),
        days: screen.getAllByRole("list").map((list) =>
          within(list)
            .getAllByRole("listitem")
            .map((item) => item.querySelector("time")?.textContent),
        ),
      };
    }

    it("groups them by day in the time zone, newest first, in the locale", () => {
      render(<ChangeList entries={entries} locale="tr-TR" timeZone="Europe/Istanbul" />);
      expect(rendered()).toEqual({
        headings: [
          { text: "17 Ara 2026", dateTime: "2026-12-17" },
          { text: "16 Ara 2026", dateTime: "2026-12-16" },
          { text: "14 Kas 2026", dateTime: "2026-11-14" },
        ],
        days: [["01:30"], ["17:12", "12:31"], ["13:57"]],
      });
      const late = at(screen.getAllByRole("listitem"), 0);
      expect(late).toHaveTextContent("sam changed 1 field");
      // The parsed instant, so any accepted form gives a valid `datetime`.
      expect(late.querySelector("time")).toHaveAttribute(
        "datetime",
        "2026-12-16T22:30:00.000Z",
      );
    });

    it("puts the same entries on other days in another zone and locale", () => {
      render(<ChangeList entries={entries} locale="en-GB" timeZone="America/New_York" />);
      expect(rendered()).toEqual({
        headings: [
          { text: "16 Dec 2026", dateTime: "2026-12-16" },
          { text: "14 Nov 2026", dateTime: "2026-11-14" },
        ],
        days: [["17:30", "09:12", "04:31"], ["05:57"]],
      });
    });

    it("lists what groupChangesByDay gives, which a server page can call", () => {
      // The re-export from the client module is the same function as the one in the server-safe module.
      expect(groupChangesByDay).toBe(groupChangesByDayOnServer);
      const { container: fromEntries } = render(
        <ChangeList entries={entries} locale="en-GB" timeZone="UTC" />,
      );
      const { container: fromDays } = render(
        <ChangeList
          days={groupChangesByDayOnServer(entries, { locale: "en-GB", timeZone: "UTC" })}
        />,
      );
      expect(fromEntries.innerHTML).toBe(fromDays.innerHTML);
    });

    it("shows days, not entries, when both are given", () => {
      render(<ChangeList days={days} entries={entries} timeZone="UTC" />);
      expect(
        screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
      ).toEqual(["16 Dec 2026", "14 Nov 2026"]);
      expect(screen.getAllByRole("listitem")).toHaveLength(3);
      expect(screen.queryByText("changed 1 field")).toBeNull();
    });

    it("shows days even when they are empty and entries are not", () => {
      render(<ChangeList days={[]} entries={entries} timeZone="UTC" />);
      expect(screen.getByText("No changes yet.")).toBeInTheDocument();
    });

    it("shows the empty text for no entries, and for neither prop", () => {
      const { unmount } = render(<ChangeList entries={[]} timeZone="UTC" />);
      expect(screen.getByText("No changes yet.")).toBeInTheDocument();
      unmount();
      render(<ChangeList />);
      expect(screen.getByText("No changes yet.")).toBeInTheDocument();
    });
  });

  it("gives every entry a gap tighter than a step feed's", () => {
    render(<ChangeList days={days} />);
    const cls = at(screen.getAllByRole("listitem"), 0).getAttribute("class") ?? "";
    expect(cls).toContain("not-last:pb-4");
    // Both would leave the gap to CSS order: the override must replace Timeline's.
    expect(cls).not.toContain("not-last:pb-12");
  });
});
