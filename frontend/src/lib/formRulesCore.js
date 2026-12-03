// Frontend mirror of the backend request rules (FluentValidation + EF limits).
// One source for limits and checks, so every form says the same thing the API will.
// Pure module (no React, no i18n import): the translator is passed in, so node tests can run it.
import { z } from "zod";

// Limits copied from backend/src (validators and *Request constants). The test file pins them.
export const LIMITS = Object.freeze({
  name: 200,
  shortName: 100, // item unit, first/last name
  code: 50,
  phone: 50,
  address: 500,
  email: 256,
  description: 1000,
  notes: 1000,
  shortNotes: 500, // exchange rate notes, attendance notes, payroll notes
  taxNumberPartner: 100,
  userName: 256,
  password: 128,
  passwordMin: 8,
  reference: 100,
  externalParty: 200,
  vehicle: 100,
  licenseNumber: 100,
  nationalId: 50,
  journalDescription: 500,
  journalLineDescription: 300,
  invoiceNumber: 100,
  returnReason: 500,
  workLocation: 200,
  maxLines: 100,
  maxBulk: 1000,
  maxExpenses: 25,
  moneyScale: 2,
  moneyIntDigits: 15, // decimal(18,2)
  quantityScale: 6,
  quantityIntDigits: 12, // decimal(18,6)
  unitCostScale: 8,
  rateScale: 12,
  ledgerScale: 4,
  rateIntDigits: 16, // decimal(28,12)
  futureRateDays: 7,
});

// "12.5" and "12,5" both work; Arabic-Indic digits are normalised.
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export function normalizeNumberText(value) {
  return String(value ?? "")
    .trim()
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace("٫", ".")
    .replace(",", ".");
}

export function parseDecimal(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false };
    const s = String(value);
    const m = /e-(\d+)$/i.exec(s);
    const scale = m ? Number(m[1]) : (s.split(".")[1] || "").length;
    return { ok: true, value, scale, intDigits: String(Math.trunc(Math.abs(value))).length };
  }
  const s = normalizeNumberText(value);
  if (s === "" || !/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return { ok: false };
  const frac = (s.split(".")[1] || "").replace(/0+$/, "");
  const intPart = s.replace(/^-/, "").split(".")[0].replace(/^0+(?=\d)/, "");
  return { ok: true, value: Number(s), scale: frac.length, intDigits: intPart === "0" || intPart === "" ? 1 : intPart.length };
}

export const isBlank = (v) => v === undefined || v === null || String(v).trim() === "";

export const toNum = (v) => (v === undefined || v === null || String(v).trim() === "" ? undefined : Number(normalizeNumberText(v)));

export function makeRules(t) {
  const M = {
    required: () => t("هذا الحقل مطلوب"),
    tooLong: (max) => t("يجب ألا يتجاوز {max} حرفًا", { max }),
    email: () => t("بريد إلكتروني غير صحيح"),
    notNumber: () => t("أدخل رقمًا صحيحًا"),
    positive: () => t("القيمة يجب أن تكون أكبر من صفر"),
    nonNegative: () => t("القيمة لا يمكن أن تكون سالبة"),
    scale: (n) => (n === 0 ? t("أدخل رقمًا صحيحًا بدون كسور") : t("الحد الأقصى {n} منازل عشرية", { n })),
    tooLarge: () => t("القيمة كبيرة جدًا"),
    date: () => t("تاريخ غير صحيح"),
    dateRequired: () => t("التاريخ مطلوب"),
    dateOrder: () => t("تاريخ النهاية يجب ألا يسبق تاريخ البداية"),
    future: (days) => t("لا يمكن اختيار تاريخ بعد {days} أيام من اليوم", { days }),
    select: () => t("اختر قيمة من القائمة"),
    different: () => t("يجب اختيار قيمتين مختلفتين"),
    passwordShort: (n) => t("كلمة المرور {n} أحرف على الأقل", { n }),
    userName: () => t("اسم المستخدم يقبل حروفًا إنجليزية وأرقامًا والرموز . _ - فقط"),
    minLines: () => t("أضف سطرًا واحدًا على الأقل"),
    maxLines: (n) => t("لا يمكن إضافة أكثر من {n} سطر", { n }),
    duplicate: () => t("القيمة مكررة"),
  };

  // ---- plain checks: return an error message or null ----
  const text = (v, { required = false, max = LIMITS.name } = {}) => {
    const s = String(v ?? "").trim();
    if (!s) return required ? M.required() : null;
    return s.length > max ? M.tooLong(max) : null;
  };

  const email = (v, { required = false, max = LIMITS.email } = {}) => {
    const s = String(v ?? "").trim();
    if (!s) return required ? M.required() : null;
    if (s.length > max) return M.tooLong(max);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? null : M.email();
  };

  // kind: "positive" (> 0) | "nonNegative" (>= 0)
  const number = (v, { required = true, kind = "positive", scale = LIMITS.moneyScale, intDigits = LIMITS.moneyIntDigits } = {}) => {
    if (isBlank(v)) return required ? M.required() : null;
    const p = parseDecimal(v);
    if (!p.ok) return M.notNumber();
    if (kind === "positive" && !(p.value > 0)) return M.positive();
    if (kind === "nonNegative" && p.value < 0) return M.nonNegative();
    if (p.scale > scale) return M.scale(scale);
    if (p.intDigits > intDigits) return M.tooLarge();
    return null;
  };

  const amount = (v, o = {}) => number(v, { ...o, scale: LIMITS.moneyScale, intDigits: LIMITS.moneyIntDigits });
  const quantity = (v, o = {}) => number(v, { scale: LIMITS.quantityScale, intDigits: LIMITS.quantityIntDigits, ...o });
  const unitCost = (v, o = {}) => number(v, { kind: "nonNegative", scale: LIMITS.unitCostScale, intDigits: LIMITS.moneyIntDigits, ...o });
  // Backend ExchangeRateRules.IsValidRate: > 0 and at most 12 decimals.
  const rate = (v, o = {}) => number(v, { required: false, kind: "positive", scale: LIMITS.rateScale, intDigits: LIMITS.rateIntDigits, ...o });

  const isRealDate = (s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return y >= 1900 && y <= 2200 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };
  const date = (v, { required = true } = {}) => {
    const s = String(v ?? "").trim();
    if (!s) return required ? M.dateRequired() : null;
    return isRealDate(s) ? null : M.date();
  };
  // from/to as yyyy-mm-dd strings; empty values are ignored (use date() for required)
  const dateOrder = (from, to) => {
    const a = String(from ?? "").trim();
    const b = String(to ?? "").trim();
    if (!a || !b || !isRealDate(a) || !isRealDate(b)) return null;
    return b < a ? M.dateOrder() : null;
  };
  const notAfterDays = (v, days, today = new Date()) => {
    const s = String(v ?? "").trim();
    if (!s || !isRealDate(s)) return null;
    const limit = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days));
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d) > limit.getTime() ? M.future(days) : null;
  };

  const select = (v, { required = true } = {}) => (isBlank(v) || String(v) === "0" ? (required ? M.select() : null) : null);
  const different = (a, b) => (!isBlank(a) && !isBlank(b) && String(a) === String(b) ? M.different() : null);
  const password = (v, { create = true } = {}) => {
    const s = String(v ?? "");
    if (!s) return create ? M.required() : null;
    if (create && s.length < LIMITS.passwordMin) return M.passwordShort(LIMITS.passwordMin);
    return s.length > LIMITS.password ? M.tooLong(LIMITS.password) : null;
  };
  const userName = (v, { max = LIMITS.userName, strict = false } = {}) => {
    const e = text(v, { required: true, max });
    if (e) return e;
    return strict && !/^[A-Za-z0-9._-]+$/.test(String(v).trim()) ? M.userName() : null;
  };

  // first error of a list of check results
  const firstError = (...results) => results.find(Boolean) || null;

  // ---- zod builders on top of the plain checks (single source of truth) ----
  const wrap = (check) =>
    z.any().superRefine((v, ctx) => {
      const msg = check(v);
      if (msg) ctx.addIssue({ code: "custom", message: msg });
    });
  const zod = {
    text: (o) => wrap((v) => text(v, o)),
    email: (o) => wrap((v) => email(v, o)),
    amount: (o) => wrap((v) => amount(v, o)),
    quantity: (o) => wrap((v) => quantity(v, o)),
    unitCost: (o) => wrap((v) => unitCost(v, o)),
    rate: (o) => wrap((v) => rate(v, o)),
    number: (o) => wrap((v) => number(v, o)),
    date: (o) => wrap((v) => date(v, o)),
    select: (o) => wrap((v) => select(v, o)),
    password: (o) => wrap((v) => password(v, o)),
    userName: (o) => wrap((v) => userName(v, o)),
    // same checks, but the parsed value is a Number (undefined when blank)
    asNumber: (check) => wrap(check).transform(toNum),
  };

  return { M, text, email, number, amount, quantity, unitCost, rate, date, dateOrder, notAfterDays, select, different, password, userName, firstError, zod, isRealDate };
}

// Adds the failing checks of a form to a zod superRefine context.
// checks: { "amount": msgOrNull, "lines.0.quantity": msgOrNull }
export const applyChecks = (ctx, checks) => {
  for (const [path, message] of Object.entries(checks)) {
    if (message) ctx.addIssue({ code: "custom", path: path.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)), message });
  }
};
