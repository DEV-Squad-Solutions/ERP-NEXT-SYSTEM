import PrintButton from "../../../shared/components/ui/PrintButton";
import { useState } from "react";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Search,
  RotateCcw,
  Wallet,
  AlertCircle,
  RefreshCw,
  Send,
  RotateCw,
  Plus,
  FileSpreadsheet,
  FileDown,
  Trash2,
  Loader2,
} from "lucide-react";

import {
  useGetPayrollEntriesQuery,
  useRecalculatePayrollEntryMutation,
  useBulkDeletePayrollEntriesMutation,
} from "../payrollApi";

import {
  EMPLOYEE_TYPE,
  employeeTypeOptions,
  fmtMoney,
} from "../payroll.constants";

import { useGetCashboxOptionsQuery } from "../../cashboxes/cashboxesApi";
import { useGetCashMovementTypesQuery } from "../../cashboxes/cashMovementTypesApi";

import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import TableSkeleton from "../../../shared/components/ui/TableSkeleton";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import Pagination from "../../../shared/components/ui/Pagination";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import { formatPrintDate } from "../../../lib/printDate.js";

import MoveSalaryModal from "../components/MoveSalaryModal";
import BulkMoveSalaryModal from "../components/BulkMoveSalaryModal";
import { usePayrollListPrint } from "../../../shared/hooks/usePayrollListPrint";
import PayrollListPrintTemplate from "../../../shared/components/print/PayrollListPrintTemplate";
import PrintPreviewDialog from "../../../shared/print/PrintPreviewDialog";
import {
  exportRowsToCsv,
  exportRowsToExcel,
} from "../../../shared/export/exportService";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir } from "../../../i18n";
import { EmptyState } from "../../../shared/components/ui/StateBlock";
const currentYear = new Date().getFullYear();

const emptyFilters = {
  startDate: `${currentYear}-01-01`,
  endDate: `${currentYear}-12-31`,
  employeeType: "",
  search: "",
};

// الـAPI بترجع الحقلين isSalaryMoveToEmployeeAccount و isSalaryMovedToEmployeeAccount
// مع بعض (تسمية مزدوجة في الـSwagger) - بنتعامل مع الاتنين عشان الأمان
function isRowMoved(row) {
  return Boolean(
    row?.isSalaryMoveToEmployeeAccount ?? row?.isSalaryMovedToEmployeeAccount,
  );
}

export default function SalariesPage() {
  const navigate = useNavigate();
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();

  const [draft, setDraft] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);

  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وردّ الفترة لحدود السنة لو خرجت منها
  useOnFiscalYearChange((fy) => {
    const bounds = {
      startDate: String(fy.startDate).slice(0, 10),
      endDate: String(fy.endDate).slice(0, 10),
    };
    const fix = (f) =>
      clampFilterDates(f, ["startDate", "endDate"], fy, bounds);
    setDraft(fix);
    setApplied(fix);
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(20);

  const [selectedIds, setSelectedIds] = useState(new Set());

  const [moveModalRow, setMoveModalRow] = useState(null);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetPayrollEntriesQuery({
      PageNumber: page,
      PageSize: pageSize,
      StartDate: applied.startDate || undefined,
      EndDate: applied.endDate || undefined,
      EmployeeType: applied.employeeType || undefined,
      Search: applied.search || undefined,
    });

  const { data: cashboxesData } = useGetCashboxOptionsQuery();

  const cashboxes = Array.isArray(cashboxesData)
    ? cashboxesData
    : (cashboxesData?.items ?? []);

  const { data: movementTypesData } = useGetCashMovementTypesQuery();

  const cashMovementTypes = Array.isArray(movementTypesData)
    ? movementTypesData
    : (movementTypesData?.items ?? []);

  const [recalculate, { isLoading: isRecalculating }] =
    useRecalculatePayrollEntryMutation();

  const [bulkDelete, { isLoading: isDeleting }] =
    useBulkDeletePayrollEntriesMutation();

  const rows = data?.items || [];

  // كل القيود بقت قابلة للتحديد والحذف - حتى المُرحّلة
  const selectableRows = rows;

  const setField = (key, value) => {
    setDraft((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSearch = () => {
    setApplied(draft);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
    setSelectedIds(new Set());
  };

  function toggleRow(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  function toggleAll() {
    const ids = selectableRows.map((row) => row.id);

    setSelectedIds((prev) => {
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));

      if (allSelected) {
        return new Set();
      }

      return new Set(ids);
    });
  }

  async function handleRecalculate(id) {
    try {
      await recalculate(id).unwrap();
      await refetch();
    } catch (error) {
      toastError(
        error?.data?.message ||
          error?.data?.title ||
          t("حدث خطأ أثناء إعادة احتساب المرتب"),
      );
    }
  }

  const [pendingBulkDelete, setPendingBulkDelete] = useState(null);

  function requestBulkDelete() {
    const ids = [...selectedIds];

    if (!ids.length) {
      toastError(t("حدد سجلاً واحدًا على الأقل للحذف"));
      return;
    }

    const selectedMovedCount = rows.filter(
      (row) => selectedIds.has(row.id) && isRowMoved(row),
    ).length;

    const message = selectedMovedCount
      ? t("تنبيه: من بين السجلات المحددة {0} سجل تم ترحيله بالفعل لحساب الموظف. هل أنت متأكد من حذف {1} سجل مرتب؟", { 0: selectedMovedCount, 1: ids.length })
      : t("هل أنت متأكد من حذف {0} سجل مرتب؟", { 0: ids.length });

    setPendingBulkDelete({ ids, message });
  }

  async function handleBulkDelete() {
    if (!pendingBulkDelete) return;

    const ids = pendingBulkDelete.ids;

    try {
      await bulkDelete({
        payrollEntryIds: ids,
      }).unwrap();

      toastSuccess(t("تم حذف {0} سجل مرتب بنجاح", { 0: ids.length }));

      setSelectedIds(new Set());

      if (rows.length === ids.length && page > 1) {
        setPage((current) => current - 1);
      } else {
        await refetch();
      }
    } catch (error) {
      toastError(
        error?.data?.message ||
          error?.data?.title ||
          t("حدث خطأ أثناء حذف قيود المرتبات"),
      );
    }
  }

  const allSelectableSelected =
    selectableRows.length > 0 &&
    selectableRows.every((row) => selectedIds.has(row.id));
  const {
    printList,
    printRef,
    paper,
    setPaper,
    orientation,
    setOrientation,
    margin,
    setMargin,
  } = usePayrollListPrint({
    title: t("تقرير-المرتبات"),
  });
  const [previewOpen, setPreviewOpen] = useState(false);

  // الطباعة بتحترم التحديد: لو في سجلات محددة بنطبعها هي بس،
  // وإلا بنطبع نفس الصفوف المفلترة اللي على الشاشة.
  const printRows = selectedIds.size
    ? rows.filter((row) => selectedIds.has(row.id))
    : rows;

  // نفس الأعمدة اللي في القالب، عشان الملف والورق يقولوا نفس الكلام
  const exportColumns = [
    { key: "employeeName", label: t("الموظف"), width: 22 },
    { key: "employeeCode", label: t("الكود"), width: 12 },
    { key: "employeeType", label: t("النوع"), width: 10 },
    { key: "workLocationName", label: t("مكان العمل"), width: 18 },
    { key: "period", label: t("الفترة"), width: 12 },
    { key: "bonus", label: t("الإضافات"), width: 12 },
    { key: "deduction", label: t("الخصومات"), width: 12 },
    { key: "grossSalary", label: t("الإجمالي"), width: 12 },
    { key: "netSalary", label: t("الصافي"), width: 12 },
  ];

  const handleExport = (format) => {
    if (!printRows.length) {
      toastError(t("لا توجد بيانات للتصدير"));
      return;
    }

    const exportRows = printRows.map((row) => ({
      ...row,
      period: row.month && row.year ? `${row.month}/${row.year}` : "—",
    }));

    const args = {
      rows: exportRows,
      columns: exportColumns,
      fileName: t("تقرير-المرتبات"),
    };

    if (format === "csv") exportRowsToCsv(args);
    else exportRowsToExcel({ ...args, sheetName: t("المرتبات") });
  };
  return (
    <div className="animate-fadeUp space-y-5" dir={getDir()}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900">{t("المرتبات")}</h1>

          <p className="text-xs text-ink-400 mt-1">
            {t("عرض ومتابعة قيود مرتبات الموظفين")}
          </p>
        </div>

        <PrintFiltersLine
        items={[
          { label: "من تاريخ", value: formatPrintDate(applied.startDate) },
          { label: "إلى تاريخ", value: formatPrintDate(applied.endDate) },
          { label: "بحث", value: applied.search },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            onClick={() => navigate("/dashboard/payroll/salaries/create")}
            className="h-9"
            disabled={isFiscalYearReadOnly}
          >
            <Plus size={14} />
            {t("قيود مرتبات جديدة")}
          </Button>

          <PrintButton onClick={() => {
              if (!rows.length) {
                toastError(t("لا توجد بيانات للطباعة"));
                return;
              }
              setPreviewOpen(true);
            }} title={t("لا توجد بيانات للطباعة")} />

          {selectedIds.size > 0 && (
            <>
              <Button
                onClick={() => setBulkMoveOpen(true)}
                className="h-9"
                disabled={isDeleting || isFiscalYearReadOnly}
              >
                <Send size={14} />
                {t("ترحيل المحدد (")}{selectedIds.size})
              </Button>

              <Button
                variant="outline"
                onClick={requestBulkDelete}
                disabled={isDeleting || isFiscalYearReadOnly}
                className="h-9 text-negative hover:text-negative"
              >
                {isDeleting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}

                {isDeleting
                  ? t("جارِ الحذف...")
                  : t("حذف المحدد ({0})", { 0: selectedIds.size })}
              </Button>
            </>
          )}

          <Button variant="outline" className="h-9" onClick={() => handleExport("xlsx")} title={t("تصدير Excel")} aria-label={t("تصدير Excel")}>
            <FileSpreadsheet size={14} />
            {t("تصدير Excel")}
          </Button>

          <Button variant="outline" className="h-9" onClick={() => handleExport("csv")} title={t("تصدير CSV")} aria-label={t("تصدير CSV")}>
            <FileDown size={14} />
            {t("تصدير CSV")}
          </Button>
        </div>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Input
            label={t("من تاريخ")}
            type="date"
            min={fiscalYear?.startDate}
            max={fiscalYear?.endDate}
            value={draft.startDate}
            onChange={(e) => setField("startDate", e.target.value)}
          />

          <Input
            label={t("إلى تاريخ")}
            type="date"
            min={fiscalYear?.startDate}
            max={fiscalYear?.endDate}
            value={draft.endDate}
            onChange={(e) => setField("endDate", e.target.value)}
          />

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("نوع الموظف")}
            </label>

            <CompactSelect
              options={employeeTypeOptions}
              value={draft.employeeType}
              onChange={(value) => setField("employeeType", value)}
              placeholder={t("كل الأنواع")}
            />
          </div>

          <Input
            label={t("بحث")}
            value={draft.search}
            onChange={(e) => setField("search", e.target.value)}
            placeholder={t("اسم الموظف أو الكود...")}
          />

          <div className="flex items-end gap-2">
            <Button onClick={handleSearch} className="h-9 flex-1">
              <Search size={14} />
              {t("بحث")}
            </Button>

            <Button variant="outline" onClick={handleReset} className="h-9" aria-label={t("مسح البحث")} title={t("مسح البحث")}>
              <RotateCcw size={14} />
            </Button>
          </div>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="rounded-2xl border border-negative/15 bg-negative/[0.03] px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink-900">
                {t("تم تحديد")} {selectedIds.size} {t("سجل")}
              </p>

              <p className="text-xs text-ink-400 mt-0.5">
                {t("يمكنك ترحيل أو حذف السجلات المحددة (حتى لو كان فيها سجلات مُرحّلة بالفعل)")}
              </p>
            </div>

            <Button
              variant="outline"
              onClick={() => setSelectedIds(new Set())}
              disabled={isDeleting}
              className="h-8"
            >
              <RotateCcw size={13} />
              {t("إلغاء التحديد")}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <LoadingTable />
      ) : isError ? (
        <ErrorState refetch={refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={t("لا توجد مرتبات")}
          description={t("لا توجد قيود مرتبات مطابقة للفلاتر الحالية")}
        />
      ) : (
        <>
          <div
            className={`
              overflow-x-auto custom-scroll
              rounded-2xl
              border border-ink-400/10
              bg-white
              shadow-card
              transition-opacity duration-200
              ${isFetching || isDeleting ? "opacity-60" : ""}
            `}
          >
            <table className="print-hide-actions cards-on-phone w-full text-start border-collapse min-w-[1200px]">
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="p-2.5 border-e border-ink-400/5 w-8">
                    <input
                      type="checkbox"
                      checked={allSelectableSelected}
                      onChange={toggleAll}
                      className="rounded border-ink-400/30"
                    />
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الموظف")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("النوع")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("مكان العمل")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الفترة")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الإضافات")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الخصومات")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الإجمالي")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الصافي")}
                  </th>

                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("حالة الترحيل")}
                  </th>

                  <th className="p-2.5 font-medium">{t("الإجراءات")}</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((row, index) => {
                  const isMoved = isRowMoved(row);

                  const isSelected = selectedIds.has(row.id);

                  return (
                    <tr
                      key={row.id}
                      className={`
                        border-b border-ink-400/5
                        last:border-0
                        transition-colors
                        animate-fadeUp
                        ${
                          isSelected
                            ? "bg-negative/[0.03]"
                            : "hover:bg-primary-50/30"
                        }
                      `}
                      style={{
                        animationDelay: `${Math.min(index, 12) * 25}ms`,
                      }}
                    >
                      <td className="p-2.5 border-e border-ink-400/5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(row.id)}
                          disabled={isDeleting}
                          className="rounded border-ink-400/30 disabled:opacity-30"
                        />
                      </td>

                      <td className="p-2.5 border-e border-ink-400/5">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/dashboard/payroll/salaries/${row.id}`)
                          }
                          className="
                            text-primary-600
                            hover:text-primary-700
                            hover:underline
                            text-sm
                            font-semibold
                            text-right
                          "
                        >
                          {row.employeeName}
                        </button>

                        {row.employeeCode && (
                          <div className="text-[0.6875rem] text-ink-400 mt-0.5">
                            {row.employeeCode}
                          </div>
                        )}
                      </td>

                      <td className="p-2.5 border-e border-ink-400/5">
                        <span className="text-xs text-ink-700">
                          {EMPLOYEE_TYPE[row.employeeType] ||
                            row.employeeType ||
                            "—"}
                        </span>
                      </td>

                      <td className="p-2.5 border-e border-ink-400/5">
                        <span className="text-xs text-ink-700">
                          {row.workPlaceStatus === "OutCompany"
                            ? t("خارج الشركة")
                            : t("داخل الشركة")}
                        </span>
                      </td>

                      <td className="p-2.5 num text-[0.75rem] border-e border-ink-400/5">
                        <div>{formatDate(row.startDate)}</div>
                        <div className="text-ink-400">{formatDate(row.endDate)}</div>
                      </td>

                      <td className="p-2.5 num text-positive text-[0.8125rem] border-e border-ink-400/5">
                        {fmtMoney(row.bonus)}
                      </td>

                      <td className="p-2.5 num text-negative text-[0.8125rem] border-e border-ink-400/5">
                        {fmtMoney(row.deduction)}
                      </td>

                      <td className="p-2.5 num font-medium text-[0.8125rem] border-e border-ink-400/5">
                        {fmtMoney(row.grossSalary)}
                      </td>

                      <td className="p-2.5 num font-bold text-[0.8125rem] border-e border-ink-400/5">
                        {fmtMoney(row.netSalary)}
                      </td>

                      <td className="p-2.5 border-e border-ink-400/5">
                        {isMoved ? (
                          <span className="inline-flex whitespace-nowrap rounded-md bg-primary-500/10 px-2 py-1 text-[0.6875rem] text-primary-500">
                            {t("مُرحّل")}
                          </span>
                        ) : (
                          <span className="inline-flex whitespace-nowrap rounded-md bg-amber-500/10 px-2 py-1 text-[0.6875rem] text-amber-600">
                            {t("لم يُرحّل")}
                          </span>
                        )}
                      </td>

                      <td className="p-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/dashboard/payroll/salaries/${row.id}`)
                            }
                            className="text-xs text-primary-600 hover:underline font-medium"
                          >
                            {t("التفاصيل")}
                          </button>

                          {!isMoved && !isFiscalYearReadOnly && (
                            <button
                              type="button"
                              onClick={() => setMoveModalRow(row)}
                              title={t("ترحيل الراتب لحساب الموظف")}
                              className="rounded-lg p-2 text-ink-400 transition hover:bg-primary-500/10 hover:text-primary-600"
                            >
                              <Send size={14} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRecalculate(row.id)}
                            disabled={isRecalculating || isFiscalYearReadOnly}
                            title={t("إعادة احتساب")}
                            className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-400/10 hover:text-ink-700 disabled:opacity-40"
                          >
                            <RotateCw
                              size={14}
                              className={isRecalculating ? "animate-spin" : ""}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {data?.totalCount > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              totalCount={data.totalCount}
              onPageChange={(value) => {
                setPage(value);
                setSelectedIds(new Set());
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
                setSelectedIds(new Set());
              }}
            />
          )}
        </>
      )}

      <MoveSalaryModal
        row={moveModalRow}
        cashboxes={cashboxes}
        cashMovementTypes={cashMovementTypes}
        onClose={() => setMoveModalRow(null)}
        onSaved={() => {
          setMoveModalRow(null);
          refetch();
        }}
      />

      <BulkMoveSalaryModal
        isOpen={bulkMoveOpen}
        payrollEntryIds={[...selectedIds]}
        cashboxes={cashboxes}
        cashMovementTypes={cashMovementTypes}
        onClose={() => setBulkMoveOpen(false)}
        onSaved={() => {
          setBulkMoveOpen(false);
          setSelectedIds(new Set());
          refetch();
        }}
      />
      <ConfirmModal
        isOpen={!!pendingBulkDelete}
        onClose={() => setPendingBulkDelete(null)}
        onConfirm={handleBulkDelete}
        message={pendingBulkDelete?.message ?? ""}
        confirmLabel={t("تأكيد الحذف")}
        isBusy={isDeleting}
      />

      <PrintPreviewDialog
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onPrint={printList}
        paper={paper}
        onPaperChange={setPaper}
        orientation={orientation}
        onOrientationChange={setOrientation}
        margin={margin}
        onMarginChange={setMargin}
        printRef={printRef}
        scopeNote={
          selectedIds.size
            ? t("طباعة السجلات المحددة ({0})", { 0: printRows.length })
            : t("طباعة كل السجلات ({0})", { 0: printRows.length })
        }
      >
        <PayrollListPrintTemplate rows={printRows} filters={applied} />
      </PrintPreviewDialog>
    </div>
  );
}

function toastSuccess(message) {
  toast.success(message);
}

function toastError(message) {
  toast.error(message);
}

function LoadingTable() {
  return <TableSkeleton rows={7} columns={4} />;
}

function ErrorState({ refetch }) {
  return (
    <div className="text-center py-14 border border-dashed border-negative/25 bg-negative/[0.02] rounded-2xl">
      <AlertCircle
        size={32}
        className="mx-auto text-negative/70 mb-3"
        strokeWidth={1.6}
      />

      <p className="text-ink-900 font-medium text-sm mb-1">
        {t("حدث خطأ في تحميل المرتبات")}
      </p>

      <button
        onClick={refetch}
        className="
          inline-flex
          items-center
          gap-2
          text-xs
          font-medium
          text-primary-500
          hover:text-primary-600
          bg-primary-50
          hover:bg-primary-100
          px-4
          py-2
          rounded-lg
          transition-colors
          mt-2
        "
      >
        <RefreshCw size={13} />
        {t("إعادة المحاولة")}
      </button>
    </div>
  );
}

