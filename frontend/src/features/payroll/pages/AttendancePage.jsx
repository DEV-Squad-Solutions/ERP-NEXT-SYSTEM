// features/payroll/pages/AttendancePage.jsx

import { useMemo, useState } from "react";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { toast } from "sonner";
import {
  Search,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  Eye,
  AlertCircle,
  RefreshCw,
  CalendarClock,
  CheckSquare,
  X,
  MapPin,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  useGetEmployeeAttendancesQuery,
  useGetEmployeeAttendancesSelectQuery,
  useDeleteEmployeeAttendanceMutation,
  useBulkDeleteEmployeeAttendancesMutation,
} from "../payrollApi";

import {
  attendanceStatusOptions,
  attendanceStatusBadge,
  ATTENDANCE_STATUS,
  ATTENDANCE_STATUS_VALUE,
} from "../payroll.constants";

import AttendanceFormModal from "../components/AttendanceFormModal";
import AttendanceDetailsModal from "../components/AttendanceDetailsModal";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import TableSkeleton from "../../../shared/components/ui/TableSkeleton";
import Pagination from "../../../shared/components/ui/Pagination";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import { formatPrintDate } from "../../../lib/printDate.js";
const emptyFilters = {
  employeeId: "",
  fromDate: "",
  toDate: "",
  status: "",
};

export default function AttendancePage() {
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();
  const navigate = useNavigate();

  const [draft, setDraft] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  useOnFiscalYearChange((fy) => {
    const fix = (f) => clampFilterDates(f, ["fromDate", "toDate"], fy);
    setDraft(fix);
    setApplied(fix);
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(20);

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState(null);

  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedAttendance, setSelectedAttendance] = useState(null);

  const [selectedIds, setSelectedIds] = useState([]);

  const { data: employeesData = [], isLoading: employeesLoading } =
    useGetEmployeeAttendancesSelectQuery();

  const { data, isLoading, isFetching, isError, refetch } =
    useGetEmployeeAttendancesQuery({
      PageNumber: page,
      PageSize: pageSize,
      EmployeeId: applied.employeeId || undefined,
      WorkDateFrom: applied.fromDate || undefined,
      WorkDateTo: applied.toDate || undefined,
      Status: applied.status || undefined,
    });

  const [deleteAttendance] = useDeleteEmployeeAttendanceMutation();

  const [bulkDeleteAttendances, { isLoading: isBulkDeleting }] =
    useBulkDeleteEmployeeAttendancesMutation();

  const employees = useMemo(() => {
    if (!Array.isArray(employeesData)) {
      return [];
    }

    return employeesData
      .filter((employee) => employee?.id !== null && employee?.id !== undefined)
      .map((employee) => ({
        id: Number(employee.id),
        name: employee.name || t("موظف #{0}", { 0: employee.id }),
      }));
  }, [employeesData]);

  const employeeOptions = useMemo(
    () =>
      asList(employees).map((employee) => ({
        value: String(employee.id),
        label: employee.name,
      })),
    [employees],
  );

  const setField = (key, value) => {
    setDraft((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSearch = () => {
    setApplied(draft);
    setPage(1);
    setSelectedIds([]);
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
    setSelectedIds([]);
  };

  const openDetails = (row) => {
    setSelectedAttendance(row);
    setShowDetailsModal(true);
  };

  const closeDetails = () => {
    setShowDetailsModal(false);
    setSelectedAttendance(null);
  };

  const openEmployeeDetails = (row) => {
    if (row?.employeeId === null || row?.employeeId === undefined) {
      return;
    }

    navigate(`/dashboard/payroll/employees/${row.employeeId}`);
  };

  const openEdit = (row) => {
    setEditingAttendance(row);
    setShowFormModal(true);
  };

  const closeEdit = () => {
    setShowFormModal(false);
    setEditingAttendance(null);
  };

  const handleFormSaved = async () => {
    closeEdit();

    try {
      await refetch();
    } catch (error) {
      console.error("Attendance refetch error:", error);
    }
  };

  const handleDelete = (row) => {
    toast(t("حذف سجل حضور \"{0}\"؟", { 0: row.employeeName }), {
      description: t("الإجراء ده لا يمكن التراجع عنه"),
      action: {
        label: t("تأكيد الحذف"),
        onClick: async () => {
          try {
            await deleteAttendance(row.id).unwrap();

            toast.success(t("تم حذف سجل الحضور بنجاح"));

            await refetch();
          } catch (error) {
            console.error("Delete attendance error:", error);

            toast.error(t("حصل خطأ أثناء الحذف، حاول تاني"));
          }
        },
      },
      cancel: {
        label: t("إلغاء"),
      },
      duration: 6000,
    });
  };

  const handleBulkDelete = () => {
    if (!selectedIds.length) {
      return;
    }

    toast(t("حذف {0} سجل حضور؟", { 0: selectedIds.length }), {
      description: t("الإجراء ده لا يمكن التراجع عنه"),
      action: {
        label: t("تأكيد الحذف"),
        onClick: async () => {
          try {
            await bulkDeleteAttendances(selectedIds).unwrap();

            toast.success(t("تم حذف {0} سجل حضور بنجاح", { 0: selectedIds.length }));

            setSelectedIds([]);

            await refetch();
          } catch (error) {
            console.error("Bulk delete attendance error:", error);

            toast.error(t("حصل خطأ أثناء الحذف الجماعي، حاول تاني"));
          }
        },
      },
      cancel: {
        label: t("إلغاء"),
      },
      duration: 6000,
    });
  };

  const toggleRow = (id) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const rows = data?.items || [];

  const toggleAllOnPage = () => {
    const pageIds = rows.map((row) => row.id);

    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

    if (allSelected) {
      setSelectedIds((current) =>
        current.filter((id) => !pageIds.includes(id)),
      );
    } else {
      setSelectedIds((current) =>
        Array.from(new Set([...current, ...pageIds])),
      );
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const allOnPageSelected =
    rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));

  const summary = useMemo(() => {
    const workDays = rows.length;

    const present = rows.filter(
      (row) =>
        row.status === "Present" ||
        row.status === ATTENDANCE_STATUS_VALUE.Present,
    ).length;

    const absent = rows.filter(
      (row) =>
        row.status === "Absent" ||
        row.status === ATTENDANCE_STATUS_VALUE.Absent,
    ).length;

    return {
      workDays,
      present,
      absent,
    };
  }, [rows]);

  const normalizeRowStatus = (status) => {
    if (
      status === "Present" ||
      status === ATTENDANCE_STATUS_VALUE.Present ||
      status === 1 ||
      status === "1"
    ) {
      return "Present";
    }

    if (
      status === "Absent" ||
      status === ATTENDANCE_STATUS_VALUE.Absent ||
      status === 0 ||
      status === "0"
    ) {
      return "Absent";
    }

    return status;
  };

  const getStatusLabel = (status) => {
    const normalizedStatus = normalizeRowStatus(status);

    return (
      ATTENDANCE_STATUS[normalizedStatus] || normalizedStatus || t("غير محدد")
    );
  };

  const getStatusBadge = (status) => {
    const normalizedStatus = normalizeRowStatus(status);

    return (
      attendanceStatusBadge[normalizedStatus] || "text-ink-400 bg-ink-400/10"
    );
  };

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-900">
            {t("الحضور والانصراف")}
          </h1>

          <p className="mt-1 text-sm text-ink-400">
            {t("متابعة حضور وانصراف الموظفين")}
          </p>
        </div>

        <div className="print:hidden">
          <Button
            onClick={() => navigate("/dashboard/payroll/attendance")}
            disabled={isFiscalYearReadOnly}
          >
            <Plus size={16} />
            {t("تسجيل حضور")}
          </Button>
        </div>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <SummaryCard label={t("أيام العمل")} value={summary.workDays} />

        <SummaryCard
          label={t("أيام الحضور")}
          value={summary.present}
          tone="positive"
        />

        <SummaryCard
          label={t("أيام الغياب")}
          value={summary.absent}
          tone="negative"
        />
      </div>

      <PrintFiltersLine
        items={[
          {
            label: "الموظف",
            value:
              employeeOptions.find((o) => o.value === String(applied.employeeId))
                ?.label || "",
          },
          { label: "من تاريخ", value: formatPrintDate(applied.fromDate) },
          { label: "إلى تاريخ", value: formatPrintDate(applied.toDate) },
          {
            label: "الحالة",
            value:
              applied.status === "Present" || applied.status === "1"
                ? t("حاضر")
                : applied.status === "Absent" || applied.status === "0"
                  ? t("غائب")
                  : "",
          },
        ]}
      />

      <div className="rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card print:hidden">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("الموظف")}
            </label>

            <CompactSelect
              options={employeeOptions}
              value={draft.employeeId}
              onChange={(value) => setField("employeeId", value)}
              placeholder={
                employeesLoading ? t("جاري تحميل الموظفين...") : t("كل الموظفين")
              }
              isDisabled={employeesLoading}
            />
          </div>

          <Input
            label={t("من تاريخ")}
            type="date"
            min={fiscalYear?.startDate}
            max={fiscalYear?.endDate}
            value={draft.fromDate}
            onChange={(event) => setField("fromDate", event.target.value)}
          />

          <Input
            label={t("إلى تاريخ")}
            type="date"
            min={fiscalYear?.startDate}
            max={fiscalYear?.endDate}
            value={draft.toDate}
            onChange={(event) => setField("toDate", event.target.value)}
          />

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("الحالة")}
            </label>

            <CompactSelect
              options={attendanceStatusOptions}
              value={draft.status}
              onChange={(value) => setField("status", value)}
              placeholder={t("الكل")}
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button onClick={handleSearch} className="h-9">
            <Search size={14} />
            {t("بحث")}
          </Button>

          <Button variant="outline" onClick={handleReset} className="h-9">
            <RotateCcw size={14} />
            {t("تصفير")}
          </Button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-primary-500/15 bg-primary-50/40 px-4 py-2.5">
          <div className="flex items-center gap-2 print:hidden">
            <CheckSquare size={16} className="text-primary-600" />

            <p className="text-sm text-ink-900">
              {t("تم تحديد")}{" "}
              <strong className="text-primary-600">{selectedIds.length}</strong>{" "}
              {t("سجل")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="h-8"
              onClick={clearSelection}
              disabled={isBulkDeleting}
            >
              <X size={13} />
              {t("إلغاء التحديد")}
            </Button>

            <Button
              variant="danger"
              className="h-8"
              onClick={handleBulkDelete}
              disabled={isBulkDeleting || isFiscalYearReadOnly}
            >
              <Trash2 size={13} />

              {isBulkDeleting ? t("جارِ الحذف...") : t("حذف المحدد")}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <TableSkeleton rows={6} columns={3} />
      ) : isError ? (
        <div className="rounded-2xl border border-dashed border-negative/25 bg-negative/[0.02] py-14 text-center">
          <AlertCircle
            size={32}
            className="mx-auto mb-3 text-negative/70"
            strokeWidth={1.6}
          />

          <p className="mb-1 text-sm font-medium text-ink-900">
            {t("حدث خطأ في تحميل بيانات الحضور")}
          </p>

          <button
            onClick={refetch}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-4 py-2 text-xs font-medium text-primary-500 transition-colors hover:bg-primary-100 hover:text-primary-600"
          >
            <RefreshCw size={13} />
            {t("إعادة المحاولة")}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ink-400/5">
            <CalendarClock
              size={24}
              className="text-ink-400/50"
              strokeWidth={1.6}
            />
          </div>

          <p className="mb-1 text-sm font-medium text-ink-900">
            {t("لا توجد سجلات حضور")}
          </p>

          <p className="text-xs text-ink-400">
            {t("جرّب تعديل الفلاتر أو سجّل حضور اليوم")}
          </p>
        </div>
      ) : (
        <>
          <div className={`space-y-3 sm:hidden ${isFetching ? "opacity-60" : ""}`}>
            {rows.map((row) => {
              const st = normalizeRowStatus(row.status);
              return (
                <div key={`m-${row.id}`} className="rounded-xl border border-ink-200 bg-white p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openEmployeeDetails(row)}
                        className="block max-w-full truncate text-start text-sm font-semibold text-primary-600"
                      >
                        {row.employeeName || t("موظف #{0}", { 0: row.employeeId })}
                      </button>
                      <p className="num text-[0.6875rem] text-ink-400">#{row.employeeId} · {row.workDate ? formatDate(row.workDate) : "—"}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${getStatusBadge(st)}`}>
                      {getStatusLabel(st)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-ink-50 px-1 py-2">
                      <p className="text-[0.625rem] text-ink-400">{t("وقت الحضور")}</p>
                      <p className="num text-[0.8125rem] font-medium text-ink-800">{row.checkIn || "—"}</p>
                    </div>
                    <div className="rounded-lg bg-ink-50 px-1 py-2">
                      <p className="text-[0.625rem] text-ink-400">{t("وقت الانصراف")}</p>
                      <p className="num text-[0.8125rem] font-medium text-ink-800">{row.checkOut || "—"}</p>
                    </div>
                    <div className="rounded-lg bg-ink-50 px-1 py-2">
                      <p className="text-[0.625rem] text-ink-400">{t("عدد الساعات")}</p>
                      <p className="num text-[0.8125rem] font-medium text-ink-800">{row.workHours || "—"}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-600">
                    <span className="min-w-0 truncate">{row.workLocation || t("غير محدد")}{row.notes ? ` · ${row.notes}` : ""}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => openDetails(row)} className="rounded-lg p-2 text-ink-500 hover:bg-primary-50" title={t("تفاصيل السجل")}><Eye size={16} /></button>
                      {!isFiscalYearReadOnly && (
                        <>
                          <button type="button" onClick={() => openEdit(row)} className="rounded-lg p-2 text-ink-500 hover:bg-primary-50" title={t("تعديل")}><Pencil size={16} /></button>
                          <button type="button" onClick={() => handleDelete(row)} className="rounded-lg p-2 text-ink-500 hover:bg-negative/10 hover:text-negative" title={t("حذف")}><Trash2 size={16} /></button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div
            className={`hidden sm:block overflow-x-auto rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity duration-200 ${
              isFetching ? "opacity-60" : ""
            }`}
          >
            <table className="print-hide-actions w-full min-w-[1120px] border-collapse text-start">
              <thead>
                <tr className="border-b border-ink-400/10 bg-ink-400/5 text-xs text-ink-400">
                  <th className="w-10 border-e border-ink-400/5 p-2.5">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAllOnPage}
                      className="accent-primary-500"
                    />
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("الموظف")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("التاريخ")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("مكان العمل")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("وقت الحضور")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("وقت الانصراف")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("عدد الساعات")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("الحالة")}
                  </th>

                  <th className="border-e border-ink-400/5 p-2.5 font-medium">
                    {t("ملاحظات")}
                  </th>

                  <th className="p-2.5 font-medium">{t("الإجراءات")}</th>
                </tr>
              </thead>

              <tbody>
                {rows.map((row, index) => {
                  const selected = selectedIds.includes(row.id);

                  const normalizedStatus = normalizeRowStatus(row.status);

                  return (
                    <tr
                      key={row.id}
                      className={`animate-fadeUp border-b border-ink-400/5 transition-colors last:border-0 ${
                        selected ? "bg-primary-50/40" : "hover:bg-primary-50/30"
                      }`}
                      style={{
                        animationDelay: `${Math.min(index, 12) * 25}ms`,
                      }}
                    >
                      <td className="border-e border-ink-400/5 p-2.5">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleRow(row.id)}
                          className="accent-primary-500"
                        />
                      </td>

                      <td className="border-e border-ink-400/5 p-2.5">
                        <button
                          type="button"
                          onClick={() => openEmployeeDetails(row)}
                          className="text-start text-sm font-medium text-primary-600 underline-offset-2 transition-colors hover:text-primary-700 hover:underline"
                          title={t("عرض تفاصيل الموظف")}
                        >
                          {row.employeeName || t("موظف #{0}", { 0: row.employeeId })}
                        </button>

                        <p className="num mt-0.5 text-[0.625rem] text-ink-400">
                          #{row.employeeId}
                        </p>
                      </td>

                      <td className="num border-e border-ink-400/5 p-2.5 text-[0.8125rem]">
                        {row.workDate ? formatDate(row.workDate) : "—"}
                      </td>

                      <td className="border-e border-ink-400/5 p-2.5">
                        {row.workLocation ? (
                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-ink-400/5 px-2 py-1">
                            <MapPin
                              size={13}
                              className="shrink-0 text-primary-500"
                            />

                            <span className="whitespace-nowrap text-xs font-medium text-ink-700">
                              {row.workLocation}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-ink-400">{t("غير محدد")}</span>
                        )}
                      </td>

                      <td className="num border-e border-ink-400/5 p-2.5 text-[0.8125rem]">
                        {row.checkIn || "—"}
                      </td>

                      <td className="num border-e border-ink-400/5 p-2.5 text-[0.8125rem]">
                        {row.checkOut || "—"}
                      </td>

                      <td className="num border-e border-ink-400/5 p-2.5 text-[0.8125rem]">
                        {row.workHours || "—"}
                      </td>

                      <td className="border-e border-ink-400/5 p-2.5">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${getStatusBadge(
                            normalizedStatus,
                          )}`}
                        >
                          {getStatusLabel(normalizedStatus)}
                        </span>
                      </td>

                      <td className="max-w-[160px] truncate border-e border-ink-400/5 p-2.5 text-xs text-ink-600">
                        {row.notes || "—"}
                      </td>

                      <td className="p-2.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetails(row)}
                            className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-primary-50 hover:text-primary-600"
                            title={t("تفاصيل السجل")}
                          >
                            <Eye size={15} />
                          </button>

                          {!isFiscalYearReadOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(row)}
                                className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-primary-50 hover:text-primary-600"
                                title={t("تعديل")}
                              >
                                <Pencil size={15} />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDelete(row)}
                                className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-negative/10 hover:text-negative"
                                title={t("حذف")}
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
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
              onPageChange={(nextPage) => {
                setPage(nextPage);
                setSelectedIds([]);
              }}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
                setSelectedIds([]);
              }}
            />
          )}
        </>
      )}

      <AttendanceDetailsModal
        isOpen={showDetailsModal}
        onClose={closeDetails}
        attendance={selectedAttendance}
      />

      <AttendanceFormModal
        isOpen={showFormModal}
        onClose={closeEdit}
        attendance={editingAttendance}
        onSaved={handleFormSaved}
      />
    </div>
  );
}

function SummaryCard({ label, value, tone }) {
  return (
    <div className="rounded-2xl border border-ink-400/10 bg-white p-3 shadow-card sm:p-3.5">
      <p className="mb-1 text-xs text-ink-400">{label}</p>

      <p
        className={`num text-lg font-bold ${
          tone === "positive"
            ? "text-positive"
            : tone === "negative"
              ? "text-negative"
              : "text-ink-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
