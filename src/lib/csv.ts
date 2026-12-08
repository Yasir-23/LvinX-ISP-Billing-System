/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes CSV formula injection
 * (`=`, `+`, `-`, `@`, including after leading tab/CR characters).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let str =
    value instanceof Date ? value.toISOString() : String(value);

  // Neutralize spreadsheet formula injection
  if (/^[\t\r]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }

  // Quote if cell contains comma, quote, or line breaks
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Serializes headers and rows into a safe UTF-8 CSV string.
 */
export function buildCsvString(
  headers: string[],
  rows: Array<Array<unknown>>
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(",");
  const rowLines = rows.map((row) =>
    row.map((cell) => escapeCsvCell(cell)).join(",")
  );
  return [headerLine, ...rowLines].join("\n");
}
