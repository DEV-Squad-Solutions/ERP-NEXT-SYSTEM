import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { resetRangeIfOutside } from "../../../lib/fiscalYearDateRange";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  RefreshCw,
  TrendingUp,
  Wallet,
  Receipt,
  Package,
  Percent,
  AlertCircle,
  Eye,
  X,
  SlidersHorizontal,
  ChevronDown,
  Printer,
  CalendarDays,
} from "lucide-react";
import { useReactToPrint } from "react-to-print";

import { useGetInvoiceProfitabilityQuery } from "../profitabilityApi";
import InvoiceSearchBox from "./InvoiceSearchBox";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import Pagination from "../../../shared/components/ui/Pagination";

import { useGetPartiesSelectQuery } from "../../partners/partiesApi";
import { useGetStoresSelectQuery } from "../../stores/storesApi";
import { useGetItemsSelectQuery } from "../../inventory/inventoryApi";
import { useGetItemsCategoriesSelectQuery } from "../../itemsCategories/itemsCategoriesApi";

import { toast } from "sonner";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
const today = new Date().toISOString().slice(0, 10);

const initialFilters = {
  fromDate: today,
  toDate: today,
  businessPartnerId: "",
  storeId: "",
  itemId: "",
  itemsCategoryId: "",
  search: "",
};

const numberFormatter = new Intl.NumberFormat(getLocale(), {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return numberFormatter.format(Number(value) || 0);
};

const formatPercentage = (value) => {
  if (value === null || value === undefined) {
    return "—";
  }

  return `${numberFormatter.format(Number(value) || 0)}%`;
};

/* -------------------------------------------------------------------------- */
/* Animation                                                                  */
/* -------------------------------------------------------------------------- */

const fadeUp = {
  hidden: {
    opacity: 0,
    y: 12,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: "easeOut",
    },
  },
};

const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
    },
  },
};

/* -------------------------------------------------------------------------- */
/* Summary Card                                                               */
/* -------------------------------------------------------------------------- */

function SummaryCard({
  title,
  value,
  icon: Icon,
  description,
  danger = false,
}) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{
        y: -3,
        transition: { duration: 0.2 },
      }}
      className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-500">{title}</p>

          <p
            className={`mt-2 truncate text-xl font-bold tracking-tight ${
              danger ? "text-amber-600" : "text-slate-900"
            }`}
          >
            {value}
          </p>

          {description && (
            <p className="mt-1 text-[0.6875rem] text-slate-400">{description}</p>
          )}
        </div>

        <div
          className={`shrink-0 rounded-xl p-2.5 transition-colors ${
            danger
              ? "bg-amber-50 text-amber-600"
              : "bg-slate-50 text-slate-500 group-hover:bg-primary/10 group-hover:text-primary"
          }`}
        >
          <Icon size={18} />
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Cost Badge                                                                 */
/* -------------------------------------------------------------------------- */

function CostStatusBadge({ status }) {
  if (!status) return null;

  const normalized = String(status).toLowerCase();

  if (normalized === "final") {
    return (
      <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-[0.6875rem] font-medium text-emerald-700">
        {t("مكتملة التكلفة")}
      </span>
    );
  }

  if (normalized === "pending") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-[0.6875rem] font-medium text-amber-700">
        <AlertCircle size={12} />
        {t("تكلفة معلقة")}
      </span>
    );
  }

  if (normalized === "partiallycosted") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-orange-50 px-2.5 py-1 text-[0.6875rem] font-medium text-orange-700">
        <AlertCircle size={12} />
        {t("تكلفة جزئية")}
      </span>
    );
  }

  return (
    <span className="inline-flex whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-[0.6875rem] text-slate-600">
      {status}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Print Template                                                             */
/* -------------------------------------------------------------------------- */

function InvoiceProfitabilityPrint({ data, filters }) {
  const invoices = data?.invoices ?? [];
  const summary = data?.summary ?? {};

  return (
    <div
      dir={getDir()}
      className="hidden bg-white p-8 text-black print:block"
      style={{
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div className="mb-6 border-b-2 border-black pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t("تقرير ربحية الفواتير")}</h1>

            <p className="mt-1 text-sm text-gray-600">
              {t("تحليل ربحية فواتير البيع بعد خصم المرتجعات")}
            </p>
          </div>

          <div className="text-end text-sm">
            <p>
              {t("من:")}{" "}
              <strong>
                {filters.fromDate ? formatDate(filters.fromDate) : "—"}
              </strong>
            </p>

            <p>
              {t("إلى:")}{" "}
              <strong>
                {filters.toDate ? formatDate(filters.toDate) : "—"}
              </strong>
            </p>

            <p className="mt-1">
              {t("تاريخ الطباعة:")} <strong>{formatDate(new Date())}</strong>
            </p>
          </div>
        </div>
      </div>

      {/* Summary */}

      <div className="mb-6 grid grid-cols-5 gap-3">
        <div className="rounded border p-3">
          <div className="text-xs text-gray-500">{t("صافي المبيعات")}</div>
          <div className="mt-1 font-bold">
            {formatNumber(summary.netRevenue)}
          </div>
        </div>

        <div className="rounded border p-3">
          <div className="text-xs text-gray-500">{t("التكلفة")}</div>
          <div className="mt-1 font-bold">
            {formatNumber(summary.recognizedCost)}
          </div>
        </div>

        <div className="rounded border p-3">
          <div className="text-xs text-gray-500">{t("مجمل الربح")}</div>
          <div className="mt-1 font-bold">
            {formatNumber(summary.grossProfit)}
          </div>
        </div>

        <div className="rounded border p-3">
          <div className="text-xs text-gray-500">{t("هامش الربح")}</div>
          <div className="mt-1 font-bold">
            {formatPercentage(summary.grossMarginPercentage)}
          </div>
        </div>

        <div className="rounded border p-3">
          <div className="text-xs text-gray-500">{t("عدد الفواتير")}</div>
          <div className="mt-1 font-bold">
            {formatNumber(summary.invoiceCount)}
          </div>
        </div>
      </div>

      {/* Table */}

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-gray-100">
            <th className="border p-2">{t("الفاتورة")}</th>
            <th className="border p-2">{t("التاريخ")}</th>
            <th className="border p-2">{t("العميل")}</th>
            <th className="border p-2">{t("المخزن")}</th>
            <th className="border p-2">{t("الإيراد")}</th>
            <th className="border p-2">{t("الخصم")}</th>
            <th className="border p-2">{t("صافي الإيراد")}</th>
            <th className="border p-2">{t("التكلفة")}</th>
            <th className="border p-2">{t("الربح")}</th>
            <th className="border p-2">{t("الهامش")}</th>
            <th className="border p-2">{t("الحالة")}</th>
          </tr>
        </thead>

        <tbody>
          {invoices.map((invoice) => {
            const profitAvailable =
              invoice.grossProfit !== null && invoice.grossProfit !== undefined;

            return (
              <tr key={invoice.invoiceId}>
                <td className="border p-2 font-semibold">
                  {invoice.invoiceNumber}
                </td>

                <td className="border p-2">
                  {formatDate(invoice.invoiceDate)}
                </td>

                <td className="border p-2">
                  {invoice.businessPartnerName || "—"}
                </td>

                <td className="border p-2">{invoice.storeName || "—"}</td>

                <td className="border p-2">
                  {formatNumber(invoice.grossRevenue)}
                </td>

                <td className="border p-2">
                  {formatNumber(invoice.discountAmount)}
                </td>

                <td className="border p-2 font-semibold">
                  {formatNumber(invoice.netRevenue)}
                </td>

                <td className="border p-2">
                  {formatNumber(invoice.recognizedCost)}
                </td>

                <td className="border p-2 font-semibold">
                  {profitAvailable
                    ? formatNumber(invoice.grossProfit)
                    : t("غير مكتمل")}
                </td>

                <td className="border p-2">
                  {profitAvailable
                    ? formatPercentage(invoice.grossMarginPercentage)
                    : "—"}
                </td>

                <td className="border p-2">{invoice.costStatus || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {summary.pendingInvoiceCount > 0 && (
        <div className="mt-5 rounded border border-amber-400 p-3 text-sm">
          {t("توجد")} {summary.pendingInvoiceCount} {t("فاتورة بتكلفة معلقة.")}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function InvoiceProfitabilityPage() {
  const [filters, setFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [pageNumber, setPageNumber] = useState(1);

  // عند تغيير السنة: لو الفترة خرجت من حدودها ارجع للفترة الافتراضية
  useOnFiscalYearChange((fy) => {
    const fix = (f) => resetRangeIfOutside(f, "fromDate", "toDate", fy);
    setFilters(fix);
    setAppliedFilters(fix);
    setPageNumber(1);
  });
  const [filtersOpen, setFiltersOpen] = useState(true);

  const pageSize = 20;

  const printRef = useRef(null);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetInvoiceProfitabilityQuery({
      ...appliedFilters,
      pageNumber,
      pageSize,
      includeReturns: true,
    });

  const { data: parties = [], isLoading: partiesLoading } =
    useGetPartiesSelectQuery();

  const { data: stores = [], isLoading: storesLoading } =
    useGetStoresSelectQuery();

  const { data: items = [], isLoading: itemsLoading } =
    useGetItemsSelectQuery();

  const { data: categories = [], isLoading: categoriesLoading } =
    useGetItemsCategoriesSelectQuery();

  const invoices = data?.invoices ?? [];
  const summary = data?.summary ?? {};

  /* ------------------------------------------------------------------------ */
  /* Print                                                                    */
  /* ------------------------------------------------------------------------ */

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: t("تقرير-ربحية-الفواتير-{0}-{1}", { 0: filters.fromDate, 1: filters.toDate }),
  });

  /* ------------------------------------------------------------------------ */
  /* Options                                                                  */
  /* ------------------------------------------------------------------------ */

  const partyOptions = useMemo(
    () => [
      { value: "", label: t("كل العملاء") },
      ...(parties?.items ?? parties ?? []).map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    ],
    [parties],
  );

  const storeOptions = useMemo(
    () => [
      { value: "", label: t("كل المخازن") },
      ...(stores?.items ?? stores ?? []).map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    ],
    [stores],
  );

  const itemOptions = useMemo(
    () => [
      { value: "", label: t("كل الأصناف") },
      ...(items?.items ?? items ?? []).map((item) => ({
        value: String(item.id),
        label: item.name || item.itemName,
      })),
    ],
    [items],
  );

  const categoryOptions = useMemo(
    () => [
      { value: "", label: t("كل التصنيفات") },
      ...(categories?.items ?? categories ?? []).map((item) => ({
        value: String(item.id),
        label: item.name,
      })),
    ],
    [categories],
  );

  /* ------------------------------------------------------------------------ */
  /* Filters                                                                  */
  /* ------------------------------------------------------------------------ */

  const updateFilter = (key, value) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const applyFilters = () => {
    if (
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      toast.error(t("تاريخ البداية يجب أن يكون قبل تاريخ النهاية"));
      return;
    }

    setPageNumber(1);
    setAppliedFilters(filters);
  };

  const resetFilters = () => {
    setFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setPageNumber(1);
  };

  const handleRefresh = () => {
    refetch();
  };

  const totalPages = data?.totalPages ?? 1;

  const hasActiveFilters =
    filters.businessPartnerId ||
    filters.storeId ||
    filters.itemId ||
    filters.itemsCategoryId ||
    filters.search;

  return (
    <>
      <div dir={getDir()} className="min-h-full space-y-5 bg-slate-50/50 p-4 md:p-6">
        {/* ------------------------------------------------------------------ */}
        {/* Header                                                             */}
        {/* ------------------------------------------------------------------ */}

        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <TrendingUp size={23} />
              </div>

              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
                  {t("ربحية الفواتير")}
                </h1>

                <p className="mt-1 text-xs text-slate-500 md:text-sm">
                  {t("تحليل ربحية فواتير البيع بعد خصم المرتجعات")}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              disabled={isFetching}
              className="gap-2"
            >
              <RefreshCw
                size={16}
                className={isFetching ? "animate-spin" : ""}
              />
              {t("تحديث")}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handlePrint}
              disabled={isLoading || invoices.length === 0}
              className="gap-2"
            >
              <Printer size={16} />
              {t("طباعة")}
            </Button>
          </div>
        </motion.div>

        {/* ------------------------------------------------------------------ */}
        {/* Filters                                                            */}
        {/* ------------------------------------------------------------------ */}

        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <button
            type="button"
            onClick={() => setFiltersOpen((previous) => !previous)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition hover:bg-slate-50 md:px-5"
          >
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-slate-100 p-2 text-slate-600">
                <SlidersHorizontal size={17} />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-800">
                    {t("فلاتر التقرير")}
                  </h2>

                  {hasActiveFilters && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[0.625rem] font-medium text-primary">
                      {t("فلاتر مفعلة")}
                    </span>
                  )}
                </div>

                <p className="mt-0.5 text-[0.6875rem] text-slate-400">
                  {t("حدد الفترة والعميل والمخزن والصنف")}
                </p>
              </div>
            </div>

            <motion.div
              animate={{
                rotate: filtersOpen ? 180 : 0,
              }}
              transition={{ duration: 0.2 }}
            >
              <ChevronDown size={18} className="text-slate-400" />
            </motion.div>
          </button>

          <AnimatePresence initial={false}>
            {filtersOpen && (
              <motion.div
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
                  ease: "easeInOut",
                }}
              >
                <div className="border-t border-slate-100 px-4 pb-4 pt-4 md:px-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <Input
                      label={t("من تاريخ")}
                      type="date"
                      value={filters.fromDate}
                      onChange={(event) =>
                        updateFilter("fromDate", event.target.value)
                      }
                    />

                    <Input
                      label={t("إلى تاريخ")}
                      type="date"
                      value={filters.toDate}
                      onChange={(event) =>
                        updateFilter("toDate", event.target.value)
                      }
                    />

                    <CompactSelect
                      label={t("العميل")}
                      options={partyOptions}
                      value={filters.businessPartnerId}
                      onChange={(value) =>
                        updateFilter("businessPartnerId", value)
                      }
                      loading={partiesLoading}
                    />

                    <CompactSelect
                      label={t("المخزن")}
                      options={storeOptions}
                      value={filters.storeId}
                      onChange={(value) => updateFilter("storeId", value)}
                      loading={storesLoading}
                    />

                    <CompactSelect
                      label={t("الصنف")}
                      options={itemOptions}
                      value={filters.itemId}
                      onChange={(value) => updateFilter("itemId", value)}
                      loading={itemsLoading}
                    />

                    <CompactSelect
                      label={t("التصنيف")}
                      options={categoryOptions}
                      value={filters.itemsCategoryId}
                      onChange={(value) =>
                        updateFilter("itemsCategoryId", value)
                      }
                      loading={categoriesLoading}
                    />
                  </div>

                  {/* Search بدون Label */}

                  <div className="mt-3">
                    <InvoiceSearchBox
                      value={filters.search}
                      fromDate={filters.fromDate}
                      toDate={filters.toDate}
                      onChange={(v) => updateFilter("search", v)}
                      onCommit={(v) => {
                        setPageNumber(1);
                        setFilters((f) => ({ ...f, search: v }));
                        setAppliedFilters((f) => ({ ...f, search: v }));
                      }}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      onClick={applyFilters}
                      disabled={isFetching}
                      className="gap-2"
                    >
                      <Search size={15} />
                      {t("تطبيق")}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetFilters}
                      className="gap-2"
                    >
                      <X size={15} />
                      {t("إعادة ضبط")}
                    </Button>

                    <div className="me-auto flex items-center gap-1.5 text-xs text-slate-400">
                      <CalendarDays size={14} />
                      {formatDate(filters.fromDate)} —{" "}
                      {formatDate(filters.toDate)}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ------------------------------------------------------------------ */}
        {/* Summary                                                            */}
        {/* ------------------------------------------------------------------ */}

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
        >
          <SummaryCard
            title={t("صافي المبيعات")}
            value={formatNumber(summary.netRevenue)}
            icon={Receipt}
            description={data?.baseCurrency || "EGP"}
          />

          <SummaryCard
            title={t("التكلفة")}
            value={formatNumber(summary.recognizedCost)}
            icon={Wallet}
            description={data?.baseCurrency || "EGP"}
          />

          <SummaryCard
            title={t("مجمل الربح")}
            value={formatNumber(summary.grossProfit)}
            icon={TrendingUp}
            description={data?.baseCurrency || "EGP"}
            danger={summary.pendingInvoiceCount > 0}
          />

          <SummaryCard
            title={t("هامش الربح")}
            value={formatPercentage(summary.grossMarginPercentage)}
            icon={Percent}
          />

          <SummaryCard
            title={t("عدد الفواتير")}
            value={formatNumber(summary.invoiceCount)}
            icon={Receipt}
          />

          <SummaryCard
            title={t("عدد الأصناف")}
            value={formatNumber(summary.itemCount)}
            icon={Package}
            description={
              summary.pendingInvoiceCount
                ? t("{0} فاتورة بتكلفة معلقة", { 0: summary.pendingInvoiceCount })
                : undefined
            }
            danger={summary.pendingInvoiceCount > 0}
          />
        </motion.div>

        {/* ------------------------------------------------------------------ */}
        {/* Warning                                                            */}
        {/* ------------------------------------------------------------------ */}

        <AnimatePresence>
          {summary.pendingInvoiceCount > 0 && (
            <motion.div
              initial={{
                opacity: 0,
                height: 0,
                y: -5,
              }}
              animate={{
                opacity: 1,
                height: "auto",
                y: 0,
              }}
              exit={{
                opacity: 0,
                height: 0,
              }}
              className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-800"
            >
              <AlertCircle
                className="mt-0.5 shrink-0 text-amber-600"
                size={19}
              />

              <div>
                <p className="text-sm font-semibold">
                  {t("توجد فواتير لم تكتمل تكلفتها")}
                </p>

                <p className="mt-1 text-xs">
                  {t("عدد الفواتير ذات التكلفة المعلقة:")}{" "}
                  <strong>{summary.pendingInvoiceCount}</strong>
                </p>

                <p className="mt-1 text-[0.6875rem] text-amber-700">
                  {t("الربح المعروض لهذه الفواتير لا يعتبر ربحًا نهائيًا حتى تكتمل التكلفة.")}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ------------------------------------------------------------------ */}
        {/* Table                                                              */}
        {/* ------------------------------------------------------------------ */}

        <motion.div
          initial={{
            opacity: 0,
            y: 15,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            duration: 0.4,
            delay: 0.15,
          }}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 md:px-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                {t("فواتير البيع")}
              </h2>

              <p className="mt-1 text-[0.6875rem] text-slate-400">
                {t("إجمالي النتائج:")} {data?.totalCount ?? 0}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isFetching && (
                <RefreshCw size={16} className="animate-spin text-slate-400" />
              )}

              <div className="rounded-lg bg-slate-50 px-2.5 py-1 text-[0.6875rem] text-slate-500">
                {data?.baseCurrency || "EGP"}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[1200px] w-full text-xs">
              <thead className="bg-slate-50/80">
                <tr className="border-b border-slate-200 text-start text-slate-600">
                  <th className="px-4 py-3 font-semibold">{t("الفاتورة")}</th>
                  <th className="px-4 py-3 font-semibold">{t("التاريخ")}</th>
                  <th className="px-4 py-3 font-semibold">{t("العميل")}</th>
                  <th className="px-4 py-3 font-semibold">{t("المخزن")}</th>
                  <th className="px-4 py-3 font-semibold">{t("الإيراد")}</th>
                  <th className="px-4 py-3 font-semibold">{t("الخصم")}</th>
                  <th className="px-4 py-3 font-semibold">{t("صافي الإيراد")}</th>
                  <th className="px-4 py-3 font-semibold">{t("التكلفة")}</th>
                  <th className="px-4 py-3 font-semibold">{t("الربح")}</th>
                  <th className="px-4 py-3 font-semibold">{t("الهامش")}</th>
                  <th className="px-4 py-3 font-semibold">{t("حالة التكلفة")}</th>
                  <th className="px-4 py-3 text-center font-semibold">{t("إجراء")}</th>
                </tr>
              </thead>

              <tbody>
                {isLoading ? (
                  Array.from({ length: 8 }).map((_, index) => (
                    <tr key={index} className="border-b border-slate-100">
                      {Array.from({ length: 12 }).map((__, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-4">
                          <div className="h-3 animate-pulse rounded bg-slate-100" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : isError ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="px-4 py-12 text-center text-sm error-text"
                    >
                      {t("حدث خطأ أثناء تحميل التقرير")}
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="px-4 py-12 text-center text-sm text-slate-500"
                    >
                      {t("لا توجد بيانات مطابقة للفلاتر")}
                    </td>
                  </tr>
                ) : (
                  invoices.map((invoice) => {
                    const profitAvailable =
                      invoice.grossProfit !== null &&
                      invoice.grossProfit !== undefined;

                    return (
                      <motion.tr
                        key={invoice.invoiceId}
                        initial={{
                          opacity: 0,
                        }}
                        animate={{
                          opacity: 1,
                        }}
                        transition={{
                          duration: 0.2,
                        }}
                        className="border-b border-slate-100 transition hover:bg-slate-50"
                      >
                        <td className="px-4 py-3">
                          <Link
                            to={`/dashboard/reports/profitability/invoices/${invoice.invoiceId}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {invoice.invoiceNumber}
                          </Link>
                        </td>

                        <td className="px-4 py-3 text-slate-500">
                          {formatDate(invoice.invoiceDate)}
                        </td>

                        <td className="max-w-[180px] truncate px-4 py-3 font-medium text-slate-700">
                          {invoice.businessPartnerName || "—"}
                        </td>

                        <td className="max-w-[150px] truncate px-4 py-3 text-slate-600">
                          {invoice.storeName || "—"}
                        </td>

                        <td className="px-4 py-3">
                          {formatNumber(invoice.grossRevenue)}
                        </td>

                        <td className="px-4 py-3 error-text">
                          {formatNumber(invoice.discountAmount)}
                        </td>

                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {formatNumber(invoice.netRevenue)}
                        </td>

                        <td className="px-4 py-3">
                          {formatNumber(invoice.recognizedCost)}
                        </td>

                        <td
                          className={`px-4 py-3 font-semibold ${
                            profitAvailable
                              ? invoice.grossProfit >= 0
                                ? "text-emerald-600"
                                : "text-red-600"
                              : "text-slate-400"
                          }`}
                        >
                          {profitAvailable
                            ? formatNumber(invoice.grossProfit)
                            : t("غير مكتمل")}
                        </td>

                        <td className="px-4 py-3">
                          {profitAvailable
                            ? formatPercentage(invoice.grossMarginPercentage)
                            : "—"}
                        </td>

                        <td className="px-4 py-3">
                          <CostStatusBadge status={invoice.costStatus} />
                        </td>

                        <td className="px-4 py-3 text-center">
                          <Link
                            to={`/dashboard/reports/profitability/invoices/${invoice.invoiceId}`}
                            className="inline-flex rounded-xl p-2 text-slate-400 transition hover:bg-primary/10 hover:text-primary"
                            title={t("عرض التفاصيل")}
                          >
                            <Eye size={17} />
                          </Link>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="border-t border-slate-100 p-4">
              <Pagination
                currentPage={pageNumber}
                totalPages={totalPages}
                onPageChange={setPageNumber}
              />
            </div>
          )}
        </motion.div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Print Area                                                           */}
      {/* -------------------------------------------------------------------- */}

      <div ref={printRef}>
        <InvoiceProfitabilityPrint data={data} filters={appliedFilters} />
      </div>
    </>
  );
}
