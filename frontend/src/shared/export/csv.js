/**
 * CSV text with no browser or i18n dependency, so it can be tested on its own.
 */

/** CSV text for these rows, with the BOM Excel needs to read Arabic as UTF-8. */
export function toCsv(rows, columns) {
  const header = columns.map((column) => escapeCsvCell(column.label)).join(",");

  const lines = rows.map((row) =>
    columns.map((column) => escapeCsvCell(cellValue(row, column))).join(","),
  );

  return "\uFEFF" + [header, ...lines].join("\r\n") + "\r\n";
}

function cellValue(row, column) {
  const value = row?.[column.key];
  return value === null || value === undefined ? "" : value;
}

function escapeCsvCell(value) {
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function exportFileName(baseName, extension) {
  const today = new Date().toISOString().split("T")[0];
  return `${baseName}-${today}.${extension}`;
}
