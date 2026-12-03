import test from "node:test";
import assert from "node:assert/strict";
import * as V from "./formValidators.js";

const clean = (o) => Object.values(o).filter(Boolean);

test("cash voucher: amount > 0, 2 decimals, rate only when foreign, description 1000", () => {
  const ok = { voucherDate: "2026-01-05", amount: "10.50", description: "x" };
  assert.equal(clean(V.validateCashVoucherQuick(ok, {})).length, 0);
  assert.ok(V.validateCashVoucherQuick({ ...ok, amount: "0" }, {}).amount);
  assert.ok(V.validateCashVoucherQuick({ ...ok, amount: "1.234" }, {}).amount);
  assert.ok(V.validateCashVoucherQuick({ ...ok, amount: "-5" }, {}).amount);
  assert.ok(V.validateCashVoucherQuick({ ...ok, description: "a".repeat(1001) }, {}).description);
  assert.equal(V.validateCashVoucherQuick({ ...ok, exchangeRate: "0" }, {}).exchangeRate, null);
  assert.ok(V.validateCashVoucherQuick({ ...ok, exchangeRate: "0" }, { isForeign: true }).exchangeRate);
  assert.ok(V.validateCashVoucherQuick({ ...ok, voucherDate: "2026-02-30" }, {}).voucherDate);
});

test("expense: party specific fields are required only for their party type", () => {
  const base = { voucherDate: "2026-01-05", cashboxId: "1", cashMovementTypeId: "2", amount: "5", partyType: "Other", externalPartyName: "Ali" };
  assert.equal(clean(V.validateExpenseQuick(base, {})).length, 0);
  assert.ok(V.validateExpenseQuick({ ...base, externalPartyName: "  " }, {}).externalPartyName);
  assert.ok(V.validateExpenseQuick({ ...base, externalPartyName: "a".repeat(201) }, {}).externalPartyName);
  assert.ok(V.validateExpenseQuick({ ...base, partyType: "Driver" }, {}).driverId);
  assert.ok(V.validateExpenseQuick({ ...base, partyType: "Partner" }, {}).businessPartnerId);
  assert.ok(V.validateExpenseQuick({ ...base, cashboxId: "" }, {}).cashboxId);
});

test("driver: license number required, lengths capped", () => {
  const d = V.validateDriver({ name: "Sam", licenseNumber: "" });
  assert.ok(d.licenseNumber);
  assert.equal(V.validateDriver({ name: "Sam", licenseNumber: "L1" }).licenseNumber, null);
  assert.ok(V.validateDriver({ name: "", licenseNumber: "L1" }).name);
  assert.ok(V.validateDriver({ name: "a".repeat(201), licenseNumber: "L1" }).name);
});

test("passwords: min 8, max 128, confirmation must match", () => {
  assert.ok(V.validateNewPassword({ pw: "short", pw2: "short" }).pw);
  assert.ok(V.validateNewPassword({ pw: "a".repeat(129), pw2: "a".repeat(129) }).pw);
  assert.ok(V.validateNewPassword({ pw: "longenough1", pw2: "different11" }).pw2);
  assert.equal(clean(V.validateNewPassword({ pw: "longenough1", pw2: "longenough1" })).length, 0);
  assert.ok(V.validatePasswordChange({ cur: "", pw: "longenough1", pw2: "longenough1" }).cur);
});

test("registration request and forgot password", () => {
  const ok = { firstName: "A", lastName: "B", userName: "ab.c", email: "a@b.co", phoneNumber: "", password: "longenough1", pw2: "longenough1", note: "" };
  assert.equal(clean(V.validateRegistrationRequest(ok)).length, 0);
  assert.ok(V.validateRegistrationRequest({ ...ok, email: "nope" }).email);
  assert.ok(V.validateRegistrationRequest({ ...ok, firstName: " " }).firstName);
  assert.ok(V.validateRegistrationRequest({ ...ok, note: "a".repeat(501) }).note);
  assert.ok(V.validateForgotPassword({ email: "" }).email);
  assert.ok(V.validateForgotPassword({ email: "x@" }).email);
});

test("item category: name required <= 200, notes <= 1000", () => {
  assert.ok(V.validateCategoryDraft({ name: " ", notes: "" }).name);
  assert.ok(V.validateCategoryDraft({ name: "a".repeat(201), notes: "" }).name);
  assert.ok(V.validateCategoryDraft({ name: "ok", notes: "a".repeat(1001) }).notes);
  assert.equal(clean(V.validateCategoryDraft({ name: "ok", notes: "" })).length, 0);
});
