import PrintButton from "../../../shared/components/ui/PrintButton";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { seededName } from "../../../i18n";
import { isPhone } from "../../../utils/viewport";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useEffect, useMemo, useRef, useState } from "react";

import { useParams, useSearchParams } from "react-router-dom";

import {
  RefreshCw,
  Search,
  RotateCcw,
  Filter,
  ChevronDown,
  HandCoins,
  Plus,
  Wallet,
  ArrowLeftRight,
} from "lucide-react";

import { AnimatePresence, motion } from "framer-motion";
import { useSelector } from "react-redux";

import {
  useGetCashboxByIdQuery,
  useUpdateCashboxMutation,
} from "../cashboxesApi";
import { useCashboxScope } from "../hooks/useCashboxScope";

import {
  useGetCashVouchersQuery,
  useCreateCashVoucherMutation,
  useUpdateCashVoucherMutation,
  useUpdateDraftCashVoucherMutation,
  useDeleteCashVoucherMutation,
} from "../cashVouchersApi";

import { useGetCashMovementTypeOptionsQuery } from "../cashMovementTypesApi";

import { useGetPartiesSelectQuery } from "../../partners/partiesApi";
import { useGetDriversSelectQuery } from "../../drivers/driversApi";
import { useGetEmployeesSelectQuery } from "../../payroll/payrollApi";

import CashboxLedgerTable from "../components/CashboxLedgerTable";
import CashVoucherFormModal from "../components/CashVoucherFormModal";

import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";

import { useCashboxLedgerPrint } from "../../../shared/hooks/useCashboxLedgerPrint";

import CashboxLedgerPrintTemplate from "../../../shared/components/print/CashboxLedgerPrintTemplate";

import { selectIsAdmin, selectIsAdminOrAccountant } from "../../auth/authSlice";
import { selectSelectedFiscalYearId } from "../../fiscalYears/fiscalYearSlice";
import CashHandoverReportModal from "../components/CashHandoverReportModal";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
import { currencyLabel } from "../../../lib/currencyLabel.js";
const currencySymbols = {
  EGP: t("ج.م"),
  USD: "$",
  EUR: "€",
  GBP: "£",
  SAR: "﷼",
  AED: t("د.إ"),
  KWD: t("د.ك"),
};

const emptyFilters = {
  search: "",
  voucherNumber: "",
  direction: "",
  cashboxId: "",
  cashMovementTypeId: "",
  classification: "",
  partyType: "",
  employeeId: "",
  businessPartnerId: "",
  driverId: "",
  driverTripId: "",
  isDraft: "",
  fromDate: "",
  toDate: "",
  // جديد: بيتدعموا في الإندبوينت الجديد GET /api/v1/CashVouchers
  accountId: "",
  includeSubAccounts: "",
};

const directionOptions = [
  {
    value: "Receipt",
    label: t("وارد"),
  },
  {
    value: "Payment",
    label: t("صادر"),
  },
];

const classificationOptions = [
  {
    value: "PartnerSettlement",
    label: t("تسوية طرف"),
  },
  {
    value: "Expense",
    label: t("مصروف"),
  },
  {
    value: "Revenue",
    label: t("إيراد"),
  },
  {
    value: "Other",
    label: t("أخرى"),
  },
];

const partyTypeOptions = [
  {
    value: "None",
    label: t("بدون طرف"),
  },
  {
    value: "Partner",
    label: t("شريك"),
  },
  {
    value: "Driver",
    label: t("سائق"),
  },
  {
    value: "Other",
    label: t("طرف آخر"),
  },
  {
    value: "Employee",
    label: t("موظف"),
  },
];

const draftOptions = [
  {
    value: "true",
    label: t("مسودة"),
  },
  {
    value: "false",
    label: t("مرحل"),
  },
];

export default function CashboxDetailPage() {
  const { cashboxId } = useParams();
  const isAdmin = useSelector(selectIsAdmin);
  const isAdminOrAccountant = useSelector(selectIsAdminOrAccountant);
  const selectedFiscalYearId = useSelector(selectSelectedFiscalYearId);

  // deep-link لسند معيّن: /dashboard/treasury/:cashboxId?voucherId=123
  // بيستخدمه رقم السند في شاشة المصاريف وكشف حساب العميل وباقي الشاشات
  // اللي بتحيل لحركة. ممكن ييجي معاه fiscalYearId لفتح سنة السند
  // التاريخية من غير ما يغيّر السنة المختارة في الشريط العلوي.
  // بنفلتر بالـvoucherId عشان السند يبان في أول صفحة ولو مكنش في الصفحة الحالية.
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightVoucherId = searchParams.get("voucherId") || "";
  const linkedFiscalYearId = searchParams.get("fiscalYearId") || "";

  const ledgerFiscalYearId = linkedFiscalYearId
    ? Number(linkedFiscalYearId)
    : selectedFiscalYearId;

  // لو المستخدم غيّر السنة من الشريط العلوي بنفسه، منسيبش اللينك
  // التاريخي مسيطر على الكشف — بنشيل بارامترات الـdeep-link ونرجع
  // للسنة المختارة.
  const previousFiscalYearRef = useRef(selectedFiscalYearId);

  useEffect(() => {
    if (previousFiscalYearRef.current === selectedFiscalYearId) {
      return;
    }

    previousFiscalYearRef.current = selectedFiscalYearId;

    // أي تغيير للسنة من الشريط العلوي بيلغي الـdeep-link (سند/سنة
    // تاريخية) عشان الكشف يرجع لسياق السنة المختارة.
    setSearchParams(
      (current) => {
        if (!current.has("fiscalYearId") && !current.has("voucherId")) {
          return current;
        }

        current.delete("fiscalYearId");
        current.delete("voucherId");
        return current;
      },
      { replace: true },
    );
  }, [selectedFiscalYearId, setSearchParams]);

  const [filters, setFilters] = useState({
    draft: {
      ...emptyFilters,
      cashboxId,
    },
    applied: {
      ...emptyFilters,
      cashboxId,
    },
  });

  const [filtersOpen, setFiltersOpen] = useState(() => !isPhone());
  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  useOnFiscalYearChange((fy) => {
    setFilters((prev) => ({
      ...prev,
      draft: clampFilterDates(prev.draft, ["fromDate", "toDate"], fy),
      applied: clampFilterDates(prev.applied, ["fromDate", "toDate"], fy),
    }));
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(25);
  const [showHandover, setShowHandover] = useState(false);
  const [showCreateVoucher, setShowCreateVoucher] = useState(false);

  const { data: cashbox, isFetching: isFetchingCashbox } =
    useGetCashboxByIdQuery(cashboxId);

  const {
    canExecute: canExecuteCashbox,
    isReady: isScopeReady,
  } = useCashboxScope();
  // لو النطاق لسه بيتحمّل (أو رجع خطأ) بنسيب الأزرار ظاهرة مؤقتًا؛
  // السيرفر بيتحقق من الصلاحية وقت التنفيذ. بعد ما النطاق يتحمّل
  // بيتطبّق القفل الفعلي.
  const canExecute = !isScopeReady || canExecuteCashbox(cashboxId);

  const { data: parties, isLoading: isLoadingParties } =
    useGetPartiesSelectQuery();

  const { data: drivers, isLoading: isLoadingDrivers } =
    useGetDriversSelectQuery();

  const { data: employees, isLoading: isLoadingEmployees } =
    useGetEmployeesSelectQuery();

  const {
    data: movementTypesForFilter,
    isLoading: isLoadingMovementTypesFilter,
  } = useGetCashMovementTypeOptionsQuery({
    direction: filters.draft.direction || undefined,
    forPartner:
      filters.draft.classification === "PartnerSettlement" ? true : undefined,
  });

  const movementTypeFilterOptions = useMemo(
    () =>
      asList(movementTypesForFilter).map((type) => ({
        value: String(type.id),
        label: seededName(type.name),
      })),
    [movementTypesForFilter],
  );

  const [createVoucher] = useCreateCashVoucherMutation();
  const [updateVoucher] = useUpdateCashVoucherMutation();
  const [updateDraftVoucher] = useUpdateDraftCashVoucherMutation();
  const [deleteVoucher] = useDeleteCashVoucherMutation();
  const [updateCashbox] = useUpdateCashboxMutation();

  const queryParams = useMemo(
    () => ({
      pageNumber: page,
      pageSize,
      cashboxId,
      search: filters.applied.search || undefined,
      voucherNumber: filters.applied.voucherNumber || undefined,
      direction: filters.applied.direction || undefined,
      cashMovementTypeId: filters.applied.cashMovementTypeId || undefined,
      classification: filters.applied.classification || undefined,
      partyType: filters.applied.partyType || undefined,
      employeeId: filters.applied.employeeId || undefined,
      businessPartnerId: filters.applied.businessPartnerId || undefined,
      driverId: filters.applied.driverId || undefined,
      driverTripId: filters.applied.driverTripId || undefined,
      isDraft:
        filters.applied.isDraft === "true"
          ? "true"
          : filters.applied.isDraft === "false"
            ? "false"
            : undefined,
      fromDate: filters.applied.fromDate || undefined,
      toDate: filters.applied.toDate || undefined,
      // جديد: AccountId / IncludeSubAccounts من الإندبوينت الجديد
      accountId: filters.applied.accountId || undefined,
      includeSubAccounts:
        filters.applied.includeSubAccounts === "true" ? "true" : undefined,
      fiscalYearId: ledgerFiscalYearId || undefined,
    }),
    [cashboxId, page, pageSize, filters.applied, ledgerFiscalYearId],
  );

  const { data, isLoading, isFetching, isError, refetch } =
    useGetCashVouchersQuery(queryParams);

  const cashboxCurrency = cashbox?.currency || "EGP";
  const cashboxBaseCurrency = cashbox?.baseCurrency || "EGP";
  const isForeignCashbox = cashboxCurrency !== cashboxBaseCurrency;

  const fmt = (number) =>
    Number(number ?? 0).toLocaleString(getLocale(), {
      maximumFractionDigits: 2,
    });

  const setFilter = (key, value) => {
    setFilters((previous) => ({
      ...previous,
      draft: {
        ...previous.draft,
        [key]: value,
      },
    }));
  };

  const handleSearch = () => {
    setFilters((previous) => ({
      ...previous,
      applied: {
        ...previous.draft,
      },
    }));

    setPage(1);
  };

  const handleReset = () => {
    const reset = {
      ...emptyFilters,
      cashboxId,
    };

    setFilters({
      draft: reset,
      applied: reset,
    });

    setPage(1);
  };

  const activeFilters = useMemo(
    () =>
      Object.entries(filters.draft).filter(
        ([key, value]) =>
          key !== "cashboxId" &&
          value !== "" &&
          value !== null &&
          value !== undefined,
      ).length,
    [filters.draft],
  );

  const handlePartyTypeChange = (value) => {
    setFilters((previous) => ({
      ...previous,
      draft: {
        ...previous.draft,
        partyType: value,
        employeeId: value === "Employee" ? previous.draft.employeeId : "",
        businessPartnerId:
          value === "Partner" ? previous.draft.businessPartnerId : "",
        driverId: value === "Driver" ? previous.draft.driverId : "",
        driverTripId: value === "Driver" ? previous.draft.driverTripId : "",
      },
    }));
  };

  async function handleAddVoucher(payload) {
    await createVoucher({
      ...payload,
      cashboxId,
    }).unwrap();
  }

  async function handleUpdateVoucher(payload) {
    await updateVoucher({
      ...payload,
      cashboxId,
    }).unwrap();
  }

  // تعديل مسودة بدون توصيف: PUT /CashVouchers/{id}/draft (بدون ترحيل).
  async function handleUpdateDraftVoucher(payload) {
    await updateDraftVoucher({
      ...payload,
      cashboxId,
    }).unwrap();
  }

  // حذف حركة/سند مستقل — للأدمن أو المحاسب، حتى بعد التوصيف/الترحيل.
  // DELETE /CashVouchers/{id}?rowVersion=...
  async function handleDeleteVoucher({ id, rowVersion }) {
    await deleteVoucher({ id, rowVersion }).unwrap();
  }

  // حذف الرصيد الافتتاحي اليدوي للخزنة = تصفير الرصيد الافتتاحي.
  // الرصيد الافتتاحي مملوك للخزنة نفسها وليس سندًا، فبيتحذف من هنا.
  // الباك بيرفض لو فيه سندات على الخزنة (OpeningOrCurrencyChangeNotAllowed).
  async function handleDeleteOpeningBalance() {
    if (!isAdmin) {
      throw new Error(t("ليس لديك صلاحية حذف الرصيد الافتتاحي"));
    }

    if (!cashbox) {
      throw new Error(t("بيانات الخزنة غير متاحة"));
    }

    await updateCashbox({
      id: cashbox.id,
      rowVersion: cashbox.rowVersion,
      name: cashbox.name,
      currency: cashbox.currency,
      openingBalance: 0,
      openingBalanceDate: cashbox.openingBalanceDate,
      openingExchangeRate: cashbox.openingExchangeRate,
      isActive: cashbox.isActive,
      notes: cashbox.notes ?? "",
    }).unwrap();
  }

  const handlePageChange = (newPage) => {
    setPage(newPage);
  };

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  const { printList, printRef } = useCashboxLedgerPrint({
    title: t("كشف حركة {0}", { 0: cashbox?.name || "الخزنة" }),
  });

  return (
    <div className="animate-fadeUp space-y-6">
      <div className="rounded-2xl border border-ink-400/10 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-ink-900">
                {cashbox?.name || t("الخزنة")}
              </h1>

              {cashbox && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    isForeignCashbox
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-primary-200 bg-primary-50 text-primary-600"
                  }`}
                >
                  {currencyLabel(currencySymbols, cashboxCurrency)}
                </span>
              )}
            </div>

            <p className="mt-2 text-sm text-ink-400">
              {t("سجل حركة الخزنة اليومية — وارد، صادر، ورصيد تراكمي")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cashbox && (
              <div className="rounded-xl border border-ink-400/10 bg-ink-900/[0.02] px-3.5 py-2">
                <p className="flex items-center gap-1 text-[0.6875rem] text-ink-400">
                  <Wallet size={12} className="shrink-0" />
                  {t("الرصيد الحالي")}
                </p>

                <p className="num mt-0.5 text-xl font-bold leading-6 text-ink-900">
                  {fmt(cashbox.currentBalance)}{" "}
                  <span className="text-sm font-semibold text-ink-400">
                    {cashboxCurrency}
                  </span>
                </p>

                {isForeignCashbox && (
                  <p className="num mt-0.5 flex items-center gap-1 text-[0.6875rem] text-ink-400">
                    <ArrowLeftRight size={11} className="shrink-0" />≈
                    {fmt(
                      cashbox.currentBalance *
                        (cashbox.currentExchangeRate ??
                          cashbox.openingExchangeRate ??
                          1),
                    )}
                    {cashboxBaseCurrency}
                    <span className="mx-0.5 text-ink-300">•</span>
                    <span title={t("سعر الصرف")}>
                      {fmt(
                        cashbox.currentExchangeRate ??
                          cashbox.openingExchangeRate ??
                          1,
                      )}
                    </span>
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canExecute && (
                <Button onClick={() => setShowCreateVoucher(true)} title={t("سند جديد")}>
                  <Plus size={16} />
                  {t("سند جديد")}
                </Button>
              )}

              <Button
                variant="outline"
                onClick={() => setShowHandover(true)}
                title={t("تسليم وردية")}
              >
                <HandCoins size={16} />
                {t("تسليم وردية")}
              </Button>

              <PrintButton onClick={printList} title={t("طباعة الكشف")} />

              <Button variant="outline" onClick={refetch} title={t("تحديث البيانات")}>
                <RefreshCw
                  size={16}
                  className={
                    isFetching || isFetchingCashbox ? "animate-spin" : ""
                  }
                />
                {t("تحديث")}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-ink-400/20 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => setFiltersOpen((previous) => !previous)}
          className="flex w-full items-center justify-between px-5 py-4 transition hover:bg-ink-50"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
              <Filter size={18} className="text-primary-600" />
            </div>

            <div className="text-start">
              <h3 className="font-semibold">{t("فلاتر البحث")}</h3>

              <span className="text-xs text-ink-400">
                {activeFilters} {t("فلتر مفعل")}
              </span>
            </div>
          </div>

          <motion.div
            animate={{
              rotate: filtersOpen ? 180 : 0,
            }}
          >
            <ChevronDown size={20} />
          </motion.div>
        </button>

        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.form
              onSubmit={(event) => {
                event.preventDefault();
                handleSearch();
              }}
              initial={{
                height: 0,
                opacity: 0,
              }}
              animate={{
                height: "auto",
                opacity: 1,
              }}
              exit={{
                height: 0,
                opacity: 0,
              }}
              transition={{
                duration: 0.25,
              }}
            >
              <div className="border-t p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  <Input
                    label={t("بحث عام")}
                    placeholder={t("رقم السند، البيان، الطرف...")}
                    value={filters.draft.search}
                    onChange={(event) =>
                      setFilter("search", event.target.value)
                    }
                  />

                  <Input
                    label={t("رقم السند")}
                    placeholder={t("رقم السند")}
                    value={filters.draft.voucherNumber}
                    onChange={(event) =>
                      setFilter("voucherNumber", event.target.value)
                    }
                  />

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("اتجاه الحركة")}
                    </label>

                    <CompactSelect
                      options={directionOptions}
                      value={filters.draft.direction}
                      onChange={(value) => setFilter("direction", value)}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("الخزنة")}
                    </label>

                    <Input value={cashbox?.name || ""} disabled />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("نوع الحركة")}
                    </label>

                    <CompactSelect
                      options={movementTypeFilterOptions}
                      value={filters.draft.cashMovementTypeId}
                      onChange={(value) =>
                        setFilter("cashMovementTypeId", value)
                      }
                      isLoading={isLoadingMovementTypesFilter}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("التصنيف")}
                    </label>

                    <CompactSelect
                      options={classificationOptions}
                      value={filters.draft.classification}
                      onChange={(value) => setFilter("classification", value)}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("نوع الطرف")}
                    </label>

                    <CompactSelect
                      options={partyTypeOptions}
                      value={filters.draft.partyType}
                      onChange={handlePartyTypeChange}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("الموظف")}
                    </label>

                    <CompactSelect
                      options={asList(employees).map((employee) => ({
                        value: employee.id,
                        label: employee.name,
                      }))}
                      value={filters.draft.employeeId}
                      onChange={(value) => setFilter("employeeId", value)}
                      isLoading={isLoadingEmployees}
                      isDisabled={
                        filters.draft.partyType !== "" &&
                        filters.draft.partyType !== "Employee"
                      }
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("الشريك")}
                    </label>

                    <CompactSelect
                      options={asList(parties).map((party) => ({
                        value: party.id,
                        label: party.name,
                      }))}
                      value={filters.draft.businessPartnerId}
                      onChange={(value) =>
                        setFilter("businessPartnerId", value)
                      }
                      isLoading={isLoadingParties}
                      isDisabled={
                        filters.draft.partyType !== "" &&
                        filters.draft.partyType !== "Partner"
                      }
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("السائق")}
                    </label>

                    <CompactSelect
                      options={asList(drivers).map((driver) => ({
                        value: driver.id,
                        label: driver.name,
                      }))}
                      value={filters.draft.driverId}
                      onChange={(value) => setFilter("driverId", value)}
                      isLoading={isLoadingDrivers}
                      isDisabled={
                        filters.draft.partyType !== "" &&
                        filters.draft.partyType !== "Driver"
                      }
                      placeholder={t("الكل")}
                    />
                  </div>

                  <Input
                    label={t("رقم رحلة السائق")}
                    placeholder="Trip ID"
                    value={filters.draft.driverTripId}
                    onChange={(event) =>
                      setFilter("driverTripId", event.target.value)
                    }
                    disabled={
                      filters.draft.partyType !== "" &&
                      filters.draft.partyType !== "Driver"
                    }
                  />

                  <Input
                    label={t("رقم الحساب (AccountId)")}
                    placeholder={t("اختياري")}
                    value={filters.draft.accountId}
                    onChange={(event) =>
                      setFilter("accountId", event.target.value)
                    }
                  />

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("تضمين الحسابات الفرعية")}
                    </label>

                    <CompactSelect
                      options={[
                        { value: "true", label: t("نعم") },
                        { value: "false", label: t("لا") },
                      ]}
                      value={filters.draft.includeSubAccounts}
                      onChange={(value) =>
                        setFilter("includeSubAccounts", value)
                      }
                      isDisabled={!filters.draft.accountId}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("حالة السند")}
                    </label>

                    <CompactSelect
                      options={draftOptions}
                      value={filters.draft.isDraft}
                      onChange={(value) => setFilter("isDraft", value)}
                      placeholder={t("الكل")}
                    />
                  </div>

                  <Input
                    type="date"
                    label={t("من تاريخ")}
                    value={filters.draft.fromDate}
                    onChange={(event) =>
                      setFilter("fromDate", event.target.value)
                    }
                  />

                  <Input
                    type="date"
                    label={t("إلى تاريخ")}
                    value={filters.draft.toDate}
                    onChange={(event) =>
                      setFilter("toDate", event.target.value)
                    }
                  />
                </div>

                <div className="mt-6 flex justify-end gap-3 border-t border-ink-400/20 pt-5">
                  <Button type="button" variant="outline" onClick={handleReset}>
                    <RotateCcw size={16} />
                    {t("إعادة تعيين")}
                  </Button>

                  <Button type="submit">
                    <Search size={16} />
                    {t("بحث")}
                  </Button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
      <div className="overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card">
        <CashboxLedgerTable
          cashboxId={cashboxId}
          cashboxCurrency={cashboxCurrency}
          cashboxBaseCurrency={cashboxBaseCurrency}
          data={data}
          isLoading={isLoading}
          isFetching={isFetching}
          isError={isError}
          refetch={refetch}
          partyOptions={parties || []}
          driverOptions={drivers || []}
          employeeOptions={employees || []}
          onAddVoucher={handleAddVoucher}
          onUpdateVoucher={handleUpdateVoucher}
          onUpdateDraftVoucher={handleUpdateDraftVoucher}
          onDeleteVoucher={
            isAdminOrAccountant ? handleDeleteVoucher : undefined
          }
          onDeleteOpeningBalance={
            isAdmin ? handleDeleteOpeningBalance : undefined
          }
          canExecute={canExecute}
          page={page}
          pageSize={pageSize}
          totalCount={data?.totalCount || 0}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          highlightVoucherId={highlightVoucherId}
        />
      </div>
      {showHandover && (
        <CashHandoverReportModal
          isOpen={showHandover}
          onClose={() => setShowHandover(false)}
          cashboxId={cashboxId}
          cashboxName={cashbox?.name || t("الخزنة")}
        />
      )}
      <CashVoucherFormModal
        isOpen={showCreateVoucher}
        onClose={() => setShowCreateVoucher(false)}
        cashboxId={cashboxId}
        onCreated={refetch}
      />
      <div className="hidden">
        <div ref={printRef}>
          <CashboxLedgerPrintTemplate
            cashbox={cashbox}
            items={data?.items || []}
            fromDate={filters.applied.fromDate}
            toDate={filters.applied.toDate}
          />
        </div>
      </div>
    </div>
  );
}
