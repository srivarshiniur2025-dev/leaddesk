/** RFC 4180 line ending; Excel and Google Sheets both expect it. */
export const CSV_LINE_BREAK = "\r\n";

/** Byte order mark: tells Excel the file is UTF-8, so "₹" and accents display correctly. */
export const UTF8_BOM = "\uFEFF";

// A spreadsheet treats a cell starting with one of these as a formula
// (tab and carriage return can hide one), so lead text like "=HYPERLINK(...)"
// could run when the file is opened.
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/**
 * Makes one value safe for a CSV cell:
 * 1. A value that could start a formula gets a leading apostrophe, so the
 *    spreadsheet shows it as text instead of evaluating it.
 * 2. The value is wrapped in double quotes and any double quote inside it is
 *    doubled, so commas, quotes and line breaks stay inside the cell.
 */
export function toCsvField(value: string): string {
  const text = FORMULA_TRIGGER.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Joins rows into CSV text: fields separated by commas, every row ending in CRLF. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map(toCsvField).join(",") + CSV_LINE_BREAK).join("");
}
