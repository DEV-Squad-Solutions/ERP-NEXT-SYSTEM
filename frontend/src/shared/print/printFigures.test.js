import test from "node:test";
import assert from "node:assert/strict";

import { isFigureText } from "./printFigures.js";

test("arabic-indic money figures are figures", () => {
  assert.equal(isFigureText("١٬٠٠٠"), true);
  assert.equal(isFigureText("٥٠٠٫٠٠"), true);
  assert.equal(isFigureText("٠"), true);
  assert.equal(isFigureText("١٬٠٠٠ EGP"), true);
  assert.equal(isFigureText("٥٠٠٫٠٠ ج.م"), true);
  assert.equal(isFigureText("  ١٬٠٠٠  "), true);
});

test("latin money figures are figures", () => {
  assert.equal(isFigureText("1,000.00"), true);
  assert.equal(isFigureText("2 500,50 EGP"), true);
  assert.equal(isFigureText("-500"), true);
});

test("text cells are left free to wrap", () => {
  assert.equal(isFigureText("منتج تجريبي"), false);
  assert.equal(isFigureText("طرف الفاتورة INV-LOCAL-001"), false);
  assert.equal(isFigureText("تحصيل دفعة من العميل التجريبي في القاهرة"), false);
  assert.equal(isFigureText("—"), false);
  assert.equal(isFigureText(""), false);
  assert.equal(isFigureText(null), false);
});

test("a long cell that happens to contain a number still wraps", () => {
  assert.equal(isFigureText("تم استخراج التقرير بتاريخ 05/12/2026 من النظام"), false);
});
