// src/features/permissions/components/CompaniesTab.jsx
import { useState } from "react";
import { toast } from "sonner";
import {
  FileSearch,
  AlertCircle,
  RefreshCw,
  Pencil,
  Trash2,
} from "lucide-react";
import Pagination from "../../../shared/components/ui/Pagination";
import Button from "../../../shared/components/ui/Button";
import {
  useGetCompaniesQuery,
  useDeleteCompanyMutation,
  useSetCompanyActiveMutation,
} from "../companiesApi";
import QuickAddCompanyModal from "../components/QuickAddCompanyModal";
import DeleteCompanyPermanentlyModal from "../components/DeleteCompanyPermanentlyModal";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";

import { t } from "../../../i18n";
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

export default function CompaniesTab() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [editingCompany, setEditingCompany] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetCompaniesQuery({ pageNumber: page, pageSize });

  const [deleteCompany] = useDeleteCompanyMutation();
  const [setCompanyActive] = useSetCompanyActiveMutation();
  const [togglingId, setTogglingId] = useState(null);
  const [permanentlyDeleting, setPermanentlyDeleting] = useState(null);
  const [pendingToggle, setPendingToggle] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  const toggleQuestion = (company, next) =>
    next
      ? t("تفعيل شركة \"{0}\"؟ ستظهر في اختيار الشركة عند الدخول.", { 0: company.name })
      : t("إيقاف شركة \"{0}\"؟ لن تظهر في اختيار الشركة عند الدخول، وبياناتها تبقى كما هي.", { 0: company.name });

  const handleToggleActive = (company) => {
    setPendingToggle({ company, next: !company.isActive });
  };

  const confirmToggleActive = async () => {
    if (!pendingToggle) return;

    const { company, next } = pendingToggle;

    setTogglingId(company.id);

    try {
      await setCompanyActive({ id: company.id, isActive: next }).unwrap();
      toast.success(next ? t("تم تفعيل الشركة") : t("تم إيقاف الشركة"));
      setPendingToggle(null);
    } catch (err) {
      toast.error(err?.data?.detail || t("تعذر تغيير حالة الشركة"));
    } finally {
      setTogglingId(null);
    }
  };

  const items = data?.items || [];

  const openCreate = () => {
    setEditingCompany(null);
    setShowModal(true);
  };

  const openEdit = (company) => {
    setEditingCompany(company);
    setShowModal(true);
  };

  const handleDelete = (company) => {
    setPendingDelete(company);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;

    setDeletingId(pendingDelete.id);

    try {
      await deleteCompany(pendingDelete.id).unwrap();
      toast.success(t("تم حذف الشركة"));
      setPendingDelete(null);
    } catch (err) {
      toast.error(err?.data?.detail || t("تعذر حذف الشركة"));
    } finally {
      setDeletingId(null);
    }
  };

  const handlePageSizeChange = (size) => {
    setPageSize(size);
    setPage(1);
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <p className="text-sm text-ink-500">{t("كل الشركات المسجلة في النظام")}</p>
        <Button onClick={openCreate}>{t("+ شركة جديدة")}</Button>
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
            {t("حدث خطأ في تحميل الشركات")}
          </p>
          <button
            onClick={refetch}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-4 py-2 text-sm font-medium text-primary-500 transition-colors hover:bg-primary-100 hover:text-primary-600"
          >
            <RefreshCw size={15} />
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
          <p className="font-medium text-ink-900">{t("لا توجد شركات مطابقة")}</p>
        </div>
      ) : (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
            isFetching ? "opacity-60" : ""
          }`}
        >
          <div className="overflow-x-auto custom-scroll">
            <table className="print-hide-actions cards-on-phone min-w-full border-collapse text-sm">
              <thead className="bg-ink-900/[0.03]">
                <tr className="border-b border-ink-400/10 text-xs font-semibold text-ink-400">
                  <th className="px-4 py-3 text-start">{t("الاسم")}</th>
                  <th className="min-w-[140px] px-4 py-3 text-start">
                    {t("السجل التجاري")}
                  </th>
                  <th className="min-w-[140px] px-4 py-3 text-start">
                    {t("الرقم الضريبي")}
                  </th>
                  <th className="min-w-[160px] px-4 py-3 text-start">
                    {t("المدير المسؤول")}
                  </th>
                  <th className="w-32 px-4 py-3 text-center">{t("العملة")}</th>
                  <th className="w-20 px-4 py-3"></th>
                </tr>
              </thead>

              <tbody>
                {asList(items).map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-ink-400/5 transition-colors last:border-0 hover:bg-ink-900/[0.012]"
                  >
                    <td data-label={t("الاسم")} className="px-4 py-3 text-sm font-medium text-ink-900">
                      {c.name}
                      {c.isActive === false && (
                        <span className="ms-2 rounded-full bg-ink-400/10 px-2 py-0.5 text-[0.6875rem] font-medium text-ink-500">
                          {t("موقوفة")}
                        </span>
                      )}
                    </td>
                    <td data-label={t("السجل التجاري")} className="num px-4 py-3 text-sm text-ink-600">
                      {c.commercialRegister}
                    </td>
                    <td data-label={t("الرقم الضريبي")} className="num px-4 py-3 text-sm text-ink-600">
                      {c.taxNumber}
                    </td>
                    <td data-label={t("المدير المسؤول")} className="px-4 py-3 text-sm text-ink-600">
                      {c.managerName}
                    </td>
                    <td data-label={t("العملة")} className="px-4 py-3 text-center text-sm text-ink-600">
                      {currencyLabels[c.baseCurrency] || c.baseCurrency}
                    </td>
                    <td data-wide className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-primary-50 hover:text-primary-600"
                          title={t("تعديل")}
                        >
                          <Pencil size={14} />
                        </button>
                        {typeof c.isActive === "boolean" && (
                          <button
                            type="button"
                            onClick={() => handleToggleActive(c)}
                            disabled={togglingId === c.id}
                            className="flex h-7 items-center justify-center rounded-md px-2 text-xs text-ink-500 transition-colors hover:bg-primary-50 hover:text-primary-600 disabled:opacity-50"
                            title={c.isActive ? t("إيقاف الشركة") : t("تفعيل الشركة")}
                          >
                            {c.isActive ? t("إيقاف") : t("تفعيل")}
                          </button>
                        )}
                        {typeof c.isActive === "boolean" && (
                          <button
                            type="button"
                            onClick={() => setPermanentlyDeleting(c)}
                            className="flex h-7 items-center justify-center rounded-md px-2 text-xs text-negative/80 transition-colors hover:bg-negative/10 hover:text-negative"
                            title={t("حذف الشركة نهائيًا بكل بياناتها")}
                          >
                            {t("حذف نهائي")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          disabled={deletingId === c.id}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-negative/10 hover:text-negative disabled:opacity-50"
                          title={t("حذف")}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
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
                onPageSizeChange={handlePageSizeChange}
                label={t("شركة")}
              />
            </div>
          )}
        </div>
      )}

      {permanentlyDeleting && (
        <DeleteCompanyPermanentlyModal
          company={permanentlyDeleting}
          onClose={() => setPermanentlyDeleting(null)}
        />
      )}

      <ConfirmModal
        isOpen={!!pendingToggle}
        onClose={() => setPendingToggle(null)}
        onConfirm={confirmToggleActive}
        message={
          pendingToggle
            ? toggleQuestion(pendingToggle.company, pendingToggle.next)
            : ""
        }
        tone={pendingToggle?.next ? "primary" : "danger"}
        isBusy={!!togglingId}
      />

      <ConfirmModal
        isOpen={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        message={
          pendingDelete
            ? t("متأكد من حذف شركة \"{0}\"؟", { 0: pendingDelete.name })
            : ""
        }
        confirmLabel={t("تأكيد الحذف")}
        isBusy={!!deletingId}
      />

      <QuickAddCompanyModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        company={editingCompany}
      />
    </div>
  );
}
