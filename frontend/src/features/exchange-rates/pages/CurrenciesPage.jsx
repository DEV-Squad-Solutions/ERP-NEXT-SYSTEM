// features/exchange-rates/pages/CurrenciesPage.jsx

import { useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
  Coins,
  Plus,
  Pencil,
  Trash2,
  AlertCircle,
  RefreshCw,
  Download,
} from "lucide-react";

import {
  useGetExchangeRatesQuery,
  useDeleteExchangeRateMutation,
} from "../exchangeRatesApi";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import CurrencyFormModal from "../components/CurrencyFormModal";
import QuickAddRate from "../components/QuickAddRate";
import ImportExchangeRatesModal from "../components/ImportExchangeRatesModal";
import { selectIsAdmin } from "../../auth/authSlice";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir } from "../../../i18n";
function fmtDate(d) {
  if (!d) return "—";
  return formatDate(new Date(d));
}

export default function CurrenciesPage() {
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(null);
  const [importOpen, setImportOpen] = useState(false);

  const isAdmin = useSelector(selectIsAdmin);

  const { data, isLoading, isFetching, isError, error, refetch } =
    useGetExchangeRatesQuery({ pageNumber: page, pageSize });

  const [deleteExchangeRate, { isLoading: isDeleting }] =
    useDeleteExchangeRateMutation();

  const rows = data?.items || [];

  function handleDelete(r) {
    toast.warning(t("هل أنت متأكد من حذف سعر {0}؟", { 0: r.currency }), {
      duration: 8000,
      action: {
        label: t("حذف"),
        onClick: async () => {
          try {
            await deleteExchangeRate({
              id: r.id,
              rowVersion: r.rowVersion,
            }).unwrap();
            toast.success(t("تم حذف السعر بنجاح"));
            refetch();
          } catch (err) {
            toast.error(
              err?.data?.detail ||
                err?.data?.title ||
                t("لا يمكن حذف السعر — قد يكون مرتبطًا بحركات فعلية"),
            );
          }
        },
      },
      cancel: { label: t("إلغاء") },
    });
  }

  return (
    <div className="animate-fadeUp space-y-5" dir={getDir()}>
      <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="flex items-center gap-2 font-display text-xl sm:text-2xl font-bold text-ink-900">
            <Coins size={20} className="text-primary-500" />
            {t("العملات وأسعار الصرف")}
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {t("إدارة أسعار صرف العملات المستخدمة في السندات والفواتير")}
          </p>

          {!isAdmin && (
            <p className="mt-1 text-xs text-ink-400">
              {t("عرض فقط — إضافة وتعديل وحذف أسعار الصرف متاحة لمدير النظام.")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {isAdmin && (
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Download size={16} />
              {t("استيراد من مصدر خارجي")}
            </Button>
          )}

          {isAdmin && (
            <Button
              onClick={() => setCreateOpen(true)}
              disabled={isFiscalYearReadOnly}
            >
              <Plus size={16} />
              {t("إضافة سعر عملة")}
            </Button>
          )}
        </div>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      {isAdmin && (
        <QuickAddRate disabled={isFiscalYearReadOnly} onSaved={refetch} />
      )}

      {isLoading && (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center text-ink-400">
          {t("جاري تحميل العملات...")}
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between rounded-2xl border p-4 text-sm error-banner">
          <span className="flex items-center gap-2">
            <AlertCircle size={16} />
            {t("حدث خطأ أثناء تحميل العملات.")}
            {error?.data?.detail || error?.data?.title ? (
              <span className="text-xs opacity-80">
                {" "}({error.data.detail || error.data.title})
              </span>
            ) : error?.status ? (
              <span className="text-xs opacity-80"> ({String(error.status)})</span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={refetch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium transition hover:bg-rose-100"
          >
            <RefreshCw size={12} />
            {t("إعادة المحاولة")}
          </button>
        </div>
      )}

      {data && (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
            isFetching ? "opacity-70" : ""
          }`}
        >
          <div className="overflow-x-auto">
            <table className="print-hide-actions cards-on-phone w-full text-sm" dir={getDir()}>
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="px-3 py-2.5 text-start font-medium">{t("العملة")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("السعر (مقابل")} {rows[0]?.baseCurrency || "EGP"})
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("تاريخ السعر")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("آخر تحديث")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("إجراءات")}
                  </th>
                </tr>
              </thead>

              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      data-wide
                      className="px-3 py-14 text-center text-ink-400"
                    >
                      {t("لا توجد عملات مسجلة")}
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      className="border-t border-ink-400/10 transition-colors hover:bg-ink-900/[0.015]"
                    >
                      <td data-label={t("العملة")} className="px-3 py-2.5 font-semibold text-ink-800">
                        {r.currency}
                      </td>
                      <td data-label={t("السعر")} className="whitespace-nowrap px-3 py-2.5 font-medium text-ink-700">
                        {r.rate}
                      </td>
                      <td data-label={t("تاريخ السعر")} className="whitespace-nowrap px-3 py-2.5 text-ink-600">
                        {fmtDate(r.rateDate)}
                      </td>
                      <td data-label={t("آخر تحديث")} className="whitespace-nowrap px-3 py-2.5 text-[0.6875rem] text-ink-400">
                        {r.updatedOn ? fmtDate(r.updatedOn) : "—"}
                      </td>
                      <td data-wide className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          {isAdmin && !isFiscalYearReadOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingRate(r)}
                                title={t("تعديل السعر")}
                                className="rounded-lg p-2 text-ink-400 transition hover:bg-primary-500/10 hover:text-primary-600"
                              >
                                <Pencil size={15} />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(r)}
                                disabled={isDeleting}
                                title={t("حذف السعر")}
                                className="rounded-lg p-2 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data.totalCount > 0 && (
            <Pagination
              page={data.pageNumber || page}
              pageSize={data.pageSize || pageSize}
              totalCount={data.totalCount}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              label={t("سعر")}
            />
          )}
        </div>
      )}

      <CurrencyFormModal
        isOpen={createOpen}
        rate={null}
        onClose={() => setCreateOpen(false)}
        onSaved={() => {
          setCreateOpen(false);
          setPage(1);
          refetch();
        }}
      />

      <ImportExchangeRatesModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onDone={() => {
          setPage(1);
          refetch();
        }}
      />

      <CurrencyFormModal
        isOpen={Boolean(editingRate)}
        rate={editingRate}
        onClose={() => setEditingRate(null)}
        onSaved={() => {
          setEditingRate(null);
          refetch();
        }}
      />
    </div>
  );
}
