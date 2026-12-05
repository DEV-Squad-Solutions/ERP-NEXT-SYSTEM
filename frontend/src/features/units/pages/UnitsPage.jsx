import { useRef, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import {
  useGetItemUnitsQuery,
  useDeleteItemUnitMutation,
} from "../itemUnitsApi";
import UnitFormModal from "../components/UnitFormModal";
import Modal from "../../../shared/components/ui/Modal";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import Button from "../../../shared/components/ui/Button";
import { EmptyState, ErrorState } from "../../../shared/components/ui/StateBlock";
import Pagination from "../../../shared/components/ui/Pagination";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
export default function UnitsPage() {
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);
  const [deletingUnit, setDeletingUnit] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const filtersRef = useRef(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [filters, setFilters] = useState({ search: "", isActive: "" });

  const { data, isLoading, isError, refetch, isFetching } =
    useGetItemUnitsQuery({
      pageNumber: page,
      pageSize,
      search: filters.search || undefined,
      isActive:
        filters.isActive === "" ? undefined : filters.isActive === "true",
    });

  const units = data?.items ?? [];
  const [deleteUnit, { isLoading: isDeleting }] = useDeleteItemUnitMutation();

  const handleChange = (key) => (e) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: e.target.value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters({ search: "", isActive: "" });
  };
  const hasActiveFilters = filters.search || filters.isActive;

  const openCreate = () => {
    setEditingUnit(null);
    setShowFormModal(true);
  };

  const openEdit = (unit) => {
    setEditingUnit(unit);
    setShowFormModal(true);
  };

  const confirmDelete = async () => {
    if (!deletingUnit) return;
    try {
      await deleteUnit(deletingUnit.id).unwrap();
      toast.success(t("تم حذف الوحدة بنجاح"));
      setDeletingUnit(null);
    } catch {
      toast.error(t("حصل خطأ أثناء الحذف، حاول تاني"));
    }
  };

  return (
    <div className="animate-fadeUp">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-900">
            {t("وحدات القياس")}
          </h1>
          <p className="text-sm text-ink-400 mt-1">
            {t("إدارة وحدات القياس المستخدمة في الأصناف")}
          </p>
        </div>

        <PrintFiltersLine
          items={[
            { label: "بحث", value: filters.search },
            { label: "الحالة", value: filters.isActive === "true" ? t("نشط") : filters.isActive === "false" ? t("غير نشط") : "" },
          ]}
        />

        <div className="flex items-center gap-2 print:hidden">
          <div className="relative" ref={filtersRef}>
            <Button variant="outline" onClick={() => setShowFilters((s) => !s)}>
              <SlidersHorizontal size={16} />
              {t("فلاتر")}
              {hasActiveFilters && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 me-1" />
              )}
            </Button>

            {showFilters && (
              <div className="absolute end-0 mt-2 w-72 bg-white border border-ink-400/10 rounded-2xl shadow-lg p-4 z-20 space-y-3">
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
                    {t("الحالة")}
                  </label>
                  <select
                    value={filters.isActive}
                    onChange={handleChange("isActive")}
                    className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
                  >
                    <option value="">{t("الكل")}</option>
                    <option value="true">{t("نشطة")}</option>
                    <option value="false">{t("غير نشطة")}</option>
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

          <Button onClick={openCreate}>
            <Plus size={16} />
            {t("وحدة جديدة")}
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="h-14 rounded-2xl bg-ink-400/5 animate-pulse"
            />
          ))}
        </div>
      )}

      {isError && (
        <ErrorState
          title={t("حدث خطأ أثناء تحميل الوحدات")}
          onRetry={refetch}
          size="lg"
        />
      )}

      {!isLoading && !isError && units.length === 0 && (
        <EmptyState title={t("لا توجد وحدات مطابقة")} size="lg">
          <Button onClick={openCreate}>
            <Plus size={16} />
            {t("إضافة أول وحدة")}
          </Button>
        </EmptyState>
      )}

      {!isLoading && !isError && units.length > 0 && (
        <div
          className={`bg-white border border-ink-400/10 rounded-2xl overflow-hidden transition-opacity duration-200 ${
            isFetching ? "opacity-60" : ""
          }`}
        >
          <div className="overflow-x-auto"><table className="print-hide-actions cards-on-phone w-full text-start">
            <thead>
              <tr className="border-b border-ink-400/10 bg-ink-400/5 text-xs text-ink-400">
                <th className="py-3 px-4 font-medium">{t("الاسم")}</th>
                <th className="py-3 px-4 font-medium">{t("الحالة")}</th>
                <th className="py-3 px-4"></th>
              </tr>
            </thead>
            <tbody>
              {asList(units).map((unit) => (
                <tr
                  key={unit.id}
                  className="border-b border-ink-400/5 last:border-0"
                >
                  <td data-label={t("الاسم")} className="py-3 px-4 text-sm text-ink-900">
                    {unit.name}
                  </td>
                  <td data-label={t("الحالة")} className="py-3 px-4 text-sm">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs ${
                        unit.isActive
                          ? "bg-emerald-700/10 text-emerald-700"
                          : "bg-ink-400/10 text-ink-400"
                      }`}
                    >
                      {unit.isActive ? t("نشطة") : t("غير نشطة")}
                    </span>
                  </td>
                  <td data-wide className="py-3 px-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openEdit(unit)}
                        className="text-ink-400 hover:text-emerald-700 p-1.5 rounded-lg hover:bg-ink-400/5 transition-colors"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setDeletingUnit(unit)}
                        className="text-ink-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-ink-400/5 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      {data?.totalCount > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalCount={data.totalCount}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          label={t("وحدة")}
        />
      )}

      <UnitFormModal
        isOpen={showFormModal}
        onClose={() => setShowFormModal(false)}
        unit={editingUnit}
      />

      <Modal
        isOpen={Boolean(deletingUnit)}
        onClose={() => setDeletingUnit(null)}
        title={t("تأكيد الحذف")}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-900">
            {t("هل أنت متأكد من حذف وحدة")}{" "}
            <span className="font-bold">"{deletingUnit?.name}"</span>{t("؟")}
          </p>
          <p className="text-xs text-ink-400">{t("الإجراء ده لا يمكن التراجع عنه")}</p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingUnit(null)}
            >
              {t("إلغاء")}
            </Button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={isDeleting}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
            >
              {isDeleting ? t("جاري الحذف...") : t("تأكيد الحذف")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
