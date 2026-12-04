import PrintButton from "../../../shared/components/ui/PrintButton";
import { useState } from "react";
import { useGetInvoicesQuery } from "../../invoices/invoicesApi";
import SalesInvoicesTable from "../../sales/components/SalesInvoicesTable";
import { useInvoiceListPrint } from "../../../shared/hooks/useInvoiceListPrint";

import InvoiceListPrintTemplate from "../../../shared/components/print/InvoiceListPrintTemplate";
import SalesStatsCards from "../../sales/components/SalesStatsCards";

import { t } from "../../../i18n";
/**
 * @param {{ partnerId: string, filters?: Object }} props
 */
export default function PartnerInvoicesTab({ partnerId, filters }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [sortBy, setSortBy] = useState("invoiceDate");
  const [sortDir, setSortDir] = useState("desc");

  const { data, isLoading, isFetching, isError, refetch } = useGetInvoicesQuery(
    {
      partyId: partnerId,
      page,
      pageSize,
      sortBy,
      sortDir,
      ...filters,
    },
  );

  const summary = data?.summary;

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("asc");
    }
  };

  const { printList, printRef } = useInvoiceListPrint({
    title: t("تقرير الفواتير"),
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink-400/20 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-ink-900">{t("فواتير العميل")}</h2>

          <p className="mt-1 text-sm text-ink-400">
            {t("إجمالي الفواتير:")} {data?.totalCount ?? data?.items?.length ?? 0}
          </p>
        </div>

        <PrintButton onClick={printList} title={t("طباعة التقرير")} />
      </div>

      {/* Summary */}
      {summary && <SalesStatsCards summary={summary} />}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-ink-400/20 bg-white shadow-sm">
        <SalesInvoicesTable
          data={data}
          isLoading={isLoading}
          isFetching={isFetching}
          isError={isError}
          refetch={refetch}
          sortBy={sortBy}
          sortDir={sortDir}
          onSort={handleSort}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>

      {/* Print Template */}
      <div className="hidden">
        <div ref={printRef}>
          <InvoiceListPrintTemplate
            invoices={data?.items || []}
            filters={filters}
            summary={summary}
          />
        </div>
      </div>
    </div>
  );
}
