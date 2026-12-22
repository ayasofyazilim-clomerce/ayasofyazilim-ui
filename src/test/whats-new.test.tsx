import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  WhatsNew,
  type WhatsNewEntry,
  type WhatsNewRelease,
} from "@ayasofyazilim-clomerce/ui/custom/whats-new";

/** An item that must exist: the tests index lists the render has just made. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${index}`);
  return item;
}

const releases: WhatsNewRelease[] = [
  { version: "0.3.0", date: "2026-12-18" },
  { version: "0.2.0", date: "2026-12-14" },
  { version: "0.1.0", date: "2026-12-11" },
];

const entries: WhatsNewEntry[] = [
  {
    id: "search",
    version: "next",
    kind: "improved",
    area: "Lists",
    title: "Lists can be searched.",
  },
  {
    id: "export",
    version: "0.2.0",
    kind: "new",
    area: "Reports",
    title: "Reports can be saved as a file.",
    body: "Pick the format in the dialog.",
  },
  {
    id: "dates",
    version: "0.2.0",
    kind: "new",
    area: "Settings",
    title: "Choose how dates are written.",
  },
  {
    id: "totals",
    version: "0.2.0",
    kind: "fixed",
    area: "Reports",
    title: "Totals add up again.",
  },
  {
    id: "welcome",
    version: "0.1.0",
    title: "Welcome to the first version.",
  },
  // In no release the list knows: left out.
  { id: "lost", version: "9.9.9", kind: "new", title: "Never shown." },
];

const ALL_SHOWN = ["search", "export", "dates", "totals", "welcome"];

function groups() {
  return [
    ...document.querySelectorAll<HTMLElement>('[data-slot="whats-new-version"]'),
  ];
}

describe("WhatsNew", () => {
  it("is a region named by its heading, with the description under it", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    const region = screen.getByRole("region", { name: "What's new" });
    expect(
      within(region).getByRole("heading", { level: 2, name: "What's new" }),
    ).toBeInTheDocument();
    expect(
      within(region).getByText("What changed in each version, newest first."),
    ).toBeInTheDocument();
  });

  it("lists the unreleased entries first, then each release with entries, newest first", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Next version", "Version 0.2.0", "Version 0.1.0"]);
    expect(groups().map((group) => group.dataset.version)).toEqual([
      "next",
      "0.2.0",
      "0.1.0",
    ]);
    expect(screen.queryByText("Never shown.")).toBeNull();
  });

  it("says when a version was released, and that the next one is already live", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    const [next, second] = groups();
    expect(
      within(next as HTMLElement).getByText(
        "Already live; listed under a version number when it is released.",
      ),
    ).toBeInTheDocument();
    expect((next as HTMLElement).querySelector("time")).toBeNull();
    const time = (second as HTMLElement).querySelector("time");
    expect(time).toHaveAttribute("datetime", "2026-12-14");
    expect(time).toHaveTextContent("December 14, 2026");
  });

  it("counts a version's entries by kind, leaving out the kinds it has none of", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    const summary = within(at(groups(), 1)).getByRole("list", {
      name: "Changes by kind",
    });
    expect(
      within(summary)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["New: 2", "Fixed: 1"]);
    // A version whose entries have no kind has no counts.
    expect(
      within(at(groups(), 2)).queryByRole("list", { name: "Changes by kind" }),
    ).toBeNull();
  });

  it("lists each version's entries with their kind, area, line and more", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    const list = at(
      within(at(groups(), 1))
        .getAllByRole("list")
        .filter((element) => element.dataset.slot === "timeline"),
      0,
    );
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    const first = at(items, 0);
    expect(first).toHaveTextContent("New");
    expect(within(first).getByText("Reports")).toHaveAttribute(
      "data-slot",
      "whats-new-area",
    );
    expect(
      within(first).getByText("Reports can be saved as a file."),
    ).toBeInTheDocument();
    expect(
      within(first).getByText("Pick the format in the dialog."),
    ).toHaveAttribute("data-slot", "whats-new-body");
  });

  it("gives each kind its colour and icon, and an entry with no kind a plain one", () => {
    render(<WhatsNew entries={entries} releases={releases} />);
    const indicator = (id: string) => {
      const item = screen
        .getByText(at(entries.filter((e) => e.id === id), 0).title as string)
        .closest('[data-slot="whats-new-entry"]') as HTMLElement;
      return item.querySelector('[data-slot="timeline-indicator"]');
    };
    expect(indicator("export")).toHaveAttribute("data-tone", "success");
    expect(indicator("export")?.querySelector("svg")).toHaveAttribute(
      "data-lucide",
      "Sparkles",
    );
    expect(indicator("search")).toHaveAttribute("data-tone", "info");
    expect(indicator("totals")).toHaveAttribute("data-tone", "warning");
    expect(indicator("welcome")).toHaveAttribute("data-tone", "muted");
    expect(indicator("welcome")).toHaveAttribute("aria-hidden", "true");
    const welcome = screen
      .getByText("Welcome to the first version.")
      .closest('[data-slot="whats-new-entry"]') as HTMLElement;
    expect(welcome.querySelector('[data-slot="whats-new-kind"]')).toBeNull();
  });

  it("gives an entry of a kind it does not know the plain look", () => {
    // Entries read from untyped JSON can carry any kind.
    const unknown = { kind: "removed" } as unknown as Pick<WhatsNewEntry, "kind">;
    render(
      <WhatsNew
        entries={[
          { id: "a", version: "next", title: "Gone for good.", ...unknown },
          { id: "b", version: "next", kind: "new", title: "Arrived." },
        ]}
        releases={[]}
      />,
    );
    const item = screen
      .getByText("Gone for good.")
      .closest('[data-slot="whats-new-entry"]') as HTMLElement;
    const indicator = item.querySelector('[data-slot="timeline-indicator"]');
    expect(indicator).toHaveAttribute("data-tone", "muted");
    expect(indicator?.querySelector("svg")).toHaveAttribute(
      "data-lucide",
      "Megaphone",
    );
    expect(item.querySelector('[data-slot="whats-new-kind"]')).toBeNull();
    // Only the kinds it knows are counted.
    const summary = screen.getByRole("list", { name: "Changes by kind" });
    expect(
      within(summary)
        .getAllByRole("listitem")
        .map((listItem) => listItem.textContent),
    ).toEqual(["New: 1"]);
  });

  it("shows an HTML string as text and renders React nodes", () => {
    render(
      <WhatsNew
        entries={[
          { id: "a", version: "next", title: "<b>Bold</b> <img src=x>" },
          {
            id: "b",
            version: "next",
            title: (
              <>
                See <a href="/help">the help page</a>.
              </>
            ),
          },
        ]}
        releases={[]}
      />,
    );
    expect(screen.getByText("<b>Bold</b> <img src=x>")).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
    expect(document.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("link", { name: "the help page" }),
    ).toHaveAttribute("href", "/help");
  });

  it("puts the headings at the level asked for", () => {
    render(<WhatsNew entries={entries} headingLevel={1} releases={releases} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "What's new" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });

  it("takes its labels and the locale of the days from props", () => {
    render(
      <WhatsNew
        entries={entries}
        labels={{
          title: "Yenilikler",
          description: "",
          version: "Sürüm {0}",
          next: "Sonraki sürüm",
          summary: "Türe göre",
          kinds: { new: "Yeni" },
        }}
        locale="tr"
        releases={releases}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Yenilikler" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("What changed in each version, newest first."),
    ).toBeNull();
    expect(screen.getByRole("heading", { name: "Sonraki sürüm" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sürüm 0.2.0" })).toBeInTheDocument();
    expect(at(groups(), 1).querySelector("time")).toHaveTextContent(
      "14 Aralık 2026",
    );
    const summary = within(at(groups(), 1)).getByRole("list", {
      name: "Türe göre",
    });
    // A kind not passed keeps its English word.
    expect(summary).toHaveTextContent("Yeni: 2");
    expect(summary).toHaveTextContent("Fixed: 1");
  });

  it("says so when there is nothing to list", () => {
    const { rerender } = render(<WhatsNew entries={[]} releases={releases} />);
    expect(screen.getByText("Nothing new yet.")).toHaveAttribute(
      "data-slot",
      "whats-new-empty",
    );
    expect(screen.queryByRole("list")).toBeNull();
    rerender(
      <WhatsNew
        entries={[{ id: "x", version: "9.9.9", title: "x" }]}
        labels={{ empty: "Henüz yenilik yok." }}
        releases={releases}
      />,
    );
    expect(screen.getByText("Henüz yenilik yok.")).toBeInTheDocument();
  });

  it("keeps no read state unless the app gives readIds", () => {
    render(
      <WhatsNew entries={entries} onRead={jest.fn()} releases={releases} />,
    );
    expect(screen.queryByText("Unread")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector("[data-unread]")).toBeNull();
  });

  it("marks the entries the user has not read", () => {
    render(
      <WhatsNew
        entries={entries}
        readIds={["export", "dates", "welcome", "gone"]}
        releases={releases}
      />,
    );
    const unread = [
      ...document.querySelectorAll<HTMLElement>("[data-unread]"),
    ].map((item) => item.querySelector('[data-slot="whats-new-title"]')?.textContent);
    expect(unread).toEqual(["Lists can be searched.", "Totals add up again."]);
    expect(screen.getAllByText("Unread")).toHaveLength(2);
    // No onRead: nothing to mark them read with.
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("reports every shown entry read from the button and keeps focus in the list", () => {
    const onRead = jest.fn();
    const { rerender } = render(
      <WhatsNew
        entries={entries}
        onRead={onRead}
        readIds={["export"]}
        releases={releases}
      />,
    );
    const button = screen.getByRole("button", { name: "Mark all as read" });
    button.focus();
    fireEvent.click(button);
    expect(onRead).toHaveBeenCalledTimes(1);
    expect(onRead).toHaveBeenCalledWith(ALL_SHOWN);
    expect(
      screen.getByRole("heading", { level: 2, name: "What's new" }),
    ).toHaveFocus();

    // The app stores the ids: nothing is unread, so the button goes.
    rerender(
      <WhatsNew
        entries={entries}
        onRead={onRead}
        readIds={ALL_SHOWN}
        releases={releases}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Unread")).toBeNull();
  });

  it("keeps the unstyled counts a list and shows the keyboard where focus lands", () => {
    render(
      <WhatsNew
        entries={entries}
        onRead={jest.fn()}
        readIds={[]}
        releases={releases}
      />,
    );
    // `list-none` drops the list role in Safari's VoiceOver: it is set again.
    for (const summary of screen.getAllByRole("list", {
      name: "Changes by kind",
    })) {
      expect(summary).toHaveAttribute("role", "list");
    }
    // The heading takes focus from "Mark all as read"; the ring shows it.
    expect(
      screen.getByRole("heading", { level: 2, name: "What's new" }),
    ).toHaveClass("outline-none", "focus-visible:ring-2", "focus-visible:ring-ring");
  });

  it("takes the read labels from props", () => {
    render(
      <WhatsNew
        entries={entries}
        labels={{ unread: "Okunmadı", markAllRead: "Tümünü okundu say" }}
        onRead={jest.fn()}
        readIds={[]}
        releases={releases}
      />,
    );
    expect(screen.getAllByText("Okunmadı")).toHaveLength(5);
    expect(
      screen.getByRole("button", { name: "Tümünü okundu say" }),
    ).toBeInTheDocument();
  });

  it("passes other attributes to the root", () => {
    render(
      <WhatsNew
        className="mx-auto max-w-3xl"
        data-testid="home-whats-new"
        entries={entries}
        releases={releases}
      />,
    );
    const root = screen.getByTestId("home-whats-new");
    expect(root).toHaveAttribute("data-slot", "whats-new");
    expect(root).toHaveClass("mx-auto", "max-w-3xl", "flex");
  });
});
