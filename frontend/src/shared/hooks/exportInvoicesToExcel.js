import { t } from "../../i18n";
import { exportRowsToCsv, exportRowsToExcel } from "../export/exportService";
import { asList } from "../../lib/asList.js";

const typeLabels = {
  Sales: t("بيع"),
  Purchase: t("شراء"),
  SalesReturn: t("مرتجع بيع"),
  PurchaseReturn: t("مرتجع شراء"),
};

const paymentLabels = {
  Cash: t("نقدي"),
  Credit: t("آجل"),
};

export const invoiceExportColumns = [
  { key: "index", label: "#", width: 5 },
  { key: "invoiceNumber", label: "رقم الفاتورة", width: 14 },
  { key: "invoiceDate", label: "التاريخ", width: 12 },
  { key: "type", label: "النوع", width: 10 },
  { key: "partner", label: "العميل", width: 22 },
  { key: "store", label: "المخزن", width: 16 },
  { key: "payment", label: "الدفع", width: 8 },
  { key: "subtotal", label: "الإجمالي الفرعي", width: 14 },
  { key: "discount", label: "الخصم", width: 10 },
  { key: "total", label: "الإجمالي", width: 14 },
  { key: "paid", label: "المدفوع", width: 14 },
  { key: "remaining", label: "المتبقي", width: 14 },
  { key: "paymentStatus", label: "حالة الدفع", width: 14 },
  { key: "currency", label: "العملة", width: 8 },
];

/**
 * تصدير قائمة فواتير لملف Excel
 * @param {Array} invoices
 * @param {string} fileName
 */
/** الصفوف اللي بتتصدّر للفاتورة الواحدة — نفسها لـ Excel ولـ CSV */
export function buildInvoiceExportRows(invoices) {
  return asList(invoices).map((inv, i) => ({
    index: i + 1,
    invoiceNumber: inv.invoiceNumber,
    invoiceDate: inv.invoiceDate,
    type: typeLabels[inv.invoiceType] || inv.invoiceType,
    partner: inv.businessPartnerName || "—",
    store: inv.storeName || "—",
    payment: paymentLabels[inv.paymentTerm] || "—",
    subtotal: Number(inv.subtotal || 0),
    discount: Number(inv.discountAmount || 0),
    total: Number(inv.total || 0),
    paid: Number(inv.paidAmount || 0),
    remaining: Number(inv.remainingAmount || 0),
    paymentStatus: inv.paymentStatus === "Unpaid" ? t("غير مدفوعة") : t("مدفوعة"),
    currency: inv.currency || "EGP",
  }));
}

export function exportInvoicesToExcel(invoices, fileName = t("فواتير")) {
  if (!invoices?.length) return;

  return exportRowsToExcel({
    rows: buildInvoiceExportRows(invoices),
    columns: invoiceExportColumns,
    fileName,
    sheetName: t("الفواتير"),
  });
}

export function exportInvoicesToCsv(invoices, fileName = t("فواتير")) {
  if (!invoices?.length) return;

  return exportRowsToCsv({
    rows: buildInvoiceExportRows(invoices),
    columns: invoiceExportColumns,
    fileName,
  });
}
