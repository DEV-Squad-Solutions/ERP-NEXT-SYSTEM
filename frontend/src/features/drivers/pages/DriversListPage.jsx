import PrintButton from "../../../shared/components/ui/PrintButton";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  SlidersHorizontal,
  RotateCcw,
  Pencil,
  Trash2,
} from "lucide-react";
import { useGetDriversQuery, useDeleteDriverMutation } from "../driversApi";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";
import { useInvoiceListPrint } from "../../../shared/hooks/useInvoiceListPrint";
import DriverListPrintTemplate from "../../../shared/components/print/DriverListPrintTemplate";
import QuickAddDriverModal from "../components/QuickAddDriverModal";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
export default function DriversListPage() {
  const navigate = useNavigate();
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [filters, setFilters] = useState({
    search: "",
    code: "",
    licenseNumber: "",
    isActive: "",
    hasExpiredLicense: "",
  });

  const { data, isLoading, isFetching, isError, refetch } = useGetDriversQuery({
    PageNumber: page,
    PageSize: pageSize,
    Search: filters.search || undefined,
    Code: filters.code || undefined,
    LicenseNumber: filters.licenseNumber || undefined,
    IsActive: filters.isActive === "" ? undefined : filters.isActive === "true",
    HasExpiredLicense:
      filters.hasExpiredLicense === ""
        ? undefined
        : filters.hasExpiredLicense === "true",
  });

  const drivers = data?.items ?? [];
  const [deleteDriver] = useDeleteDriverMutation();

  const handleChange = (key) => (e) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({
      search: "",
      code: "",
      licenseNumber: "",
      isActive: "",
      hasExpiredLicense: "",
    });
    setPage(1);
  };

  const hasActiveFilters =
    filters.search ||
    filters.code ||
    filters.licenseNumber ||
    filters.isActive ||
    filters.hasExpiredLicense;

  const openCreate = () => {
    setEditingDriver(null);
    setShowFormModal(true);
  };

  const handleDelete = (driver) => {
    toast(t("حذف \"{0}\"؟", { 0: driver.name }), {
      description: t("الإجراء ده لا يمكن التراجع عنه"),
      action: {
        label: t("تأكيد الحذف"),
        onClick: async () => {
          try {
            await deleteDriver(driver.id).unwrap();
            toast.success(t("تم الحذف بنجاح"));
          } catch {
            toast.error(t("حصل خطأ أثناء الحذف، حاول تاني"));
          }
        },
      },
      cancel: { label: t("إلغاء") },
      duration: 6000,
    });
  };

  const isLicenseExpired = (date) => date && new Date(date) < new Date();

  const { printList, printRef } = useInvoiceListPrint({
    title: t("تقرير السائقين"),
  });

  return (
    <div className="animate-fadeUp space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink-400/20 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-ink-900">{t("السائقين")}</h2>
          <p className="mt-1 text-sm text-ink-400">
            {t("إجمالي السائقين:")} {data?.totalCount ?? 0}
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <div className="relative">
            <Button variant="outline" onClick={() => setShowFilters((s) => !s)}>
              <SlidersHorizontal size={16} />
              {t("فلاتر")}
              {hasActiveFilters && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 me-1" />
              )}
            </Button>

            {showFilters && (
              <div className="absolute end-0 mt-2 w-80 bg-white border border-ink-400/10 rounded-2xl shadow-lg p-4 z-20 space-y-3">
                <div>
                  <label className="block text-xs text-ink-400 mb-1.5">
                    {t("بحث")}
                  </label>
                  <input
                    type="text"
                    value={filters.search}
                    onChange={handleChange("search")}
                    placeholder={t("ابحث بالاسم...")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-400 mb-1.5">
                    {t("الكود")}
                  </label>
                  <input
                    type="text"
                    value={filters.code}
                    onChange={handleChange("code")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-400 mb-1.5">
                    {t("رقم الرخصة")}
                  </label>
                  <input
                    type="text"
                    value={filters.licenseNumber}
                    onChange={handleChange("licenseNumber")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-400 mb-1.5">
                    {t("حالة الرخصة")}
                  </label>
                  <select
                    value={filters.hasExpiredLicense}
                    onChange={handleChange("hasExpiredLicense")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  >
                    <option value="">{t("الكل")}</option>
                    <option value="true">{t("منتهية")}</option>
                    <option value="false">{t("سارية")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-ink-400 mb-1.5">
                    {t("الحالة")}
                  </label>
                  <select
                    value={filters.isActive}
                    onChange={handleChange("isActive")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  >
                    <option value="">{t("الكل")}</option>
                    <option value="true">{t("نشط")}</option>
                    <option value="false">{t("غير نشط")}</option>
                  </select>
                </div>
                {hasActiveFilters && (
                  <button
                    onClick={resetFilters}
                    className="flex items-center gap-1.5 text-xs text-ink-400 hover:text-emerald-700 pt-1"
                  >
                    <RotateCcw size={12} />
                    {t("إعادة تعيين الفلاتر")}
                  </button>
                )}
              </div>
            )}
          </div>

          <PrintButton onClick={printList} title={t("طباعة القائمة")} />

          <Button onClick={openCreate}>
            <Plus size={16} />
            {t("سائق جديد")}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-ink-400/20 bg-white shadow-sm">
        {isLoading && (
          <div className="p-4 space-y-2">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-10 rounded-lg bg-ink-400/5 animate-pulse"
              />
            ))}
          </div>
        )}

        {isError && (
          <div className="text-center py-16">
            <p className="error-text mb-3">{t("حدث خطأ أثناء تحميل البيانات")}</p>
            <Button variant="outline" onClick={refetch}>
              {t("إعادة المحاولة")}
            </Button>
          </div>
        )}

        {!isLoading && !isError && drivers.length === 0 && (
          <div className="text-center py-16">
            <p className="text-ink-400 mb-3">{t("لا يوجد سائقين")}</p>
            <Button onClick={openCreate}>
              <Plus size={16} />
              {t("إضافة أول سائق")}
            </Button>
          </div>
        )}

        {!isLoading && !isError && drivers.length > 0 && (
          <>
            <div className="overflow-x-auto"><table className="print-hide-actions cards-on-phone w-full text-start">
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="py-3 px-4 font-medium">{t("الكود")}</th>
                  <th className="py-3 px-4 font-medium">{t("الاسم")}</th>
                  <th className="py-3 px-4 font-medium">{t("التليفون")}</th>
                  <th className="py-3 px-4 font-medium">{t("رقم الرخصة")}</th>
                  <th className="py-3 px-4 font-medium">{t("انتهاء الرخصة")}</th>
                  <th className="py-3 px-4 font-medium">{t("الحالة")}</th>
                  <th className="py-3 px-4 font-medium">{t("إجراءات")}</th>
                </tr>
              </thead>
              <tbody>
                {asList(drivers).map((driver) => {
                  const expired = isLicenseExpired(driver.licenseExpiryDate);
                  return (
                    <tr
                      key={driver.id}
                      onClick={() =>
                        navigate(`/dashboard/drivers/${driver.id}`)
                      }
                      className="border-t border-ink-400/10 hover:bg-ink-400/5 cursor-pointer transition-colors"
                    >
                      <td data-label={t("الكود")} className="py-3 px-4 font-mono text-xs text-ink-400 whitespace-nowrap">
                        {driver.code}
                      </td>
                      <td data-label={t("الاسم")} className="py-3 px-4 font-semibold text-ink-900 max-w-[200px] truncate">
                        {driver.name}
                      </td>
                      <td data-label={t("التليفون")} className="py-3 px-4 text-ink-700 whitespace-nowrap">
                        {driver.phoneNumber || "—"}
                      </td>
                      <td data-label={t("رقم الرخصة")} className="py-3 px-4 text-ink-700 font-mono text-xs whitespace-nowrap">
                        {driver.licenseNumber || "—"}
                      </td>
                      <td data-label={t("انتهاء الرخصة")} className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={
                            expired
                              ? "text-red-600 font-semibold"
                              : "text-ink-700"
                          }
                        >
                          {driver.licenseExpiryDate ? formatDate(driver.licenseExpiryDate) : "—"}
                          {expired && t(" (منتهية)")}
                        </span>
                      </td>
                      <td data-label={t("الحالة")} className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={
                            driver.isActive
                              ? "text-emerald-700 text-xs font-semibold bg-emerald-700/10 px-2 py-0.5 rounded-full"
                              : "text-red-500 text-xs font-semibold bg-red-500/10 px-2 py-0.5 rounded-full"
                          }
                        >
                          {driver.isActive ? t("نشط") : t("غير نشط")}
                        </span>
                      </td>
                      <td data-wide className="py-3 px-4">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingDriver(driver);
                              setShowFormModal(true);
                            }}
                            className="text-ink-400 hover:text-emerald-700 p-1"
                            title={t("تعديل")}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(driver);
                            }}
                            className="text-ink-400 hover:text-red-600 p-1"
                            title={t("حذف")}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>

            <Pagination
              page={page}
              pageSize={pageSize}
              totalCount={data?.totalCount ?? 0}
              totalPages={data?.totalPages ?? 1}
              isFetching={isFetching}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      <div className="hidden">
        <div ref={printRef}>
          <DriverListPrintTemplate drivers={drivers} filters={filters} />
        </div>
      </div>

      <QuickAddDriverModal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        driver={editingDriver}
      />
    </div>
  );
}
