/**
 * CSV helpers — prevent spreadsheet formula injection.
 * Prefix cells that start with = + - @ with a single quote.
 */
export function csvSafeCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const escaped = raw.replace(/"/g, '""');
  const needsQuote =
    /[",\n\r]/.test(escaped) || /^[=+\-@]/.test(escaped) || escaped.includes("\t");
  const formulaSafe = /^[=+\-@]/.test(escaped) ? `'${escaped}` : escaped;
  return needsQuote || formulaSafe.startsWith("'")
    ? `"${formulaSafe}"`
    : formulaSafe;
}

export function toCsvRow(cells: unknown[]): string {
  return cells.map(csvSafeCell).join(",");
}
