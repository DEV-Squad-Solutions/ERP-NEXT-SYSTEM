// Validators for the controlled (useState) forms. Each returns { field: message } and mirrors the backend request rules.
// Pure functions on purpose: they are unit-tested in formValidators.test.js.
import { rules, LIMITS, parseDecimal } from "./formRules.js";
import { t } from "../i18n/index.js";

const R = rules;
const isForeign = (ctx) => Boolean(ctx?.isForeign);

// Quick cash voucher (draft) modal
export function validateCashVoucherQuick(f, ctx) {
  return {
    voucherDate: R.date(f.voucherDate),
    amount: R.amount(f.amount),
    exchangeRate: isForeign(ctx) ? R.rate(f.exchangeRate) : null,
    description: R.text(f.description, { max: LIMITS.description }),
  };
}

// Expense quick entry (payment voucher with party)
export function validateExpenseQuick(f, ctx) {
  return {
    voucherDate: R.date(f.voucherDate),
    cashboxId: R.select(f.cashboxId),
    cashMovementTypeId: R.select(f.cashMovementTypeId),
    amount: R.amount(f.amount),
    exchangeRate: isForeign(ctx) ? R.rate(f.exchangeRate) : null,
    businessPartnerId: f.partyType === "Partner" ? R.select(f.businessPartnerId) : null,
    driverId: f.partyType === "Driver" ? R.select(f.driverId) : null,
    employeeId: f.partyType === "Employee" ? R.select(f.employeeId) : null,
    externalPartyName:
      f.partyType === "Other" ? R.text(f.externalPartyName, { required: true, max: LIMITS.externalParty }) : null,
    referenceNumber: R.text(f.referenceNumber, { max: LIMITS.reference }),
    description: R.text(f.description, { max: LIMITS.description }),
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validateDriverOpeningBalance(f) {
  return {
    driverId: R.select(f.driverId),
    amount: R.amount(f.amount),
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validateDriverTrip(f) {
  return {
    driverId: R.select(f.driverId),
    tripDate: R.date(f.tripDate),
    actualDriverName: R.text(f.actualDriverName, { max: LIMITS.externalParty }),
    cost: R.amount(f.cost, { required: false, kind: "nonNegative" }),
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validateDriver(f) {
  return {
    name: R.text(f.name, { required: true, max: LIMITS.name }),
    phoneNumber: R.text(f.phoneNumber, { max: LIMITS.phone }),
    nationalId: R.text(f.nationalId, { max: LIMITS.nationalId }),
    licenseNumber: R.text(f.licenseNumber, { required: true, max: LIMITS.licenseNumber }),
    licenseExpiryDate: R.date(f.licenseExpiryDate, { required: false }),
  };
}

export function validatePartnerOpeningBalance(f) {
  return {
    businessPartnerId: R.select(f.businessPartnerId),
    documentDate: R.date(f.documentDate),
    amount: R.amount(f.amount),
    exchangeRate: f.currency !== "EGP" ? R.rate(f.exchangeRate) : null,
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validateEmployeeOpeningBalance(f) {
  return {
    employeeId: R.select(f.employeeId),
    documentDate: R.date(f.documentDate),
    amount: R.amount(f.amount),
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validateStore(f) {
  return {
    name: R.text(f.name, { required: true, max: LIMITS.name }),
    address: R.text(f.address, { max: LIMITS.address }),
  };
}

export function validateQuickRate(f) {
  return {
    currency: R.select(f.currency),
    rate: R.rate(f.rate, { required: true }),
    date: R.date(f.date),
  };
}

// Manual container movement: whole units only.
export function validateContainerMovement(f) {
  let units = R.number(f.units, { kind: "positive", scale: 0, intDigits: 9 });
  return {
    containerId: R.select(f.containerId),
    units,
    movementDate: R.date(f.movementDate),
    description: R.text(f.description, { max: LIMITS.description }),
  };
}

// Item pricing expenses: name required (unique, case-insensitive), amount > 0, at most 25 rows.
export function validateLineExpenses(rows) {
  const seen = new Map();
  rows.forEach((r, i) => {
    const k = String(r.name ?? "").trim().toLowerCase();
    if (k) seen.set(k, [...(seen.get(k) || []), i]);
  });
  const perRow = rows.map((r, i) => {
    const k = String(r.name ?? "").trim().toLowerCase();
    return {
      name:
        R.text(r.name, { required: true, max: LIMITS.name }) ||
        (k && seen.get(k).length > 1 ? R.M.duplicate() : null),
      amount: R.amount(r.amount),
      notes: R.text(r.notes, { max: LIMITS.notes }),
    };
  });
  const tooMany = rows.length > LIMITS.maxExpenses ? R.M.maxLines(LIMITS.maxExpenses) : null;
  const valid = !tooMany && perRow.every((e) => !e.name && !e.amount && !e.notes);
  return { rows: perRow, list: tooMany, valid };
}

const mismatch = (a, b) => (b !== "" && a !== b ? t("كلمتا المرور غير متطابقتين") : null);

// Change password (logged in) and reset password
export function validatePasswordChange(f) {
  return {
    cur: R.text(f.cur, { required: true, max: LIMITS.password }),
    pw: R.password(f.pw),
    pw2: mismatch(f.pw, f.pw2) || (f.pw2 === "" ? R.M.required() : null),
  };
}

export function validateNewPassword(f) {
  return { pw: R.password(f.pw), pw2: mismatch(f.pw, f.pw2) || (f.pw2 === "" ? R.M.required() : null) };
}

export function validateRegistrationRequest(f) {
  return {
    firstName: R.text(f.firstName, { required: true, max: LIMITS.shortName }),
    lastName: R.text(f.lastName, { required: true, max: LIMITS.shortName }),
    userName: R.userName(f.userName, { max: 64, strict: true }),
    email: R.email(f.email, { required: true }),
    phoneNumber: R.text(f.phoneNumber, { max: 32 }),
    password: R.password(f.password),
    pw2: mismatch(f.password, f.pw2) || (f.pw2 === "" ? R.M.required() : null),
    note: R.text(f.note, { max: LIMITS.shortNotes }),
  };
}

export function validateForgotPassword(f) {
  return { email: R.email(f.email, { required: true }) };
}

export function validateCategoryDraft(f) {
  return {
    name: R.text(f.name, { required: true, max: LIMITS.name }),
    notes: R.text(f.notes, { max: LIMITS.notes }),
  };
}

export function validatePayrollEntry(f) {
  return {
    employeeId: R.select(f.employeeId),
    startDate: R.date(f.startDate),
    endDate: R.firstError(R.date(f.endDate), R.dateOrder(f.startDate, f.endDate)),
    bonus: R.amount(f.bonus, { required: false, kind: "nonNegative" }),
    deduction: R.amount(f.deduction, { required: false, kind: "nonNegative" }),
    overtimebydayunit: R.amount(f.overtimebydayunit, { required: false, kind: "nonNegative" }),
    cashboxId: R.select(f.cashboxId),
    cashMovementTypeId: R.select(f.cashMovementTypeId),
  };
}

export function validateBulkMoveSalary(f) {
  return {
    defaultPostingDate: R.date(f.defaultPostingDate),
    notes: R.text(f.notes, { max: LIMITS.shortNotes }),
  };
}

export function validateRateImport(f) {
  return {
    rateDate: R.firstError(R.date(f.rateDate), R.notAfterDays(f.rateDate, LIMITS.futureRateDays)),
  };
}

export function validateStockOpeningHeader(f) {
  return {
    storeId: R.select(f.storeId),
    documentNumber: R.text(f.documentNumber, { required: true, max: LIMITS.code }),
    documentDate: R.date(f.documentDate),
  };
}

// First admin / admin user (setup page, add admin)
export function validateAdminUser(f) {
  return {
    firstName: R.text(f.firstName, { required: true, max: LIMITS.shortName }),
    lastName: R.text(f.lastName, { required: true, max: LIMITS.shortName }),
    userName: R.userName(f.userName),
    email: R.email(f.email, { required: true }),
    phoneNumber: R.text(f.phoneNumber, { max: LIMITS.phone }),
    password: R.password(f.password),
  };
}

// Company basics: the API requires all five fields
export function validateCompanyBasic(f) {
  return {
    name: R.text(f.name, { required: true, max: LIMITS.name }),
    managerName: R.text(f.managerName, { required: true, max: LIMITS.name }),
    commercialRegister: R.text(f.commercialRegister, { required: true, max: LIMITS.code }),
    taxNumber: R.text(f.taxNumber, { required: true, max: LIMITS.code }),
    address: R.text(f.address, { required: true, max: LIMITS.address }),
  };
}

// Edit user profile (no password)
export function validateUserProfile(f) {
  const { password, ...rest } = validateAdminUser({ ...f, password: "x".repeat(LIMITS.passwordMin) });
  return rest;
}

// One employee row of the bulk payroll page
export function validateBulkPayrollRow(row) {
  return {
    bonus: R.amount(row.bonus, { required: false, kind: "nonNegative" }),
    deduction: R.amount(row.deduction, { required: false, kind: "nonNegative" }),
    deductionByDayUnit: R.amount(row.deductionByDayUnit, { required: false, kind: "nonNegative" }),
    overtimeByDayUnit: R.amount(row.overtimeByDayUnit, { required: false, kind: "nonNegative" }),
  };
}

// Attendance row: notes 500, work location 200
export function validateAttendanceRow(row) {
  return {
    notes: R.text(row.notes, { max: LIMITS.shortNotes }),
    workLocation: R.text(row.workLocation, { max: LIMITS.workLocation }),
  };
}

const intIn = (v, min, max, { required = true } = {}) => {
  if (v === null || v === undefined || String(v).trim() === "") return required ? R.M.required() : null;
  const p = parseDecimal(v);
  if (!p.ok || p.scale > 0) return R.M.scale(0);
  if (p.value < min) return min === 1 ? R.M.positive() : R.M.nonNegative();
  if (p.value > max) return R.M.tooLarge();
  return null;
};

// Backup schedule settings (same ranges as BackupService.UpdateSettings)
export function validateBackupSettings(f, ctx = {}) {
  const advanced = Boolean(ctx.advanced);
  return {
    monthlyDay: ctx.frequency === 5 ? intIn(f.monthlyDay, 1, 31) : null,
    retentionCount: intIn(f.retentionCount, 1, 5000),
    sixHourlyRetentionCount: advanced ? intIn(f.sixHourlyRetentionCount, 1, 20000) : null,
    sixHourlyRetentionDays: advanced ? intIn(f.sixHourlyRetentionDays, 1, 3650, { required: false }) : null,
  };
}
