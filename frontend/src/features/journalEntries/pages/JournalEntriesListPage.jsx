import PrintButton from "../../../shared/components/ui/PrintButton";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
// src/features/journalEntries/pages/JournalEntriesListPage.jsx

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Eye,
  FileText,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  SlidersHorizontal,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
  Layers3,
  ChevronLeft,
} from "lucide-react";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Pagination from "../../../shared/components/ui/Pagination";
import { selectIsAdmin } from "../../auth/authSlice";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";
import { useGetFiscalYearsSelectQuery } from "../../fiscalYears/fiscalYearsApi";
import {
  useGetJournalEntriesQuery,
  useDeleteJournalEntryMutation,
} from "../journalEntriesApi";
import { useJournalEntriesListPrint } from "../../../shared/hooks/useJournalEntriesListPrint";
import JournalEntriesListPrintTemplate from "../../../shared/components/print/JournalEntriesListPrintTemplate";
import DateInput from "../../../shared/components/ui/DateInput.jsx";

import { t } from "../../../i18n";
import PrintLandscape from "../../../shared/components/PrintLandscape";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import { formatPrintDate } from "../../../lib/printDate.js";
import { getDir, getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
// =========================================================
// Constants
// =========================================================

const ENTRY_TYPE_OPTIONS = [
  { value: "Manual", label: t("يدوي") },
  { value: "Adjustment", label: t("تسوية") },
  { value: "Opening", label: t("افتتاحي") },
  { value: "Automatic", label: t("تلقائي") },
];

const STATUS_OPTIONS = [
  { value: "Posted", label: t("مرحّل") },
  { value: "Reversed", label: t("معكوس") },
];

const DEFAULT_PAGE_SIZE = 20;

// =========================================================
// Helpers
// =========================================================

function money(value) {
  return Number(value ?? 0).toLocaleString(getLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) return "-";

  const date = String(value).split("T")[0];
  const [year, month, day] = date.split("-");

  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
}

function getEntryTypeLabel(type) {
  if (typeof type === "number") {
    return (
      {
        1: t("يدوي"),
        2: t("تسوية"),
        3: t("افتتاحي"),
        4: t("تلقائي"),
      }[type] ?? type
    );
  }

  return (
    {
      Manual: t("يدوي"),
      Adjustment: t("تسوية"),
      Opening: t("افتتاحي"),
      Automatic: t("تلقائي"),
    }[type] ??
    type ??
    "-"
  );
}

function getStatusLabel(status) {
  if (typeof status === "number") {
    return (
      {
        1: t("مرحّل"),
        2: t("معكوس"),
      }[status] ?? status
    );
  }

  return (
    {
      Posted: t("مرحّل"),
      Reversed: t("معكوس"),
    }[status] ??
    status ??
    "-"
  );
}

function getSourceTypeLabel(sourceType) {
  return (
    {
      Invoice: t("فاتورة"),
      CashVoucher: t("سند خزينة"),
      PartnerOpeningBalance: t("رصيد افتتاحي طرف"),
      CashboxOpeningBalance: t("رصيد افتتاحي خزينة"),
      StockOpeningBalance: t("رصيد افتتاحي مخزون"),
    }[sourceType] ??
    sourceType ??
    ""
  );
}

function isAutomaticEntry(entry) {
  return (
    entry?.entryType === "Automatic" ||
    entry?.entryType === 4 ||
    entry?.entryType === "4"
  );
}

function isReversedEntry(entry) {
  return (
    entry?.status === "Reversed" || entry?.status === 2 || entry?.status === "2"
  );
}

/**
 * استخراج العملات الفعلية من سطور القيد
 *
 * مهم:
 * لا نعتمد على اسم الطرف مثل "محمد دولار".
 * العملة الصحيحة تأتي من:
 * line.currency
 */
function getEntryCurrencies(entry) {
  return [
    ...new Set(
      (entry?.lines ?? [])
        .map((line) => line?.currency)
        .filter(Boolean)
        .map((currency) => String(currency).toUpperCase()),
    ),
  ];
}

// =========================================================
// Animation
// =========================================================

const pageVariants = {
  hidden: {
    opacity: 0,
    y: 8,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      ease: "easeOut",
    },
  },
};

const rowVariants = {
  hidden: {
    opacity: 0,
    y: 5,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.18,
      ease: "easeOut",
    },
  },
};

// =========================================================
// Small UI Components
// =========================================================

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  danger = false,
  primary = false,
}) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      disabled={disabled}
      className={`
        inline-flex
        h-10
        items-center
        justify-center
        gap-2
        rounded-xl
        px-4
        text-sm
        font-medium
        transition-all
        duration-200
        disabled:cursor-not-allowed
        disabled:opacity-50
        ${
          primary
            ? `
              bg-primary-500
              text-white
              shadow-sm
              shadow-emerald-900/10
              hover:bg-primary-600
            `
            : danger
              ? `
                text-ink-400
                hover:bg-red-50
                hover:text-red-600
              `
              : `
                border
                border-ink-400/20
                bg-white
                text-ink-600
                shadow-sm
                hover:border-ink-400/20
                hover:bg-ink-50
                hover:text-ink-900
              `
        }
      `}
    >
      <Icon size={16} />
      {label && <span>{label}</span>}
    </motion.button>
  );
}

// =========================================================
// Currency Badge
// =========================================================

function CurrencyBadge({ currency, multi = false }) {
  if (!currency && !multi) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-2.5 py-1.5 text-[0.625rem] font-bold text-ink-400">
        <Coins size={12} />-
      </span>
    );
  }

  if (multi) {
    return (
      <span
        title={t("القيد يحتوي على أكثر من عملة")}
        className="
          inline-flex
          items-center
          gap-1.5
          rounded-lg
          border
          border-amber-200
          bg-amber-50
          px-2.5
          py-1.5
          text-[0.625rem]
          font-bold
          text-amber-700
        "
      >
        <Layers3 size={12} />
        {t("متعدد")}
      </span>
    );
  }

  return (
    <span
      title={t("عملة القيد: {0}", { 0: currency })}
      className="
        inline-flex
        min-w-[48px]
        items-center
        justify-center
        gap-1.5
        rounded-lg
        border
        border-emerald-100
        bg-emerald-50
        px-2.5
        py-1.5
        text-[0.625rem]
        font-extrabold
        tracking-wide
        text-emerald-700
      "
    >
      <Coins size={12} />
      {currency}
    </span>
  );
}

// =========================================================
// Component
// =========================================================

export default function JournalEntriesListPage() {
  const navigate = useNavigate();
  const isAdmin = useSelector(selectIsAdmin);
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();

  // -------------------------------------------------------
  // Filters
  // -------------------------------------------------------

  const [filters, setFilters] = useState({
    search: "",
    fiscalYearId: null,
    entryType: null,
    status: null,
    fromDate: "",
    toDate: "",
  });

  // -------------------------------------------------------
  // Pagination
  // -------------------------------------------------------

  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  // (لو المستخدم اختار سنة محددة من الفلتر نفسه بنحترم اختياره)
  useOnFiscalYearChange((fy) => {
    setFilters((f) =>
      f.fiscalYearId ? f : clampFilterDates(f, ["fromDate", "toDate"], fy),
    );
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  // -------------------------------------------------------
  // Fiscal Years
  // -------------------------------------------------------

  const { data: fiscalYears } = useGetFiscalYearsSelectQuery();

  const fiscalYearOptions = asList(fiscalYears).map((fy) => ({
    value: fy.id,
    label: fy.name,
  }));

  const selectedFiscalYear = fiscalYearOptions.find(
    (option) => String(option.value) === String(filters.fiscalYearId),
  );

  // -------------------------------------------------------
  // Query
  // -------------------------------------------------------

  const queryParams = {
    PageNumber: page,
    PageSize: pageSize,
    Search: filters.search || undefined,
    FiscalYearId: filters.fiscalYearId || undefined,
    EntryType: filters.entryType || undefined,
    Status: filters.status || undefined,
    FromDate: filters.fromDate || undefined,
    ToDate: filters.toDate || undefined,
  };

  const { data, isLoading, isFetching, refetch } =
    useGetJournalEntriesQuery(queryParams);

  const [deleteEntry, { isLoading: isDeleting }] =
    useDeleteJournalEntryMutation();

  const entries = data?.items ?? [];

  // -------------------------------------------------------
  // Print
  // -------------------------------------------------------

  const { printList, printRef } = useJournalEntriesListPrint({
    title: t("تقرير قيود اليومية"),
  });

  // -------------------------------------------------------
  // Summary
  // -------------------------------------------------------

  const summary = useMemo(() => {
    const totalDebit = entries.reduce(
      (sum, entry) => sum + Number(entry.totalDebit ?? 0),
      0,
    );

    const totalCredit = entries.reduce(
      (sum, entry) => sum + Number(entry.totalCredit ?? 0),
      0,
    );

    const currencies = [
      ...new Set(
        entries.flatMap((entry) => getEntryCurrencies(entry)).filter(Boolean),
      ),
    ];

    return {
      totalDebit,
      totalCredit,
      difference: totalDebit - totalCredit,
      count: entries.length,
      currencies,
    };
  }, [entries]);

  // -------------------------------------------------------
  // Filters
  // -------------------------------------------------------

  const updateFilter = (key, value) => {
    setPage(1);

    setFilters((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const resetFilters = () => {
    setPage(1);

    setFilters({
      search: "",
      fiscalYearId: null,
      entryType: null,
      status: null,
      fromDate: "",
      toDate: "",
    });
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.fiscalYearId) ||
    Boolean(filters.entryType) ||
    Boolean(filters.status) ||
    Boolean(filters.fromDate) ||
    Boolean(filters.toDate);

  // -------------------------------------------------------
  // Delete
  // -------------------------------------------------------

  const handleDelete = async (entry) => {
    try {
      await deleteEntry({
        id: entry.id,
        rowVersion: entry.rowVersion,
      }).unwrap();
    } catch (error) {
      console.error(t("فشل حذف القيد"), error);
    }
  };

  // =======================================================
  // Render
  // =======================================================

  return (
    <>
      <PrintLandscape />

      <motion.div
        dir={getDir()}
        variants={pageVariants}
        initial="hidden"
        animate="visible"
        className="
          min-h-screen
          w-full
          overflow-x-hidden
          bg-ink-50
          px-3
          py-4
          sm:px-5
          sm:py-5
          lg:px-7
          lg:py-6
        "
      >
        {/* =================================================
            Header
        ================================================= */}

        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="
                flex
                h-12
                w-12
                shrink-0
                items-center
                justify-center
                rounded-2xl
                bg-emerald-100
                text-emerald-700
                shadow-sm
              "
            >
              <BookOpen size={22} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="sr-only print:not-sr-only print:mb-1 print:font-display print:text-2xl print:font-bold print:text-ink-900">
                  {t("قيود اليومية")}
                </h1>

                {data?.totalCount != null && (
                  <span
                    className="
                      hidden
                      rounded-full
                      bg-ink-100
                      px-2.5
                      py-1
                      text-[0.6875rem]
                      font-semibold
                      text-ink-400
                      sm:inline-flex
                    "
                  >
                    {data.totalCount.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {t("قيد")}
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-xs text-ink-400 sm:text-sm">
                {t("إدارة ومراجعة القيود المحاسبية اليومية")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <ActionButton
              icon={RefreshCw}
              label={t("تحديث")}
              onClick={refetch}
              disabled={isFetching}
            />

            <PrintButton onClick={printList} disabled={isLoading || entries.length === 0} title={t("طباعة")} />

            {!isFiscalYearReadOnly && (
              <ActionButton
                icon={Plus}
                label={t("قيد جديد")}
                primary
                onClick={() => navigate("/dashboard/journal-entries/new")}
              />
            )}
          </div>
        </div>

          <PrintFiltersLine
            items={[
              { label: "من تاريخ", value: formatPrintDate(filters.fromDate) },
              { label: "إلى تاريخ", value: formatPrintDate(filters.toDate) },
              { label: "بحث", value: filters.search },
            ]}
          />

        {isFiscalYearReadOnly && (
          <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
        )}

        {/* =================================================
            Filters
        ================================================= */}

        <div
          className="
            mb-5
            print:hidden
            overflow-hidden
            rounded-2xl
            border
            border-ink-400/20
            bg-white
            shadow-sm
          "
        >
          <div
            className="
              flex
              flex-col
              gap-3
              border-b
              border-ink-400/10
              px-4
              py-3.5
              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:px-5
            "
          >
            <div className="flex items-center gap-2.5">
              <div
                className="
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  bg-emerald-50
                  text-emerald-700
                "
              >
                <SlidersHorizontal size={16} />
              </div>

              <div>
                <h2 className="text-sm font-semibold text-ink-900">
                  {t("تصفية القيود")}
                </h2>

                <p className="text-[0.6875rem] text-ink-400">
                  {t("البحث والتصفية حسب بيانات القيد")}
                </p>
              </div>
            </div>

            {hasActiveFilters && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={resetFilters}
                className="
                  inline-flex
                  items-center
                  justify-center
                  gap-1.5
                  self-start
                  rounded-lg
                  px-2.5
                  py-1.5
                  text-xs
                  font-medium
                  text-ink-400
                  transition
                  hover:bg-red-50
                  hover:text-red-600
                  sm:self-auto
                "
              >
                <RotateCcw size={13} />
                {t("إعادة ضبط")}
              </motion.button>
            )}
          </div>

          <div className="p-4 sm:p-5">
            <div
              className="
                grid
                grid-cols-1
                gap-3.5
                sm:grid-cols-2
                lg:grid-cols-3
                xl:grid-cols-6
              "
            >
              {/* Search */}

              <div className="min-w-0 xl:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("البحث")}
                </label>

                <div className="relative">
                  <Search
                    size={16}
                    className="
                      pointer-events-none
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2
                      text-ink-400
                    "
                  />

                  <input
                    type="text"
                    value={filters.search}
                    onChange={(event) =>
                      updateFilter("search", event.target.value)
                    }
                    placeholder={t("رقم القيد، البيان، المصدر...")}
                    className="
                      h-10
                      w-full
                      rounded-xl
                      border
                      border-ink-400/20
                      bg-ink-50/60
                      py-2.5
                      pl-9
                      pr-9
                      text-sm
                      text-ink-900
                      outline-none
                      transition-all
                      placeholder:text-ink-400
                      hover:border-ink-400/20
                      focus:border-emerald-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-emerald-500/10
                    "
                  />

                  {filters.search && (
                    <button
                      type="button"
                      onClick={() => updateFilter("search", "")}
                      className="
                        absolute
                        left-2.5
                        top-1/2
                        flex
                        h-6
                        w-6
                        -translate-y-1/2
                        items-center
                        justify-center
                        rounded-md
                        text-ink-400
                        transition
                        hover:bg-ink-100
                        hover:text-ink-700
                      "
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Fiscal Year */}

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("السنة المالية")}
                </label>

                <CompactSelect
                  value={filters.fiscalYearId}
                  onChange={(value) => updateFilter("fiscalYearId", value)}
                  options={fiscalYearOptions}
                  placeholder={t("كل السنوات")}
                />
              </div>

              {/* Entry Type */}

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("نوع القيد")}
                </label>

                <CompactSelect
                  value={filters.entryType}
                  onChange={(value) => updateFilter("entryType", value)}
                  options={ENTRY_TYPE_OPTIONS}
                  placeholder={t("كل الأنواع")}
                />
              </div>

              {/* Status */}

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("الحالة")}
                </label>

                <CompactSelect
                  value={filters.status}
                  onChange={(value) => updateFilter("status", value)}
                  options={STATUS_OPTIONS}
                  placeholder={t("كل الحالات")}
                />
              </div>

              {/* From */}

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("من تاريخ")}
                </label>

                <div className="relative">
                  <CalendarDays
                    size={15}
                    className="
                      pointer-events-none
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2
                      text-ink-400
                    "
                  />

                  <DateInput
                    type="date"
                    value={filters.fromDate}
                    onChange={(event) =>
                      updateFilter("fromDate", event.target.value)
                    }
                    className="
                      h-10
                      w-full
                      rounded-xl
                      border
                      border-ink-400/20
                      bg-ink-50/60
                      px-3
                      py-2.5
                      pr-9
                      text-sm
                      text-ink-700
                      outline-none
                      transition
                      hover:border-ink-400/20
                      focus:border-emerald-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-emerald-500/10
                    "
                  />
                </div>
              </div>

              {/* To */}

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-ink-400">
                  {t("إلى تاريخ")}
                </label>

                <div className="relative">
                  <CalendarDays
                    size={15}
                    className="
                      pointer-events-none
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2
                      text-ink-400
                    "
                  />

                  <DateInput
                    type="date"
                    value={filters.toDate}
                    onChange={(event) =>
                      updateFilter("toDate", event.target.value)
                    }
                    className="
                      h-10
                      w-full
                      rounded-xl
                      border
                      border-ink-400/20
                      bg-ink-50/60
                      px-3
                      py-2.5
                      pr-9
                      text-sm
                      text-ink-700
                      outline-none
                      transition
                      hover:border-ink-400/20
                      focus:border-emerald-500
                      focus:bg-white
                      focus:ring-4
                      focus:ring-emerald-500/10
                    "
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================
            Quick Summary
        ================================================= */}

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Debit */}

          <div
            className="
              rounded-2xl
              border
              border-ink-400/20
              bg-white
              px-4
              py-3.5
              shadow-sm
            "
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.6875rem] font-medium text-ink-400">
                  {t("إجمالي المدين")}
                </p>

                <p className="mt-1 text-lg font-bold tabular-nums text-ink-900">
                  {money(summary.totalDebit)}
                </p>
              </div>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <ArrowDownLeft size={17} />
              </div>
            </div>
          </div>

          {/* Credit */}

          <div
            className="
              rounded-2xl
              border
              border-ink-400/20
              bg-white
              px-4
              py-3.5
              shadow-sm
            "
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.6875rem] font-medium text-ink-400">
                  {t("إجمالي الدائن")}
                </p>

                <p className="mt-1 text-lg font-bold tabular-nums text-ink-900">
                  {money(summary.totalCredit)}
                </p>
              </div>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <ArrowUpRight size={17} />
              </div>
            </div>
          </div>

          {/* Currency */}

          <div
            className="
              rounded-2xl
              border
              border-ink-400/20
              bg-white
              px-4
              py-3.5
              shadow-sm
            "
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.6875rem] font-medium text-ink-400">
                  {t("العملات المستخدمة")}
                </p>

                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {summary.currencies.length > 0 ? (
                    summary.currencies.map((currency) => (
                      <span
                        key={currency}
                        className="
                          rounded-md
                          bg-emerald-50
                          px-2
                          py-0.5
                          text-[0.625rem]
                          font-bold
                          text-emerald-700
                        "
                      >
                        {currency}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm font-semibold text-ink-400">
                      -
                    </span>
                  )}
                </div>
              </div>

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Coins size={17} />
              </div>
            </div>
          </div>

          {/* Difference */}

          <div
            className="
              rounded-2xl
              border
              border-ink-400/20
              bg-white
              px-4
              py-3.5
              shadow-sm
            "
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[0.6875rem] font-medium text-ink-400">{t("الفرق")}</p>

                <p
                  className={`
                    mt-1
                    text-lg
                    font-bold
                    tabular-nums
                    ${
                      Math.abs(summary.difference) < 0.01
                        ? "text-emerald-700"
                        : "text-red-600"
                    }
                  `}
                >
                  {money(Math.abs(summary.difference))}
                </p>
              </div>

              <div
                className={`
                  flex
                  h-9
                  w-9
                  items-center
                  justify-center
                  rounded-xl
                  ${
                    Math.abs(summary.difference) < 0.01
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-red-50 text-red-600"
                  }
                `}
              >
                {Math.abs(summary.difference) < 0.01 ? "✓" : "!"}
              </div>
            </div>
          </div>
        </div>

        {/* =================================================
            Table Header
        ================================================= */}

        <div className="mb-3 flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-100 text-ink-400">
              <FileText size={15} />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink-700">
                  {t("القيود اليومية")}
                </span>

                {data?.totalCount != null && (
                  <span
                    className="
                      rounded-full
                      bg-emerald-50
                      px-2
                      py-0.5
                      text-[0.625rem]
                      font-semibold
                      text-emerald-700
                    "
                  >
                    {data.totalCount.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {isFetching && !isLoading && (
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-ink-400">
              <RefreshCw size={12} className="animate-spin" />
              {t("جاري التحديث...")}
            </div>
          )}
        </div>

        {/* =================================================
            Table
        ================================================= */}

        <div
          className="
            w-full
            overflow-hidden
            rounded-2xl
            border
            border-ink-400/20
            bg-white
            shadow-sm
          "
        >
          <div className="w-full overflow-x-auto">
            <div className="je-cards min-w-[1250px]">
              {/* Table Header */}

              <div
                className="
                  je-head
                  grid
                  grid-cols-[100px_105px_minmax(250px,1fr)_95px_100px_125px_125px_95px_105px]
                  gap-2
                  border-b
                  border-ink-400/10
                  bg-ink-50
                  px-4
                  py-3
                  text-[0.625rem]
                  font-bold
                  uppercase
                  tracking-wide
                  text-ink-400
                  sm:px-6
                "
              >
                <span>{t("رقم القيد")}</span>
                <span>{t("التاريخ")}</span>
                <span>{t("البيان / المصدر")}</span>
                <span>{t("النوع")}</span>
                <span>{t("العملة")}</span>
                <span className="text-end">{t("مدين")}</span>
                <span className="text-end">{t("دائن")}</span>
                <span>{t("الحالة")}</span>
                <span className="je-actions text-end">{t("الإجراءات")}</span>
              </div>

              {/* Loading */}

              {isLoading && (
                <div className="divide-y divide-ink-400/10">
                  {Array.from({ length: 7 }).map((_, index) => (
                    <div
                      key={index}
                      className="
                        grid
                        grid-cols-[100px_105px_minmax(250px,1fr)_95px_100px_125px_125px_95px_105px]
                        items-center
                        gap-2
                        px-4
                        py-4
                        sm:px-6
                      "
                    >
                      <div className="h-4 w-20 animate-pulse rounded-md bg-ink-100" />
                      <div className="h-3.5 w-20 animate-pulse rounded-md bg-ink-100" />
                      <div className="h-4 w-52 animate-pulse rounded-md bg-ink-100" />
                      <div className="h-6 w-16 animate-pulse rounded-full bg-ink-100" />
                      <div className="h-6 w-14 animate-pulse rounded-lg bg-ink-100" />
                      <div className="ms-auto h-4 w-20 animate-pulse rounded-md bg-ink-100" />
                      <div className="ms-auto h-4 w-20 animate-pulse rounded-md bg-ink-100" />
                      <div className="h-6 w-16 animate-pulse rounded-full bg-ink-100" />
                      <div className="ms-auto h-8 w-16 animate-pulse rounded-lg bg-ink-100" />
                    </div>
                  ))}
                </div>
              )}

              {/* Rows */}

              {!isLoading && (
                <AnimatePresence mode="popLayout">
                  {entries.map((entry, index) => {
                    const automatic = isAutomaticEntry(entry);
                    const reversed = isReversedEntry(entry);
                    const canModify = isAdmin && !automatic && !isFiscalYearReadOnly;

                    const currencies = getEntryCurrencies(entry);

                    const isMultiCurrency = currencies.length > 1;

                    const primaryCurrency =
                      currencies.length === 1
                        ? currencies[0]
                        : entry.baseCurrency || "EGP";

                    const sourceLabel = getSourceTypeLabel(entry.sourceType);

                    return (
                      <motion.div
                        key={entry.id}
                        variants={rowVariants}
                        initial="hidden"
                        animate="visible"
                        exit={{
                          opacity: 0,
                          x: -8,
                        }}
                        transition={{
                          delay: Math.min(index * 0.02, 0.18),
                        }}
                        className={`
                          group
                          grid
                          grid-cols-[100px_105px_minmax(250px,1fr)_95px_100px_125px_125px_95px_105px]
                          items-center
                          gap-2
                          border-b
                          border-ink-400/10
                          px-4
                          py-3
                          text-sm
                          transition-all
                          duration-200
                          last:border-b-0
                          hover:bg-emerald-50/30
                          sm:px-6
                          je-row
                          ${isFetching ? "opacity-60" : ""}
                        `}
                      >
                        {/* Entry Number */}

                        <button
                          data-label={t("رقم القيد")}
                          type="button"
                          onClick={() =>
                            navigate(`/dashboard/journal-entries/${entry.id}`)
                          }
                          className="
                            w-fit
                            rounded-lg
                            px-2
                            py-1
                            text-xs
                            font-bold
                            tabular-nums
                            text-emerald-700
                            transition
                            hover:bg-emerald-50
                          "
                          title={t("عرض القيد")}
                        >
                          {entry.entryNumber ?? "-"}
                        </button>

                        {/* Date */}

                        <span data-label={t("التاريخ")} className="truncate text-xs tabular-nums text-ink-400">
                          {formatDate(entry.entryDate)}
                        </span>

                        {/* Description / Source */}

                        <button
                          data-label={t("البيان / المصدر")}
                          type="button"
                          onClick={() =>
                            navigate(`/dashboard/journal-entries/${entry.id}`)
                          }
                          className="
                            flex
                            min-w-0
                            flex-col
                            items-start
                            gap-1
                            text-right
                          "
                          title={entry.description}
                        >
                          <span
                            className="
                              flex
                              w-full
                              min-w-0
                              items-center
                              gap-2
                            "
                          >
                            <span
                              className="
                                min-w-0
                                truncate
                                font-medium
                                text-ink-900
                                transition
                                group-hover:text-emerald-700
                              "
                            >
                              {entry.description || t("بدون بيان")}
                            </span>

                            <ChevronLeft
                              size={13}
                              className="
                                shrink-0
                                text-ink-200
                                opacity-0
                                transition
                                group-hover:opacity-100
                              "
                            />
                          </span>

                          {sourceLabel && (
                            <span
                              className="
                                inline-flex
                                max-w-full
                                items-center
                                gap-1.5
                                rounded-md
                                bg-ink-50
                                px-2
                                py-0.5
                                text-[0.6875rem]
                                font-medium
                                text-ink-400
                              "
                            >
                              <FileText size={10} />

                              {sourceLabel}

                              {entry.sourceNumber && (
                                <span className="font-bold text-ink-400">
                                  {entry.sourceNumber}
                                </span>
                              )}
                            </span>
                          )}
                        </button>

                        {/* Type */}

                        <div data-label={t("النوع")}>
                        <span
                          className={`
                            w-fit
                            whitespace-nowrap
                            rounded-lg
                            px-2.5
                            py-1
                            text-[0.625rem]
                            font-semibold
                            ${
                              automatic
                                ? "bg-blue-50 text-blue-700"
                                : "bg-ink-100 text-ink-600"
                            }
                          `}
                        >
                          {getEntryTypeLabel(entry.entryType)}
                        </span>
                        </div>

                        {/* Currency */}

                        <div data-label={t("العملة")} className="flex items-center">
                          <CurrencyBadge
                            currency={primaryCurrency}
                            multi={isMultiCurrency}
                          />
                        </div>

                        {/* Debit */}

                        <div data-label={t("مدين")} className="min-w-0">
                          <div className="flex min-w-0 items-center justify-end gap-1.5">
                            <span
                              className="
                                truncate
                                text-left
                                text-sm
                                font-semibold
                                tabular-nums
                                text-ink-900
                              "
                            >
                              {money(entry.totalDebit)}
                            </span>

                            {primaryCurrency && !isMultiCurrency && (
                              <span className="text-[0.6875rem] font-semibold text-ink-400">
                                {primaryCurrency}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Credit */}

                        <div data-label={t("دائن")} className="min-w-0">
                          <div className="flex min-w-0 items-center justify-end gap-1.5">
                            <span
                              className="
                                truncate
                                text-left
                                text-sm
                                font-semibold
                                tabular-nums
                                text-ink-900
                              "
                            >
                              {money(entry.totalCredit)}
                            </span>

                            {primaryCurrency && !isMultiCurrency && (
                              <span className="text-[0.6875rem] font-semibold text-ink-400">
                                {primaryCurrency}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Status */}

                        <div data-label={t("الحالة")}>
                        <span
                          className={`
                            w-fit
                            whitespace-nowrap
                            rounded-lg
                            px-2.5
                            py-1
                            text-[0.625rem]
                            font-semibold
                            ${
                              reversed
                                ? "bg-red-50 text-red-600"
                                : "bg-emerald-50 text-emerald-700"
                            }
                          `}
                        >
                          {getStatusLabel(entry.status)}
                        </span>
                        </div>

                        {/* Actions */}

                        <div data-label={t("الإجراءات")} className="je-actions flex justify-end gap-1">
                          {canModify ? (
                            <>
                              <motion.button
                                type="button"
                                whileTap={{
                                  scale: 0.9,
                                }}
                                onClick={() =>
                                  navigate(
                                    `/dashboard/journal-entries/${entry.id}/edit`,
                                  )
                                }
                                title={t("تعديل")}
                                className="
                                  flex
                                  h-8
                                  w-8
                                  items-center
                                  justify-center
                                  rounded-lg
                                  text-ink-400
                                  transition-all
                                  hover:bg-emerald-50
                                  hover:text-emerald-700
                                "
                              >
                                <Pencil size={15} />
                              </motion.button>

                              <motion.button
                                type="button"
                                whileTap={{
                                  scale: 0.9,
                                }}
                                disabled={isDeleting}
                                onClick={() => handleDelete(entry)}
                                title={t("حذف")}
                                className="
                                  flex
                                  h-8
                                  w-8
                                  items-center
                                  justify-center
                                  rounded-lg
                                  text-ink-400
                                  transition-all
                                  hover:bg-red-50
                                  hover:text-red-600
                                  disabled:opacity-40
                                "
                              >
                                {isDeleting ? (
                                  <RefreshCw
                                    size={14}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={15} />
                                )}
                              </motion.button>
                            </>
                          ) : (
                            <motion.button
                              type="button"
                              whileTap={{
                                scale: 0.9,
                              }}
                              onClick={() =>
                                navigate(
                                  `/dashboard/journal-entries/${entry.id}`,
                                )
                              }
                              title={t("عرض")}
                              className="
                                flex
                                h-8
                                w-8
                                items-center
                                justify-center
                                rounded-lg
                                text-ink-400
                                transition-all
                                hover:bg-ink-100
                                hover:text-ink-900
                              "
                            >
                              <Eye size={16} />
                            </motion.button>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}

              {/* Empty */}

              {!isLoading && entries.length === 0 && (
                <motion.div
                  initial={{
                    opacity: 0,
                    y: 8,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                  className="
                    flex
                    min-h-[330px]
                    flex-col
                    items-center
                    justify-center
                    px-6
                    py-14
                    text-center
                  "
                >
                  <div
                    className="
                      mb-4
                      flex
                      h-16
                      w-16
                      items-center
                      justify-center
                      rounded-2xl
                      bg-ink-100
                      text-ink-400
                    "
                  >
                    <FileText size={26} />
                  </div>

                  <h3 className="mb-1 text-sm font-semibold text-ink-700">
                    {t("لا توجد قيود مطابقة")}
                  </h3>

                  <p className="max-w-sm text-xs leading-5 text-ink-400">
                    {t("لم يتم العثور على قيود تطابق معايير البحث والتصفية الحالية.")}
                  </p>

                  {hasActiveFilters && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={resetFilters}
                      className="
                        mt-5
                        inline-flex
                        items-center
                        gap-1.5
                        rounded-xl
                        border
                        border-ink-400/20
                        bg-white
                        px-3.5
                        py-2
                        text-xs
                        font-medium
                        text-ink-600
                        shadow-sm
                        transition
                        hover:bg-ink-50
                      "
                    >
                      <RotateCcw size={13} />
                      {t("إعادة ضبط الفلاتر")}
                    </motion.button>
                  )}
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* =================================================
            Pagination
        ================================================= */}

        {data?.totalCount > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            totalCount={data.totalCount}
            totalPages={data?.totalPages ?? 1}
            isFetching={isFetching}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            label={t("قيد")}
          />
        )}
      </motion.div>

      {/* =================================================
          Hidden Print Content
      ================================================= */}

      <div style={{ display: "none" }}>
        <div ref={printRef}>
          <JournalEntriesListPrintTemplate
            entries={entries}
            filters={{
              ...filters,
              fiscalYearName: selectedFiscalYear?.label,
            }}
            summary={summary}
          />
        </div>
      </div>
    </>
  );
}
