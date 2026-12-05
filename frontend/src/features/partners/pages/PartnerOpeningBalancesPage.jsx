import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useState } from "react";
import { Search, RotateCcw, Plus } from "lucide-react";
import { toast } from "sonner";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import { useGetPartiesSelectQuery } from "../partiesApi";
import {
  useGetPartnerOpeningBalancesQuery,
  useDeletePartnerOpeningBalanceMutation,
} from "../partnerOpeningBalancesApi";

import PartnerOpeningBalancesTable from "../components/Partneropeningbalancestable";
import PartnerOpeningBalanceModal from "../components/PartnerOpeningBalanceModal";
import DateInput from "../../../shared/components/ui/DateInput.jsx";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const currencyOptions = [
  { value: "EGP", label: t("جنيه مصري") },
  { value: "USD", label: t("دولار أمريكي") },
  { value: "EUR", label: t("يورو") },
  { value: "GBP", label: t("جنيه إسترليني") },
  { value: "SAR", label: t("ريال سعودي") },
  { value: "AED", label: t("درهم إماراتي") },
  { value: "KWD", label: t("دينار كويتي") },
];

const balanceTypeOptions = [
  { value: "Receivable", label: t("مدين") },
  { value: "Payable", label: t("دائن") },
];

const emptyFilters = {
  documentNumber: "",
  businessPartnerId: "",
  currency: "",
  balanceType: "",
  fromDate: "",
  toDate: "",
};

export default function PartnerOpeningBalancesPage() {
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const { data: parties } = useGetPartiesSelectQuery();
  const [deleteBalance] = useDeletePartnerOpeningBalanceMutation();

  const { data, isLoading, isFetching, isError, refetch } =
    useGetPartnerOpeningBalancesQuery({
      pageNumber: page,
      pageSize,
      documentNumber: applied.documentNumber || undefined,
      businessPartnerId: applied.businessPartnerId || undefined,
      currency: applied.currency || undefined,
      balanceType: applied.balanceType || undefined,
      fromDate: applied.fromDate || undefined,
      toDate: applied.toDate || undefined,
    });

  const setField = (key, value) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const handleSearch = () => {
    setApplied(draft);
    setPage(1);
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleDelete = async (item) => {
    setDeletingId(item.id);
    try {
      await deleteBalance(item.id).unwrap();
      toast.success(t("تم حذف الرصيد الافتتاحي"));
    } catch {
    } finally {
      setDeletingId(null);
    }
  };

  const handlePageChange = (newPage) => setPage(newPage);
  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900">
            {t("الأرصدة الافتتاحية للعملاء والموردين")}
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {t("تسجيل وإدارة الأرصدة الافتتاحية المدينة والدائنة")}
          </p>
        </div>

        <Button
          onClick={openCreateModal}
          className="h-9"
          disabled={isFiscalYearReadOnly}
        >
          <Plus size={14} />
          {t("إضافة رصيد افتتاحي")}
        </Button>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      {/* الفلاتر */}
      <div className="rounded-2xl border border-ink-400/10 bg-white p-3 shadow-card">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("رقم المستند")}
            </label>
            <input
              type="text"
              value={draft.documentNumber}
              onChange={(e) => setField("documentNumber", e.target.value)}
              className="w-full rounded-lg border border-ink-400/15 px-2.5 py-2 text-sm outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("العميل / المورد")}
            </label>
            <CompactSelect
              options={
                asList(parties).map((p) => ({ value: p.id, label: p.name })) || []
              }
              value={draft.businessPartnerId}
              onChange={(value) => setField("businessPartnerId", value)}
              placeholder={t("الكل")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("العملة")}
            </label>
            <CompactSelect
              options={currencyOptions}
              value={draft.currency}
              onChange={(value) => setField("currency", value)}
              placeholder={t("الكل")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("نوع الرصيد")}
            </label>
            <CompactSelect
              options={balanceTypeOptions}
              value={draft.balanceType}
              onChange={(value) => setField("balanceType", value)}
              placeholder={t("الكل")}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("من تاريخ")}
            </label>
            <DateInput
              type="date"
              value={draft.fromDate}
              onChange={(e) => setField("fromDate", e.target.value)}
              className="w-full rounded-lg border border-ink-400/15 px-2.5 py-2 text-sm outline-none focus:border-primary-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("إلى تاريخ")}
            </label>
            <DateInput
              type="date"
              value={draft.toDate}
              onChange={(e) => setField("toDate", e.target.value)}
              className="w-full rounded-lg border border-ink-400/15 px-2.5 py-2 text-sm outline-none focus:border-primary-500"
            />
          </div>
        </div>

        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" onClick={handleReset} className="h-9">
            <RotateCcw size={14} />
            {t("إعادة تعيين")}
          </Button>
          <Button onClick={handleSearch} disabled={isFetching} className="h-9">
            <Search size={14} />
            {t("بحث")}
          </Button>
        </div>
      </div>

      <PartnerOpeningBalancesTable
        data={data}
        isLoading={isLoading}
        isFetching={isFetching}
        isError={isError}
        refetch={refetch}
        page={page}
        pageSize={pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onEdit={openEditModal}
        onDelete={handleDelete}
        deletingId={deletingId}
      />

      <PartnerOpeningBalanceModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        editingItem={editingItem}
      />
    </div>
  );
}
