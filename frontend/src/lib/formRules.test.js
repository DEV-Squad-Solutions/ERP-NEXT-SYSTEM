import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { z } from "zod";
import { LIMITS, makeRules, parseDecimal, applyChecks } from "./formRulesCore.js";
import dictionary from "../i18n/en/dictionary.js";

const seen = new Set();
const t = (s, p) => {
  seen.add(s);
  return p ? s.replace(/\{(\w+)\}/g, (m, k) => p[k] ?? m) : s;
};
const r = makeRules(t);

test("text: required, trimmed, max length", () => {
  assert.ok(r.text("   ", { required: true }));
  assert.equal(r.text("", { required: false }), null);
  assert.equal(r.text("a".repeat(200), { max: 200 }), null);
  assert.ok(r.text("a".repeat(201), { max: 200 }));
  assert.equal(r.text("  " + "a".repeat(200) + "  ", { max: 200 }), null, "backend trims before counting");
});

test("amount: > 0, max 2 decimals, upper bound, comma and Arabic digits", () => {
  assert.ok(r.amount(""));
  assert.ok(r.amount("0"));
  assert.ok(r.amount("-5"));
  assert.ok(r.amount("abc"));
  assert.ok(r.amount("1.005"));
  assert.equal(r.amount("1.50"), null);
  assert.equal(r.amount("1,5"), null);
  assert.equal(r.amount("١٢٫٥"), null);
  assert.equal(r.amount("1.500"), null, "trailing zeros are fine (backend ignores them)");
  assert.equal(r.amount("999999999999999.99"), null);
  assert.ok(r.amount("1000000000000000"));
  assert.equal(r.amount("", { required: false }), null);
});

test("nonNegative kind accepts zero but not negatives", () => {
  assert.equal(r.amount("0", { kind: "nonNegative" }), null);
  assert.ok(r.amount("-0.01", { kind: "nonNegative" }));
});

test("quantity: up to 6 decimals; unit cost up to 8", () => {
  assert.equal(r.quantity("1.123456"), null);
  assert.ok(r.quantity("1.1234567"));
  assert.ok(r.quantity("0"));
  assert.equal(r.unitCost("0.12345678"), null);
  assert.ok(r.unitCost("0.123456789"));
});

test("rate: optional, > 0, at most 12 decimals", () => {
  assert.equal(r.rate(""), null);
  assert.ok(r.rate("0"));
  assert.ok(r.rate("-1"));
  assert.equal(r.rate("48.5"), null);
  assert.equal(r.rate("0.123456789012"), null);
  assert.ok(r.rate("0.1234567890123"));
  assert.ok(r.rate("1", { required: true }) === null && r.rate("", { required: true }));
});

test("dates: real calendar dates, ordering, future limit", () => {
  assert.ok(r.date(""));
  assert.equal(r.date("", { required: false }), null);
  assert.ok(r.date("2026-02-30"));
  assert.ok(r.date("26-02-01"));
  assert.equal(r.date("2026-02-28"), null);
  assert.equal(r.dateOrder("2026-01-01", "2026-01-01"), null);
  assert.ok(r.dateOrder("2026-02-01", "2026-01-31"));
  assert.equal(r.dateOrder("", "2026-01-31"), null);
  const today = new Date(2026, 11, 3);
  assert.equal(r.notAfterDays("2026-12-10", 7, today), null);
  assert.ok(r.notAfterDays("2026-12-11", 7, today));
});

test("email, password, user name, select, different", () => {
  assert.equal(r.email(""), null);
  assert.ok(r.email("", { required: true }));
  assert.ok(r.email("a@b"));
  assert.equal(r.email("a@b.co"), null);
  assert.ok(r.password("short"));
  assert.equal(r.password("longenough"), null);
  assert.ok(r.password("x".repeat(129)));
  assert.equal(r.password("", { create: false }), null);
  assert.ok(r.userName("bad name", { strict: true }));
  assert.equal(r.userName("good.name_1", { strict: true }), null);
  assert.ok(r.select(""));
  assert.ok(r.select("0"));
  assert.equal(r.select("3"), null);
  assert.ok(r.different(2, "2"));
  assert.equal(r.different(2, 3), null);
});

test("parseDecimal handles scale and junk", () => {
  assert.deepEqual(parseDecimal("12.50"), { ok: true, value: 12.5, scale: 1, intDigits: 2 });
  assert.equal(parseDecimal("1e5").ok, false);
  assert.equal(parseDecimal("1.2.3").ok, false);
  assert.equal(parseDecimal(NaN).ok, false);
});

test("zod builders use the same checks", () => {
  const ok = r.zod.amount().safeParse("10.25");
  assert.equal(ok.success, true);
  const bad = r.zod.amount().safeParse("10.255");
  assert.equal(bad.success, false);
  assert.equal(r.zod.asNumber((v) => r.amount(v)).parse("1,5"), 1.5);
});

test("limits match the backend (pinned from validators/constants; update both together)", () => {
  const expected = { name: 200, code: 50, address: 500, email: 256, description: 1000, notes: 1000, reference: 100, userName: 256, password: 128, moneyScale: 2, quantityScale: 6, unitCostScale: 8, rateScale: 12, maxLines: 100 };
  for (const [k, v] of Object.entries(expected)) assert.equal(LIMITS[k], v, k);
  // If the backend source is next to us (monorepo checkout), cross-check a few constants for real.
  const base = new URL("../../../backend/src/", import.meta.url);
  const grab = (rel, re) => {
    const f = new URL(rel, base);
    if (!existsSync(f)) return null;
    const m = re.exec(readFileSync(f, "utf8"));
    return m ? Number(m[1].replace(/_/g, "")) : null;
  };
  const rate = grab("MiniErp.Domain/Entities/Companies/ExchangeRateRules.cs", /RateScale\s*=\s*(\d+)/);
  if (rate !== null) assert.equal(rate, LIMITS.rateScale);
});

test("every message the rules can show has an English translation", () => {
  for (const fn of Object.values(r.M)) fn(5);
  const missing = [...seen].filter((s) => !dictionary[s.replace(/\s+/g, " ").trim()]);
  assert.deepEqual(missing, []);
});

test("applyChecks inside a zod object schema (the pattern every form uses)", () => {
  const schema = z
    .object({ amount: z.coerce.number().positive(), rate: z.string().optional(), notes: z.string().optional(), lines: z.array(z.object({ q: z.coerce.number() })) })
    .superRefine((v, ctx) => {
      applyChecks(ctx, { amount: r.amount(v.amount), rate: r.rate(v.rate), notes: r.text(v.notes, { max: 5 }) });
      v.lines.forEach((l, i) => applyChecks(ctx, { [`lines.${i}.q`]: r.quantity(l.q) }));
    });
  const good = schema.safeParse({ amount: "10.5", rate: "48", notes: "ok", lines: [{ q: "1.5" }] });
  assert.equal(good.success, true);
  const bad = schema.safeParse({ amount: "10.555", rate: "-1", notes: "too long text", lines: [{ q: "0" }, { q: "2" }] });
  assert.equal(bad.success, false);
  const paths = bad.error.issues.map((i) => i.path.join("."));
  assert.deepEqual(paths.sort(), ["amount", "lines.0.q", "notes", "rate"]);
});

test("zod locale: unwritten zod messages come from the app dictionary", async () => {
  const { zodMessage } = await import("./zodLocale.js");
  const s = z.object({ a: z.string().max(5), b: z.coerce.number().min(0), c: z.string().email() });
  const res = s.safeParse({ a: "toolong", b: -1, c: "x" });
  const msgs = res.error.issues.map((i) => zodMessage(i));
  assert.ok(msgs.every(Boolean));
  assert.ok(res.error.issues.map((i) => i.message).every((m) => !/expected|Too|Invalid/.test(m)));
});
