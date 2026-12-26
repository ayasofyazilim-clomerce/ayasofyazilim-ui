import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  ChangeList,
  groupChangesByDay,
  type ChangeListDatedEntry,
  type ChangeListDay,
  type ChangeListEntry,
} from "@ayasofyazilim-clomerce/ui/custom/change-list";
import { groupChangesByDay as groupChangesByDayOnServer } from "@ayasofyazilim-clomerce/ui/lib/change-list-days";
import { BASELINE_LISTS } from "./change-list-baseline-lists";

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

/** The text of a list's markup with the generated ids taken out: they differ with every render. */
function markupOf(container: HTMLElement) {
  return container.innerHTML.replace(/(id|aria-controls)="[^"]*"/g, '$1="ID"');
}

const note = { who: "sam", action: "added a note", time: "14:12" };

/** One day with the given entries, each `note` plus its own extras. */
function oneDay(...extras: Partial<ChangeListEntry>[]): ChangeListDay[] {
  return [
    {
      id: "d",
      heading: "Day",
      entries: extras.map((extra, index) => ({ id: `e${index}`, ...note, ...extra })),
    },
  ];
}

/** Opaque stand-ins for "nothing" that an app may pass for an optional node. */
const EMPTY_NODES: [string, ReactNode][] = [
  ["false", false],
  ["null", null],
  ["undefined", undefined],
  ["an empty string", ""],
];

describe("ChangeList entries that use none of the entry extras", () => {
  // The markup of the component as it was before `badge`, `actions` and `earlierText` existed, captured from that
  // code. An entry without them must render exactly so; the one change is the header time's logical margin.
  const baseline = JSON.parse(
    readFileSync(join(__dirname, "change-list-baseline.json"), "utf8"),
  ) as Record<string, string>;

  it.each(Object.keys(BASELINE_LISTS))("render the same markup as before: %s", (name) => {
    const days = BASELINE_LISTS[name];
    if (!days) throw new Error(`No baseline list ${name}`);
    const { container } = render(<ChangeList days={days} />);
    expect(markupOf(container).replaceAll("mb-0 ms-auto", "mb-0 ml-auto")).toBe(baseline[name]);
  });

  it("puts the header's time at the end with a logical margin, so it follows the writing direction", () => {
    render(<ChangeList days={oneDay({})} />);
    const time = screen.getByText("14:12");
    expect(time).toHaveClass("ms-auto");
    expect(time).not.toHaveClass("ml-auto");
  });
});

describe("ChangeList badge", () => {
  it("shows after the action text and before the time, in the header", () => {
    render(<ChangeList days={oneDay({ badge: <span data-testid="badge">Superseded</span> })} />);
    const badge = screen.getByTestId("badge");
    const header = screen
      .getByRole("listitem")
      .querySelector('[data-slot="timeline-header"]') as HTMLElement;
    expect(header).toContainElement(badge);
    expect(header.textContent).toMatch(/^sam added a note\s+Superseded\s*14:12$/);
    const time = header.querySelector("time") as HTMLElement;
    expect(badge.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(EMPTY_NODES)("shows nothing for %s", (_name, badge) => {
    const { container } = render(<ChangeList days={oneDay({ badge })} />);
    expect(container.querySelector('[data-slot="change-list-badge"]')).toBeNull();
    // No stray space after the action text either.
    const header = container.querySelector('[data-slot="timeline-header"]') as HTMLElement;
    expect(header.firstElementChild?.textContent).toBe("sam added a note");
  });

  it("renders the node as given, keeping a screen-reader-only part", () => {
    render(
      <ChangeList
        days={oneDay({
          badge: (
            <span data-testid="badge">
              <span aria-hidden="true">!</span>
              <span className="sr-only">Superseded</span>
            </span>
          ),
        })}
      />,
    );
    expect(screen.getByText("Superseded")).toHaveClass("sr-only");
    expect(screen.getByText("!")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("ChangeList actions", () => {
  const edit = (who: string, at: string) => (
    <button type="button">
      Edit…<span className="sr-only"> {who}, added a note, {at}</span>
    </button>
  );

  it("sit under the text and the fold toggles, on a row of their own, not in the header", () => {
    render(
      <ChangeList
        days={oneDay({
          detail: "plan.pdf",
          summary: "with 1 field",
          firstValues: [{ label: "Title", value: "Plan" }],
          actions: edit("sam", "14:12"),
        })}
      />,
    );
    const button = screen.getByRole("button", { name: /^Edit…/ });
    const toggle = screen.getByRole("button", { name: "Show first values" });
    const header = screen
      .getByRole("listitem")
      .querySelector('[data-slot="timeline-header"]') as HTMLElement;
    expect(header).not.toContainElement(button);
    // After the toggle and the entry's text, not on the paragraph of the toggles: that element must stay the
    // same whether or not the entry has actions, so that a focused toggle keeps its focus.
    expect(toggle.parentElement).not.toContainElement(button);
    expect(button.closest('[data-slot="change-list-actions"]')).not.toBeNull();
    expect(toggle.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const detail = screen.getByText("plan.pdf");
    expect(detail.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("have a row of their own when the entry has no summary and no fold", () => {
    render(<ChangeList days={oneDay({ actions: edit("sam", "14:12") })} />);
    const button = screen.getByRole("button", { name: /^Edit…/ });
    expect(button.parentElement?.tagName).toBe("DIV");
    expect(screen.getByRole("listitem").querySelector('[data-slot="timeline-header"]')).not.toContainElement(button);
  });

  it("are not wrapped in a group: the app names each button", () => {
    render(<ChangeList days={oneDay({ actions: edit("sam", "14:12") })} />);
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("keep their own names when several entries carry the same button", () => {
    render(
      <ChangeList
        days={oneDay(
          { actions: edit("sam", "14:12") },
          { actions: edit("sam", "09:31"), time: "09:31" },
        )}
      />,
    );
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["Edit… sam, added a note, 14:12", "Edit… sam, added a note, 09:31"]);
    expect(
      screen.getByRole("button", { name: "Edit… sam, added a note, 09:31" }),
    ).toBeInTheDocument();
  });

  it.each(EMPTY_NODES)("show nothing for %s", (_name, actions) => {
    const { container } = render(<ChangeList days={oneDay({ actions })} />);
    expect(container.querySelector('[data-slot="timeline-content"]')?.children).toHaveLength(0);
  });
});

describe("ChangeList earlier text", () => {
  it("folds behind its own toggle, with the list-wide words", () => {
    render(<ChangeList days={oneDay({ earlierText: "The first wording" })} />);
    const toggle = screen.getByRole("button", { name: "Show earlier text" });
    const region = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(region).toHaveAttribute("hidden");
    expect(region).toHaveTextContent("The first wording");
    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent("Hide earlier text");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(region).not.toHaveAttribute("hidden");
    expect(screen.getByText("The first wording")).toBeVisible();
    fireEvent.click(toggle);
    expect(region).toHaveAttribute("hidden");
  });

  it("keeps the line breaks of a string and wraps long text, as a detail line does", () => {
    render(<ChangeList days={oneDay({ earlierText: "line one\nline two" })} />);
    const text = screen.getByText(/line one/);
    expect(text.textContent).toBe("line one\nline two");
    expect(text).toHaveClass("whitespace-pre-line");
    expect(text).toHaveClass("break-words");
    expect(text).toHaveAttribute("data-slot", "change-list-earlier-text");
  });

  it("renders a node as given, in a div that may hold block elements", () => {
    render(
      <ChangeList
        days={oneDay({
          earlierText: (
            <dl data-testid="earlier-values">
              <dt>Title</dt>
              <dd>Old title</dd>
            </dl>
          ),
        })}
      />,
    );
    const values = screen.getByTestId("earlier-values");
    expect(values.parentElement?.tagName).toBe("DIV");
    expect(values.closest("p")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show earlier text" }));
    expect(screen.getByText("Old title")).toBeVisible();
  });

  it.each(EMPTY_NODES)("has no fold for %s", (_name, earlierText) => {
    render(<ChangeList days={oneDay({ earlierText })} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("takes both toggle words from the texts", () => {
    render(
      <ChangeList
        days={oneDay({ earlierText: "Eski metin" })}
        texts={{ showEarlierText: "Eski metni göster", hideEarlierText: "Eski metni gizle" }}
      />,
    );
    const toggle = screen.getByRole("button", { name: "Eski metni göster" });
    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent("Eski metni gizle");
  });

  it("opens and closes independently of the entry's first values", () => {
    render(
      <ChangeList
        days={oneDay({
          earlierText: "The first wording",
          firstValues: [{ label: "Title", value: "Plan" }],
        })}
      />,
    );
    const values = screen.getByRole("button", { name: "Show first values" });
    const earlier = screen.getByRole("button", { name: "Show earlier text" });
    expect(values.getAttribute("aria-controls")).not.toBe(earlier.getAttribute("aria-controls"));

    fireEvent.click(earlier);
    expect(screen.getByText("The first wording")).toBeVisible();
    expect(screen.getByText("Plan")).not.toBeVisible();

    fireEvent.click(values);
    expect(screen.getByText("Plan")).toBeVisible();
    fireEvent.click(earlier);
    expect(screen.getByText("The first wording")).not.toBeVisible();
    expect(screen.getByText("Plan")).toBeVisible();
  });

  it("opens one entry's text without opening another's", () => {
    render(
      <ChangeList days={oneDay({ earlierText: "first entry text" }, { earlierText: "second entry text" })} />,
    );
    fireEvent.click(at(screen.getAllByRole("button"), 0));
    expect(screen.getByText("first entry text")).toBeVisible();
    expect(screen.getByText("second entry text")).not.toBeVisible();
  });
});

describe("ChangeList entry extras together", () => {
  const entry = (extra: Partial<ChangeListEntry> = {}): Partial<ChangeListEntry> => ({
    summary: "with 1 field",
    firstValues: [{ label: "Title", value: "Plan" }],
    earlierText: "The first wording",
    actions: <button type="button">Edit…</button>,
    ...extra,
  });

  it("are reached by Tab in reading order: the toggles, then the buttons", async () => {
    const user = userEvent.setup();
    render(<ChangeList days={oneDay(entry())} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Show first values" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Show earlier text" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Edit…" })).toHaveFocus();
  });

  // The same entry (same id) is drawn again with actions added, then removed, while a toggle has the focus: the
  // toggle must stay the same element, focused, with its fold still open. A row that changed its element type
  // when the actions came or went would be mounted anew, and the focus would fall to the page.
  const withToggle = {
    summary: "with 1 field",
    firstValues: [{ label: "Title", value: "Plan" }],
    earlierText: "The first wording",
  };
  const edit = <button type="button">Edit…</button>;

  it.each([
    ["first-values", "Show first values", "Hide first values", "Title"],
    ["earlier-text", "Show earlier text", "Hide earlier text", "The first wording"],
  ])(
    "keep the %s toggle focused and open when the actions appear and go",
    async (_name, show, hide, shownText) => {
      const user = userEvent.setup();
      const { rerender } = render(<ChangeList days={oneDay(withToggle)} />);
      const toggle = screen.getByRole("button", { name: show });
      await user.click(toggle);
      expect(toggle).toHaveFocus();
      expect(toggle).toHaveAttribute("aria-expanded", "true");

      rerender(<ChangeList days={oneDay({ ...withToggle, actions: edit })} />);
      expect(screen.getByRole("button", { name: "Edit…" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: hide })).toBe(toggle);
      expect(toggle).toHaveFocus();
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText(shownText)).toBeVisible();

      rerender(<ChangeList days={oneDay(withToggle)} />);
      expect(screen.queryByRole("button", { name: "Edit…" })).toBeNull();
      expect(screen.getByRole("button", { name: hide })).toBe(toggle);
      expect(toggle).toHaveFocus();
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText(shownText)).toBeVisible();
    },
  );

  it("keep the row of toggles a paragraph whether or not the actions are there", () => {
    const { rerender } = render(<ChangeList days={oneDay(withToggle)} />);
    const row = () => screen.getByRole("button", { name: "Show first values" }).parentElement as HTMLElement;
    const paragraph = row();
    expect(paragraph.tagName).toBe("P");
    rerender(<ChangeList days={oneDay({ ...withToggle, actions: edit })} />);
    expect(row()).toBe(paragraph);
    expect(row().tagName).toBe("P");
  });

  it("keep the focus on a button and an open fold open when a badge appears on a rerender", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChangeList days={oneDay(entry())} />);
    const button = screen.getByRole("button", { name: "Edit…" });
    const toggle = screen.getByRole("button", { name: "Show earlier text" });
    await user.click(toggle);
    button.focus();
    expect(button).toHaveFocus();

    rerender(<ChangeList days={oneDay(entry({ badge: <span>Superseded</span> }))} />);
    expect(screen.getByText("Superseded")).toBeInTheDocument();
    // The same button element, still focused, and the fold still open.
    expect(screen.getByRole("button", { name: "Edit…" })).toBe(button);
    expect(button).toHaveFocus();
    expect(screen.getByRole("button", { name: "Hide earlier text" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("The first wording")).toBeVisible();
  });
});
