import {
  useGetStockLedgerQuery,
  useDeleteStockEntryMutation,
} from "../inventoryApi";
import {
  Trash2,
  Boxes,
  ArrowDownCircle,
  ArrowUpCircle,
} from "lucide-react";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { EmptyState } from "../../../shared/components/ui/StateBlock";
import Pagination from "../../../shared/components/ui/Pagination";
import { asList } from "../../../lib/asList.js";
/**
 * @param {{ filters: Object }} props
 */
// السيرفر بيرجع اسم الـ enum كنص (OpeningBalance...) مش رقم،
// فالمفتاح بيتطبع بالاسم والرقم الاتنين.
const MOVEMENT_LABELS = {
  1: { label: t("بيع"), tone: "negative", icon: "out" },
  2: { label: t("مرتجع بيع"), tone: "positive", icon: "in" },
  3: { label: t("شراء"), tone: "positive", icon: "in" },
  4: { label: t("مرتجع شراء"), tone: "negative", icon: "out" },
  5: { label: t("رصيد افتتاحي"), tone: "positive", icon: "in" },
  6: { label: t("تسوية بالزيادة"), tone: "positive", icon: "in" },
  7: { label: t("تسوية بالنقص"), tone: "negative", icon: "out" },
  8: { label: t("تحويل وارد"), tone: "positive", icon: "in" },
  9: { label: t("تحويل صادر"), tone: "negative", icon: "out" },
  Sales: { label: t("بيع"), tone: "negative", icon: "out" },
  SalesReturn: { label: t("مرتجع بيع"), tone: "positive", icon: "in" },
  Purchase: { label: t("شراء"), tone: "positive", icon: "in" },
  PurchaseReturn: { label: t("مرتجع شراء"), tone: "negative", icon: "out" },
  OpeningBalance: { label: t("رصيد افتتاحي"), tone: "positive", icon: "in" },
  AdjustmentIncrease: { label: t("تسوية بالزيادة"), tone: "positive", icon: "in" },
  AdjustmentDecrease: { label: t("تسوية بالنقص"), tone: "negative", icon: "out" },
  TransferIn: { label: t("تحويل وارد"), tone: "positive", icon: "in" },
  TransferOut: { label: t("تحويل صادر"), tone: "negative", icon: "out" },
};

const num = (value) =>
  Number(value ?? 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

export default function StockLedgerTable({
  filters,
  page = 1,
  pageSize = 25,
  onPageChange,
  onPageSizeChange,
}) {
  const { data, isLoading, isError } = useGetStockLedgerQuery({
    ...filters,
    pageNumber: page,
    pageSize,
  });
  const rows = data?.items;
  const totalCount = data?.totalCount ?? 0;
  const [deleteEntry] = useDeleteStockEntryMutation();

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 rounded-xl bg-ink-400/5 animate-pulse" />
        ))}
      </div>
    );
  }

  if (isError)
    return (
      <p className="p-6 text-center text-negative text-sm">
        {t("حدث خطأ في تحميل البيانات")}
      </p>
    );

  if (!rows || rows.length === 0) {
    return (
      <EmptyState
        icon={Boxes}
        title={t("لا توجد حركات مطابقة لهذا الفلتر")}
        size="sm"
      />
    );
  }

  const totalQtyIn = rows?.reduce((sum, r) => sum + r.quantityIn, 0) || 0;
  const totalQtyOut = rows?.reduce((sum, r) => sum + r.quantityOut, 0) || 0;
  const totalWeightIn = rows?.reduce((sum, r) => sum + r.weightIn, 0) || 0;
  const totalWeightOut = rows?.reduce((sum, r) => sum + r.weightOut, 0) || 0;
  const totalValue = rows?.reduce((sum, r) => sum + r.total, 0) || 0;

  return (
    <div className="overflow-x-auto custom-scroll rounded-2xl border border-ink-400/10 bg-white shadow-card">
      <table className="print-hide-actions cards-on-phone w-full text-start border-collapse min-w-[1200px]">
        <thead>
          {/* الصف الأول: العناوين المجمعة (الكمية / الوزن) */}
          <tr className="bg-ink-400/5 text-xs text-ink-400">
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("رقم الفاتورة")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("التاريخ")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("النوع")}
            </th>

            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("العميل / المورد")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("بيان الصنف")}
            </th>
            <th
              className="p-2 font-medium border-b border-x border-ink-400/10 text-center"
              colSpan={2}
            >
              {t("الكمية")}
            </th>
            <th
              className="p-2 font-medium border-b border-x border-ink-400/10 text-center"
              colSpan={2}
            >
              {t("الوزن")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("سعر")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("ربح")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("الإجمالي")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
              title={t("رصيد الصنف في المخزن بعد هذه الحركة")}
            >
              {t("الرصيد بعد الحركة")}
            </th>
            <th
              className="p-3 font-medium border-b border-ink-400/10"
              rowSpan={2}
            >
              {t("إجراءات")}
            </th>
          </tr>
          {/* الصف الثاني: وارد/صادر تحت كل مجموعة */}
          <tr className="bg-ink-400/5 text-xs text-ink-400">
            <th className="p-2 font-medium border-b border-x border-ink-400/10 text-positive">
              {t("وارد")}
            </th>
            <th className="p-2 font-medium border-b border-x border-ink-400/10 text-negative">
              {t("صادر")}
            </th>
            <th className="p-2 font-medium border-b border-x border-ink-400/10 text-positive">
              {t("وارد")}
            </th>
            <th className="p-2 font-medium border-b border-x border-ink-400/10 text-negative">
              {t("صادر")}
            </th>
          </tr>
        </thead>

        <tbody>
          {asList(rows).map((row) => (
            <tr
              key={row.id}
              className="border-b border-ink-400/5 last:border-0 hover:bg-ink-900/[0.015] transition-colors"
            >
              <td className="p-3.5 num text-ink-600">{row.referenceNumber}</td>
              <td className="p-3.5 num text-ink-600">{formatDate(row.date)}</td>
              <td className="p-3.5">
                {(() => {
                  const meta = MOVEMENT_LABELS[row.movementType] || {
                    label: row.movementType,
                    tone: "positive",
                    icon: "in",
                  };
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap ${
                        meta.tone === "positive"
                          ? "bg-positive/10 text-positive"
                          : "bg-negative/10 text-negative"
                      }`}
                    >
                      {meta.icon === "in" ? (
                        <ArrowDownCircle size={13} />
                      ) : (
                        <ArrowUpCircle size={13} />
                      )}
                      {meta.label}
                    </span>
                  );
                })()}
              </td>

              <td className="p-3.5 text-ink-900">{row.partyName}</td>
              <td className="p-3.5 font-medium text-ink-900">
                {row.itemName}
                {row.storeName ? (
                  <span className="block text-[11px] font-normal text-ink-400">
                    {row.storeName}
                  </span>
                ) : null}
              </td>
              <td className="p-3.5 num text-positive border-x border-ink-400/5 text-center">
                {row.quantityIn > 0
                  ? row.quantityIn.toLocaleString(getLocale(), { maximumFractionDigits: 2 })
                  : "—"}
              </td>
              <td className="p-3.5 num text-negative border-e border-ink-400/5 text-center">
                {row.quantityOut > 0
                  ? row.quantityOut.toLocaleString(getLocale(), { maximumFractionDigits: 2 })
                  : "—"}
              </td>
              <td className="p-3.5 num text-positive border-x border-ink-400/5 text-center">
                {row.weightIn > 0 ? row.weightIn.toLocaleString(getLocale(), { maximumFractionDigits: 2 }) : "—"}
              </td>
              <td className="p-3.5 num text-negative border-e border-ink-400/5 text-center">
                {row.weightOut > 0
                  ? row.weightOut.toLocaleString(getLocale(), { maximumFractionDigits: 2 })
                  : "—"}
              </td>
              <td className="p-3.5 num text-ink-600">
                {row.price.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
              </td>
              <td className="p-3.5 num text-gold-600">
                {row.profit > 0 ? row.profit.toLocaleString(getLocale(), { maximumFractionDigits: 2 }) : "—"}
              </td>
              <td className="p-3.5 num font-medium text-ink-900">
                {num(row.total)}
              </td>
              <td className="p-3.5 num font-semibold text-ink-900 whitespace-nowrap">
                {num(row.balance)}
              </td>
              <td className="p-3.5">
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={t("حذف")}
                    title={t("حذف")}
                    onClick={() => deleteEntry(row.id)}
                    className="p-1.5 rounded-lg text-negative hover:bg-negative/5 transition-colors"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr className="bg-primary-50/50 border-t-2 border-primary-100 font-semibold text-ink-900">
            <td className="p-3.5" colSpan={5}>
              {t("الرصيد الإجمالي")}
            </td>
            <td className="p-3.5 num text-positive text-center">
              {totalQtyIn.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
            </td>
            <td className="p-3.5 num text-negative text-center">
              {totalQtyOut.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
            </td>
            <td className="p-3.5 num text-positive text-center">
              {totalWeightIn.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
            </td>
            <td className="p-3.5 num text-negative text-center">
              {totalWeightOut.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
            </td>
            <td className="p-3.5" colSpan={2}></td>
            <td className="p-3.5 num">
              {totalValue.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {t("ج.م")}
            </td>
            <td className="p-3.5" data-label=""></td>
            <td className="p-3.5" data-label=""></td>
          </tr>
        </tfoot>
      </table>

      {onPageChange && totalCount > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={totalCount}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          label={t("حركة")}
        />
      )}
    </div>
  );
}
