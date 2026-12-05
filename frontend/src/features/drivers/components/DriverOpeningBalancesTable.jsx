import {
  FileSearch,
  AlertCircle,
  RefreshCw,
  Pencil,
  Trash2,
} from "lucide-react";

import Pagination from "../../../shared/components/ui/Pagination";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const currencyLabels = {
  EGP: t("جنيه مصري"),
  USD: t("دولار أمريكي"),
  EUR: t("يورو"),
  GBP: t("جنيه إسترليني"),
  SAR: t("ريال سعودي"),
  AED: t("درهم إماراتي"),
  KWD: t("دينار كويتي"),
};

function BalanceTypeBadge({ type }) {
  const isReceivable = type === "Receivable";

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
        isReceivable
          ? "text-positive bg-positive/10"
          : "text-negative bg-negative/10"
      }`}
    >
      {isReceivable ? t("مدين") : t("دائن")}
    </span>
  );
}

function CarriedForwardBadge() {
  return (
    <span
      title={t("هذا الرصيد مرحّل تلقائيًا من قيد إقفال السنة المالية السابقة، ولا يمكن تعديله أو حذفه من هنا.")}
      className="inline-flex items-center rounded-full bg-ink-400/10 px-2.5 py-1 text-xs font-medium text-ink-500"
    >
      {t("مرحل من السنة السابقة")}
    </span>
  );
}

function ReadOnlyBadge() {
  return (
    <span
      title={t("هذا الرصيد للقراءة فقط.")}
      className="inline-flex items-center rounded-full bg-ink-400/10 px-2.5 py-1 text-xs font-medium text-ink-500"
    >
      {t("للقراءة فقط")}
    </span>
  );
}

export default function DriverOpeningBalancesTable({
  data,
  isLoading,
  isFetching,
  isError,
  refetch,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onDelete,
  deletingId,
  canManage = false,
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
    return (
      <div className="rounded-2xl border border-negative/25 bg-negative/[0.02] py-14 text-center">
        <AlertCircle
          size={34}
          className="mx-auto mb-3 text-negative/70"
          strokeWidth={1.6}
        />
        <p className="mb-1 font-medium text-ink-900">
          {t("حدث خطأ في تحميل الأرصدة الافتتاحية للسائقين")}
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

  if (!isFetching && items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ink-400/5">
          <FileSearch size={26} className="text-ink-400/50" strokeWidth={1.6} />
        </div>
        <p className="font-medium text-ink-900">
          {t("لا توجد أرصدة افتتاحية مطابقة")}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
        isFetching ? "opacity-60" : ""
      }`}
    >
      <div className="overflow-x-auto custom-scroll">
        <table className="print-hide-actions min-w-full border-collapse text-sm">
          <thead className="bg-ink-900/[0.03]">
            <tr className="border-b border-ink-400/10 text-xs font-semibold text-ink-400">
              <th className="px-4 py-3 text-start">{t("رقم المستند")}</th>
              <th className="w-36 px-4 py-3 text-center">{t("التاريخ")}</th>
              <th className="w-36 px-4 py-3 text-start">{t("السنة المالية")}</th>
              <th className="min-w-[200px] px-4 py-3 text-start">{t("السائق")}</th>
              <th className="w-28 px-4 py-3 text-center">{t("النوع")}</th>
              <th className="w-32 px-4 py-3 text-center">{t("المبلغ")}</th>
              <th className="w-32 px-4 py-3 text-center">{t("العملة")}</th>
              <th className="min-w-[180px] px-4 py-3 text-start">{t("ملاحظات")}</th>
              {canManage && <th className="w-20 px-4 py-3"></th>}
            </tr>
          </thead>

          <tbody>
            {asList(items).map((item) => {
              const isCarriedForward = Boolean(item.isCarriedForward);
              const isReadOnly = Boolean(item.isReadOnly) || isCarriedForward;
              const canEditRow = canManage && !isReadOnly;

              return (
                <tr
                  key={item.id}
                  className="border-b border-ink-400/5 transition-colors last:border-0 hover:bg-ink-900/[0.012]"
                >
                  <td className="px-4 py-3 text-sm font-medium num text-ink-900">
                    {item.documentNumber}
                  </td>
                  <td className="num px-4 py-3 text-center text-sm text-ink-600">
                    {formatDate(item.documentDate)}
                  </td>
                  <td className="px-4 py-3 text-sm text-ink-600">
                    {item.fiscalYearName || "—"}
                  </td>
                  <td className="px-4 py-3 text-sm text-ink-900">
                    {item.driverName || "—"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <BalanceTypeBadge type={item.balanceType} />
                      {isCarriedForward && <CarriedForwardBadge />}
                      {!isCarriedForward && item.isReadOnly && (
                        <ReadOnlyBadge />
                      )}
                    </div>
                  </td>
                  <td className="num px-4 py-3 text-center text-sm font-semibold text-ink-900">
                    {(item.amountText ??
                      Number(item.amount).toLocaleString(getLocale(), {
                        maximumFractionDigits: 2,
                      })) ||
                      "0.00"}
                  </td>
                  <td className="px-4 py-3 text-center text-sm text-ink-600">
                    {currencyLabels[item.currency] || item.currency}
                  </td>
                  <td
                    className="max-w-[220px] truncate px-4 py-3 text-sm text-ink-500"
                    title={item.notes}
                  >
                    {item.notes || "—"}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3">
                      {canEditRow && (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit?.(item)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-primary-50 hover:text-primary-600"
                            title={t("تعديل")}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete?.(item)}
                            disabled={deletingId === item.id}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-negative/10 hover:text-negative disabled:opacity-50"
                            title={t("حذف")}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data?.totalPages > 0 && (
        <div className="border-t border-ink-400/10 bg-white px-5 py-4">
          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={data?.totalCount || 0}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            label={t("رصيد")}
          />
        </div>
      )}
    </div>
  );
}
