import test from "node:test";
import assert from "node:assert/strict";

import { toCsv, exportFileName } from "./csv.js";

const columns = [
  { key: "name", label: "الاسم" },
  { key: "total", label: "الإجمالي" },
];

test("csv starts with the BOM Excel needs for Arabic", () => {
  const csv = toCsv([{ name: "مخزن", total: 10 }], columns);
  assert.equal(csv.charCodeAt(0), 0xfeff);
});

test("csv writes a header row then one line per row, CRLF separated", () => {
  const csv = toCsv(
    [
      { name: "أ", total: 1 },
      { name: "ب", total: 2 },
    ],
    columns,
  );
  const body = csv.slice(1);
  assert.equal(body, "الاسم,الإجمالي\r\nأ,1\r\nب,2\r\n");
});

test("csv quotes cells that contain a comma, a quote or a newline", () => {
  const csv = toCsv([{ name: 'شركة, "النور"\nفرع', total: 3 }], columns);
  assert.ok(csv.includes('"شركة, ""النور""\nفرع"'));
});

test("csv leaves empty cells empty rather than writing null", () => {
  const csv = toCsv([{ name: null, total: undefined }], columns);
  assert.ok(csv.endsWith("الاسم,الإجمالي\r\n,\r\n"));
});

test("csv keeps numbers unformatted so spreadsheets read them as numbers", () => {
  const csv = toCsv([{ name: "x", total: 1234.5 }], columns);
  assert.ok(csv.includes(",1234.5"));
});

test("export file name carries the date and the extension", () => {
  const name = exportFileName("تقرير", "csv");
  assert.match(name, /^تقرير-\d{4}-\d{2}-\d{2}\.csv$/);
});
