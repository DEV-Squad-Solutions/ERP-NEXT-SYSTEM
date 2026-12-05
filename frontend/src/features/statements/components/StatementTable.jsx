import { FileSearch, AlertCircle, RefreshCw } from "lucide-react";
import BalanceBadge from "./BalanceBadge";
import Pagination from "../../../shared/components/ui/Pagination";
import AccessDeniedState from "../../../shared/components/ui/AccessDeniedState";
import CashVoucherNumberLink from "../../../shared/components/CashVoucherNumberLink";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
/**
 * @param {{
 * data: Object,
 * isLoading: boolean,
 * isFetching: boolean,
 * isError: boolean,
 * refetch: () => void
 * }} props
 */
export default function StatementTable({
  data,
  isLoading,
  isFetching,
  isError,
  error,
  refetch,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-ink-400/5" />
        ))}
      </div>
    );
  }

  if (isError) {
    if (error?.status === 403) {
      return (
        <AccessDeniedState
          title={t("غير مصرح بعرض كشف الحساب")}
          message={t("مش عندك صلاحية عرض كشف الحساب ده. تواصل مع مسؤول النظام لو محتاج الصلاحية.")}
          onRetry={refetch}
        />
      );
    }

    return (
      <div className="rounded-2xl border border-negative/25 bg-negative/[0.02] py-14 text-center">
        <AlertCircle
          size={34}
          className="mx-auto mb-3 text-negative/70"
          strokeWidth={1.6}
        />

        <p className="mb-1 font-medium text-ink-900">
          {t("حدث خطأ في تحميل كشف الحساب")}
        </p>

        <button
          onClick={refetch}
          className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-4 py-2 text-sm font-medium text-primary-500 transition-colors hover:bg-primary-100 hover:text-primary-600"
        >
          <RefreshCw size={15} />
          {t("إعادة المحاولة")}
        </button>
      </div>
    );
  }

  const items = data?.items || [];
  const currency = data?.currency || "EGP";
  const baseCurrency = data?.baseCurrency || "EGP";
  const isForeign = currency !== baseCurrency;

  if (!isFetching && items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ink-400/5">
          <FileSearch size={26} className="text-ink-400/50" strokeWidth={1.6} />
        </div>

        <p className="font-medium text-ink-900">{t("لا توجد حركات مطابقة")}</p>
      </div>
    );
  }

  const fmt = (n) => (n ?? 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
        isFetching ? "opacity-60" : ""
      }`}
    >
      {isForeign && (
        <div className="flex items-center gap-2 border-b border-ink-400/10 bg-primary-50/40 px-5 py-2.5 text-xs font-medium text-primary-600">
          <span>
            {t("عميل بعملة أجنبية — المبالغ معروضة بعملة الحساب (")}{currency}{t(") وما يقابلها بالمصري (")}{baseCurrency})
          </span>
        </div>
      )}

      <div className="overflow-x-auto custom-scroll">
        <table className="cards-on-phone min-w-full border-collapse text-sm">
          <thead className="bg-ink-50">
            <tr className="border-b border-ink-400/10 text-xs font-semibold text-ink-600">
              <th className="w-48 px-4 py-3 text-center">{t("الرصيد")}</th>

              <th className="w-32 px-4 py-3 text-center text-positive">
                {t("مدين")}{" "}
                {isForeign && (
                  <span className="text-[0.625rem] text-ink-400">({currency})</span>
                )}
              </th>

              <th className="w-32 px-4 py-3 text-center text-negative">
                {t("دائن")}{" "}
                {isForeign && (
                  <span className="text-[0.625rem] text-ink-400">({currency})</span>
                )}
              </th>

              <th className="min-w-[320px] px-4 py-3 text-start">{t("البيان")}</th>

              <th className="w-36 px-4 py-3 text-center">{t("التاريخ")}</th>

              <th className="w-44 px-4 py-3 text-start">{t("رقم المستند")}</th>

              <th className="min-w-[220px] px-4 py-3 text-start">{t("الملاحظات")}</th>
            </tr>
          </thead>

          <tbody>
            {asList(items).map((item, index) => (
              <tr
                key={index}
                className={`border-b border-ink-400/5 transition-colors hover:bg-ink-50 last:border-0 ${
                  item.isOpeningBalance ? "bg-ink-50/60" : ""
                }`}
              >
                {/* الرصيد */}
                <td data-label={t("الرصيد")} className="px-4 py-3 text-center">
                  <BalanceBadge
                    amount={item.balanceAmount}
                    description={item.balanceDescription}
                  />

                  {isForeign && (
                    <div className="num mt-1 text-[0.6875rem] text-ink-400">
                      {fmt(item.baseBalanceAmount)} {baseCurrency}
                    </div>
                  )}
                </td>

                {/* مدين */}
                <td data-label={t("مدين")} className="num px-4 py-3 text-center font-medium text-positive">
                  {item.debitAmount > 0 ? fmt(item.debitAmount) : "—"}

                  {isForeign && item.debitAmount > 0 && (
                    <div className="mt-0.5 text-[0.6875rem] font-normal text-ink-400">
                      {fmt(item.baseDebitAmount)} {baseCurrency}
                    </div>
                  )}
                </td>

                {/* دائن */}
                <td data-label={t("دائن")} className="num px-4 py-3 text-center font-medium text-negative">
                  {item.creditAmount > 0 ? fmt(item.creditAmount) : "—"}

                  {isForeign && item.creditAmount > 0 && (
                    <div className="mt-0.5 text-[0.6875rem] font-normal text-ink-400">
                      {fmt(item.baseCreditAmount)} {baseCurrency}
                    </div>
                  )}
                </td>

                {/* البيان */}
                <td data-label={t("البيان")} className="px-4 py-3 text-start">
                  <div className="flex items-center justify-end gap-2">
                    {item.isOpeningBalance && (
                      <span className="rounded-md bg-ink-400/10 px-1.5 py-0.5 text-[0.625rem] font-medium text-ink-500">
                        {t("رصيد افتتاحي")}
                      </span>
                    )}

                    <span className="font-medium text-ink-900">
                      {item.description ? t(item.description) : "—"}
                    </span>
                  </div>
                </td>

                {/* التاريخ */}
                <td data-label={t("التاريخ")} className="num whitespace-nowrap px-4 py-3 text-center text-ink-600">
                  {formatDate(item.date)}
                </td>

                {/* رقم المستند + لينك سند الخزنة (لو مسموح) */}
                <td data-label={t("رقم المستند")} className="px-4 py-3 text-start">
                  <CashVoucherNumberLink
                    cashVoucherId={item.cashVoucherId}
                    cashboxId={item.cashboxId}
                    cashboxName={item.cashboxName}
                    cashDirection={item.cashDirection}
                    fiscalYearId={item.fiscalYearId}
                    documentNumber={item.documentNumber}
                    className="text-sm"
                  />
                </td>

                {/* الملاحظات */}
                <td data-label={t("الملاحظات")} className="px-4 py-3 text-start text-ink-500">
                  {item.notes || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data?.summary && (
        <div className="border-t border-ink-400/10 bg-ink-50 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <span className="text-sm text-ink-500">{t("رصيد أول المدة")}</span>

              <div className="flex flex-col items-start">
                <BalanceBadge
                  amount={data.summary.openingBalanceAmount}
                  description={data.summary.openingBalanceDescription}
                />

                {isForeign && (
                  <span className="num mt-1 text-[0.6875rem] text-ink-400">
                    {fmt(data.summary.baseOpeningBalanceAmount)} {baseCurrency}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-ink-900">
                {t("رصيد آخر المدة")}
              </span>

              <div className="flex flex-col items-start">
                <BalanceBadge
                  amount={data.summary.closingBalanceAmount}
                  description={data.summary.closingBalanceDescription}
                />

                {isForeign && (
                  <span className="num mt-1 text-[0.6875rem] text-ink-400">
                    {fmt(data.summary.baseClosingBalanceAmount)} {baseCurrency}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {data?.totalPages > 0 && (
        <div className="border-t border-ink-400/10 bg-white px-5 py-4">
          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={data?.totalCount || 0}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            label={t("حركة")}
          />
        </div>
      )}
    </div>
  );
}
