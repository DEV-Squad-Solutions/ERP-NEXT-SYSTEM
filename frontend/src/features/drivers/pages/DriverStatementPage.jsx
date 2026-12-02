import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { seededName } from "../../../i18n";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
// features/drivers/pages/DriverStatementPage.jsx

import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { selectSelectedFiscalYearId } from "../../fiscalYears/fiscalYearSlice";
import {
  AlertCircle,
  RefreshCw,
  FileSearch,
  Search,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  Wallet,
  TrendingUp,
  TrendingDown,
  Truck,
  UserPlus,
  Printer,
} from "lucide-react";

import {
  useGetDriverStatementQuery,
  useGetDriversSelectQuery,
} from "../driversApi";

import { useGetCashMovementTypeOptionsQuery } from "../../cashboxes/cashMovementTypesApi";
import QuickAddDriverModal from "../components/QuickAddDriverModal";
import DriverStatementPrintTemplate from "../../../shared/components/print/DriverStatementPrintTemplate";
import { useDriverStatementPrint } from "../../../shared/hooks/useDriverStatementPrint";
import AccessDeniedState from "../../../shared/components/ui/AccessDeniedState";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
const directionOptions = [
  { value: "Receipt", label: t("وارد") },
  { value: "Payment", label: t("صادر") },
];

const hasCostOptions = [
  { value: "", label: t("الكل") },
  { value: "true", label: t("بها تكلفة") },
  { value: "false", label: t("بدون تكلفة") },
];

const emptyFilters = {
  search: "",
  fromDate: "",
  toDate: "",
  direction: "",
  cashMovementTypeId: "",
  driverTripId: "",
  invoiceNumber: "",
  transactionsWithoutTrip: false,
  hasCost: "",
};

const fmt = (v) => Number(v || 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 });

function BalanceBadge({ description }) {
  const isOwedByDriver = description?.includes("مطلوب من السائق");
  const isOwedToDriver = description?.includes("مطلوب دفعه");

  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[0.625rem] font-medium whitespace-nowrap ${
        isOwedByDriver
          ? "text-positive bg-positive/10"
          : isOwedToDriver
            ? "text-negative bg-negative/10"
            : "text-ink-400 bg-ink-400/10"
      }`}
    >
      {description}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  description,
  tone,
  highlight,
  icon: Icon,
}) {
  return (
    <div
      className={`group relative rounded-xl border px-3 py-2.5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card ${
        highlight
          ? "border-primary-200 bg-gradient-to-br from-primary-500/[0.06] to-primary-500/[0.02]"
          : "border-ink-400/10 bg-white"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <p className="text-[0.6875rem] text-ink-400 truncate">{label}</p>

        {Icon && (
          <div
            className={`w-6 h-6 shrink-0 rounded-lg flex items-center justify-center ${
              tone === "negative"
                ? "bg-negative/10 text-negative"
                : tone === "positive"
                  ? "bg-positive/10 text-positive"
                  : "bg-ink-900/[0.05] text-ink-400"
            }`}
          >
            <Icon size={12} />
          </div>
        )}
      </div>

      <p
        className={`text-[0.9375rem] font-bold num leading-5 ${
          tone === "negative"
            ? "text-negative"
            : tone === "positive"
              ? "text-positive"
              : "text-ink-900"
        }`}
      >
        {value}
      </p>

      {description && (
        <p
          className="text-[0.625rem] text-ink-400 mt-0.5 truncate leading-4"
          title={description}
        >
          {description}
        </p>
      )}
    </div>
  );
}

export default function DriverStatementPage() {
  const [driverId, setDriverId] = useState("");
  const selectedFiscalYearId = useSelector(selectSelectedFiscalYearId);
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
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showAddDriver, setShowAddDriver] = useState(false);

  const {
    data: drivers,
    isLoading: isLoadingDrivers,
    isError: isDriversError,
    refetch: refetchDrivers,
  } = useGetDriversSelectQuery();

  const {
    data: movementTypeOptions,
    isLoading: isLoadingMovementTypes,
    isError: isMovementTypesError,
    refetch: refetchMovementTypes,
  } = useGetCashMovementTypeOptionsQuery();

  const { data, isLoading, isFetching, isError, error, refetch } =
    useGetDriverStatementQuery(
      {
        DriverId: driverId,
        PageNumber: page,
        PageSize: pageSize,
        Search: applied.search || undefined,
        FromDate: applied.fromDate || undefined,
        ToDate: applied.toDate || undefined,
        Direction: applied.direction || undefined,
        CashMovementTypeId: applied.cashMovementTypeId || undefined,
        DriverTripId: applied.driverTripId || undefined,
        InvoiceNumber: applied.invoiceNumber || undefined,
        TransactionsWithoutTrip: applied.transactionsWithoutTrip || undefined,
        HasCost:
          applied.hasCost === "" ? undefined : applied.hasCost === "true",
        FiscalYearId: selectedFiscalYearId || undefined,
      },
      {
        skip: !driverId,
      },
    );

  const setField = (key, value) => {
    setDraft((d) => ({
      ...d,
      [key]: value,
    }));
  };

  const handleDriverChange = (id) => {
    setDriverId(id);
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
    setFiltersOpen(false);
  };

  const handleDriverCreated = (newDriver) => {
    setShowAddDriver(false);
    handleDriverChange(newDriver.id);
  };

  const handleSearch = () => {
    setApplied(draft);
    setPage(1);
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  };

  const activeFiltersCount = useMemo(
    () =>
      Object.entries(applied).filter(([key, value]) => {
        if (key === "transactionsWithoutTrip") {
          return value === true;
        }

        return value !== "" && value !== undefined && value !== null;
      }).length,
    [applied],
  );

  const rows = data?.items || [];
  const summary = data?.summary;

  const selectedDriverName =
    drivers?.find((d) => d.id === driverId)?.name || "";
  const { printStatement, printRef } = useDriverStatementPrint({
    title: t("كشف حساب - {0}", { 0: selectedDriverName || "السائق" }),
  });
  return (
    <div className="animate-fadeUp space-y-3">
      {/* ================= HEADER ================= */}

      <div className="flex flex-col xl:flex-row xl:items-center gap-3 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0 xl:flex-1">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-primary-50 text-primary-500 flex items-center justify-center">
            <Truck size={17} />
          </div>

          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-ink-900 leading-6">
              {t("كشف حساب السائقين")}
            </h2>

            <p className="text-[0.6875rem] text-ink-400 mt-0.5 truncate">
              {t("المدفوع والمستلم وتكاليف الرحلات")}
            </p>
          </div>
        </div>

        {/* اختيار السائق */}

        <div className="flex items-center gap-2 flex-1 xl:max-w-[420px]">
          <div className="flex-1 min-w-0">
            <CompactSelect
              label={t("السائق")}
              options={
                drivers?.map((d) => ({
                  value: d.id,
                  label: d.name,
                })) || []
              }
              value={driverId}
              onChange={handleDriverChange}
              isLoading={isLoadingDrivers}
              isDisabled={isDriversError}
              placeholder={
                isDriversError
                  ? t("تعذر تحميل السائقين")
                  : isLoadingDrivers
                    ? t("جارِ التحميل...")
                    : t("اختر السائق")
              }
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAddDriver(true)}
            className="shrink-0 w-9 h-9 rounded-lg text-primary-500 hover:bg-primary-50 transition-colors flex items-center justify-center"
            title={t("إضافة سائق جديد")}
          >
            <UserPlus size={17} />
          </button>
        </div>

        {/* Actions */}

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            onClick={refetch}
            disabled={!driverId || isFetching}
            className="h-9 px-3"
          >
            <RefreshCw size={14} className={isFetching ? "animate-spin" : ""} />
            {t("تحديث")}
          </Button>

          <Button
            variant="outline"
            onClick={printStatement}
            disabled={!driverId || rows.length === 0 || isLoading}
            className="h-9 px-3"
          >
            <Printer size={14} />
            {t("طباعة")}
          </Button>
        </div>
      </div>

      {isDriversError && (
        <button
          type="button"
          onClick={refetchDrivers}
          className="inline-flex items-center gap-1 text-[0.6875rem] text-negative hover:underline print:hidden"
        >
          <AlertCircle size={11} />
          {t("تعذر تحميل قائمة السائقين، أعد المحاولة")}
        </button>
      )}

      {!driverId ? (
        <div className="text-center py-14 border border-dashed border-ink-400/20 rounded-2xl animate-fadeUp">
          <div className="w-12 h-12 rounded-full bg-ink-400/5 flex items-center justify-center mx-auto mb-2.5">
            <Truck size={21} className="text-ink-400/50" strokeWidth={1.6} />
          </div>

          <p className="text-sm text-ink-400">{t("اختر سائق لعرض كشف حسابه")}</p>
        </div>
      ) : (
        <>
          {/* ================= PRINT HEADER ================= */}

          <div className="hidden print:block mb-2">
            <h2 className="text-xl font-bold text-ink-900">
              {t("كشف حساب —")} {selectedDriverName}
            </h2>

            <p className="text-xs text-ink-400">
              {applied.fromDate ? formatDate(applied.fromDate) : "—"} {t("إلى")} {applied.toDate ? formatDate(applied.toDate) : "—"}
            </p>
          </div>

          {/* ================= FILTERS ================= */}

          <div className="bg-white rounded-xl border border-ink-400/10 shadow-card overflow-hidden print:hidden">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 transition-colors hover:bg-ink-900/[0.015]"
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={14} className="text-ink-400" />

                <span className="text-xs font-medium text-ink-900">
                  {t("الفلاتر")}
                </span>

                {activeFiltersCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-primary-500 text-white text-[0.5625rem] font-semibold">
                    {activeFiltersCount}
                  </span>
                )}
              </div>

              <ChevronDown
                size={15}
                className={`text-ink-400 transition-transform duration-300 ${
                  filtersOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <div
              className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
                filtersOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <div className="px-3.5 pb-3 pt-1 border-t border-ink-400/10">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 mt-2.5">
                    <Input
                      label={t("بحث")}
                      value={draft.search}
                      onChange={(e) => setField("search", e.target.value)}
                      placeholder={t("ابحث...")}
                    />

                    <Input
                      label={t("من تاريخ")}
                      type="date"
                      value={draft.fromDate}
                      onChange={(e) => setField("fromDate", e.target.value)}
                    />

                    <Input
                      label={t("إلى تاريخ")}
                      type="date"
                      value={draft.toDate}
                      onChange={(e) => setField("toDate", e.target.value)}
                    />

                    <div>
                      <label className="block text-[0.6875rem] font-medium text-ink-400 mb-1">
                        {t("اتجاه الحركة")}
                      </label>

                      <CompactSelect
                        options={directionOptions}
                        value={draft.direction}
                        onChange={(val) => setField("direction", val)}
                        placeholder={t("الكل")}
                      />
                    </div>

                    <div>
                      <label className="block text-[0.6875rem] font-medium text-ink-400 mb-1">
                        {t("نوع الحركة")}
                      </label>

                      <CompactSelect
                        options={
                          movementTypeOptions?.map((t) => ({
                            value: t.id,
                            label: seededName(t.name),
                          })) || []
                        }
                        value={draft.cashMovementTypeId}
                        onChange={(val) => setField("cashMovementTypeId", val)}
                        isLoading={isLoadingMovementTypes}
                        isDisabled={isMovementTypesError}
                        placeholder={
                          isMovementTypesError
                            ? t("تعذر التحميل")
                            : isLoadingMovementTypes
                              ? t("جارِ التحميل...")
                              : t("الكل")
                        }
                      />

                      {isMovementTypesError && (
                        <button
                          type="button"
                          onClick={refetchMovementTypes}
                          className="inline-flex items-center gap-1 text-[0.625rem] text-negative hover:underline mt-1"
                        >
                          <AlertCircle size={10} />
                          {t("أعد المحاولة")}
                        </button>
                      )}
                    </div>

                    <Input
                      label={t("رقم الرحلة")}
                      type="number"
                      value={draft.driverTripId}
                      onChange={(e) => setField("driverTripId", e.target.value)}
                    />

                    <Input
                      label={t("رقم الفاتورة")}
                      value={draft.invoiceNumber}
                      onChange={(e) =>
                        setField("invoiceNumber", e.target.value)
                      }
                    />

                    <div>
                      <label className="block text-[0.6875rem] font-medium text-ink-400 mb-1">
                        {t("تكلفة الرحلة")}
                      </label>

                      <CompactSelect
                        options={hasCostOptions}
                        value={draft.hasCost}
                        onChange={(val) => setField("hasCost", val)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-2.5 pt-2.5 border-t border-ink-400/10">
                    <label className="flex items-center gap-2 text-xs text-ink-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={draft.transactionsWithoutTrip}
                        onChange={(e) =>
                          setField("transactionsWithoutTrip", e.target.checked)
                        }
                        className="rounded border-ink-400/30 accent-primary-500"
                      />
                      {t("سندات عامة بدون رحلة فقط")}
                    </label>

                    <div className="flex gap-2">
                      <Button onClick={handleSearch} className="h-8 px-3">
                        <Search size={13} />
                        {t("بحث")}
                      </Button>

                      <Button
                        variant="outline"
                        onClick={handleReset}
                        className="h-8 px-3"
                      >
                        <RotateCcw size={13} />
                        {t("تصفير")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================= SUMMARY ================= */}

          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-[68px] rounded-xl bg-ink-400/5 animate-pulse"
                  style={{
                    animationDelay: `${i * 60}ms`,
                  }}
                />
              ))}
            </div>
          ) : (
            summary && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 animate-fadeUp">
                <SummaryCard
                  label={t("رصيد أول المدة")}
                  value={fmt(summary.openingBalanceAmount)}
                  description={summary.openingBalanceDescription}
                  icon={Wallet}
                />

                <SummaryCard
                  label={t("إجمالي المدفوع للسائق")}
                  value={fmt(summary.totalPaidToDriver)}
                  tone="negative"
                  icon={TrendingDown}
                />

                <SummaryCard
                  label={t("إجمالي المستلم منه")}
                  value={fmt(summary.totalReceivedFromDriver)}
                  tone="positive"
                  icon={TrendingUp}
                />

                <SummaryCard
                  label={t("إجمالي تكلفة الرحلات")}
                  value={fmt(summary.totalTripCost)}
                  icon={Truck}
                />

                <SummaryCard
                  label={t("رصيد آخر المدة")}
                  value={fmt(summary.closingBalanceAmount)}
                  description={summary.closingBalanceDescription}
                  icon={Wallet}
                  highlight
                />
              </div>
            )
          )}

          {/* ================= TABLE ================= */}

          {isLoading ? (
            <div className="rounded-xl border border-ink-400/10 bg-white shadow-card overflow-hidden">
              <div className="h-9 bg-ink-900/[0.03] border-b border-ink-400/10" />

              <div className="divide-y divide-ink-400/5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-2.5 py-2"
                    style={{
                      animationDelay: `${i * 60}ms`,
                    }}
                  >
                    <div className="h-3 w-14 rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 w-16 rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 w-28 rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 w-14 rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 flex-1 max-w-[160px] rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 w-16 rounded bg-ink-400/10 animate-pulse" />
                    <div className="h-3 w-14 rounded bg-ink-400/10 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          ) : isError && error?.status === 403 ? (
            <AccessDeniedState
              title={t("غير مصرح بعرض كشف السائق")}
              message={t("مش عندك صلاحية عرض كشف الحساب ده. تواصل مع مسؤول النظام لو محتاج الصلاحية.")}
              onRetry={refetch}
            />
          ) : isError ? (
            <div className="text-center py-12 border border-dashed border-negative/25 bg-negative/[0.02] rounded-xl animate-fadeUp">
              <AlertCircle
                size={29}
                className="mx-auto text-negative/70 mb-2.5"
                strokeWidth={1.6}
              />

              <p className="text-ink-900 font-medium text-sm mb-1">
                {t("حدث خطأ في تحميل الكشف")}
              </p>

              <button
                onClick={refetch}
                className="inline-flex items-center gap-2 text-xs font-medium text-primary-500 hover:text-primary-600 bg-primary-50 hover:bg-primary-100 px-3.5 py-1.5 rounded-lg transition-colors mt-2"
              >
                <RefreshCw size={12} />
                {t("إعادة المحاولة")}
              </button>
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-ink-400/20 rounded-xl animate-fadeUp">
              <FileSearch
                size={21}
                className="mx-auto text-ink-400/50 mb-2.5"
                strokeWidth={1.6}
              />

              <p className="text-ink-900 font-medium text-sm mb-1">
                {t("لا توجد حركات مطابقة")}
              </p>

              <p className="text-xs text-ink-400">{t("جرّب تعديل الفلاتر")}</p>
            </div>
          ) : (
            <>
              <div
                className={`overflow-x-auto custom-scroll rounded-xl border border-ink-400/10 bg-white shadow-card transition-opacity duration-200 print:overflow-visible print:border-0 print:shadow-none ${
                  isFetching ? "opacity-60" : ""
                }`}
              >
                <table className="w-full text-start border-collapse min-w-[1180px] print:min-w-0">
                  <thead>
                    <tr className="bg-ink-900/[0.03] text-ink-400 text-[0.625rem] print:bg-transparent print:text-ink-600">
                      {/* الرصيد */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("الرصيد")}
                      </th>

                      {/* المدفوع للسائق */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 text-negative whitespace-nowrap">
                        {t("مدفوع للسائق")}
                      </th>

                      {/* المستلم منه */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 text-positive whitespace-nowrap">
                        {t("مستلم منه")}
                      </th>

                      {/* البلد */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("البلد")}
                      </th>

                      {/* الخزنة */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("الخزنة")}
                      </th>

                      {/* البيان */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 min-w-[180px]">
                        {t("البيان")}
                      </th>

                      {/* الرحلة */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("الرحلة")}
                      </th>

                      {/* تكلفة الرحلة */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("تكلفة الرحلة")}
                      </th>

                      {/* الفاتورة */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 whitespace-nowrap">
                        {t("الفاتورة")}
                      </th>

                      {/* العميل */}
                      <th className="px-2 py-2 font-medium border-e border-ink-400/5 min-w-[120px]">
                        {t("العميل")}
                      </th>

                      {/* التاريخ */}
                      <th className="px-2 py-2 font-medium whitespace-nowrap">
                        {t("التاريخ")}
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {rows.map((row, idx) => (
                      <tr
                        key={`${row.sourceId}-${row.date}-${idx}`}
                        className="border-b border-ink-400/5 last:border-0 hover:bg-primary-50/30 transition-colors animate-fadeUp print:hover:bg-transparent"
                        style={{
                          animationDelay: `${Math.min(idx, 12) * 25}ms`,
                        }}
                      >
                        {/* الرصيد */}
                        <td className="px-2 py-2 border-e border-ink-400/5">
                          <div className="flex flex-col gap-0.5">
                            <span className="num font-semibold text-[0.75rem] text-ink-900">
                              {fmt(row.balanceAmount)}
                            </span>

                            {row.balanceDescription && (
                              <BalanceBadge
                                description={row.balanceDescription}
                              />
                            )}
                          </div>
                        </td>
                        {/* المدفوع للسائق */}
                        <td className="px-2 py-2 num text-negative text-[0.75rem] border-e border-ink-400/5 whitespace-nowrap">
                          {row.amountPaidToDriver > 0
                            ? fmt(row.amountPaidToDriver)
                            : "—"}
                        </td>
                        {/* المستلم منه */}
                        <td className="px-2 py-2 num text-positive text-[0.75rem] border-e border-ink-400/5 whitespace-nowrap">
                          {row.amountReceivedFromDriver > 0
                            ? fmt(row.amountReceivedFromDriver)
                            : "—"}
                        </td>
                        {/* البلد */}
                        <td className="px-2 py-2 text-[0.6875rem] text-ink-600 border-e border-ink-400/5 whitespace-nowrap">
                          {row.countryName || "—"}
                        </td>
                        {/* الخزنة */}
                        <td className="px-2 py-2 text-ink-600 text-[0.6875rem] border-e border-ink-400/5 whitespace-nowrap">
                          {row.cashboxName || "—"}
                        </td>
                        {/* البيان */}
                        <td
                          className="px-2 py-2 text-ink-700 text-[0.6875rem] max-w-[220px] truncate border-e border-ink-400/5"
                          title={row.description}
                        >
                          {row.description || "—"}
                        </td>
                        {/* الرحلة */}
                        <td className="px-2 py-2 num text-[0.75rem] border-e border-ink-400/5 whitespace-nowrap">
                          {row.driverTripNumber ? (
                            <Link
                              to={`/dashboard/drivers/trip-costs?driverId=${driverId}&tripNumber=${row.driverTripNumber}`}
                              className="text-primary-500 hover:text-primary-600 hover:underline transition-colors print:no-underline print:text-ink-900"
                              title={t("عرض/تعديل تكلفة الرحلة")}
                            >
                              {row.driverTripNumber}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>{" "}
                        {/* تكلفة الرحلة */}
                        <td className="px-2 py-2 border-e border-ink-400/5 whitespace-nowrap">
                          {row.driverTripNumber ? (
                            row.tripCost > 0 ? (
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center justify-center px-1.5 py-0.5 w-full text-center rounded-full text-[0.625rem] font-medium text-positive bg-positive/10">
                                  {fmt(row.tripCost)}{t("ج.م")}
                                </span>
                              </div>
                            ) : (
                              <span className="inline-flex justify-center items-center  w-full px-1.5 py-0.5 rounded-full text-[0.625rem] font-medium text-negative bg-negative/10">
                                {t("غير متسعّرة")}
                              </span>
                            )
                          ) : (
                            "—"
                          )}
                        </td>
                        {/* الفاتورة */}
                        <td className="px-2 py-2 text-[0.75rem] font-medium num border-e border-ink-400/5 whitespace-nowrap">
                          {row.invoiceNumber || "—"}
                        </td>
                        {/* العميل */}
                        <td className="px-2 py-2 text-[0.6875rem] border-e border-ink-400/5">
                          {row.businessPartnerId && row.businessPartnerName ? (
                            <Link
                              to={`/dashboard/partners/${row.businessPartnerId}`}
                              className="text-primary-600 hover:text-primary-700 hover:underline transition-colors"
                            >
                              {row.businessPartnerName}
                            </Link>
                          ) : (
                            <span className="text-ink-400">—</span>
                          )}
                        </td>
                        {/* التاريخ */}
                        <td className="px-2 py-2 num text-ink-600 text-[0.75rem] whitespace-nowrap">
                          {row.date ? formatDate(row.date) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {data?.totalCount > 0 && (
                <div className="print:hidden">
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
                </div>
              )}
            </>
          )}
        </>
      )}

      <QuickAddDriverModal
        isOpen={showAddDriver}
        onClose={() => setShowAddDriver(false)}
        onCreated={handleDriverCreated}
      />
      <div
        style={{
          position: "absolute",
          left: "-100000px",
          top: 0,
          width: "1200px",
        }}
      >
        <div ref={printRef}>
          <DriverStatementPrintTemplate
            driver={{
              id: driverId,
              name: selectedDriverName,
            }}
            data={data}
            filters={applied}
          />
        </div>
      </div>
    </div>
  );
}
