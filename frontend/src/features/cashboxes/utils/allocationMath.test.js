import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAllocationLines,
  sumRequested,
  getAllocationState,
} from "./allocationMath.js";

// الحالات الخمسة اللي التخصيص لازم يتعامل معاها، على مستوى الواجهة:
// دفع كامل، دفع جزئي، سند واحد على فاتورتين، دفع زايد، والعكس.

test("full payment: one invoice, amount equals its balance", () => {
  const state = getAllocationState({
    amounts: { 103: "38" },
    unallocated: 38,
    remainingByInvoice: { 103: 38 },
  });

  assert.equal(state.requested, 38);
  assert.equal(state.remainingAfter, 0);
  assert.equal(state.overVoucher, false);
  assert.equal(state.canSave, true);
});

test("partial payment: amount below both balances", () => {
  const state = getAllocationState({
    amounts: { 150: "1000" },
    unallocated: 1000,
    remainingByInvoice: { 150: 3285.87 },
  });

  assert.equal(state.requested, 1000);
  assert.equal(state.remainingAfter, 0);
  assert.equal(state.canSave, true);
});

test("one receipt across two invoices", () => {
  const state = getAllocationState({
    amounts: { 70: "2000", 40: "3000" },
    unallocated: 5000,
    remainingByInvoice: { 70: 10604.99, 40: 9779.23 },
  });

  assert.equal(state.lines.length, 2);
  assert.equal(state.requested, 5000);
  assert.equal(state.remainingAfter, 0);
  assert.equal(state.canSave, true);
});

test("overpayment on the voucher is refused", () => {
  const state = getAllocationState({
    amounts: { 150: "600" },
    unallocated: 500,
    remainingByInvoice: { 150: 3285.87 },
  });

  assert.equal(state.overVoucher, true);
  assert.equal(state.remainingAfter, -100);
  assert.equal(state.canSave, false);
});

test("overpayment on the invoice is refused", () => {
  const state = getAllocationState({
    amounts: { 103: "10" },
    unallocated: 500,
    remainingByInvoice: { 103: 0 },
  });

  assert.equal(state.overInvoice.length, 1);
  assert.equal(state.overInvoice[0].invoiceId, 103);
  assert.equal(state.canSave, false);
});

test("a line allocated to zero is not sent", () => {
  const state = getAllocationState({
    amounts: { 103: "0", 150: "" },
    unallocated: 500,
    remainingByInvoice: { 103: 38, 150: 3285.87 },
  });

  assert.deepEqual(state.lines, []);
  assert.equal(state.canSave, false);
});

test("empty input sends nothing and cannot be saved", () => {
  assert.deepEqual(buildAllocationLines({}), []);
  assert.equal(sumRequested({}), 0);
  assert.equal(getAllocationState({}).canSave, false);
});

test("decimals keep their exact value", () => {
  const state = getAllocationState({
    amounts: { 150: "1785.87" },
    unallocated: 1785.87,
    remainingByInvoice: { 150: 1785.87 },
  });

  assert.equal(state.requested, 1785.87);
  assert.equal(state.overVoucher, false);
  assert.equal(state.canSave, true);
});
