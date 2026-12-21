import type { Table } from "@tanstack/react-table";
import type {
  ColumnMeta,
  ExportColumnDef,
  MasterDataGridResources,
} from "../types";
import { getColumnName } from "./translation-utils";

export type CSVDelimiter = "," | ";";
export type CSVDecimalSeparator = "." | ",";

export interface ExportOptions {
  filename?: string;
  /** Translations used for Excel and JSON headers. CSV keeps its legacy headers. */
  t?: MasterDataGridResources;
  /** CSV only: the character between cells. Default `","`. */
  delimiter?: CSVDelimiter;
  /** CSV only: the decimal mark of number cells. Default `"."`. */
  decimalSeparator?: CSVDecimalSeparator;
}

export interface BuildExportTableOptions {
  /**
   * "legacy": header string, else the column id (CSV's historical rule).
   * "translated": the `column.<id>` key in t, else the header string, else
   * the schema title, else the column id; a schema column's screen header
   * resolves the same way.
   */
  headers: "legacy" | "translated";
  t?: MasterDataGridResources;
}

export interface ExportTable {
  headers: string[];
  rows: unknown[][];
}

const EXCLUDED_COLUMNS = ["expander", "select", "actions", "edit-actions"];

export function buildExportTable<TData>(
  table: Table<TData>,
  options: BuildExportTableOptions
): ExportTable {
  const columns = table
    .getVisibleLeafColumns()
    .filter((col) => !EXCLUDED_COLUMNS.includes(col.id));

  const headers = columns.map((col) => {
    if (options.headers === "translated") {
      const meta = col.columnDef.meta as ColumnMeta | undefined;
      return getColumnName(col, options.t, meta?.schemaProperty?.title);
    }
    const header = col.columnDef.header;
    return typeof header === "string" ? header : col.id;
  });

  const rows = table.getFilteredRowModel().rows.map((row) =>
    columns.map((col) => {
      const columnDef = col.columnDef as ExportColumnDef<TData>;
      if (columnDef.accessorKey) {
        const keys = String(columnDef.accessorKey).split(".");
        return keys.reduce(
          (obj: unknown, key) =>
            obj && typeof obj === "object" && key in obj
              ? (obj as Record<string, unknown>)[key]
              : undefined,
          row.original
        );
      }
      if (columnDef.accessorFn) {
        return columnDef.accessorFn(row.original, row.index);
      }
      return row.getValue(col.id);
    })
  );

  return { headers, rows };
}

function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

// The first characters that make a spreadsheet run a cell as a formula, as
// OWASP lists them (https://owasp.org/www-community/attacks/CSV_Injection):
// = + - @, tab, carriage return, line feed, and the full-width ＝ ＋ － ＠.
// papaparse's own rule for `escapeFormulae: true` (/^[=+\-@\t\r].*$/) misses
// text with a line break in it, such as "=1+2\nx".
const FORMULA_START = /^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;

// A spreadsheet may split this comma-separated file on another character:
// Excel uses the list separator of the computer's region, which is ";" in
// Turkish and in other regions with a decimal comma. It also reads a quote as
// a quote only at the start of a field, so quoting a value doesn't keep it
// whole. Depending on the separator, a cell then starts after a ";", a "," or
// a tab inside a value (a "," too when a reader keeps the BOM as text, which
// moves the first quote off the start), and a row after a line break. So a
// formula character that follows one of these characters (and any quotes
// after it) gets a ' before it too, as escapeFormulae does at the start of the
// value.
const FORMULA_AFTER_SEPARATOR =
  /([,;\t\r\n])("*)([=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/g;

// Text that toCSVText gave a ' at its start. papaparse writes it with
// toString() and quotes it (the quotes callback below), as escapeFormulae
// does and OWASP recommends. Text that already started with a ' stays as it
// was, unquoted.
class MarkedText {
  constructor(private readonly text: string) {}

  toString() {
    return this.text;
  }
}

// Puts a ' before such a character at the start of the text, as papaparse's
// escapeFormulae does, and after a separator inside it. This code does it
// instead of escapeFormulae because escapeFormulae marks every value that
// isn't a number primitive, and a number written with a decimal comma
// ("-1,5") is a string.
const toCSVText = (text: string): string | MarkedText => {
  const marked = text.replace(FORMULA_AFTER_SEPARATOR, "$1$2'$3");
  return FORMULA_START.test(marked) ? new MarkedText(`'${marked}`) : marked;
};

// No thousands separator, and the exponent stays as it is (1,5e-7).
const formatNumber = (value: number, decimalSeparator: CSVDecimalSeparator) =>
  decimalSeparator === "," ? String(value).replace(".", ",") : String(value);

// Finite numbers are written as numbers (-12.5, or -12,5 with a decimal
// comma): a cell that holds only a number is read as one, so it gets no '.
// Everything else is written as text, so -Infinity becomes '-Infinity. One
// more exception: split on another separator than the file's, a whole row up
// to its first such separator is one cell ("-12;5+cmd" read by a comma
// reader), so a row starting with a negative number would run as a formula
// with the rest of the row in it. A negative number in the first column is
// written as text with a '.
const toCSVValue = (
  value: unknown,
  column: number,
  decimalSeparator: CSVDecimalSeparator
) => {
  if (typeof value !== "number") return toCSVText(String(value ?? ""));
  if (!Number.isFinite(value) || (column === 0 && value < 0)) {
    return toCSVText(formatNumber(value, decimalSeparator));
  }
  return decimalSeparator === "," ? formatNumber(value, ",") : value;
};

const DELIMITERS: readonly string[] = [",", ";"];

export async function exportToCSV<TData>(
  table: Table<TData>,
  options: ExportOptions = {}
): Promise<void> {
  const { filename = "export" } = options;
  // A comma or a semicolon, also for a caller without types. Not a tab: a
  // reader that splits on another separator keeps the tab at a cell's start,
  // and a negative number after it would read as a formula.
  const delimiter = DELIMITERS.includes(options.delimiter ?? "")
    ? (options.delimiter as CSVDelimiter)
    : ",";
  const decimalSeparator = options.decimalSeparator === "," ? "," : ".";
  const { headers, rows } = buildExportTable(table, { headers: "legacy" });

  // papaparse is CommonJS: an import() gives its exports as `default`.
  const { unparse } = (await import("papaparse")).default;

  // Text that starts with one of those characters gets a ' and is quoted, so a
  // spreadsheet shows it as text instead of running it as a formula (CSV
  // injection). Cells with the delimiter, a quote or a line break are quoted.
  // papaparse types `fields` as strings, but writes every field through the
  // same code as a cell, so a marked header (a MarkedText) is quoted too.
  const csv = unparse(
    {
      fields: headers.map(toCSVText) as unknown as string[],
      data: rows.map((row) =>
        row.map((value, column) =>
          toCSVValue(value, column, decimalSeparator)
        )
      ),
    },
    {
      delimiter,
      quotes: (value: unknown) => value instanceof MarkedText,
      newline: "\n",
    }
  );

  const csvWithBOM = "\uFEFF" + csv;
  const blob = new Blob([csvWithBOM], {
    type: "text/csv;charset=utf-8;",
  });
  download(blob, `${filename}.csv`);
}

export function exportToJSON<TData>(
  table: Table<TData>,
  options: ExportOptions = {}
): void {
  const { filename = "export", t } = options;
  const { headers, rows } = buildExportTable(table, {
    headers: "translated",
    t,
  });

  const objects = rows.map((row) =>
    Object.fromEntries(headers.map((header, i) => [header, row[i] ?? null]))
  );

  const blob = new Blob([JSON.stringify(objects, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  download(blob, `${filename}.json`);
}

// Required by write-excel-file for any Date cell (passed as a sheet option).
const EXCEL_DATE_FORMAT = "yyyy-mm-dd hh:mm";

const toExcelValue = (value: unknown) => {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export async function exportToExcel<TData>(
  table: Table<TData>,
  options: ExportOptions = {}
): Promise<void> {
  const { filename = "export", t } = options;
  const { headers, rows } = buildExportTable(table, {
    headers: "translated",
    t,
  });

  const { default: writeXlsxFile } = await import("write-excel-file/browser");

  const sheet = [
    headers.map((header) => ({ value: header, fontWeight: "bold" as const })),
    ...rows.map((row) => row.map(toExcelValue)),
  ];

  await writeXlsxFile(sheet, { dateFormat: EXCEL_DATE_FORMAT }).toFile(
    `${filename}.xlsx`
  );
}
