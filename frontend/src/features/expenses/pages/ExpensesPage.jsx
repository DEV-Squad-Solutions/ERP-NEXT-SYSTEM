import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { seededName } from "../../../i18n";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useState } from "react";
import { FileWarning, ExternalLink, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useGetCashVouchersQuery } from "../../cashboxes/cashVouchersApi";
import { useGetCashboxesQuery } from "../../cashboxes/cashboxesApi";
import { useGetCashMovementTypesQuery } from "../../cashboxes/cashMovementTypesApi";
import { useGetExpenseAccountsSelectQuery } from "../../accounts/accountsApi";

import ExpenseFilters from "../components/ExpenseFilters";
import ExpenseDetailsModal from "../components/ExpenseDetailsModal";
import Pagination from "../../../shared/components/ui/Pagination";
import InvoiceNumberLink from "../../../shared/components/InvoiceNumberLink";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import { formatPrintDate } from "../../../lib/printDate.js";
const emptyFilters = {
  search: "",
  voucherNumber: "",
  cashboxId: "",
  cashMovementTypeId: "",
  accountId: "",
  includeSubAccounts: false,
  fromDate: "",
  toDate: "",
  isDraft: "",
};

function fmtAmount(n, currency) {
  return `${new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 2,
  }).format(n ?? 0)} ${currency ?? ""}`;
}

function fmtDate(d) {
  if (!d) return "—";

  return formatDate(new Date(d));
}

function partyLabel(v) {
  switch (v.partyType) {
    case "Partner":
      return v.businessPartnerName ?? "—";

    case "Driver":
      return v.driverTripInvoiceNumber
        ? t("{0} (رحلة {1})", { 0: v.driverName ?? "—", 1: v.driverTripInvoiceNumber })
        : (v.driverName ?? "—");

    case "Employee":
      return v.employeeName ?? "—";

    case "Other":
      return v.externalPartyName ?? "—";

    default:
      return "—";
  }
}

export default function ExpensesPage() {
  const navigate = useNavigate();

  const [viewingVoucher, setViewingVoucher] = useState(null);

  const [filters, setFilters] = useState({
    draft: { ...emptyFilters },
    applied: { ...emptyFilters },
  });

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
  const [pageSize, setPageSize] = useState(20);

  const { data: cashboxesData } = useGetCashboxesQuery();

  const cashboxes = Array.isArray(cashboxesData)
    ? cashboxesData
    : (cashboxesData?.items ?? []);

  const { data: movementTypesData } = useGetCashMovementTypesQuery();

  const cashMovementTypes = Array.isArray(movementTypesData)
    ? movementTypesData
    : (movementTypesData?.items ?? []);

  const { data: expenseAccountsData } = useGetExpenseAccountsSelectQuery();

  const expenseAccounts = Array.isArray(expenseAccountsData)
    ? expenseAccountsData
    : (expenseAccountsData?.items ?? []);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetCashVouchersQuery({
      classification: "Expense",
      pageNumber: page,
      pageSize,
      ...filters.applied,
    });

  function handleSearch() {
    setFilters((prev) => ({
      ...prev,
      applied: {
        ...prev.draft,
      },
    }));

    setPage(1);
  }

  function handleReset() {
    const reset = { ...emptyFilters };

    setFilters({
      draft: reset,
      applied: reset,
    });

    setPage(1);
  }

  function openVoucher(voucher) {
    if (!voucher?.cashboxId || !voucher?.id) {
      return;
    }

    navigate(
      `/dashboard/treasury/${voucher.cashboxId}?voucherId=${voucher.id}`,
    );
  }

  return (
    <div className="animate-fadeUp">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h1 className="sr-only print:not-sr-only print:mb-1 print:font-display print:text-2xl print:font-bold print:text-ink-900">{t("المصاريف")}</h1>

          <p className="mt-1 text-sm text-ink-400">
            {t("جميع سندات الصرف المصنّفة كمصروفات")}
          </p>
        </div>
      </div>

      <PrintFiltersLine
        items={[
          { label: "من تاريخ", value: formatPrintDate(filters.applied.fromDate) },
          { label: "إلى تاريخ", value: formatPrintDate(filters.applied.toDate) },
          { label: "رقم السند", value: filters.applied.voucherNumber },
          { label: "بحث", value: filters.applied.search },
          { label: "مسودات فقط", value: filters.applied.isDraft ? t("نعم") : "" },
        ]}
      />

      <div className="print:hidden">
        <ExpenseFilters
        draft={filters.draft}
        cashboxes={cashboxes}
        cashMovementTypes={cashMovementTypes}
        expenseAccounts={expenseAccounts}
        onChange={(value) =>
          setFilters((prev) => ({
            ...prev,
            draft: value,
          }))
        }
        onSearch={handleSearch}
        onReset={handleReset}
      />
      </div>

      {isLoading && (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center text-ink-400">
          {t("جاري تحميل المصاريف...")}
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between rounded-2xl border p-4 text-sm error-banner">
          <span>{t("حدث خطأ أثناء تحميل المصاريف.")}</span>

          <button
            type="button"
            onClick={refetch}
            className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium transition hover:bg-rose-100"
          >
            {t("إعادة المحاولة")}
          </button>
        </div>
      )}

      {data && (
        <div
          className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card transition-opacity ${
            isFetching ? "opacity-70" : ""
          }`}
        >
          <div className="overflow-x-auto">
            <table
              className="print-hide-actions cards-on-phone w-full min-w-[1150px] table-fixed text-sm"
              dir={getDir()}
            >
              <colgroup>
                <col className="w-[9%]" />
                <col className="w-[8%]" />
                <col className="w-[11%]" />
                <col className="w-[12%]" />
                <col className="w-[15%]" />
                <col className="w-[13%]" />
                <col className="w-[11%]" />
                <col className="w-[10%]" />
                <col className="w-[7%]" />
                <col className="w-[8%]" />
              </colgroup>

              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("رقم السند")}
                  </th>

                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("التاريخ")}
                  </th>

                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("الخزينة")}
                  </th>

                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("نوع الحركة")}
                  </th>

                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("حساب المصروف")}
                  </th>

                  <th className="px-3 py-2.5 text-start font-medium">{t("الجهة")}</th>

                  <th className="px-3 py-2.5 text-start font-medium">{t("المبلغ")}</th>

                  <th className="px-3 py-2.5 text-start font-medium">{t("الوصف")}</th>

                  <th className="px-3 py-2.5 text-start font-medium">{t("الحالة")}</th>

                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("إجراءات")}
                  </th>
                </tr>
              </thead>

              <tbody>
                {data.items?.length === 0 ? (
                  <tr>
                    <td data-wide
                      colSpan={10}
                      className="px-3 py-14 text-center text-ink-400"
                    >
                      {t("لا توجد مصاريف مطابقة")}
                    </td>
                  </tr>
                ) : (
                  asList(data?.items).map((v) => (
                    <tr
                      key={v.id}
                      className="border-t border-ink-400/10 transition-colors hover:bg-ink-900/[0.015]"
                    >
                      <td data-label={t("رقم السند")} className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => openVoucher(v)}
                          className="group -my-1.5 flex max-w-full items-center gap-1.5 py-1.5 text-start"
                          title={t("فتح السند داخل الخزنة")}
                        >
                          <span className="truncate font-semibold text-primary-600 transition-colors group-hover:text-primary-800 group-hover:underline">
                            {v.voucherNumber || `#${v.id}`}
                          </span>

                          <ExternalLink
                            size={12}
                            className="shrink-0 text-ink-300 opacity-0 transition-opacity group-hover:opacity-100"
                          />
                        </button>

                        {v.invoiceNumber && (
                          <div
                            className="mt-0.5 truncate text-[0.6875rem]"
                            title={t("فاتورة: {0}", { 0: v.invoiceNumber })}
                          >
                            <span className="text-ink-400">{t("فاتورة:")} </span>
                            <InvoiceNumberLink
                              invoiceId={v.invoiceId}
                              invoiceType={v.invoiceType}
                              invoiceNumber={v.invoiceNumber}
                              className="text-[0.6875rem] font-medium"
                            />
                          </div>
                        )}
                      </td>

                      <td data-label={t("التاريخ")} className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-600">
                        {fmtDate(v.voucherDate)}
                      </td>

                      <td data-label={t("الخزينة")} className="px-3 py-2.5" title={v.cashboxName || ""}>
                        <span className="block truncate font-medium text-ink-800">
                          {v.cashboxName || "—"}
                        </span>
                      </td>

                      <td data-label={t("نوع الحركة")}
                        className="px-3 py-2.5"
                        title={seededName(v.cashMovementTypeName) || ""}
                      >
                        <span className="block truncate text-ink-700">
                          {seededName(v.cashMovementTypeName) || "—"}
                        </span>
                      </td>

                      <td data-label={t("حساب المصروف")}
                        className="px-3 py-2.5"
                        title={
                          v.accountName
                            ? `${v.accountCode || ""} - ${v.accountName}`
                            : ""
                        }
                      >
                        {v.accountName ? (
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-ink-800">
                              {v.accountName}
                            </span>

                            {v.accountCode && (
                              <span className="block truncate text-[0.625rem] text-ink-400">
                                {v.accountCode}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-ink-300">—</span>
                        )}
                      </td>

                      <td data-label={t("الجهة")} className="px-3 py-2.5" title={partyLabel(v)}>
                        <span className="block truncate text-ink-700">
                          {partyLabel(v)}
                        </span>
                      </td>

                      <td data-label={t("المبلغ")} className="whitespace-nowrap px-3 py-2.5 font-bold error-text">
                        {fmtAmount(v.amount, v.currency)}

                        {v.baseCurrency &&
                          v.baseCurrency !== v.currency &&
                          v.baseAmount != null && (
                            <div className="mt-0.5 text-[0.625rem] font-normal text-ink-400">
                              {fmtAmount(v.baseAmount, v.baseCurrency)}
                            </div>
                          )}
                      </td>

                      <td data-label={t("الوصف")}
                        className="px-3 py-2.5 text-ink-400"
                        title={v.description || ""}
                      >
                        <span className="block truncate">
                          {v.description || "—"}
                        </span>
                      </td>

                      <td data-label={t("الحالة")} className="px-3 py-2.5">
                        {v.isDraft ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-500/10 px-2 py-1 text-[0.6875rem] text-amber-600">
                            <FileWarning size={12} />
                            {t("مسودة")}
                          </span>
                        ) : (
                          <span className="inline-flex whitespace-nowrap rounded-md bg-primary-500/10 px-2 py-1 text-[0.6875rem] text-primary-500">
                            {t("معتمد")}
                          </span>
                        )}
                      </td>

                      <td data-wide className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingVoucher(v)}
                            title={t("عرض التفاصيل")}
                            className="rounded-lg p-2 text-ink-400 transition hover:bg-ink-400/10 hover:text-ink-700"
                          >
                            <Eye size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data.totalCount > 0 && (
            <Pagination
              page={data.pageNumber || page}
              pageSize={data.pageSize || pageSize}
              totalCount={data.totalCount}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              label={t("مصروف")}
            />
          )}
        </div>
      )}

      <ExpenseDetailsModal
        voucher={viewingVoucher}
        onClose={() => setViewingVoucher(null)}
        onEdit={() => {}}
      />
    </div>
  );
}
