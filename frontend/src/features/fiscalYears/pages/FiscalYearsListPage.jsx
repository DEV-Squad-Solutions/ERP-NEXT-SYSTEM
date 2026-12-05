// features/fiscalYears/pages/FiscalYearsListPage.jsx

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Search,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  Lock,
  LockOpen,
  AlertCircle,
  Archive,
  History,
  ShieldCheck,
  Star,
  CalendarRange,
  Loader2,
} from "lucide-react";

import {
  useGetFiscalYearsQuery,
  useDeleteFiscalYearMutation,
  useCloseFiscalYearMutation,
  useReopenFiscalYearMutation,
  useGetFiscalYearDeleteReviewQuery,
  useGetDeletedFiscalYearsQuery,
  useRestoreFiscalYearMutation,
  useStepUpConfirmMutation,
} from "../fiscalYearsApi";
import {
  FISCAL_YEAR_STATUS_LABELS,
  fiscalYearStatusBadge,
  fiscalYearStatusDot,
  fiscalYearStatusOptions,
} from "../fiscalYears.constants";
import FiscalYearFormModal from "../components/FiscalYearFormModal";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import { EmptyState, ErrorState } from "../../../shared/components/ui/StateBlock";
import Modal from "../../../shared/components/ui/Modal";
import Pagination from "../../../shared/components/ui/Pagination";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
import PrintFiltersLine, { formatPrintDate } from "../../../shared/components/layout/PrintFiltersLine";
export default function FiscalYearsListPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingFiscalYear, setEditingFiscalYear] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [adminUserName, setAdminUserName] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreUserName, setRestoreUserName] = useState("");
  const [restorePassword, setRestorePassword] = useState("");

  const [closeTarget, setCloseTarget] = useState(null);
  const [isClosing, setIsClosing] = useState(false);

  const [reopenTarget, setReopenTarget] = useState(null);
  const [isReopening, setIsReopening] = useState(false);

  const [isDeletedOpen, setIsDeletedOpen] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  const { data: deleteReview, isFetching: isReviewFetching } =
    useGetFiscalYearDeleteReviewQuery(deleteTarget?.id, {
      skip: !deleteTarget,
    });

  const { data: deletedYears, isFetching: isDeletedFetching } =
    useGetDeletedFiscalYearsQuery(undefined, { skip: !isDeletedOpen });

  const [restoreFiscalYear] = useRestoreFiscalYearMutation();
  const [stepUpConfirm] = useStepUpConfirmMutation();

  const confirmRestore = (fy) => {
    setRestoreTarget(fy);
    setRestoreUserName("");
    setRestorePassword("");
  };

  const executeRestore = async () => {
    if (!restoreTarget) return;
    setRestoringId(restoreTarget.id);
    try {
      const { confirmationToken } = await stepUpConfirm({
        userName: restoreUserName.trim(),
        password: restorePassword,
        action: "fiscal-years.restore",
        targetId: String(restoreTarget.id),
      }).unwrap();
      await restoreFiscalYear({
        id: restoreTarget.id,
        confirmationToken,
      }).unwrap();
      toast.success(t("تمت استعادة السنة المالية بنجاح"));
      setRestoreTarget(null);
      refetch();
    } catch (error) {
      toast.error(
        error?.data?.detail ||
          error?.data?.title ||
          t("حدث خطأ أثناء استعادة السنة المالية"),
      );
    } finally {
      setRestoringId(null);
      setRestorePassword("");
    }
  };

  const queryParams = useMemo(
    () => ({
      PageNumber: page,
      PageSize: pageSize,
      ...(search && { Search: search }),
      ...(status && { Status: status }),
    }),
    [page, pageSize, search, status],
  );

  const { data, isLoading, isFetching, isError, refetch } =
    useGetFiscalYearsQuery(queryParams);

  const [deleteFiscalYear] = useDeleteFiscalYearMutation();
  const [closeFiscalYear] = useCloseFiscalYearMutation();
  const [reopenFiscalYear] = useReopenFiscalYearMutation();

  const items = data?.items || [];
  const hasActiveFilters = Boolean(search || status);

  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setPage(1);
  };

  const openCreateForm = () => {
    setEditingFiscalYear(null);
    setIsFormOpen(true);
  };

  const openEditForm = (fy) => {
    setEditingFiscalYear(fy);
    setIsFormOpen(true);
  };

  const handleDelete = (fy) => {
    setDeleteTarget(fy);
    setAdminUserName("");
    setAdminPassword("");
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;

    setIsDeleting(true);

    try {
      const { confirmationToken } = await stepUpConfirm({
        userName: adminUserName.trim(),
        password: adminPassword,
        action: "fiscal-years.delete",
        targetId: String(deleteTarget.id),
      }).unwrap();
      await deleteFiscalYear({
        id: deleteTarget.id,
        confirmationToken,
      }).unwrap();
      toast.success(
        t("تم إخفاء السنة المالية بدون مسح أي بيانات، وتقدر تسترجعها من السنوات المحذوفة"),
      );
      setDeleteTarget(null);
    } catch (error) {
      toast.error(
        error?.data?.detail ||
          error?.data?.title ||
          t("حصل خطأ أثناء الحذف، حاول تاني"),
      );
    } finally {
      setIsDeleting(false);
      setAdminPassword("");
    }
  };

  const handleClose = (fy) => {
    setCloseTarget(fy);
  };

  const confirmClose = async () => {
    if (!closeTarget) return;

    setIsClosing(true);

    try {
      await closeFiscalYear(closeTarget.id).unwrap();
      toast.success(t("تم إغلاق السنة المالية بنجاح"));
      setCloseTarget(null);
    } catch (error) {
      toast.error(
        error?.data?.detail ||
          error?.data?.title ||
          t("حدث خطأ أثناء إغلاق السنة المالية"),
      );
    } finally {
      setIsClosing(false);
    }
  };

  const handleReopen = (fy) => {
    setReopenTarget(fy);
  };

  const confirmReopen = async () => {
    if (!reopenTarget) return;

    setIsReopening(true);

    try {
      await reopenFiscalYear(reopenTarget.id).unwrap();
      toast.success(t("تم إعادة فتح السنة المالية بنجاح"));
      setReopenTarget(null);
    } catch (error) {
      toast.error(
        error?.data?.detail ||
          error?.data?.title ||
          t("حدث خطأ أثناء إعادة فتح السنة المالية"),
      );
    } finally {
      setIsReopening(false);
    }
  };

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-500/10 text-primary-600">
            <CalendarRange size={20} />
          </div>
          <div>
            <h1 className="sr-only print:not-sr-only print:mb-1 print:font-display print:text-2xl print:font-bold print:text-ink-900">{t("السنوات المالية")}</h1>
            <p className="text-sm text-ink-400 mt-0.5">
              {t("إدارة الفترات المالية المفتوحة والمغلقة للشركة")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <Button
            variant="outline"
            onClick={() => setIsDeletedOpen(true)}
            className="transition-transform active:scale-[0.98]"
          >
            <Archive size={15} />
            {t("السنوات المحذوفة")}
          </Button>
          <Button
            onClick={openCreateForm}
            className="transition-transform active:scale-[0.98]"
          >
            <Plus size={15} />
            {t("سنة مالية جديدة")}
          </Button>
        </div>
      </div>

      <PrintFiltersLine
        items={[
          { label: "بحث", value: search },
          {
            label: "الحالة",
            value:
              fiscalYearStatusOptions.find((o) => o.value === status)?.label || "",
          },
        ]}
      />

      <div className="rounded-2xl border border-ink-400/10 bg-white shadow-card p-4 print:hidden transition-shadow hover:shadow-md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                placeholder={t("ابحث باسم السنة المالية...")}
                className="w-full h-9 rounded-lg border border-ink-400/15 bg-white ps-9 pe-3 text-sm outline-none transition-colors focus:border-primary-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("الحالة")}
            </label>
            <CompactSelect
              options={fiscalYearStatusOptions}
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              placeholder={t("كل الحالات")}
            />
          </div>

          <div className="flex items-end">
            <Button
              variant="outline"
              className="w-full h-9"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
            >
              <RotateCcw size={14} />
              {t("تصفير الفلاتر")}
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <FiscalYearsSkeleton />
      ) : isError ? (
        <div className="rounded-2xl border border-negative/25 bg-negative/[0.02] py-14 text-center animate-fadeUp">
          <AlertCircle
            size={34}
            className="mx-auto mb-3 text-negative/70"
            strokeWidth={1.6}
          />
          <p className="mb-1 font-medium text-ink-900">
            {t("حدث خطأ في تحميل السنوات المالية")}
          </p>
          <button
            onClick={refetch}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-4 py-2 text-sm font-medium text-primary-500 transition-colors hover:bg-primary-100 hover:text-primary-600"
          >
            <RotateCcw size={15} />
            {t("إعادة المحاولة")}
          </button>
        </div>
      ) : !isFetching && items.length === 0 ? (
        <EmptyState
          title={t("لا توجد سنوات مالية مطابقة")}
          description={hasActiveFilters ? t("جرّب تغيير البحث أو الفلتر") : undefined}
          size="md"
        />
      ) : (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity duration-200 ${
            isFetching ? "opacity-60" : "opacity-100"
          }`}
        >
          <div className="overflow-x-auto custom-scroll">
            <table className="print-hide-actions cards-on-phone min-w-full border-collapse text-sm">
              <thead className="bg-ink-50">
                <tr className="border-b border-ink-400/10 text-xs font-semibold text-ink-600">
                  <th className="px-4 py-3 text-start">{t("الاسم")}</th>
                  <th className="px-4 py-3 text-center">{t("تاريخ البداية")}</th>
                  <th className="px-4 py-3 text-center">{t("تاريخ النهاية")}</th>
                  <th className="px-4 py-3 text-center">{t("الحالة")}</th>
                  <th className="px-4 py-3 text-center">{t("الحالية")}</th>
                  <th className="px-4 py-3 text-center">{t("تاريخ الإغلاق")}</th>
                  <th className="px-4 py-3 text-center">{t("إجراءات")}</th>
                </tr>
              </thead>
              <tbody>
                {asList(items).map((fy, index) => {
                  const isBusy =
                    (closeTarget?.id === fy.id && isClosing) ||
                    (reopenTarget?.id === fy.id && isReopening);
                  return (
                    <tr
                      key={fy.id}
                      className="border-b border-ink-400/5 transition-colors last:border-0 hover:bg-ink-50 animate-fadeUp"
                      style={{
                        animationDelay: `${Math.min(index, 12) * 25}ms`,
                      }}
                    >
                      <td data-label={t("الاسم")} className="px-4 py-3 text-start">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                              fiscalYearStatusDot[fy.status] || "bg-ink-400"
                            }`}
                          />
                          <span className="font-medium text-ink-900">
                            {fy.name}
                          </span>
                        </div>
                      </td>

                      <td data-label={t("تاريخ البداية")} className="num whitespace-nowrap px-4 py-3 text-center text-ink-600">
                        {formatDate(fy.startDate)}
                      </td>

                      <td data-label={t("تاريخ النهاية")} className="num whitespace-nowrap px-4 py-3 text-center text-ink-600">
                        {formatDate(fy.endDate)}
                      </td>

                      <td data-label={t("الحالة")} className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors ${
                            fiscalYearStatusBadge[fy.status] ||
                            "bg-ink-400/10 text-ink-400"
                          }`}
                        >
                          {FISCAL_YEAR_STATUS_LABELS[fy.status] || fy.status}
                        </span>
                      </td>

                      <td data-label={t("الحالية")} className="px-4 py-3 text-center">
                        {fy.isCurrent ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 text-[0.6875rem] font-semibold text-primary-600">
                            <Star
                              size={11}
                              className="fill-primary-500 text-primary-500"
                            />
                            {t("الحالية")}
                          </span>
                        ) : (
                          <span className="text-ink-400">—</span>
                        )}
                      </td>

                      <td data-label={t("تاريخ الإغلاق")} className="num whitespace-nowrap px-4 py-3 text-center text-ink-500">
                        {fy.closedOn
                          ? formatDate(new Date(fy.closedOn))
                          : "—"}
                      </td>

                      <td data-wide className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => openEditForm(fy)}
                            disabled={isBusy}
                            className="rounded-lg p-2 text-ink-400 transition-colors hover:bg-ink-400/5 hover:text-ink-700 disabled:opacity-40"
                            title={t("تعديل")}
                          >
                            <Pencil size={14} />
                          </button>

                          {fy.status === "Open" ? (
                            <button
                              onClick={() => handleClose(fy)}
                              disabled={isBusy}
                              className="rounded-lg p-2 text-amber-600 transition-colors hover:bg-amber-50 disabled:opacity-40"
                              title={t("إغلاق السنة المالية")}
                            >
                              {isBusy ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Lock size={14} />
                              )}
                            </button>
                          ) : (
                            <button
                              onClick={() => handleReopen(fy)}
                              disabled={isBusy}
                              className="rounded-lg p-2 text-positive transition-colors hover:bg-positive/10 disabled:opacity-40"
                              title={t("إعادة فتح السنة المالية")}
                            >
                              {isBusy ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <LockOpen size={14} />
                              )}
                            </button>
                          )}

                          <button
                            onClick={() => handleDelete(fy)}
                            disabled={isBusy}
                            className="rounded-lg p-2 text-negative transition-colors hover:bg-negative/10 disabled:opacity-40"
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
                label={t("سنة مالية")}
              />
            </div>
          )}
        </div>
      )}

      <FiscalYearFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        fiscalYear={editingFiscalYear}
        onSaved={refetch}
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("حذف السنة المالية")}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-negative/20 bg-negative/[0.03] px-4 py-3">
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0 text-negative"
              strokeWidth={1.8}
            />
            <p className="text-sm leading-relaxed text-ink-700">
              {t("السنة المالية")}{" "}
              <span className="font-semibold text-ink-900">
                "{deleteTarget?.name}"
              </span>{" "}
              {t("هتختفي من القوائم والاختيارات، لكن كل بياناتها (القيود والفواتير والسندات والقوائم المالية) هتفضل محفوظة في قاعدة البيانات من غير ما يتمسح أي شيء، وتقدر تسترجعها في أي وقت من شاشة السنوات المحذوفة.")}
            </p>
          </div>

          {isReviewFetching ? (
            <div className="flex items-center justify-center gap-2 py-4 text-sm text-ink-400">
              <Loader2 size={15} className="animate-spin" />
              {t("جارِ مراجعة محتويات السنة...")}
            </div>
          ) : deleteReview ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: t("قيود يومية"), value: deleteReview.journalCount },
                  { label: t("فواتير"), value: deleteReview.invoiceCount },
                  { label: t("سندات نقدية"), value: deleteReview.voucherCount },
                  {
                    label: t("بنود قوائم مالية"),
                    value: deleteReview.financialStatementLineCount,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-ink-400/10 bg-ink-50 px-3 py-2 text-center"
                  >
                    <div className="num text-lg font-bold text-ink-900">
                      {item.value}
                    </div>
                    <div className="text-[0.6875rem] text-ink-400">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-xs leading-relaxed text-ink-500">
                {deleteReview.hasData && (
                  <div className="flex items-center gap-1.5">
                    <AlertCircle size={12} className="shrink-0 text-amber-600" />
                    {t("السنة دي فيها بيانات. حذفها هيخفيها فقط، وكل الأرقام دي هتفضل كما هي في التقارير.")}
                  </div>
                )}
                {deleteReview.laterYearOpeningBalancesExist && (
                  <div className="flex items-center gap-1.5">
                    <AlertCircle size={12} className="shrink-0 text-amber-600" />
                    {t("يوجد أرصدة افتتاحية مسجلة في سنوات لاحقة (غالبًا مرحّلة من هذه السنة). إخفاء السنة لا يغيّر هذه الأرصدة.")}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  {deleteReview.recentBackupExists ? (
                    <>
                      <ShieldCheck size={12} className="shrink-0 text-positive" />
                      {t("يوجد نسخة احتياطية ناجحة خلال آخر 7 أيام.")}
                    </>
                  ) : (
                    <>
                      <AlertCircle size={12} className="shrink-0 text-negative" />
                      {t("لا توجد نسخة احتياطية ناجحة خلال آخر 7 أيام. يُفضّل أخذ نسخة احتياطية قبل الحذف.")}
                    </>
                  )}
                </div>
              </div>

              {!deleteReview.canDelete && (
                <div className="rounded-xl border border-negative/20 bg-negative/[0.03] px-4 py-3 text-sm text-negative">
                  {deleteReview.blockReason === "Current"
                    ? t("لا يمكن حذف السنة المالية الحالية. اجعل سنة أخرى هي الحالية أولًا.")
                    : t("لا يمكن حذف سنة مالية مغلقة.")}
                </div>
              )}
            </div>
          ) : null}

          <div className="space-y-2 rounded-xl border border-ink-400/10 bg-ink-50 px-4 py-3">
            <p className="text-xs font-semibold text-ink-700">
              {t("تأكيد هوية المدير (مطلوب لتنفيذ الحذف)")}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={adminUserName}
                onChange={(e) => setAdminUserName(e.target.value)}
                placeholder={t("اسم المستخدم")}
                autoComplete="username"
                className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500"
              />
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder={t("كلمة المرور")}
                autoComplete="current-password"
                className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-400/10">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              {t("إلغاء")}
            </Button>
            <Button
              type="button"
              onClick={confirmDelete}
              disabled={
                isDeleting ||
                isReviewFetching ||
                !deleteReview?.canDelete ||
                !adminUserName.trim() ||
                !adminPassword
              }
              className="bg-negative hover:bg-negative/90"
            >
              {isDeleting ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  {t("جارِ الحذف...")}
                </span>
              ) : (
                t("إخفاء السنة (بدون مسح البيانات)")
              )}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isDeletedOpen}
        onClose={() => setIsDeletedOpen(false)}
        title={t("السنوات المحذوفة")}
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-ink-400/10 bg-ink-50 px-4 py-3">
            <History
              size={16}
              className="mt-0.5 shrink-0 text-ink-400"
              strokeWidth={1.8}
            />
            <p className="text-xs leading-relaxed text-ink-500">
              {t("هذه السنوات مخفية فقط. كل قيودها وفواتيرها وتقاريرها محفوظة، والاستعادة ترجع السنة كما كانت تمامًا.")}
            </p>
          </div>

          {isDeletedFetching ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-ink-400">
              <Loader2 size={15} className="animate-spin" />
              {t("جارِ التحميل...")}
            </div>
          ) : !deletedYears || deletedYears.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-400">
              {t("لا توجد سنوات محذوفة")}
            </p>
          ) : (
            <div className="divide-y divide-ink-400/5 rounded-xl border border-ink-400/10">
              {deletedYears.map((fy) => (
                <div
                  key={fy.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-ink-900">
                      {fy.name}
                    </div>
                    <div className="num text-xs text-ink-400">
                      {formatDate(fy.startDate)} — {formatDate(fy.endDate)}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => confirmRestore(fy)}
                    disabled={restoringId === fy.id}
                    className="h-8 px-3 text-xs"
                  >
                    {restoringId === fy.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <RotateCcw size={13} />
                    )}
                    {t("استعادة")}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
      <Modal
        isOpen={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title={t("تأكيد استعادة السنة المالية")}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-positive/20 bg-positive/[0.04] px-4 py-3">
            <RotateCcw
              size={18}
              className="mt-0.5 shrink-0 text-positive"
              strokeWidth={1.8}
            />
            <p className="text-sm leading-relaxed text-ink-700">
              {t("استعادة السنة المالية")}{" "}
              <span className="font-semibold text-ink-900">
                "{restoreTarget?.name}"
              </span>{" "}
              {t("هترجعها بكل بياناتها كما كانت. هذا إجراء حساس ويتطلب تأكيد هوية المدير.")}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-ink-400/10 bg-ink-50 px-4 py-3">
            <p className="text-xs font-semibold text-ink-700">
              {t("تأكيد هوية المدير (مطلوب لتنفيذ الاستعادة)")}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={restoreUserName}
                onChange={(e) => setRestoreUserName(e.target.value)}
                placeholder={t("اسم المستخدم")}
                autoComplete="username"
                className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500"
              />
              <input
                type="password"
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                placeholder={t("كلمة المرور")}
                autoComplete="current-password"
                className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-400/10">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRestoreTarget(null)}
              disabled={restoringId !== null}
            >
              {t("إلغاء")}
            </Button>
            <Button
              type="button"
              onClick={executeRestore}
              disabled={
                restoringId !== null ||
                !restoreUserName.trim() ||
                !restorePassword
              }
            >
              {restoringId !== null ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  {t("جارِ الاستعادة...")}
                </span>
              ) : (
                t("تأكيد الاستعادة")
              )}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        title={t("تأكيد إغلاق السنة المالية")}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] px-4 py-3">
            <Lock
              size={18}
              className="mt-0.5 shrink-0 text-amber-600"
              strokeWidth={1.8}
            />
            <p className="text-sm leading-relaxed text-ink-700">
              {t("هل أنت متأكد من إغلاق السنة المالية")}{" "}
              <span className="font-semibold text-ink-900">
                "{closeTarget?.name}"
              </span>
              {t("؟ لن يمكن إضافة أو تعديل حركات في هذه السنة بعد الإغلاق.")}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-400/10">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCloseTarget(null)}
              disabled={isClosing}
            >
              {t("إلغاء")}
            </Button>
            <Button
              type="button"
              onClick={confirmClose}
              disabled={isClosing}
              className="bg-amber-600 hover:bg-amber-600/90"
            >
              {isClosing ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  {t("جارِ الإغلاق...")}
                </span>
              ) : (
                t("تأكيد الإغلاق")
              )}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(reopenTarget)}
        onClose={() => setReopenTarget(null)}
        title={t("تأكيد إعادة فتح السنة المالية")}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-positive/20 bg-positive/[0.04] px-4 py-3">
            <LockOpen
              size={18}
              className="mt-0.5 shrink-0 text-positive"
              strokeWidth={1.8}
            />
            <p className="text-sm leading-relaxed text-ink-700">
              {t("هل أنت متأكد من إعادة فتح السنة المالية")}{" "}
              <span className="font-semibold text-ink-900">
                "{reopenTarget?.name}"
              </span>
              {t("؟ سيصبح بإمكان إضافة وتعديل حركات في هذه السنة مرة أخرى.")}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-400/10">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReopenTarget(null)}
              disabled={isReopening}
            >
              {t("إلغاء")}
            </Button>
            <Button
              type="button"
              onClick={confirmReopen}
              disabled={isReopening}
            >
              {isReopening ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />
                  {t("جارِ إعادة الفتح...")}
                </span>
              ) : (
                t("تأكيد إعادة الفتح")
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FiscalYearsSkeleton() {
  return (
    <div className="rounded-2xl border border-ink-400/10 bg-white shadow-card overflow-hidden animate-fadeUp">
      <div className="h-11 bg-ink-400/5 border-b border-ink-400/10" />

      <div className="divide-y divide-ink-400/5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 px-4 py-3.5"
            style={{ animationDelay: `${index * 30}ms` }}
          >
            <div className="h-3.5 w-28 rounded bg-ink-400/10 animate-pulse" />
            <div className="h-3.5 w-20 rounded bg-ink-400/10 animate-pulse" />
            <div className="h-3.5 w-20 rounded bg-ink-400/10 animate-pulse" />
            <div className="h-5 w-16 rounded-full bg-ink-400/10 animate-pulse" />
            <div className="h-5 w-14 rounded-full bg-ink-400/10 animate-pulse" />
            <div className="h-3.5 w-20 rounded bg-ink-400/10 animate-pulse" />
            <div className="me-auto flex gap-1.5">
              <div className="h-7 w-7 rounded-lg bg-ink-400/10 animate-pulse" />
              <div className="h-7 w-7 rounded-lg bg-ink-400/10 animate-pulse" />
              <div className="h-7 w-7 rounded-lg bg-ink-400/10 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
