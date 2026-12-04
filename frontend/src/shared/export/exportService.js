import { t } from "../../i18n";
import { isNativeApp, saveBlob } from "../../lib/native";
import { exportFileName, toCsv } from "./csv.js";

/**
 * One export path for every list.
 *
 * Before this, only the invoice list could export, and the Excel wiring (sheet
 * direction, column widths, the Android WebView save path) lived inside that
 * one hook. Here the same code takes any column definition, so a screen exports
 * its own columns without re-implementing file saving.
 *
 * The CSV text itself lives in ./csv.js; this file owns the file saving.
 *
 * A column is { key, label, width? }:
 *   key   - property to read from each row
 *   label - header text in the exported file
 *   width - Excel column width in characters
 */

async function saveFile(blob, name) {
  if (isNativeApp()) {
    // The Android WebView cannot do the browser download that writeFile triggers.
    await saveBlob(name, blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function exportRowsToCsv({ rows, columns, fileName = t("تقرير") }) {
  if (!rows?.length) return false;

  const name = exportFileName(fileName, "csv");
  await saveFile(new Blob([toCsv(rows, columns)], { type: "text/csv;charset=utf-8;" }), name);
  return true;
}

export async function exportRowsToExcel({ rows, columns, fileName = t("تقرير"), sheetName = t("تقرير") }) {
  if (!rows?.length) return false;

  const { default: XLSX } = await import("xlsx");

  const sheetRows = rows.map((row) => {
    const entry = {};
    for (const column of columns) entry[column.label] = cellValue(row, column);
    return entry;
  });

  const worksheet = XLSX.utils.json_to_sheet(sheetRows);

  const widths = columns.map((column) => ({ wch: column.width ?? 14 }));
  if (widths.length) worksheet["!cols"] = widths;

  // Arabic sheet direction
  worksheet["!dir"] = "rtl";

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  workbook.Workbook = { Views: [{ RTL: true }] };

  const name = exportFileName(fileName, "xlsx");

  if (isNativeApp()) {
    const bytes = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    await saveBlob(
      name,
      new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    return true;
  }

  XLSX.writeFile(workbook, name);
  return true;
}
