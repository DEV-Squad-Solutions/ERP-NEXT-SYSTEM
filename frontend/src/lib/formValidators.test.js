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

test("payroll entry: dates ordered, bonus/deduction >= 0 with 2 decimals, cashbox and type required", () => {
  const ok = { employeeId: "1", startDate: "2026-01-01", endDate: "2026-01-31", bonus: "0", deduction: "5.5", overtimebydayunit: "", cashboxId: "3", cashMovementTypeId: "4" };
  assert.equal(clean(V.validatePayrollEntry(ok)).length, 0);
  assert.ok(V.validatePayrollEntry({ ...ok, endDate: "2025-12-31" }).endDate);
  assert.ok(V.validatePayrollEntry({ ...ok, bonus: "-1" }).bonus);
  assert.ok(V.validatePayrollEntry({ ...ok, deduction: "1.234" }).deduction);
  assert.ok(V.validatePayrollEntry({ ...ok, cashboxId: "" }).cashboxId);
});

test("bulk move salary notes <= 500, rate import date not far in the future, stock opening header", () => {
  assert.ok(V.validateBulkMoveSalary({ defaultPostingDate: "2026-01-01", notes: "a".repeat(501) }).notes);
  assert.equal(clean(V.validateBulkMoveSalary({ defaultPostingDate: "2026-01-01", notes: "" })).length, 0);
  assert.ok(V.validateRateImport({ rateDate: "2999-01-01" }).rateDate);
  assert.equal(V.validateRateImport({ rateDate: "2020-01-01" }).rateDate, null);
  assert.ok(V.validateStockOpeningHeader({ storeId: "1", documentNumber: "a".repeat(51), documentDate: "2026-01-01" }).documentNumber);
  assert.ok(V.validateStockOpeningHeader({ storeId: "", documentNumber: "x", documentDate: "2026-01-01" }).storeId);
});

test("setup: admin user and company basics", () => {
  const a = { firstName: "A", lastName: "B", userName: "admin", email: "a@b.co", phoneNumber: "", password: "longenough1" };
  assert.equal(clean(V.validateAdminUser(a)).length, 0);
  assert.ok(V.validateAdminUser({ ...a, password: "short" }).password);
  assert.ok(V.validateAdminUser({ ...a, userName: "a".repeat(257) }).userName);
  assert.ok(V.validateAdminUser({ ...a, phoneNumber: "1".repeat(51) }).phoneNumber);
  const c = { name: "N", managerName: "M", commercialRegister: "1", taxNumber: "2", address: "X" };
  assert.equal(clean(V.validateCompanyBasic(c)).length, 0);
  assert.ok(V.validateCompanyBasic({ ...c, taxNumber: "" }).taxNumber);
  assert.ok(V.validateCompanyBasic({ ...c, commercialRegister: "1".repeat(51) }).commercialRegister);
  assert.ok(V.validateCompanyBasic({ ...c, address: "x".repeat(501) }).address);
});

test("user profile has no password rule; bulk payroll row amounts >= 0", () => {
  const u = { firstName: "A", lastName: "B", userName: "u", email: "a@b.co", phoneNumber: "" };
  assert.equal(clean(V.validateUserProfile(u)).length, 0);
  assert.ok(V.validateUserProfile({ ...u, email: "bad" }).email);
  assert.ok(V.validateUserProfile({ ...u, lastName: "" }).lastName);
  assert.equal(clean(V.validateBulkPayrollRow({ bonus: "10", deduction: "", overtimeByDayUnit: "0" })).length, 0);
  assert.ok(V.validateBulkPayrollRow({ bonus: "-1" }).bonus);
  assert.ok(V.validateBulkPayrollRow({ deduction: "1.234" }).deduction);
});

test("attendance row: notes <= 500, work location <= 200", () => {
  assert.equal(clean(V.validateAttendanceRow({ notes: "ok", workLocation: "HQ" })).length, 0);
  assert.ok(V.validateAttendanceRow({ notes: "a".repeat(501) }).notes);
  assert.ok(V.validateAttendanceRow({ workLocation: "a".repeat(201) }).workLocation);
});

test("backup settings: ranges match the backend", () => {
  const ok = { monthlyDay: 15, retentionCount: 14, sixHourlyRetentionCount: 28, sixHourlyRetentionDays: null };
  assert.equal(clean(V.validateBackupSettings(ok, { frequency: 5, advanced: true })).length, 0);
  assert.ok(V.validateBackupSettings({ ...ok, monthlyDay: 32 }, { frequency: 5 }).monthlyDay);
  assert.equal(V.validateBackupSettings({ ...ok, monthlyDay: 99 }, { frequency: 2 }).monthlyDay, null);
  assert.ok(V.validateBackupSettings({ ...ok, retentionCount: 0 }, {}).retentionCount);
  assert.ok(V.validateBackupSettings({ ...ok, retentionCount: 5001 }, {}).retentionCount);
  assert.ok(V.validateBackupSettings({ ...ok, retentionCount: 1.5 }, {}).retentionCount);
  assert.ok(V.validateBackupSettings({ ...ok, sixHourlyRetentionDays: 4000 }, { advanced: true }).sixHourlyRetentionDays);
  assert.equal(V.validateBackupSettings({ ...ok, sixHourlyRetentionDays: "" }, { advanced: true }).sixHourlyRetentionDays, null);
});
