import { useMemo, useState } from "react";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampDateToFiscalYear } from "../../../lib/fiscalYearDateRange";
import {
  Search,
  RotateCcw,
  Plus,
  AlertCircle,
  FileSearch,
  MinusCircle,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  useGetEmployeeMovementsQuery,
  useGetEmployeesSelectQuery,
  useDeleteEmployeeMovementMutation,
} from "../payrollApi";
import {
  MOVEMENT_TYPE_LABELS,
  movementTypeBadge,
  movementTypeOptions,
  currencyOptions,
} from "../payroll.constants";
import EmployeeMovementFormModal from "../components/EmployeeMovementFormModal.jsx";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";
import DeleteConfirmModal from "../../../shared/components/ui/DeleteConfirmModal";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import { formatDate } from "../../../lib/date.js";
import DateInput from "../../../shared/components/ui/DateInput.jsx";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const fmt = (n) => (n ?? 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

export default function EmployeeMovementsPage() {
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [employeeId, setEmployeeId] = useState("");
  const [type, setType] = useState("");
  const [currency, setCurrency] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  useOnFiscalYearChange((fy) => {
    setFromDate((value) => clampDateToFiscalYear(value, fy));
    setToDate((value) => clampDateToFiscalYear(value, fy));
    setPage(1);
  });
  const [search, setSearch] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formDefaultType, setFormDefaultType] = useState(undefined);
  const [movementToDelete, setMovementToDelete] = useState(null);

  const { data: employees } = useGetEmployeesSelectQuery();

  const [deleteMovement, { isLoading: isDeleting }] =
    useDeleteEmployeeMovementMutation();

  const employeeOptions = useMemo(
    () =>
      asList(employees).map((e) => ({ value: String(e.id), label: e.name })),
    [employees],
  );

  const queryParams = useMemo(
    () => ({
      PageNumber: page,
      PageSize: pageSize,
      ...(employeeId && { EmployeeId: Number(employeeId) }),
      ...(type && { Type: type }),
      ...(currency && { Currency: currency }),
      ...(fromDate && { FromDate: fromDate }),
      ...(toDate && { ToDate: toDate }),
      ...(search && { Search: search }),
    }),
    [page, pageSize, employeeId, type, currency, fromDate, toDate, search],
  );

  const { data, isLoading, isFetching, isError, refetch } =
    useGetEmployeeMovementsQuery(queryParams);

  const items = data?.items || [];

  const resetFilters = () => {
    setEmployeeId("");
    setType("");
    setCurrency("");
    setFromDate("");
    setToDate("");
    setSearch("");
    setPage(1);
  };

  const openForm = (defaultType) => {
    setFormDefaultType(defaultType);
    setIsFormOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!movementToDelete) return;

    try {
      await deleteMovement(movementToDelete.id).unwrap();
      toast.success(t("تم حذف الحركة بنجاح"));
      setMovementToDelete(null);
      refetch();
    } catch (error) {
      toast.error(
        error?.data?.message ||
          error?.data?.title ||
          t("حدث خطأ أثناء حذف الحركة"),
      );
    }
  };

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-900">
            {t("حركات الموظفين")}
          </h1>
          <p className="text-sm text-ink-400 mt-1">
            {t("سلف، خصومات، مكافآت، وسحوبات الموظفين")}
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => openForm("Deduction")}
            disabled={isFiscalYearReadOnly}
          >
            <MinusCircle size={15} />
            {t("خصم سريع")}
          </Button>
          <Button
            onClick={() => openForm(undefined)}
            disabled={isFiscalYearReadOnly}
          >
            <Plus size={15} />
            {t("تسجيل حركة جديدة")}
          </Button>
        </div>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      <div className="rounded-2xl border border-ink-400/10 bg-white shadow-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("بحث")}
            </label>
            <div className="relative">
              <Search
                size={15}
                className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none"
              />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("ابحث...")}
                className="w-full h-9 rounded-lg border border-ink-400/15 bg-white ps-9 pe-3 text-sm outline-none focus:border-primary-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("الموظف")}
            </label>
            <CompactSelect
              options={employeeOptions}
              value={employeeId}
              onChange={(v) => {
                setEmployeeId(v);
                setPage(1);
              }}
              placeholder={t("كل الموظفين")}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("نوع الحركة")}
            </label>
            <CompactSelect
              options={movementTypeOptions}
              value={type}
              onChange={(v) => {
                setType(v);
                setPage(1);
              }}
              placeholder={t("كل الأنواع")}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("العملة")}
            </label>
            <CompactSelect
              options={currencyOptions}
              value={currency}
              onChange={(v) => {
                setCurrency(v);
                setPage(1);
              }}
              placeholder={t("كل العملات")}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("من تاريخ")}
            </label>
            <DateInput
              type="date"
              min={fiscalYear?.startDate}
              max={fiscalYear?.endDate}
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-ink-400/15 bg-white px-2 text-sm outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("إلى تاريخ")}
            </label>
            <DateInput
              type="date"
              min={fiscalYear?.startDate}
              max={fiscalYear?.endDate}
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-ink-400/15 bg-white px-2 text-sm outline-none focus:border-primary-500"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end">
          <Button variant="outline" className="h-9" onClick={resetFilters}>
            <RotateCcw size={14} />
            {t("تصفير الفلاتر")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl bg-ink-400/5"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-negative/25 bg-negative/[0.02] py-14 text-center">
          <AlertCircle
            size={34}
            className="mx-auto mb-3 text-negative/70"
            strokeWidth={1.6}
          />
          <p className="mb-1 font-medium text-ink-900">
            {t("حدث خطأ في تحميل الحركات")}
          </p>
          <button
            onClick={refetch}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-4 py-2 text-sm font-medium text-primary-500 hover:bg-primary-100 hover:text-primary-600"
          >
            <RotateCcw size={15} />
            {t("إعادة المحاولة")}
          </button>
        </div>
      ) : !isFetching && items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ink-400/5">
            <FileSearch
              size={26}
              className="text-ink-400/50"
              strokeWidth={1.6}
            />
          </div>
          <p className="font-medium text-ink-900">{t("لا توجد حركات مطابقة")}</p>
        </div>
      ) : (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
            isFetching ? "opacity-60" : ""
          }`}
        >
          <div className="overflow-x-auto custom-scroll">
            <table className="print-hide-actions min-w-full border-collapse text-sm">
              <thead className="bg-ink-50">
                <tr className="border-b border-ink-400/10 text-xs font-semibold text-ink-600">
                  <th className="px-4 py-3 text-start">{t("الموظف")}</th>
                  <th className="px-4 py-3 text-center">{t("النوع")}</th>
                  <th className="px-4 py-3 text-center">{t("التاريخ")}</th>
                  <th className="w-32 px-4 py-3 text-center text-positive">
                    {t("مدين")}
                  </th>
                  <th className="w-32 px-4 py-3 text-center text-negative">
                    {t("دائن")}
                  </th>
                  <th className="px-4 py-3 text-center">{t("العملة")}</th>
                  <th className="px-4 py-3 text-start">{t("رقم السند")}</th>
                  <th className="min-w-[200px] px-4 py-3 text-start">
                    {t("ملاحظات")}
                  </th>
                  <th className="w-16 px-4 py-3 text-center">{t("إجراءات")}</th>
                </tr>
              </thead>
              <tbody>
                {asList(items).map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-ink-400/5 transition-colors hover:bg-ink-50 last:border-0"
                  >
                    <td className="px-4 py-3 text-start">
                      <div className="font-medium text-ink-900">
                        {item.employeeName}
                      </div>
                      <div className="text-[0.6875rem] text-ink-400">
                        #{item.employeeCode}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${
                          movementTypeBadge[item.type] ||
                          "bg-ink-400/10 text-ink-400"
                        }`}
                      >
                        {MOVEMENT_TYPE_LABELS[item.type] || item.type}
                      </span>
                    </td>

                    <td className="num whitespace-nowrap px-4 py-3 text-center text-ink-600">
                      {formatDate(item.movementDate)}
                    </td>

                    <td className="num px-4 py-3 text-center font-medium text-positive">
                      {item.debit > 0 ? fmt(item.debit) : "—"}
                    </td>

                    <td className="num px-4 py-3 text-center font-medium text-negative">
                      {item.credit > 0 ? fmt(item.credit) : "—"}
                    </td>

                    <td className="px-4 py-3 text-center text-ink-500">
                      {item.currency}
                    </td>

                    <td className="px-4 py-3 text-start text-ink-500">
                      {item.cashVoucherNumber || "—"}
                    </td>

                    <td className="px-4 py-3 text-start text-ink-500">
                      {item.notes || "—"}
                    </td>

                    <td className="px-4 py-3 text-center">
                      {!isFiscalYearReadOnly && (
                        <button
                          type="button"
                          onClick={() => setMovementToDelete(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-negative/70 hover:bg-negative/10 hover:text-negative transition-colors"
                          title={t("حذف الحركة")}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data?.totalPages > 0 && (
            <div className="border-t border-ink-400/10 bg-white px-5 py-4">
              <Pagination
                page={page}
                pageSize={pageSize}
                totalCount={data?.totalCount || 0}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                label={t("حركة")}
              />
            </div>
          )}
        </div>
      )}

      <EmployeeMovementFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        employeeOptions={employeeOptions}
        defaultType={formDefaultType}
        onSaved={refetch}
      />

      <DeleteConfirmModal
        isOpen={!!movementToDelete}
        onClose={() => setMovementToDelete(null)}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
        title={t("تأكيد حذف الحركة")}
        itemName={
          movementToDelete
            ? `${MOVEMENT_TYPE_LABELS[movementToDelete.type] || movementToDelete.type} - ${movementToDelete.employeeName}`
            : ""
        }
        description={t("سيتم حذف هذه الحركة نهائيًا من سجل حركات الموظف. هذا الإجراء لا يمكن التراجع عنه.")}
      />
    </div>
  );
}
