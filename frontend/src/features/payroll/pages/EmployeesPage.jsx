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
import Pagination from "../../../shared/components/ui/Pagination";

import { t } from "../../../i18n";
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
          <h2 className="font-display text-2xl font-bold text-ink-900">
            {t("الموظفين")}
          </h2>
          <p className="text-sm text-ink-400 mt-1">
            {t("إدارة بيانات الموظفين والأجور")}
          </p>
        </div>
        <Button onClick={openAddModal}>
          <Plus size={16} />
          {t("إضافة موظف")}
        </Button>
      </div>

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
      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4">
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
            <Button variant="outline" onClick={handleReset} className="h-9">
              <RotateCcw size={14} />
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowAdvanced((s) => !s)}
              className="h-9"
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
        <div className="rounded-2xl border border-ink-400/10 bg-white shadow-card overflow-hidden">
          <div className="h-10 bg-ink-900/[0.03] border-b border-ink-400/10" />
          <div className="divide-y divide-ink-400/5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-3 py-3">
                <div className="h-3.5 w-16 rounded bg-ink-400/10 animate-pulse" />
                <div className="h-3.5 w-32 rounded bg-ink-400/10 animate-pulse" />
                <div className="h-3.5 w-24 rounded bg-ink-400/10 animate-pulse" />
                <div className="h-3.5 w-20 rounded bg-ink-400/10 animate-pulse" />
                <div className="h-3.5 w-16 rounded bg-ink-400/10 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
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
        <div className="text-center py-16 border border-dashed border-ink-400/20 rounded-2xl">
          <div className="w-14 h-14 rounded-full bg-ink-400/5 flex items-center justify-center mx-auto mb-3">
            <Users size={24} className="text-ink-400/50" strokeWidth={1.6} />
          </div>
          <p className="text-ink-900 font-medium text-sm mb-1">
            {t("لا يوجد موظفين")}
          </p>
          <p className="text-xs text-ink-400 mb-4">
            {t("جرّب تعديل الفلاتر أو أضف موظف جديد")}
          </p>
          <Button onClick={openAddModal} variant="outline">
            <Plus size={14} />
            {t("إضافة موظف")}
          </Button>
        </div>
      ) : (
        <>
          <div
            className={`overflow-x-auto custom-scroll rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity duration-200 ${isFetching ? "opacity-60" : ""}`}
          >
            <table className="cards-on-phone w-full text-start border-collapse min-w-[1100px]">
              <thead>
                <tr className="bg-ink-900/[0.03] text-ink-400 text-[0.6875rem]">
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
                {employees.map((emp, idx) => (
                  <tr
                    key={emp.id}
                    className="border-b border-ink-400/5 last:border-0 hover:bg-primary-50/30 transition-colors animate-fadeUp"
                    style={{ animationDelay: `${Math.min(idx, 12) * 25}ms` }}
                  >
                    <td className="p-2.5 num text-ink-600 text-[0.8125rem] border-e border-ink-400/5">
                      {emp.code}
                    </td>
                    <td className="p-2.5 border-e border-ink-400/5">
                      <button
                        onClick={() =>
                          navigate(`/dashboard/payroll/employees/${emp.id}`)
                        }
                        className="text-primary-600 hover:text-primary-700 hover:underline text-sm font-medium transition-colors"
                      >
                        {emp.name}
                      </button>
                    </td>
                    <td className="p-2.5 text-ink-700 text-xs border-e border-ink-400/5">
                      {emp.jobTitle}
                    </td>
                    <td className="p-2.5 border-e border-ink-400/5">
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
                    <td className="p-2.5 border-e border-ink-400/5">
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
                    <td className="p-2.5 border-e border-ink-400/5">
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
                    <td className="p-2.5 num text-ink-900 text-[0.8125rem] border-e border-ink-400/5">
                      {fmtMoney(emp.salary)}
                    </td>
                    <td className="p-2.5 border-e border-ink-400/5">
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
                    <td className="p-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            navigate(`/dashboard/payroll/employees/${emp.id}`)
                          }
                          className="p-1.5 rounded-lg text-ink-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          title={t("عرض")}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => openEditModal(emp)}
                          className="p-1.5 rounded-lg text-ink-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                          title={t("تعديل")}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(emp)}
                          className="p-1.5 rounded-lg text-ink-400 hover:text-negative hover:bg-negative/10 transition-colors"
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
