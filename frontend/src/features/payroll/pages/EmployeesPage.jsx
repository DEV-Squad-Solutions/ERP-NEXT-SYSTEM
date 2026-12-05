// features/payroll/pages/EmployeesPage.jsx

import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Search,
  RotateCcw,
  Plus,
  Eye,
  Pencil,
  Trash2,
  AlertCircle,
  RefreshCw,
  Users,
  SlidersHorizontal,
  ChevronDown,
  Phone,
  MapPin,
} from "lucide-react";
import { useGetEmployeesQuery, useDeleteEmployeeMutation } from "../payrollApi";
import {
  employeeTypeOptions,
  employeeStatusOptions,
  workPlaceStatusOptions,
  fmtMoney,
} from "../payroll.constants";
import EmployeeFormModal from "../components/EmployeeFormModal";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import TableSkeleton from "../../../shared/components/ui/TableSkeleton";
import Pagination from "../../../shared/components/ui/Pagination";

import { t } from "../../../i18n";
import { EmptyState } from "../../../shared/components/ui/StateBlock";
import { asList } from "../../../lib/asList.js";
import PrintFiltersLine, { formatPrintDate } from "../../../shared/components/layout/PrintFiltersLine";
const emptyFilters = {
  search: "",
  employeeType: "",
  isActive: "",
  workPlaceStatus: "",
  minSalary: "",
  maxSalary: "",
};

export default function EmployeesPage() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetEmployeesQuery({
      PageNumber: page,
      PageSize: pageSize,
      Search: applied.search || undefined,
      EmployeeType: applied.employeeType || undefined,
      IsActive:
        applied.isActive === "" ? undefined : applied.isActive === "true",
      WorkPlaceStatus: applied.workPlaceStatus || undefined,
      MinSalary: applied.minSalary || undefined,
      MaxSalary: applied.maxSalary || undefined,
    });

  const [deleteEmployee] = useDeleteEmployeeMutation();

  const setField = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const handleSearch = () => {
    setApplied(draft);
    setPage(1);
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const openAddModal = () => {
    setEditingEmployee(null);
    setShowFormModal(true);
  };

  const openEditModal = (employee) => {
    setEditingEmployee(employee);
    setShowFormModal(true);
  };

  const handleDelete = (employee) => {
    toast(t("حذف \"{0}\"؟", { 0: employee.name }), {
      description: t("الإجراء ده لا يمكن التراجع عنه"),
      action: {
        label: t("تأكيد الحذف"),
        onClick: async () => {
          try {
            await deleteEmployee(employee.id).unwrap();
            toast.success(t("تم الحذف بنجاح"));
          } catch {}
        },
      },
      cancel: { label: t("إلغاء") },
      duration: 6000,
    });
  };

  const activeFiltersCount = useMemo(
    () =>
      Object.values(applied).filter((v) => v !== "" && v !== undefined).length,
    [applied],
  );

  const employees = data?.employees || [];

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="sr-only print:not-sr-only print:mb-1 print:font-display print:text-2xl print:font-bold print:text-ink-900">{t("الموظفين")}</h1>
          <p className="text-sm text-ink-400 mt-1">
            {t("إدارة بيانات الموظفين والأجور")}
          </p>
        </div>
        <div className="print:hidden">
          <Button onClick={openAddModal}>
            <Plus size={16} />
            {t("إضافة موظف")}
          </Button>
        </div>
      </div>

      <PrintFiltersLine
        items={[
          { label: "بحث", value: applied.search },
          {
            label: "نوع الموظف",
            value:
              applied.employeeType === "Daily"
                ? t("يومي")
                : applied.employeeType === "Monthly"
                  ? t("شهري")
                  : "",
          },
          {
            label: "الحالة",
            value:
              applied.isActive === "true"
                ? t("نشط")
                : applied.isActive === "false"
                  ? t("غير نشط")
                  : "",
          },
        ]}
      />

      {data?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
            <p className="text-xs text-ink-400 mb-1">{t("الموظفين الشهريين")}</p>
            <p className="text-lg font-bold num text-ink-900">
              {data.summary.totalMonthlyEmployees}
            </p>
          </div>
          <div className="rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
            <p className="text-xs text-ink-400 mb-1">{t("الموظفين اليوميين")}</p>
            <p className="text-lg font-bold num text-ink-900">
              {data.summary.totalDailyEmployees}
            </p>
          </div>
          <div className="rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
            <p className="text-xs text-ink-400 mb-1">{t("نشطين")}</p>
            <p className="text-lg font-bold num text-emerald-700">
              {data.summary.totalActiveEmployees}
            </p>
          </div>
          <div className="rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
            <p className="text-xs text-ink-400 mb-1">{t("غير نشطين")}</p>
            <p className="text-lg font-bold num error-text">
              {data.summary.totalInactiveEmployees}
            </p>
          </div>
        </div>
      )}

      {/* الفلاتر - بسيطة في الأساس + فلاتر متقدمة قابلة للطي */}
      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 print:hidden">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              value={draft.search}
              onChange={(e) => setField("search", e.target.value)}
              placeholder={t("ابحث بالاسم أو الرقم...")}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
          </div>
          <div className="w-full sm:w-40">
            <CompactSelect
              options={employeeTypeOptions}
              value={draft.employeeType}
              onChange={(val) => setField("employeeType", val)}
              placeholder={t("نوع الأجر")}
            />
          </div>
          <div className="w-full sm:w-36">
            <CompactSelect
              options={employeeStatusOptions}
              value={draft.isActive}
              onChange={(val) => setField("isActive", val)}
              placeholder={t("الحالة")}
            />
          </div>
          <div className="flex gap-2 shrink-0">
            <Button onClick={handleSearch} className="h-9">
              <Search size={14} />
              {t("بحث")}
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              className="h-9"
              aria-label={t("مسح الفلاتر")}
              title={t("مسح الفلاتر")}
            >
              <RotateCcw size={14} />
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowAdvanced((s) => !s)}
              className="h-9"
              aria-label={t("فلاتر متقدمة")}
              aria-expanded={showAdvanced}
              title={t("فلاتر متقدمة")}
            >
              <SlidersHorizontal size={14} />
              <ChevronDown
                size={13}
                className={`transition-transform ${showAdvanced ? "rotate-180" : ""}`}
              />
            </Button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-ink-400/10">
            <div>
              <label className="block text-xs font-medium text-ink-400 mb-1">
                {t("مكان العمل")}
              </label>
              <CompactSelect
                options={workPlaceStatusOptions}
                value={draft.workPlaceStatus}
                onChange={(val) => setField("workPlaceStatus", val)}
                placeholder={t("الكل")}
              />
            </div>
            <Input
              label={t("أقل راتب")}
              type="number"
              value={draft.minSalary}
              onChange={(e) => setField("minSalary", e.target.value)}
            />
            <Input
              label={t("أعلى راتب")}
              type="number"
              value={draft.maxSalary}
              onChange={(e) => setField("maxSalary", e.target.value)}
            />
          </div>
        )}

        {activeFiltersCount > 0 && (
          <p className="text-[0.6875rem] text-ink-400 mt-2">
            {activeFiltersCount} {t("فلتر مفعّل")}
          </p>
        )}
      </div>

      {/* الجدول */}
      {isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : isError ? (
        <div className="text-center py-14 border border-dashed border-negative/25 bg-negative/[0.02] rounded-2xl">
          <AlertCircle
            size={32}
            className="mx-auto text-negative/70 mb-3"
            strokeWidth={1.6}
          />
          <p className="text-ink-900 font-medium text-sm mb-1">
            {t("حدث خطأ في تحميل بيانات الموظفين")}
          </p>
          <button
            onClick={refetch}
            className="inline-flex items-center gap-2 text-xs font-medium text-primary-500 hover:text-primary-600 bg-primary-50 hover:bg-primary-100 px-4 py-2 rounded-lg transition-colors mt-2"
          >
            <RefreshCw size={13} />
            {t("إعادة المحاولة")}
          </button>
        </div>
      ) : employees.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t("لا يوجد موظفين")}
          description={t("جرّب تعديل الفلاتر أو أضف موظف جديد")}
        >
          <Button onClick={openAddModal} variant="outline">
            <Plus size={14} />
            {t("إضافة موظف")}
          </Button>
        </EmptyState>
      ) : (
        <>
          <div
            className={`overflow-x-auto custom-scroll rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity duration-200 ${isFetching ? "opacity-60" : ""}`}
          >
            <table className="print-hide-actions cards-on-phone w-full text-start border-collapse min-w-[1100px]">
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("رقم الموظف")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الموظف")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الوظيفة")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("التواصل")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("مكان العمل")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("نوع الأجر")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الراتب الأساسي")}
                  </th>
                  <th className="p-2.5 font-medium border-e border-ink-400/5">
                    {t("الحالة")}
                  </th>
                  <th className="p-2.5 font-medium">{t("الإجراءات")}</th>
                </tr>
              </thead>
              <tbody>
                {asList(employees).map((emp, idx) => (
                  <tr
                    key={emp.id}
                    className="border-b border-ink-400/5 last:border-0 hover:bg-primary-50/30 transition-colors animate-fadeUp"
                    style={{ animationDelay: `${Math.min(idx, 12) * 25}ms` }}
                  >
                    <td data-label={t("رقم الموظف")} className="p-2.5 num text-ink-600 text-[0.8125rem] border-e border-ink-400/5">
                      {emp.code}
                    </td>
                    <td data-label={t("الموظف")} className="p-2.5 border-e border-ink-400/5">
                      <button
                        onClick={() =>
                          navigate(`/dashboard/payroll/employees/${emp.id}`)
                        }
                        className="-my-1.5 py-1.5 text-primary-600 hover:text-primary-700 hover:underline text-sm font-medium transition-colors"
                      >
                        {emp.name}
                      </button>
                    </td>
                    <td data-label={t("الوظيفة")} className="p-2.5 text-ink-700 text-xs border-e border-ink-400/5">
                      {emp.jobTitle}
                    </td>
                    <td data-label={t("التواصل")} className="p-2.5 border-e border-ink-400/5">
                      <div className="flex flex-col gap-0.5 text-[0.6875rem] text-ink-400">
                        {emp.phoneNumber && (
                          <span className="flex items-center gap-1 num">
                            <Phone size={11} />
                            {emp.phoneNumber}
                          </span>
                        )}
                        {emp.email && <span>{emp.email}</span>}
                        {!emp.phoneNumber && !emp.email && "—"}
                      </div>
                    </td>
                    <td data-label={t("مكان العمل")} className="p-2.5 border-e border-ink-400/5">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-ink-700">
                          {emp.workPlaceStatus === "OutCompany"
                            ? t("خارج الشركة")
                            : t("داخل الشركة")}
                        </span>
                        {emp.placeName && (
                          <span className="flex items-center gap-1 text-[0.6875rem] text-ink-400">
                            <MapPin size={11} />
                            {emp.placeName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label={t("نوع الأجر")} className="p-2.5 border-e border-ink-400/5">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-ink-700">
                          {emp.employeeType === "Daily" ? t("يومي") : t("شهري")}
                        </span>
                        {emp.employeeType === "Monthly" &&
                          emp.requiredWorkingDaysPerMonth > 0 && (
                            <span className="text-[0.6875rem] text-ink-400 num">
                              {emp.requiredWorkingDaysPerMonth} {t("يوم/شهر")}
                            </span>
                          )}
                      </div>
                    </td>
                    <td data-label={t("الراتب الأساسي")} className="p-2.5 num text-ink-900 text-[0.8125rem] border-e border-ink-400/5">
                      {fmtMoney(emp.salary)}
                    </td>
                    <td data-label={t("الحالة")} className="p-2.5 border-e border-ink-400/5">
                      <span
                        className={
                          emp.isActive
                            ? "inline-block text-emerald-700 text-xs font-semibold bg-emerald-700/10 px-2 py-0.5 rounded-full"
                            : "inline-block text-red-500 text-xs font-semibold bg-red-500/10 px-2 py-0.5 rounded-full"
                        }
                      >
                        {emp.isActive ? t("نشط") : t("غير نشط")}
                      </span>
                    </td>
                    <td data-wide className="p-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            navigate(`/dashboard/payroll/employees/${emp.id}`)
                          }
                          className="p-2 rounded-lg text-ink-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          title={t("عرض")}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => openEditModal(emp)}
                          className="p-2 rounded-lg text-ink-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          title={t("تعديل")}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(emp)}
                          className="p-2 rounded-lg text-ink-400 hover:text-negative hover:bg-negative/10 transition-colors"
                          title={t("حذف")}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data?.totalCount > 0 && (
            <Pagination
              page={page}
              pageSize={pageSize}
              totalCount={data.totalCount}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </>
      )}

      <EmployeeFormModal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        employee={editingEmployee}
      />
    </div>
  );
}
