// Demo API for screenshots. Fake, invented data only: no real customers, no secrets. NOT the real backend.
import http from "node:http";

const partners = ["الشركة المتحدة للتجارة", "مؤسسة النور", "شركة الأمل للتوريدات", "مصنع الدلتا", "مكتب الصفا", "شركة المستقبل"]
  .map((name, i) => ({ id: String(i + 1), name, code: "P-" + (100 + i), type: i % 2 ? "Supplier" : "Customer", phone: "01000000" + (100 + i), balance: (i + 1) * 12500, currency: "EGP", isActive: true }));
const items = ["قماش قطن", "خيط بوليستر", "زراير", "سوستة", "كرتونة تعبئة", "ورق تغليف"]
  .map((name, i) => ({ id: String(i + 1), name, code: "IT-" + (200 + i), unitName: "قطعة", categoryName: "خامات", salePrice: 40 + i * 15, costPrice: 25 + i * 9, stockQuantity: 120 + i * 35, isActive: true }));
const invoices = Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1), number: "INV-" + (1000 + i), invoiceNumber: "INV-" + (1000 + i), date: "2026-11-" + String(10 + i).padStart(2, "0"), invoiceDate: "2026-11-" + String(10 + i).padStart(2, "0"), partnerName: partners[i % 6].name, total: 8000 + i * 2300, netAmount: 8000 + i * 2300, paidAmount: i % 3 ? 8000 + i * 2300 : 0, status: i % 3 ? "Paid" : "Unpaid", currency: "EGP" }));
const cashboxes = [{ id: "1", name: "الخزنة الرئيسية", currency: "EGP", balance: 245000, isActive: true }, { id: "2", name: "خزنة الدولار", currency: "USD", balance: 12800, isActive: true }];
const stores = [{ id: "1", name: "المخزن الرئيسي", code: "S-1", isActive: true }, { id: "2", name: "مخزن الفرع", code: "S-2", isActive: true }];
const dash = {
  fromDate: "2026-01-01", toDate: "2026-12-31", fiscalYearName: "2026", baseCurrency: "EGP",
  accounting: { isReady: true, issueCount: 0 }, counts: { businessPartnerCount: 84, driverCount: 6, employeeCount: 23, invoiceCount: 412 },
  inventory: { currentInventoryValue: 1840500, zeroStockItemCount: 7 }, profitability: { grossMarginPercentage: 27.4, grossProfit: 612300 },
  purchases: { net: 1620000, outstanding: 210400 }, sales: { net: 2235000, outstanding: 318900 },
  invoiceStatus: { overdueAmount: 84200, overdueCount: 9, paidCount: 301, unpaidCount: 102 },
  cashBalances: cashboxes.map((c) => ({ cashboxName: c.name, currency: c.currency, balance: c.balance })),
  alerts: [{ title: "فواتير متأخرة", detail: "9 فواتير متأخرة السداد", severity: "warning" }],
  monthlyActivity: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, sales: 120000 + ((i * 37) % 9) * 22000, purchases: 90000 + ((i * 53) % 7) * 18000 })),
};
const paged = (rows) => ({ items: rows, totalCount: rows.length, total: rows.length, page: 1, pageNumber: 1, pageSize: 20, totalPages: 1 });
const lists = { businesspartners: partners, items, invoices, cashboxes, stores };

export function startDemoApi(port, getTheme = () => "light:default") {
  const srv = http.createServer((q, r) => {
    r.setHeader("Access-Control-Allow-Origin", "*"); r.setHeader("Access-Control-Allow-Headers", "*"); r.setHeader("Access-Control-Allow-Methods", "*");
    if (q.method === "OPTIONS") { r.end(); return; }
    r.setHeader("Content-Type", "application/json");
    const u = q.url.split("?")[0].toLowerCase().replace(/\/+$/, "");
    const last = u.split("/").pop(); const seg = u.replace(/^.*\/api\/v1\//, "");
    if (u.endsWith("/theme") || u.endsWith("/theme/me") || u.endsWith("/theme/company")) { const [m, c] = getTheme().split(":"); return r.end(JSON.stringify({ effectiveMode: m, effectiveColorTheme: c, mode: m, colorTheme: c })); }
    if (u.endsWith("/dashboard")) return r.end(JSON.stringify(dash));
    if (u.endsWith("/fiscalyears/select") || u.endsWith("/fiscalyears")) { const fy = [{ id: "fy1", name: "2026", status: "Open", isCurrent: true, startDate: "2026-01-01", endDate: "2026-12-31" }]; return r.end(JSON.stringify(last === "select" ? fy : paged(fy))); }
    if (u.endsWith("/setup/status")) return r.end(JSON.stringify({ requiresSetup: false, tokenRequired: false }));
    if (q.method !== "GET") return r.end("{}");
    if (lists[seg]) return r.end(JSON.stringify(paged(lists[seg])));
    if (last === "select") return r.end("[]");
    r.end(JSON.stringify(paged([])));
  });
  return new Promise((res) => srv.listen(port, "127.0.0.1", () => res(srv)));
}
