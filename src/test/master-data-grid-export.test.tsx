import {
  getCoreRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
  type Table,
} from "@tanstack/react-table";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MasterDataGrid } from "../custom/master-data-grid/components/master-data-grid";
import type { MasterDataGridConfig } from "../custom/master-data-grid/types";
import {
  buildExportTable,
  exportToCSV,
  exportToExcel,
  exportToJSON,
} from "../custom/master-data-grid/utils/export-utils";

const writeXlsxFile = jest.fn();
const toFile = jest.fn().mockResolvedValue(undefined);
// Delegates to the real writer so invalid input (e.g. a Date cell without a
// format) throws. Only toFile (the DOM download) is replaced, after toBlob()
// has built the real workbook in memory.
jest.mock("write-excel-file/browser", () => {
  const actual = jest.requireActual("write-excel-file/browser");
  return {
    __esModule: true,
    default: (...args: unknown[]) => {
      writeXlsxFile(...args);
      const real = actual.default(...args);
      return {
        toFile: async (name: string) => {
          await real.toBlob();
          return toFile(name);
        },
      };
    },
  };
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  usePathname: () => "/tags",
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, ...props }: { children: React.ReactNode }) => (
    <a {...props}>{children}</a>
  ),
}));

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

interface Row {
  name: string;
  meta: { city?: string };
  amount: number;
}

const data: Row[] = [
  { name: "Ann, Jr", meta: { city: "Oslo" }, amount: 5 },
  { name: 'Bob "B"', meta: {}, amount: 7 },
];

const columns: ColumnDef<Row>[] = [
  { id: "select", header: "Sel", cell: () => null },
  { accessorKey: "name", header: "Name" },
  { accessorKey: "meta.city", header: () => "City" },
  {
    id: "total",
    header: "Total",
    accessorFn: (row) => row.amount * 2,
  },
  { accessorKey: "amount", header: "Amount" },
  { id: "actions", header: "Actions", cell: () => null },
];

const useFixtureTable = (): Table<Row> =>
  renderHook(function useFixture() {
    return useReactTable({
      data,
      columns,
      state: { columnVisibility: { amount: false } },
      getCoreRowModel: getCoreRowModel(),
      getFilteredRowModel: getFilteredRowModel(),
    });
  }).result.current;

const t = { "column.total": "Sum", "column.meta_city": "Town" } as never;

const captureBlob = () => {
  const parts: string[] = [];
  const RealBlob = global.Blob;
  jest.spyOn(global, "Blob").mockImplementation(((
    p: BlobPart[],
    o?: BlobPropertyBag
  ) => {
    parts.push(String(p[0]));
    return new RealBlob(p, o);
  }) as never);
  URL.createObjectURL = jest.fn(() => "blob:x");
  URL.revokeObjectURL = jest.fn();
  const click = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => undefined);
  return { parts, click };
};

afterEach(() => {
  jest.restoreAllMocks();
  writeXlsxFile.mockClear();
  toFile.mockClear();
});

describe("buildExportTable", () => {
  it("excludes special columns and hidden ones, resolves paths and accessorFn (legacy headers)", () => {
    const table = useFixtureTable();
    expect(buildExportTable(table, { headers: "legacy" })).toEqual({
      headers: ["Name", "meta_city", "Total"],
      rows: [
        ["Ann, Jr", "Oslo", 10],
        ['Bob "B"', undefined, 14],
      ],
    });
  });

  it("uses translated headers in translated mode", () => {
    const table = useFixtureTable();
    expect(buildExportTable(table, { headers: "translated", t }).headers).toEqual(
      ["Name", "Town", "Sum"]
    );
  });
});

describe("exportToCSV", () => {
  it("keeps today's exact output", async () => {
    const table = useFixtureTable();
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f" });
    expect(parts).toEqual([
      '\uFEFFName,meta_city,Total\n"Ann, Jr",Oslo,10\n"Bob ""B""",,14',
    ]);
  });

  it("writes text that a spreadsheet would run as a formula as text", async () => {
    const cells: Array<{ value: unknown }> = [
      { value: "=1+2" },
      { value: "+90 555 123" },
      { value: "-x" },
      { value: "@SUM(A1)" },
      { value: "\tx" },
      { value: "\rx" },
      { value: "-12.5" },
      { value: -12.5 },
      { value: 3 },
      { value: "line one\nline two" },
      { value: "=1+2\nx" },
      { value: "\nx" },
      { value: "\uFF1D1+2" },
      { value: "\uFF0Bx" },
      { value: "\uFF0Dx" },
      { value: "\uFF20x" },
      { value: " =1+2" },
      { value: "a=b" },
      { value: "plain" },
    ];
    const table = renderHook(() =>
      useReactTable({
        data: cells,
        columns: [{ accessorKey: "value", header: "Value" }],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f" });
    expect((parts[0] as string).split("\n").slice(1)).toEqual([
      `"'=1+2"`,
      `"'+90 555 123"`,
      `"'-x"`,
      `"'@SUM(A1)"`,
      `"'\tx"`,
      `"'\rx"`,
      `"'-12.5"`,
      // A negative number that starts a row is written as text (see below).
      `"'-12.5"`,
      "3",
      `"line one`,
      `line two"`,
      `"'=1+2`,
      `x"`,
      `"'`,
      `x"`,
      `"'\uFF1D1+2"`,
      `"'\uFF0Bx"`,
      `"'\uFF0Dx"`,
      `"'\uFF20x"`,
      // OWASP lists no leading space; papaparse quotes it as before.
      `" =1+2"`,
      "a=b",
      "plain",
    ]);
  });

  it("keeps a formula after a separator inside a value from starting a cell", async () => {
    const cells: Array<{ id: string; value: string }> = [
      { id: "a", value: "x;=1+2" },
      { id: "a", value: "x,=1+2" },
      { id: "a", value: "x\t=1+2" },
      { id: "a", value: "x\t@SUM(A1)" },
      { id: "a", value: "x\n=1+2" },
      { id: "a", value: "x\r\n-1+2" },
      { id: "a", value: "x\r=1+2" },
      { id: "a", value: 'x;"=1+2' },
      { id: "a", value: 'x";+1' },
      { id: "a", value: "x;\uFF1D1+2" },
      { id: "a", value: "x;\uFF0B1" },
      { id: "a", value: "x;\uFF0D1" },
      { id: "a", value: "x;\uFF201" },
      { id: "a", value: "a;b" },
      { id: "a", value: "a=b" },
      { id: "a", value: "x; =1+2" },
    ];
    const table = renderHook(() =>
      useReactTable({
        data: cells,
        columns: [
          { accessorKey: "id", header: "Id" },
          { accessorKey: "value", header: "Value;=1" },
        ],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f" });
    const csv = (parts[0] as string).replace(/^\uFEFF/, "");

    expect(csv.split("\n")).toEqual([
      "Id,Value;'=1",
      "a,x;'=1+2",
      `a,"x,'=1+2"`,
      "a,x\t'=1+2",
      "a,x\t'@SUM(A1)",
      `a,"x`,
      `'=1+2"`,
      `a,"x\r`,
      `'-1+2"`,
      `a,"x\r'=1+2"`,
      `a,"x;""'=1+2"`,
      `a,"x"";'+1"`,
      "a,x;'\uFF1D1+2",
      "a,x;'\uFF0B1",
      "a,x;'\uFF0D1",
      "a,x;'\uFF201",
      "a,a;b",
      "a,a=b",
      "a,x; =1+2",
    ]);

    // Excel splits a comma-separated file on its region's list separator
    // (";" in Turkish) and reads a quote as a quote only right after a
    // separator. Split the file on every separator and line break, ignoring
    // quotes: no piece may start with a formula character.
    const pieces = csv
      .split(/[,;\t\r\n]/)
      .map((piece) => piece.replace(/^"+/, ""));
    expect(
      pieces.filter((piece) => /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(piece))
    ).toEqual([]);
  });

  it("writes a negative number that starts a row as text", async () => {
    const cells: Array<{ n: number; value: string | number }> = [
      { n: -12, value: "5+cmd|' /C calc'!A0" },
      { n: 7, value: "x" },
      { n: 1, value: -Infinity },
      { n: 2, value: -3.5 },
    ];
    const table = renderHook(() =>
      useReactTable({
        data: cells,
        columns: [
          { accessorKey: "n", header: "N" },
          { accessorKey: "value", header: "Value" },
        ],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f" });
    const lines = (parts[0] as string).replace(/^\uFEFF/, "").split("\n");

    expect(lines).toEqual([
      "N,Value",
      `"'-12",5+cmd|' /C calc'!A0`,
      "7,x",
      // A number a spreadsheet can't read as one is written as text.
      `1,"'-Infinity"`,
      // Elsewhere a finite number stays a number: the cell holds only it.
      "2,-3.5",
    ]);

    // Split on ";" (Excel in Turkish) or on tabs, a whole row up to the first
    // separator is one cell, so the row's start must not be a formula.
    for (const separator of [";", "\t"]) {
      const starts = lines
        .flatMap((line) => line.split(separator))
        .map((cell) => cell.replace(/^"+/, ""));
      expect(
        starts.filter((cell) => /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(cell))
      ).toEqual([]);
    }
  });
});

describe("exportToCSV with a delimiter and a decimal separator", () => {
  interface Cell {
    n: number | string;
    value: unknown;
  }

  const csvOf = async (
    cells: Cell[],
    options: Parameters<typeof exportToCSV>[1],
    header = "Value"
  ) => {
    const table = renderHook(() =>
      useReactTable({
        data: cells,
        columns: [
          { accessorKey: "n", header: "N" },
          { accessorKey: "value", header },
        ],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f", ...options });
    return (parts[0] as string).replace(/^\uFEFF/, "").split("\n");
  };

  // Read with each separator a spreadsheet may use, quotes or not, no cell may
  // start with a formula character unless it holds only a number.
  const expectNoFormulaCell = (lines: string[]) => {
    for (const separator of [",", ";", "\t"]) {
      const starts = lines
        .flatMap((line) => line.split(separator))
        .map((cell) => cell.replace(/^"+/, ""));
      expect(
        starts.filter(
          (cell) =>
            /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(cell) &&
            !/^-\d+(?:[.,]\d+)?(?:e[+-]?\d+)?$/.test(cell)
        )
      ).toEqual([]);
    }
  };

  it("writes a semicolon file that keeps the formula rule", async () => {
    const lines = await csvOf(
      [
        { n: 1, value: "x;=1+2" },
        { n: 2, value: "x,=1+2" },
        { n: 3, value: "=SUM(A1)" },
        { n: -12, value: "5+cmd|' /C calc'!A0" },
        { n: 5, value: -1.5 },
        { n: 6, value: "a,b" },
        { n: 7, value: "x\t-1" },
      ],
      { delimiter: ";" },
      "Value;=1"
    );

    expect(lines).toEqual([
      `N;"Value;'=1"`,
      `1;"x;'=1+2"`,
      "2;x,'=1+2",
      `3;"'=SUM(A1)"`,
      // Read with commas, this row up to its first comma is one cell.
      `"'-12";5+cmd|' /C calc'!A0`,
      "5;-1.5",
      "6;a,b",
      "7;x\t'-1",
    ]);
    expectNoFormulaCell(lines);
  });

  it("writes number cells with a decimal comma and leaves text as it is", async () => {
    const lines = await csvOf(
      [
        { n: 1.5, value: "3.5" },
        { n: "x", value: -1.5 },
        { n: -1.5, value: "y" },
        { n: -12, value: "5+cmd|' /C calc'!A0" },
        { n: 2, value: 1.5e-7 },
        { n: 3, value: 1e21 },
        { n: 4, value: -Infinity },
        { n: 5, value: Infinity },
        { n: 6, value: NaN },
        { n: 7, value: 1234567.25 },
        { n: 8, value: -0 },
      ],
      { delimiter: ";", decimalSeparator: "," }
    );

    expect(lines).toEqual([
      "N;Value",
      "1,5;3.5",
      // A cell that holds only a number gets no '.
      "x;-1,5",
      `"'-1,5";y`,
      `"'-12";5+cmd|' /C calc'!A0`,
      "2;1,5e-7",
      "3;1e+21",
      `4;"'-Infinity"`,
      "5;Infinity",
      "6;NaN",
      // No thousands separator.
      "7;1234567,25",
      "8;0",
    ]);
    expectNoFormulaCell(lines);
  });

  it("quotes a decimal comma in a comma file", async () => {
    const lines = await csvOf(
      [
        { n: 1, value: 1.5 },
        { n: 2, value: -1.5 },
        { n: -2.5, value: "z" },
      ],
      { decimalSeparator: "," }
    );

    expect(lines).toEqual([
      "N,Value",
      `1,"1,5"`,
      `2,"-1,5"`,
      `"'-2,5",z`,
    ]);
    expectNoFormulaCell(lines);
  });

  it("leaves text that already starts with a ' as it was", async () => {
    const lines = await csvOf(
      [
        { n: 1, value: "'=x" },
        { n: 2, value: "'-5" },
        { n: 3, value: "=x" },
      ],
      {}
    );

    expect(lines).toEqual(["N,Value", "1,'=x", "2,'-5", `3,"'=x"`]);
  });

  // A tab is not a delimiter: another reader keeps it at a cell's start.
  it.each(["|", "\t"])(
    "falls back to a comma and a dot for %j",
    async (delimiter) => {
      const lines = await csvOf([{ n: 1.5, value: "a|b" }], {
        delimiter: delimiter as never,
        decimalSeparator: "x" as never,
      });

      expect(lines).toEqual(["N,Value", "1.5,a|b"]);
    }
  );

  it("writes a table with no rows as its header and a line break", async () => {
    expect(await csvOf([], {})).toEqual(["N,Value", ""]);
  });

  it("marks a header in a file with no rows", async () => {
    expect(await csvOf([], { delimiter: ";" }, "=V")).toEqual([
      `N;"'=V"`,
      "",
    ]);
  });

  it("writes a table with no columns as the byte order mark only", async () => {
    const table = renderHook(() =>
      useReactTable({
        data: [{ n: 1 }],
        columns: [],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    const { parts } = captureBlob();
    await exportToCSV(table, { filename: "f" });
    expect(parts[0]).toBe("\uFEFF");
  });
});

describe("exportToJSON", () => {
  it("writes objects keyed by translated header", () => {
    const table = useFixtureTable();
    const { parts } = captureBlob();
    exportToJSON(table, { filename: "f", t });
    expect(JSON.parse(parts[0] as string)).toEqual([
      { Name: "Ann, Jr", Town: "Oslo", Sum: 10 },
      { Name: 'Bob "B"', Town: null, Sum: 14 },
    ]);
  });
});

describe("exportToExcel", () => {
  it("calls the writer once with the header row first", async () => {
    const table = useFixtureTable();
    await exportToExcel(table, { filename: "f", t });
    expect(writeXlsxFile).toHaveBeenCalledTimes(1);
    const sheet = writeXlsxFile.mock.calls[0]?.[0] as Array<
      Array<{ value?: unknown } | unknown>
    >;
    const plain = (c: unknown) =>
      c && typeof c === "object" && "value" in c
        ? (c as { value: unknown }).value
        : c;
    expect(sheet[0]?.map(plain)).toEqual(["Name", "Town", "Sum"]);
    expect(sheet[1]?.map(plain)).toEqual(["Ann, Jr", "Oslo", 10]);
    expect(toFile).toHaveBeenCalledWith("f.xlsx");
  });
});

describe("exportToExcel with Date values", () => {
  it("passes dateFormat in the sheet options and builds a real workbook", async () => {
    const dated = [{ when: new Date(Date.UTC(2024, 0, 15, 10, 30)) }];
    const table = renderHook(() =>
      useReactTable({
        data: dated,
        columns: [{ accessorKey: "when", header: "When" }],
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
      })
    ).result.current;
    await exportToExcel(table, { filename: "d" });
    expect(writeXlsxFile.mock.calls[0]?.[1]).toEqual({
      dateFormat: "yyyy-mm-dd hh:mm",
    });
    expect(toFile).toHaveBeenCalledWith("d.xlsx");
  });
});

describe("Toolbar export", () => {
  const baseConfig: MasterDataGridConfig<Row> = {
    localization: { locale: "en-US", timeZone: "UTC", lang: "en" },
    schema: { type: "object", properties: { name: { type: "string" } } },
    columns: [{ id: "name", accessorKey: "name", header: "Name" }],
  };

  it("shows a single Export button that exports CSV when no formats are set", async () => {
    const { parts } = captureBlob();
    render(<MasterDataGrid data={data} config={baseConfig} />);
    const buttons = screen.getAllByRole("button", { name: /export/i });
    expect(buttons[0]?.getAttribute("aria-haspopup")).toBeNull();
    await userEvent.click(buttons[0] as HTMLElement);
    await waitFor(() => expect(parts[0]).toContain("Ann"));
  });

  it("passes the delimiter and the decimal separator to the CSV export", async () => {
    const { parts } = captureBlob();
    render(
      <MasterDataGrid
        data={[{ name: "Ann, Jr", meta: {}, amount: 1.5 }]}
        config={{
          ...baseConfig,
          schema: {
            type: "object",
            properties: {
              name: { type: "string" },
              amount: { type: "number" },
            },
          },
          columns: [
            { id: "name", accessorKey: "name", header: "Name" },
            { id: "amount", accessorKey: "amount", header: "Amount" },
          ],
          export: { delimiter: ";", decimalSeparator: "," },
        }}
      />
    );
    const buttons = screen.getAllByRole("button", { name: /export/i });
    await userEvent.click(buttons[0] as HTMLElement);
    await waitFor(() =>
      // CSV keeps its legacy headers: the grid's headers aren't strings.
      expect(parts[0]).toBe("\uFEFFname;amount\nAnn, Jr;1,5")
    );
  });

  it("shows an Export dropdown with the configured formats", async () => {
    render(
      <MasterDataGrid
        data={data}
        config={{ ...baseConfig, export: { formats: ["csv", "excel"] } }}
      />
    );
    const trigger = screen.getAllByRole("button", { name: /export/i })[0];
    expect(trigger?.getAttribute("aria-haspopup")).toBe("menu");
    await userEvent.click(trigger as HTMLElement);
    expect(await screen.findByRole("menuitem", { name: "CSV" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Excel" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "JSON" })).toBeNull();
  });

  it("hides export when export.enabled is false", () => {
    render(
      <MasterDataGrid
        data={data}
        config={{ ...baseConfig, export: { enabled: false } }}
      />
    );
    expect(screen.queryByRole("button", { name: /export/i })).toBeNull();
  });

  it("hides export when enableExport is false, even with export.enabled true", () => {
    render(
      <MasterDataGrid
        data={data}
        config={{
          ...baseConfig,
          enableExport: false,
          export: { enabled: true, formats: ["csv"] },
        }}
      />
    );
    expect(screen.queryByRole("button", { name: /export/i })).toBeNull();
  });

  it("shows export when export.enabled is true and enableExport is unset", () => {
    render(
      <MasterDataGrid
        data={data}
        config={{ ...baseConfig, export: { enabled: true } }}
      />
    );
    expect(screen.getAllByRole("button", { name: /export/i }).length).toBeGreaterThan(0);
  });
});
