// Import the helper FIRST: its jest.mock calls must register before the grid loads.
import { setupGridMocks, testResources } from "./helpers/grid-test-setup";
import * as React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MasterDataGrid } from "../custom/master-data-grid";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";
import {
  ReportPart,
  ReportShell,
  type ReportShellProps,
} from "../custom/report-shell";

const { navigateMock, setSearchParams } = setupGridMocks();

const WIDE = 1024;
const PHONE = 375;
const changeListeners = new Map<() => void, () => void>();

function setWidth(width: number) {
  act(() => {
    window.innerWidth = width;
    changeListeners.forEach((notify) => notify());
  });
}

beforeAll(() => {
  // Radix menus need these, and jsdom lacks them.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => {
  window.innerWidth = WIDE;
  changeListeners.clear();
  navigateMock.mockClear();
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = () => (max ? window.innerWidth <= Number(max[1]) : false);
    return {
      get matches() {
        return matches();
      },
      media: query,
      onchange: null,
      addEventListener: (
        _: string,
        listener: (event: { matches: boolean }) => void,
      ) => {
        const notify = () => listener({ matches: matches() });
        changeListeners.set(listener as () => void, notify);
      },
      removeEventListener: (_: string, listener: () => void) =>
        changeListeners.delete(listener),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    };
  }) as unknown as typeof window.matchMedia;
});

const downloads = [
  { key: "xlsx", label: "Excel" },
  { key: "csv", label: "CSV" },
];

function Shell(props: Partial<ReportShellProps>) {
  return (
    <ReportShell downloads={downloads} title="Finished work" {...props}>
      {props.children ?? <p>content</p>}
    </ReportShell>
  );
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const button = (name: string) => screen.getByRole("button", { name });
const wideFilters = () =>
  document.querySelector<HTMLElement>('[data-slot="report-shell-filters"]')!;

interface Row {
  name: string;
  amount: number;
}
const rows: Row[] = [
  { name: "Ada", amount: 2 },
  { name: "Bram", amount: 3 },
];

function grid(data: Row[], config: Partial<MasterDataGridConfig<Row>> = {}) {
  return (
    <MasterDataGrid
      config={
        {
          localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
          schema: {
            type: "object",
            properties: {
              name: { type: "string", title: "Name" },
              amount: { type: "number", title: "Amount" },
            },
          },
          t: testResources,
          enableSearch: false,
          enableFiltering: false,
          enableColumnVisibility: false,
          enableExport: false,
          enableRowCount: false,
          ...config,
        } as MasterDataGridConfig<Row>
      }
      data={data}
    />
  );
}

describe("the pages of the goal", () => {
  it("draws a summary: two tables that the server does not page, one with a total", () => {
    render(
      <ReportShell title="Summary">
        <ReportPart count={rows.length} title="Overdue">
          {grid(rows, {
            urlState: "none",
            enablePagination: false,
            columns: [
              { id: "name", accessorKey: "name", footer: () => "Total" },
              { id: "amount", accessorKey: "amount", footer: () => "5" },
            ],
          })}
        </ReportPart>
        <ReportPart title="By month">
          {grid(rows, { urlState: "none", enablePagination: false })}
        </ReportPart>
      </ReportShell>,
    );
    const overdue = screen.getByRole("region", { name: "Overdue 2" });
    expect(
      within(overdue.querySelector("tfoot")!).getByText("Total"),
    ).toBeInTheDocument();
    expect(within(overdue).queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("region", { name: "By month" })).toHaveTextContent(
      "Bram",
    );
  });

  it("draws a history paged and sorted by the server: a filter goes to page 1, a sort reaches the URL", async () => {
    const user = userEvent.setup();
    let query = "skipCount=10";
    setSearchParams(query);
    const page = () => (
      <ReportShell
        filterCount={query.includes("state") ? 1 : 0}
        filters={
          <button
            onClick={() => {
              // The filters are outside the grid: the page drops the page number.
              const next = new URLSearchParams(query);
              next.delete("skipCount");
              next.set("state", "done");
              query = next.toString();
              setSearchParams(query);
              view.rerender(page());
            }}
            type="button"
          >
            Done only
          </button>
        }
        title="History"
      >
        <ReportPart aria-label="History rows">
          {grid(rows, {
            rowCount: 50,
            serverSorting: { defaultSort: { id: "name", desc: false } },
          })}
        </ReportPart>
      </ReportShell>
    );
    const view = render(page());
    expect(screen.getByText(/pagination\.page 2/)).toBeInTheDocument();

    await user.click(button("Done only"));
    expect(screen.getByText(/pagination\.page 1/)).toBeInTheDocument();

    await user.click(
      within(document.querySelector("thead")!).getByRole("button", {
        name: "Amount",
      }),
    );
    await user.click(await screen.findByText("column.sortDesc"));
    expect(navigateMock.mock.calls.at(-1)?.[0]).toContain(
      "sorting=amount+desc",
    );
    expect(navigateMock.mock.calls.at(-1)?.[0]).toContain("state=done");
    // Three grid renders and a menu: slow on a loaded machine.
  }, 20_000);
});

describe("downloads", () => {
  it("keeps the pressed button busy and focused, and ignores other clicks", async () => {
    const user = userEvent.setup();
    const first = deferred();
    const onDownload = jest.fn(() => first.promise);
    render(<Shell onDownload={onDownload} />);

    await user.dblClick(button("Excel"));
    await user.click(button("CSV"));
    expect(onDownload.mock.calls).toEqual([["xlsx"]]);
    expect(button("Excel")).toHaveAttribute("aria-busy", "true");
    expect(button("Excel")).not.toBeDisabled();
    expect(button("CSV")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Downloading Excel");

    await act(async () => first.resolve());
    expect(button("Excel")).not.toHaveAttribute("aria-busy");
    expect(button("CSV")).not.toHaveAttribute("aria-disabled");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("ignores a second click before the next render", () => {
    const onDownload = jest.fn(() => new Promise(() => undefined));
    render(<Shell onDownload={onDownload} />);
    const excel = button("Excel");
    act(() => {
      excel.click();
      excel.click();
    });
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it("is done at once when nothing is returned", async () => {
    const user = userEvent.setup();
    const onDownload = jest.fn();
    render(<Shell onDownload={onDownload} />);
    await user.click(button("Excel"));
    await user.click(button("CSV"));
    expect(onDownload).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    [
      "throws at once",
      () => {
        throw new Error("secret");
      },
    ],
    ["rejects", () => Promise.reject(new Error("secret"))],
  ])(
    "shows a text, never the error, when the download %s",
    async (_, onDownload) => {
      const user = userEvent.setup();
      render(<Shell onDownload={onDownload} />);
      await user.click(button("Excel"));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The download failed. Try again.",
      );
      expect(screen.queryByText(/secret/)).toBeNull();
      expect(button("Excel")).not.toHaveAttribute("aria-busy");
    },
  );

  it("reads the same text again, and gives the focus to the title on dismiss", async () => {
    const user = userEvent.setup();
    const error = new Error("too many");
    const downloadErrorText = jest.fn(() => "Shorten the period");
    render(
      <Shell
        downloadErrorText={downloadErrorText}
        onDownload={() => {
          throw error;
        }}
      />,
    );
    await user.click(button("Excel"));
    const first = screen.getByRole("alert");
    expect(downloadErrorText).toHaveBeenCalledWith(error, "xlsx");
    await user.click(button("Excel"));
    expect(screen.getByRole("alert")).not.toBe(first);
    expect(screen.getByRole("alert")).toHaveTextContent("Shorten the period");

    await user.click(button("Dismiss"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Finished work" }),
    ).toHaveFocus();
  });

  it("offers a menu on a phone, busy on its trigger, with the focus back on it", async () => {
    window.innerWidth = PHONE;
    const user = userEvent.setup();
    const first = deferred();
    const onDownload = jest.fn(() => first.promise);
    render(<Shell onDownload={onDownload} />);
    const trigger = button("Download");
    expect(trigger).toHaveClass("md:hidden");

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "CSV" }));
    expect(onDownload).toHaveBeenCalledWith("csv");
    expect(trigger).toHaveAttribute("aria-busy", "true");
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("menu")).toBeNull();

    // The state is the shell's: it is still busy on a wide screen.
    setWidth(WIDE);
    expect(button("CSV")).toHaveAttribute("aria-busy", "true");
    await act(async () => first.resolve());
    expect(button("CSV")).not.toHaveAttribute("aria-busy");
  });

  it("leaves the status line out of what the open menu hides", async () => {
    window.innerWidth = PHONE;
    const user = userEvent.setup();
    render(<Shell />);
    const status = screen.getByRole("status");
    await user.click(button("Download"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(status.closest("[aria-hidden]")).toBeNull();
  });

  it("closes the menu when the phone is turned, and focuses the title", async () => {
    window.innerWidth = PHONE;
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(button("Download"));
    setWidth(WIDE);
    expect(screen.queryByRole("menu")).toBeNull();
    const title = screen.getByRole("heading", { name: "Finished work" });
    await waitFor(() => expect(title).toHaveFocus());
    setWidth(PHONE);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("takes the old error away while the next download is pending", async () => {
    const user = userEvent.setup();
    const onDownload = jest
      .fn()
      .mockRejectedValueOnce(new Error("no"))
      .mockReturnValueOnce(new Promise(() => undefined));
    render(<Shell onDownload={onDownload} />);
    await user.click(button("Excel"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(button("CSV"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows one entry as a plain button, and none without entries", () => {
    const { rerender } = render(<Shell downloads={downloads.slice(0, 1)} />);
    expect(screen.getAllByRole("button")).toEqual([button("Excel")]);
    expect(button("Excel").parentElement).not.toHaveClass("max-md:hidden");
    rerender(<Shell downloads={[]} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("downloads note", () => {
  const note = "Files are in English only.";
  const describedElements = () =>
    document.querySelectorAll("[aria-describedby]");

  it.each([
    ["one download", downloads.slice(0, 1), ["Excel"]],
    ["several downloads", downloads, ["Excel", "CSV", "Download"]],
  ])("describes every button of %s, written once", (_, entries, names) => {
    render(<Shell downloads={entries} downloadsNote={note} />);
    for (const name of names) {
      expect(button(name)).toHaveAccessibleDescription(note);
    }
    expect(screen.getAllByText(note)).toHaveLength(1);
  });

  it("keeps the description while a download runs", async () => {
    const user = userEvent.setup();
    render(
      <Shell downloadsNote={note} onDownload={() => deferred().promise} />,
    );
    await user.click(button("Excel"));
    expect(button("Excel")).toHaveAttribute("aria-busy", "true");
    expect(button("Excel")).toHaveAccessibleDescription(note);
    expect(button("CSV")).toHaveAccessibleDescription(note);
  });

  it("shows 0 as a note", () => {
    render(<Shell downloadsNote={0} />);
    expect(button("Excel")).toHaveAccessibleDescription("0");
  });

  it.each([
    ["without a note", {}],
    ["with an empty note", { downloadsNote: "" }],
    ["with a false note", { downloadsNote: false }],
    ["without downloads", { downloads: [], downloadsNote: note }],
  ])("draws nothing and describes nothing %s", (_, props) => {
    render(<Shell {...props} />);
    expect(screen.queryByText(note)).toBeNull();
    expect(
      document.querySelector('[data-slot="report-shell-note"]'),
    ).toBeNull();
    expect(describedElements()).toHaveLength(0);
  });
});

describe("filters", () => {
  const filters = <input aria-label="From" />;
  const count = () => screen.queryAllByRole("textbox", { hidden: true }).length;

  it("draws the controls in a row on a wide screen", () => {
    render(<Shell filters={filters} />);
    expect(wideFilters()).toContainElement(screen.getByLabelText("From"));
    expect(wideFilters()).toHaveClass("max-md:hidden");
  });

  it("draws them in a sheet on a phone, never twice, also when it is turned", async () => {
    window.innerWidth = PHONE;
    const user = userEvent.setup();
    render(<Shell filterCount={2} filters={filters} />);
    expect(count()).toBe(0);

    await user.click(button("Filters (2)"));
    const sheet = screen.getByRole("dialog", { name: "Filters" });
    expect(sheet).toHaveAttribute("data-side", "bottom");
    await user.type(within(sheet).getByLabelText("From"), "12");

    setWidth(WIDE);
    expect(screen.getByRole("dialog")).toBe(sheet);
    expect(count()).toBe(1);
    expect(within(sheet).getByLabelText("From")).toHaveValue("12");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(wideFilters()).toContainElement(screen.getByLabelText("From"));
    expect(
      screen.getByRole("heading", { name: "Finished work" }),
    ).toHaveFocus();
  });

  it("gives the focus back to its button when the sheet closes", async () => {
    window.innerWidth = PHONE;
    const user = userEvent.setup();
    render(<Shell filters={filters} />);
    await user.click(button("Filters"));
    await user.click(button("Close"));
    expect(button("Filters")).toHaveFocus();
  });

  it("has no button and no row without filters", () => {
    render(<Shell />);
    expect(screen.queryByRole("button", { name: /Filters/ })).toBeNull();
    expect(wideFilters()).toBeNull();
  });
});

describe("parts", () => {
  function Failing({ start = true }: { start?: boolean }) {
    const [failed, setFailed] = React.useState(start);
    return (
      <ReportPart
        error={failed ? "Could not load" : undefined}
        onRetry={() => setFailed(false)}
        title="By month"
      >
        <button onClick={() => setFailed(true)} type="button">
          Next page
        </button>
      </ReportPart>
    );
  }
  const heading = () => screen.getByRole("heading", { name: "By month" });

  it("takes the focus on the heading after Retry and after a pager button goes", async () => {
    const user = userEvent.setup();
    render(<Failing />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
    await user.click(button("Try again"));
    expect(heading()).toHaveFocus();
    await user.click(button("Next page"));
    expect(heading()).toHaveFocus();
  });

  it("leaves the focus alone when the user is elsewhere", () => {
    const part = (error?: string) => (
      <>
        <input aria-label="Outside" />
        <ReportPart error={error} title="By month">
          <button type="button">Next page</button>
        </ReportPart>
      </>
    );
    const { rerender } = render(part());
    act(() => button("Next page").focus());
    act(() => screen.getByLabelText("Outside").focus());
    rerender(part("Could not load"));
    expect(screen.getByLabelText("Outside")).toHaveFocus();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(part());
    expect(document.body).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("leaves the focus on the body after the user left the part", () => {
    const part = (error?: string) => (
      <ReportPart error={error} title="By month">
        <button type="button">Next page</button>
      </ReportPart>
    );
    const { rerender } = render(part());
    act(() => button("Next page").focus());
    act(() => button("Next page").blur());
    rerender(part("Could not load"));
    expect(document.body).toHaveFocus();
  });

  it("takes the focus itself when it has only an aria-label", () => {
    const part = (error?: string) => (
      <ReportPart aria-label="Chart" error={error}>
        <button type="button">Next page</button>
      </ReportPart>
    );
    const { rerender } = render(part());
    act(() => button("Next page").focus());
    rerender(part("Could not load"));
    expect(screen.getByRole("region", { name: "Chart" })).toHaveFocus();
  });

  it("takes the focus when Retry goes while the error stays", () => {
    const part = (onRetry?: () => void) => (
      <ReportPart error="Could not load" onRetry={onRetry} title="By month">
        x
      </ReportPart>
    );
    const { rerender } = render(part(() => undefined));
    act(() => button("Try again").focus());
    rerender(part());
    expect(heading()).toHaveFocus();
  });

  it("counts 0 as a title and as an error, but not false or an empty text", () => {
    const { rerender } = render(
      <ReportPart error={0} title={0}>
        content
      </ReportPart>,
    );
    expect(screen.getByRole("heading", { name: "0" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("0");
    rerender(
      <ReportPart aria-label="Chart" error={false} title="">
        content
      </ReportPart>,
    );
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Chart" })).toHaveTextContent(
      "content",
    );
  });

  it("shows 0 as the subtitle", () => {
    render(<Shell subtitle={0} />);
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("takes a block as the subtitle", () => {
    render(<Shell subtitle={<div>Site 4</div>} />);
    expect(screen.getByText("Site 4").closest("p")).toBeNull();
  });

  it("is named by aria-label without a title, and keeps the rest of the page", () => {
    render(
      <Shell filters={<input aria-label="From" />}>
        <ReportPart aria-label="Chart" error="Could not load">
          <p>chart</p>
        </ReportPart>
        <ReportPart title="Other">
          <p>other</p>
        </ReportPart>
      </Shell>,
    );
    expect(screen.getByRole("region", { name: "Chart" })).toHaveTextContent(
      "Could not load",
    );
    expect(screen.queryByText("chart")).toBeNull();
    expect(screen.getByText("other")).toBeInTheDocument();
    expect(screen.getByLabelText("From")).toBeInTheDocument();
  });

  it("gives the parts the next heading level", () => {
    const levels = () =>
      screen.getAllByRole("heading").map((node) => node.tagName);
    const view = render(
      <Shell>
        <ReportPart title="One">1</ReportPart>
      </Shell>,
    );
    expect(levels()).toEqual(["H2", "H3"]);
    view.rerender(
      <Shell headingLevel={6}>
        <ReportPart title="One">1</ReportPart>
        <ReportPart headingLevel={4} title="Two">
          2
        </ReportPart>
      </Shell>,
    );
    expect(levels()).toEqual(["H6", "H6", "H4"]);
    view.rerender(<ReportPart title="Alone">1</ReportPart>);
    expect(levels()).toEqual(["H3"]);
  });
});

it("lets every text be replaced", async () => {
  window.innerWidth = PHONE;
  const user = userEvent.setup();
  const first = deferred();
  render(
    <Shell
      filterCount={1}
      filters={<input aria-label="Von" />}
      labels={{
        filters: "Filter",
        filtersWithCount: "Filter: {0}",
        closeFilters: "Schließen",
        download: "Laden",
        downloading: "{0} wird geladen",
        downloadFailed: "Fehlgeschlagen",
        dismissError: "Ausblenden",
        retry: "Nochmal",
      }}
      onDownload={() => first.promise}
    >
      <ReportPart error="Fehler" onRetry={() => undefined} title="Teil">
        x
      </ReportPart>
      <ReportPart
        error="Fehler"
        onRetry={() => undefined}
        retryLabel="Neu"
        title="Zwei"
      >
        x
      </ReportPart>
    </Shell>,
  );
  expect(button("Nochmal")).toBeInTheDocument();
  expect(button("Neu")).toBeInTheDocument();
  await user.click(button("Filter: 1"));
  expect(screen.getByRole("dialog", { name: "Filter" })).toBeInTheDocument();
  await user.click(button("Schließen"));
  await user.click(button("Laden"));
  await user.click(screen.getByRole("menuitem", { name: "Excel" }));
  expect(screen.getByRole("status")).toHaveTextContent("Excel wird geladen");
  await act(async () => first.reject(new Error("no")));
  expect(screen.getByText("Fehlgeschlagen")).toBeInTheDocument();
  expect(button("Ausblenden")).toBeInTheDocument();
});

it("renders on the server and hydrates on a phone without a warning", async () => {
  window.innerWidth = PHONE;
  const element = (
    <Shell filters={<input aria-label="From" />}>
      <ReportPart count={1} title="One">
        1
      </ReportPart>
    </Shell>
  );
  const host = document.createElement("div");
  document.body.appendChild(host);
  host.innerHTML = renderToString(element);
  // The server's HTML has both layouts; CSS shows one.
  expect(host.querySelector('[aria-label="From"]')).not.toBeNull();

  const errors = jest.spyOn(console, "error");
  const recovered = jest.fn();
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(host, element, { onRecoverableError: recovered });
  });
  expect(recovered).not.toHaveBeenCalled();
  expect(errors).not.toHaveBeenCalled();
  expect(host.querySelector('[aria-label="From"]')).toBeNull();
  act(() => root.unmount());
  host.remove();
  errors.mockRestore();
});
