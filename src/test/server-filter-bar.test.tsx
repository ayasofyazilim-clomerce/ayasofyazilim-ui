import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { ServerFilterBar } from "../custom/master-data-grid/components/filters/server-filter-bar";
import type {
  MasterDataGridConfig,
  MasterDataGridResources,
  ServerFilterConfig,
} from "../custom/master-data-grid/types";

const push = jest.fn();
let search = new URLSearchParams();
let rerenderBar: (() => void) | null = null;

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })) as unknown as typeof window.matchMedia;
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => push(...args) }),
  usePathname: () => "/en/management/logs/audit",
  useSearchParams: () => search,
}));

beforeEach(() => {
  push.mockClear();
  search = new URLSearchParams();
  rerenderBar = null;
});

// The date fixtures sit in September 2026 and some tests click the calendar's
// "Today" cell, which is only selectable while today falls in the shown month.
beforeEach(() => {
  jest.useFakeTimers({
    now: Date.parse("2026-09-15T12:00:00.000Z"),
    doNotFake: [
      "nextTick",
      "setImmediate",
      "clearImmediate",
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "queueMicrotask",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "requestIdleCallback",
      "cancelIdleCallback",
      "hrtime",
      "performance",
    ],
  });
});

afterEach(() => {
  jest.useRealTimers();
});

const filters: ServerFilterConfig[] = [
  {
    type: "string",
    key: "userName",
    label: "User Name",
    placeholder: "Filter with User Name",
  },
  {
    type: "string",
    key: "url",
    label: "URL",
    placeholder: "Filter with URL",
  },
  {
    type: "date-range",
    key: "executionTime",
    keyFrom: "startTime",
    keyTo: "endTime",
    label: "Date",
    placeholder: "Filter with Date",
  },
  {
    type: "select",
    key: "httpMethod",
    label: "HTTP Method",
    placeholder: "Filter with HTTP Method",
    options: [
      { label: "GET", value: "GET" },
      { label: "POST", value: "POST" },
    ],
  },
];

const statusFilter: ServerFilterConfig = {
  type: "array",
  key: "status",
  label: "Status",
  placeholder: "Filter with Status",
  options: [
    { label: "Active", value: "ACTIVE" },
    { label: "Inactive", value: "INACTIVE" },
  ],
};

const isActiveFilter: ServerFilterConfig = {
  type: "boolean",
  key: "isActive",
  label: "Is Active",
  placeholder: "Filter with Is Active",
  options: [
    { label: "Yes", value: true },
    { label: "No", value: false },
  ],
};

const issueDateFilter: ServerFilterConfig = {
  type: "date",
  key: "issueDate",
  label: "Issue Date",
  placeholder: "Filter with Issue Date",
};

const emailFilter: ServerFilterConfig = {
  type: "string",
  key: "email",
  label: "Email",
  placeholder: "Filter with Email",
  validator: {
    safeParse: (value: unknown) =>
      String(value).includes("@")
        ? { success: true, data: value }
        : {
            success: false,
            error: { issues: [{ message: "Invalid email" }] },
          },
  },
} as unknown as ServerFilterConfig;

const tagsFilter: ServerFilterConfig = {
  type: "string-array",
  key: "tags",
  label: "Tags",
  placeholder: "Filter with Tags",
};

function config(
  serverFilters: ServerFilterConfig[] = filters
): MasterDataGridConfig<{ name: string }> {
  return {
    localization: { locale: "en-GB", timeZone: "UTC", lang: "en" },
    schema: { type: "object", properties: { name: { type: "string" } } },
    serverFilters,
    t: {
      "filter.addFilter": "Add Filter",
      "filter.selectColumn": "Select column...",
      "filter.resetFilters": "Reset filters",
    } as MasterDataGridConfig<{ name: string }>["t"],
  };
}

const lastPush = () => String(push.mock.calls[push.mock.calls.length - 1][0]);

function renderBar(
  cfg: MasterDataGridConfig<{ name: string }> = config()
): ReturnType<typeof render> {
  const utils = render(<ServerFilterBar config={cfg} />);
  rerenderBar = () => {
    utils.rerender(<ServerFilterBar config={cfg} />);
  };
  return utils;
}

// Advances the mocked useSearchParams to the query of a pushed URL and
// re-renders, standing in for the RSC round-trip the App Router waits on.
function mockSearch(url: string): void {
  const index = url.indexOf("?");
  search = new URLSearchParams(index === -1 ? "" : url.slice(index + 1));
  rerenderBar?.();
}

describe("ServerFilterBar", () => {
  it("renders nothing when no filters are configured", () => {
    const { container } = render(<ServerFilterBar config={config([])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders only the Add Filter trigger when nothing is applied", () => {
    render(<ServerFilterBar config={config()} />);
    expect(screen.getByTestId("server-filter-add")).toBeInTheDocument();
    expect(screen.queryByTestId("server-filter-chip-userName")).toBeNull();
  });

  it("renders a chip for each filter present in the URL", () => {
    search = new URLSearchParams("userName=john&httpMethod=POST");
    render(<ServerFilterBar config={config()} />);
    expect(
      screen.getByTestId("server-filter-chip-userName")
    ).toHaveTextContent("john");
    expect(
      screen.getByTestId("server-filter-chip-httpMethod")
    ).toHaveTextContent("POST");
    expect(screen.queryByTestId("server-filter-chip-url")).toBeNull();
  });

  it("renders a range chip from both endpoint keys", () => {
    // The picker writes each picked day's local midnight, and the chip shows
    // it in the browser's zone (see server-filter-date-range-zone).
    search = new URLSearchParams({
      startTime: new Date(2026, 8, 1).toISOString(),
      endTime: new Date(2026, 8, 8).toISOString(),
    });
    render(<ServerFilterBar config={config()} />);
    expect(
      screen.getByTestId("server-filter-chip-executionTime")
    ).toHaveTextContent("01/09/2026 – 08/09/2026");
  });

  it("offers only unset filters in the palette", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("userName=john");
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    expect(screen.getByTestId("server-filter-option-url")).toBeInTheDocument();
    expect(screen.queryByTestId("server-filter-option-userName")).toBeNull();
  });

  it("names the list of filters with the app's own text", async () => {
    const user = userEvent.setup();
    render(
      <ServerFilterBar
        config={{
          ...config(),
          t: { "filter.addFilter": "Filtre ekle" } as MasterDataGridResources,
        }}
      />
    );
    await user.click(screen.getByTestId("server-filter-add"));
    expect(
      screen.getByRole("listbox", { name: "Filtre ekle" })
    ).toBeInTheDocument();
  });

  it("never offers a filter whose when is false", async () => {
    const user = userEvent.setup();
    render(
      <ServerFilterBar
        config={config([
          ...filters,
          {
            type: "string",
            key: "secret",
            label: "Secret",
            placeholder: "Secret",
            when: false,
          },
        ])}
      />
    );
    await user.click(screen.getByTestId("server-filter-add"));
    expect(screen.queryByTestId("server-filter-option-secret")).toBeNull();
  });

  it("removes a filter and drops skipCount", () => {
    search = new URLSearchParams("userName=john&skipCount=20&sorting=url%20asc");
    render(<ServerFilterBar config={config()} />);
    fireEvent.click(screen.getByTestId("server-filter-remove-userName"));
    const url = lastPush();
    expect(url).not.toContain("userName");
    expect(url).not.toContain("skipCount");
    expect(url).toContain("sorting=url+asc");
  });

  it("removes both endpoint keys when a range chip is removed", () => {
    search = new URLSearchParams(
      "startTime=2026-09-01&endTime=2026-09-08&userName=john"
    );
    render(<ServerFilterBar config={config()} />);
    fireEvent.click(screen.getByTestId("server-filter-remove-executionTime"));
    const url = lastPush();
    expect(url).not.toContain("startTime");
    expect(url).not.toContain("endTime");
    expect(url).toContain("userName=john");
  });

  it("does not show Reset when nothing is applied", () => {
    render(<ServerFilterBar config={config()} />);
    expect(screen.queryByTestId("server-filter-reset")).toBeNull();
  });

  it("shows Reset when a filter is applied", () => {
    search = new URLSearchParams("userName=john");
    render(<ServerFilterBar config={config()} />);
    expect(screen.getByTestId("server-filter-reset")).toBeInTheDocument();
  });

  it("resets the config's keys but keeps sorting", () => {
    search = new URLSearchParams(
      "userName=john&startTime=2026-09-01&sorting=url%20asc"
    );
    render(<ServerFilterBar config={config()} />);
    fireEvent.click(screen.getByTestId("server-filter-reset"));
    const url = lastPush();
    expect(url).not.toContain("userName");
    expect(url).not.toContain("startTime");
    expect(url).toContain("sorting=url+asc");
  });

  it("commits a text value into the URL", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");
  });

  it("commits a select value from a chip added via the palette, reproducing the reported bug", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-httpMethod"));
    const trigger = document.getElementById("httpMethod") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("GET"));
    expect(lastPush()).toContain("httpMethod=GET");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("commits an array value with two picks, writing both entries", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([statusFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-status"));
    const trigger = document.getElementById("status") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("Active"));
    await user.click(screen.getByText("Inactive"));
    await user.click(screen.getByTestId("server-filter-chip-status"));
    const url = lastPush();
    expect(url).toContain("status=ACTIVE");
    expect(url).toContain("status=INACTIVE");
  });

  it("merges a further pick into the URL value when a multi-value chip is reopened", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ServerFilterBar config={config([statusFilter])} />
    );
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-status"));
    let trigger = document.getElementById("status") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("Active"));
    await user.click(screen.getByTestId("server-filter-chip-status"));
    expect(lastPush()).toContain("status=ACTIVE");

    search = new URLSearchParams("status=ACTIVE");
    rerender(<ServerFilterBar config={config([statusFilter])} />);

    await user.click(screen.getByTestId("server-filter-chip-status"));
    trigger = document.getElementById("status") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("Inactive"));
    await user.click(screen.getByTestId("server-filter-chip-status"));
    const url = lastPush();
    expect(url).toContain("status=ACTIVE");
    expect(url).toContain("status=INACTIVE");
  });

  it("batches two array picks into a single push instead of one per pick", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([statusFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-status"));
    const trigger = document.getElementById("status") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("Active"));
    await user.click(screen.getByText("Inactive"));
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("server-filter-chip-status"));
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("commits a string-array value with two tags, writing both entries", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([tagsFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-tags"));
    const input = screen.getByPlaceholderText("Filter with Tags");
    fireEvent.change(input, { target: { value: "alpha" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "beta" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("server-filter-chip-tags"));
    const url = lastPush();
    expect(url).toContain("tags=alpha");
    expect(url).toContain("tags=beta");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("drops a batching chip added from the palette and closed without a pick, pushing nothing", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([statusFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-status"));
    expect(
      screen.getByTestId("server-filter-chip-status")
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("server-filter-chip-status"));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("server-filter-chip-status")).toBeNull();
  });

  it("commits a boolean value, including false", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([isActiveFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-isActive"));
    const trigger = document.getElementById("isActive") as HTMLElement;
    await user.click(trigger);
    await user.click(screen.getByText("No"));
    expect(lastPush()).toContain("isActive=false");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("commits a date value, writing the key", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([issueDateFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-issueDate"));
    const calendarIcon = await screen.findByTestId("issueDate_calendar_icon");
    await user.click(calendarIcon);
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    expect(lastPush()).toContain("issueDate=");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("commits a date-range value, writing both keyFrom and keyTo", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-executionTime"));
    const calendarIcon = await screen.findByTestId("executionTime_calendar_icon");
    await user.click(calendarIcon);
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    await user.keyboard("{ArrowRight}{Enter}");
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("server-filter-chip-executionTime"));
    const url = lastPush();
    expect(url).toContain("startTime=");
    expect(url).toContain("endTime=");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("keeps a chip's editor open with no push after selecting it from the palette", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    expect(
      screen.getByTestId("server-filter-chip-userName")
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Filter with User Name")
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("does not push when a chip's editor is opened and closed without editing", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("userName=john");
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-chip-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.blur(input);
    expect(push).not.toHaveBeenCalled();
  });

  it("does not push or disturb skipCount when a chip is committed without editing", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("userName=john&skipCount=20");
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-chip-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).not.toHaveBeenCalled();
  });

  it("still pushes and drops skipCount when a filter's value genuinely changes", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("userName=john&skipCount=20");
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-chip-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "jane" } });
    fireEvent.keyDown(input, { key: "Enter" });
    const url = lastPush();
    expect(url).toContain("userName=jane");
    expect(url).not.toContain("skipCount");
  });

  it("does not push while a validator is failing", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([emailFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-email"));
    const input = screen.getByPlaceholderText("Filter with Email");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("Invalid email")).toBeInTheDocument();
  });

  it("clears a stale validation error when reverting to the committed value", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("email=john%40example.com");
    render(<ServerFilterBar config={config([emailFilter])} />);
    await user.click(screen.getByTestId("server-filter-chip-email"));
    const input = screen.getByPlaceholderText("Filter with Email");
    fireEvent.change(input, { target: { value: "not-an-email" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("Invalid email")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "john@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText("Invalid email")).toBeNull();
  });

  it("clears an abandoned chip's validation error so re-adding the filter starts clean", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config([emailFilter])} />);
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-email"));
    const input = screen.getByPlaceholderText("Filter with Email");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("Invalid email")).toBeInTheDocument();
    await user.click(screen.getByTestId("server-filter-chip-email"));
    expect(screen.queryByTestId("server-filter-chip-email")).toBeNull();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-email"));
    expect(screen.queryByText("Invalid email")).toBeNull();
  });

  it("filters the palette by the typed query", async () => {
    const user = userEvent.setup();
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-add"));
    fireEvent.change(screen.getByPlaceholderText("Select column..."), {
      target: { value: "method" },
    });
    expect(
      screen.getByTestId("server-filter-option-httpMethod")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("server-filter-option-url")).toBeNull();
  });
  it("keeps a date chip's editor open when the chip already carries a URL value", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("issueDate=2026-09-01T00:00:00.000Z");
    render(<ServerFilterBar config={config([issueDateFilter])} />);
    const chip = screen.getByTestId("server-filter-chip-issueDate");
    await user.click(chip);
    expect(chip).toHaveAttribute("data-state", "open");
    expect(screen.getByTestId("issueDate_calendar_icon")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("pushes nothing when a date-range chip whose URL value is not local midnight is opened and closed", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams(
      "startTime=2026-09-01T00:00:00.000Z&endTime=2026-09-08T00:00:00.000Z&skipCount=20"
    );
    render(<ServerFilterBar config={config()} />);
    const chip = screen.getByTestId("server-filter-chip-executionTime");
    await user.click(chip);
    await user.click(chip);
    expect(push).not.toHaveBeenCalled();
  });

  it("keeps a date chip's editor open under StrictMode when the chip already carries a URL value", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("issueDate=2026-09-01T00:00:00.000Z");
    render(
      <StrictMode>
        <ServerFilterBar config={config([issueDateFilter])} />
      </StrictMode>
    );
    const chip = screen.getByTestId("server-filter-chip-issueDate");
    await user.click(chip);
    expect(chip).toHaveAttribute("data-state", "open");
    expect(push).not.toHaveBeenCalled();
  });

  it("pushes nothing under StrictMode when a date-range chip carrying a URL value is opened and closed", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams(
      "startTime=2026-09-01T00:00:00.000Z&endTime=2026-09-08T00:00:00.000Z&skipCount=20"
    );
    render(
      <StrictMode>
        <ServerFilterBar config={config()} />
      </StrictMode>
    );
    const chip = screen.getByTestId("server-filter-chip-executionTime");
    await user.click(chip);
    await user.click(chip);
    expect(push).not.toHaveBeenCalled();
  });

  it("still commits a genuine pick on a date chip that mounted with a URL value", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("issueDate=2026-09-01T00:00:00.000Z");
    render(<ServerFilterBar config={config([issueDateFilter])} />);
    await user.click(screen.getByTestId("server-filter-chip-issueDate"));
    await user.click(screen.getByTestId("issueDate_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(lastPush()).toContain("issueDate=");
  });

  it("still commits a genuine pick on a date-range chip that mounted with a URL value", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams(
      "startTime=2026-09-01T00:00:00.000Z&endTime=2026-09-08T00:00:00.000Z"
    );
    render(<ServerFilterBar config={config()} />);
    await user.click(screen.getByTestId("server-filter-chip-executionTime"));
    await user.click(screen.getByTestId("executionTime_calendar_icon"));
    await user.click(screen.getByRole("button", { name: /^Today,/ }));
    await user.keyboard("{ArrowRight}{Enter}");
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByTestId("server-filter-chip-executionTime"));
    const url = lastPush();
    expect(url).toContain("startTime=");
    expect(url).toContain("endTime=");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("keeps an earlier filter when a second is applied after the URL catches up", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const first = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(first, { target: { value: "john" } });
    fireEvent.keyDown(first, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");

    mockSearch(lastPush());

    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-url"));
    const second = screen.getByPlaceholderText("Filter with URL");
    fireEvent.change(second, { target: { value: "/api" } });
    fireEvent.keyDown(second, { key: "Enter" });
    const url = lastPush();
    expect(url).toContain("userName=john");
    expect(url).toContain("url=%2Fapi");
  });

  it("keeps an earlier filter when a second is applied before the URL catches up", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const first = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(first, { target: { value: "john" } });
    fireEvent.keyDown(first, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");

    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-url"));
    const second = screen.getByPlaceholderText("Filter with URL");
    fireEvent.change(second, { target: { value: "/api" } });
    fireEvent.keyDown(second, { key: "Enter" });
    const url = lastPush();
    expect(url).toContain("userName=john");
    expect(url).toContain("url=%2Fapi");
  });

  it("still removes a filter from a URL the bar itself has not seen yet", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");

    fireEvent.click(screen.getByTestId("server-filter-remove-userName"));
    expect(lastPush()).not.toContain("userName");
    expect(screen.queryByTestId("server-filter-chip-userName")).toBeNull();
  });

  it("keeps a just-committed chip rendered and out of the palette before the URL catches up", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");

    expect(screen.getByTestId("server-filter-chip-userName")).toHaveTextContent(
      "john"
    );
    expect(screen.getByTestId("server-filter-reset")).toBeInTheDocument();
    await user.click(screen.getByTestId("server-filter-add"));
    expect(screen.queryByTestId("server-filter-option-userName")).toBeNull();
  });

  it("follows the URL when a navigation lands somewhere other than what it pushed", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      screen.getByTestId("server-filter-chip-userName")
    ).toBeInTheDocument();

    mockSearch("/en/management/logs/audit?url=%2Fapi");
    expect(screen.queryByTestId("server-filter-chip-userName")).toBeNull();
    expect(screen.getByTestId("server-filter-chip-url")).toBeInTheDocument();
  });

  it("does not resurrect a landed push when the URL returns to its pre-push value", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });

    mockSearch(lastPush());
    expect(
      screen.getByTestId("server-filter-chip-userName")
    ).toBeInTheDocument();

    mockSearch("/en/management/logs/audit");
    expect(screen.queryByTestId("server-filter-chip-userName")).toBeNull();
  });

  it("pushes nothing when a never-applied chip is removed", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("skipCount=20");
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-httpMethod"));
    fireEvent.click(screen.getByTestId("server-filter-remove-httpMethod"));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("server-filter-chip-httpMethod")).toBeNull();
  });

  it("drops a select chip added from the palette and closed without a pick, pushing nothing", async () => {
    const user = userEvent.setup();
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-httpMethod"));
    expect(
      screen.getByTestId("server-filter-chip-httpMethod")
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("server-filter-chip-httpMethod"));
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByTestId("server-filter-chip-httpMethod")).toBeNull();
  });

  it("resets a filter that is still only in a pending push", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("sorting=url%20asc");
    renderBar();
    await user.click(screen.getByTestId("server-filter-add"));
    await user.click(screen.getByTestId("server-filter-option-userName"));
    const input = screen.getByPlaceholderText("Filter with User Name");
    fireEvent.change(input, { target: { value: "john" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(lastPush()).toContain("userName=john");

    fireEvent.click(screen.getByTestId("server-filter-reset"));
    const url = lastPush();
    expect(url).not.toContain("userName");
    expect(url).toContain("sorting=url+asc");
    expect(screen.queryByTestId("server-filter-chip-userName")).toBeNull();
    expect(screen.queryByTestId("server-filter-reset")).toBeNull();
  });

  it("keeps an applied select chip when its editor is opened and closed without a pick", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams("httpMethod=POST");
    renderBar();
    const chip = screen.getByTestId("server-filter-chip-httpMethod");
    await user.click(chip);
    await user.click(chip);
    expect(push).not.toHaveBeenCalled();
    expect(
      screen.getByTestId("server-filter-chip-httpMethod")
    ).toHaveTextContent("POST");
  });
});
