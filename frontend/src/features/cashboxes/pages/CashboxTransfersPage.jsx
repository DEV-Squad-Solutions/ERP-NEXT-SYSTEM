import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  ArrowLeftRight,
  Search,
  RotateCcw,
} from "lucide-react";

import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";

import { useGetCashboxesQuery } from "../cashboxesApi";

import {
  useGetCashboxTransfersQuery,
  useDeleteCashboxTransferMutation,
} from "../cashboxTransfersApi";

import CashboxTransferFormModal from "../components/CashboxTransferFormModal";
import { useCashboxScope } from "../hooks/useCashboxScope";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const emptyFilters = {
  Search: "",
  SourceCashboxId: "",
  DestinationCashboxId: "",
  FromDate: "",
  ToDate: "",
};

function fmtAmount(value, currency) {
  if (value === null || value === undefined) {
    return "—";
  }

  return `${Number(value).toLocaleString(getLocale(), {
    maximumFractionDigits: 2,
  })} ${currency ?? ""}`;
}

function fmtDate(date) {
  if (!date) return "—";

  return formatDate(new Date(date));
}

export default function CashboxTransfersPage() {
  const navigate = useNavigate();
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();

  // التحويل بيحتاج صلاحية تنفيذ على الخزنتين (المصدر والهدف).
  const {
    canExecute,
    hasAllCashboxes,
    executeCashboxIds,
    isReady: isScopeReady,
  } = useCashboxScope();

  const canTransfer =
    !isScopeReady || hasAllCashboxes || executeCashboxIds.length > 0;

  const canExecuteTransfer = (transfer) =>
    !isScopeReady ||
    (canExecute(transfer?.sourceCashboxId) &&
      canExecute(transfer?.destinationCashboxId));

  // =========================
  // Filters
  // =========================
  const [filters, setFilters] = useState({
    draft: emptyFilters,
    applied: emptyFilters,
  });

  // =========================
  // Pagination
  // =========================
  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  useOnFiscalYearChange((fy) => {
    setFilters((prev) => ({
      ...prev,
      draft: clampFilterDates(prev.draft, ["FromDate", "ToDate"], fy),
      applied: clampFilterDates(prev.applied, ["FromDate", "ToDate"], fy),
    }));
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(20);

  // =========================
  // Modal
  // =========================
  const [modalState, setModalState] = useState({
    open: false,
    transfer: null,
  });

  const [pendingDelete, setPendingDelete] = useState(null);

  // =========================
  // Cashboxes
  // =========================
  const { data: cashboxesData } = useGetCashboxesQuery({
    pageNumber: 1,
    pageSize: 100,
  });

  const cashboxes = cashboxesData?.items ?? [];

  // =========================
  // Transfers
  // =========================
  const { data, isLoading, isFetching, isError, refetch } =
    useGetCashboxTransfersQuery({
      PageNumber: page,
      PageSize: pageSize,
      ...filters.applied,
    });

  const [deleteTransfer, { isLoading: isDeleting }] =
    useDeleteCashboxTransferMutation();

  // =========================
  // Draft filters
  // =========================
  const setDraft = (key) => (event) => {
    setFilters((prev) => ({
      ...prev,
      draft: {
        ...prev.draft,
        [key]: event.target.value,
      },
    }));
  };

  // =========================
  // Search
  // =========================
  const handleSearch = () => {
    setFilters((prev) => ({
      ...prev,
      applied: {
        ...prev.draft,
      },
    }));

    setPage(1);
  };

  // =========================
  // Reset
  // =========================
  const handleReset = () => {
    setFilters({
      draft: emptyFilters,
      applied: emptyFilters,
    });

    setPage(1);
  };

  // =========================
  // Delete
  // =========================
  const handleDelete = async () => {
    if (!pendingDelete) return;

    try {
      await deleteTransfer(pendingDelete.id).unwrap();

      toast.success(t("تم حذف التحويل بنجاح"));

      setPendingDelete(null);

      // لو حذفنا آخر عنصر في الصفحة
      // والصفحة الحالية أصبحت أكبر من الموجود
      if (data?.items?.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        refetch();
      }
    } catch (err) {
      toast.error(
        err?.data?.message ?? err?.data?.detail ?? t("تعذر حذف التحويل"),
      );
    }
  };

  const hasFilters =
    filters.applied.Search ||
    filters.applied.SourceCashboxId ||
    filters.applied.DestinationCashboxId ||
    filters.applied.FromDate ||
    filters.applied.ToDate;

  return (
    <div dir={getDir()} className="animate-fadeUp">
      {/* =========================
          Header
      ========================== */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-ink-900">
            <ArrowLeftRight size={20} className="text-primary-500" />
            {t("التحويلات بين الخزائن")}
          </h1>

          <p className="mt-1 text-sm text-ink-400">
            {t("سجل التحويلات المالية بين خزائن الشركة")}
          </p>
        </div>

        <Button
          onClick={() =>
            setModalState({
              open: true,
              transfer: null,
            })
          }
          disabled={isFiscalYearReadOnly || !canTransfer}
        >
          <Plus size={16} />
          {t("تحويل جديد")}
        </Button>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      {/* =========================
          Filters
      ========================== */}
      <div className="mb-4 rounded-2xl border border-ink-400/10 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Search */}
          <Input
            label={t("بحث")}
            placeholder={t("رقم التحويل")}
            value={filters.draft.Search}
            onChange={setDraft("Search")}
          />

          {/* Source */}
          <div>
            <label className="mb-1 block text-sm font-medium text-ink-700">
              {t("من خزينة")}
            </label>

            <select
              className="w-full rounded-lg border border-ink-400/15 bg-white px-3 py-2 text-sm outline-none focus:border-primary-500"
              value={filters.draft.SourceCashboxId}
              onChange={setDraft("SourceCashboxId")}
            >
              <option value="">{t("كل الخزائن")}</option>

              {asList(cashboxes).map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))}
            </select>
          </div>

          {/* Destination */}
          <div>
            <label className="mb-1 block text-sm font-medium text-ink-700">
              {t("إلى خزينة")}
            </label>

            <select
              className="w-full rounded-lg border border-ink-400/15 bg-white px-3 py-2 text-sm outline-none focus:border-primary-500"
              value={filters.draft.DestinationCashboxId}
              onChange={setDraft("DestinationCashboxId")}
            >
              <option value="">{t("كل الخزائن")}</option>

              {asList(cashboxes).map((cashbox) => (
                <option key={cashbox.id} value={cashbox.id}>
                  {cashbox.name}
                </option>
              ))}
            </select>
          </div>

          {/* From Date */}
          <Input
            label={t("من تاريخ")}
            type="date"
            value={filters.draft.FromDate}
            onChange={setDraft("FromDate")}
          />

          {/* To Date */}
          <Input
            label={t("إلى تاريخ")}
            type="date"
            value={filters.draft.ToDate}
            onChange={setDraft("ToDate")}
          />
        </div>

        {/* Actions */}
        <div className="mt-4 flex items-center justify-end gap-2">
          {hasFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-ink-500 hover:bg-ink-400/5 hover:text-ink-900"
            >
              <RotateCcw size={14} />
              {t("إعادة تعيين")}
            </button>
          )}

          <Button onClick={handleSearch}>
            <Search size={15} />
            {t("بحث")}
          </Button>
        </div>
      </div>

      {/* =========================
          Loading
      ========================== */}
      {isLoading && (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center text-ink-400">
          {t("جاري تحميل التحويلات...")}
        </div>
      )}

      {/* =========================
          Error
      ========================== */}
      {isError && !isLoading && (
        <div className="flex items-center justify-between rounded-2xl border p-4 text-sm error-banner">
          <span>{t("حدث خطأ أثناء تحميل التحويلات.")}</span>

          <Button variant="outline" onClick={refetch}>
            {t("إعادة المحاولة")}
          </Button>
        </div>
      )}

      {/* =========================
          Table
      ========================== */}
      {!isLoading && !isError && data && (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-sm transition-opacity ${
            isFetching ? "opacity-60" : "opacity-100"
          }`}
        >
          <div className="overflow-x-auto">
            <table className="print-hide-actions cards-on-phone w-full text-sm">
              <thead>
                <tr className="bg-ink-900/[0.025] text-ink-500">
                  <th className="px-4 py-3 text-start font-medium">
                    {t("رقم التحويل")}
                  </th>

                  <th className="px-4 py-3 text-start font-medium">{t("التاريخ")}</th>

                  <th className="px-4 py-3 text-start font-medium">{t("من خزينة")}</th>

                  <th className="px-4 py-3 text-start font-medium">
                    {t("إلى خزينة")}
                  </th>

                  <th className="px-4 py-3 text-start font-medium">{t("المبلغ")}</th>

                  <th className="px-4 py-3 text-start font-medium">{t("الوصف")}</th>

                  <th className="px-4 py-3 text-start font-medium">{t("إجراءات")}</th>
                </tr>
              </thead>

              <tbody>
                {data.items?.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      data-wide
                      className="px-4 py-14 text-center text-ink-400"
                    >
                      {hasFilters
                        ? t("لا توجد تحويلات مطابقة للفلاتر")
                        : t("لا توجد تحويلات بعد")}
                    </td>
                  </tr>
                ) : (
                  data.items.map((transfer) => (
                    <tr
                      key={transfer.id}
                      className="border-t border-ink-400/10 hover:bg-ink-900/[0.015] transition-colors"
                    >
                      {/* Number */}
                      <td data-label={t("رقم التحويل")} className="px-4 py-3">
                        <button
                          onClick={() => navigate(`${transfer.id}`)}
                          className="font-medium text-primary-600 hover:underline"
                        >
                          {transfer.transferNumber}
                        </button>
                      </td>

                      {/* Date */}
                      <td data-label={t("التاريخ")} className="whitespace-nowrap px-4 py-3 text-ink-600">
                        {fmtDate(transfer.transferDate)}
                      </td>

                      {/* Source */}
                      <td data-label={t("من خزينة")} className="px-4 py-3 font-medium text-ink-800">
                        {transfer.sourceCashboxName}
                      </td>

                      {/* Destination */}
                      <td data-label={t("إلى خزينة")} className="px-4 py-3 font-medium text-ink-800">
                        {transfer.destinationCashboxName}
                      </td>

                      {/* Amount */}
                      <td data-label={t("المبلغ")} className="px-4 py-3 font-bold text-ink-900">
                        {fmtAmount(transfer.amount, transfer.currency)}
                      </td>

                      {/* Description */}
                      <td data-label={t("الوصف")} className="max-w-56 px-4 py-3 text-ink-400">
                        <span className="block truncate">
                          {transfer.description || "—"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td data-wide className="px-4 py-3">
                        <div className="flex gap-1">
                          {/* View */}
                          <button
                            onClick={() => navigate(`${transfer.id}`)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 hover:bg-primary-50 hover:text-primary-500 transition-colors"
                            title={t("عرض")}
                          >
                            <Eye size={14} />
                          </button>

                          {!isFiscalYearReadOnly && canExecuteTransfer(transfer) && (
                            <>
                              {/* Edit */}
                              <button
                                onClick={() =>
                                  setModalState({
                                    open: true,
                                    transfer,
                                  })
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 hover:bg-primary-50 hover:text-primary-500 transition-colors"
                                title={t("تعديل")}
                              >
                                <Pencil size={14} />
                              </button>

                              {/* Delete */}
                              <button
                                onClick={() => setPendingDelete(transfer)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                title={t("حذف")}
                              >
                                <Trash2 size={14} />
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

          {/* =========================
                Pagination
            ========================== */}
          {data.totalCount > 0 && (
            <div className="border-t border-ink-400/10">
              <Pagination
                page={page}
                pageSize={pageSize}
                totalCount={data.totalCount}
                totalPages={data.totalPages ?? 1}
                isFetching={isFetching}
                onPageChange={(newPage) => {
                  setPage(newPage);
                }}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                label={t("تحويل")}
              />
            </div>
          )}
        </div>
      )}

      {/* =========================
          Transfer Modal
      ========================== */}
      <CashboxTransferFormModal
        isOpen={modalState.open}
        onClose={() =>
          setModalState({
            open: false,
            transfer: null,
          })
        }
        cashboxes={cashboxes}
        transfer={modalState.transfer}
      />

      {/* =========================
          Delete Modal
      ========================== */}
      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={t("تأكيد الحذف")}
      >
        <p className="mb-4 text-sm text-ink-500">
          {t("هل أنت متأكد من حذف التحويل")}{" "}
          <span className="font-medium text-ink-900">
            {pendingDelete?.transferNumber}
          </span>
          {t("؟")}
          <br />
          {t("هذا الإجراء لا يمكن التراجع عنه.")}
        </p>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setPendingDelete(null)}>
            {t("إلغاء")}
          </Button>

          <Button variant="danger" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? t("جاري الحذف...") : t("حذف")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
