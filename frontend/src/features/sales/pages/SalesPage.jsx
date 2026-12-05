import PrintButton from "../../../shared/components/ui/PrintButton";
import PrintLandscape from "../../../shared/components/PrintLandscape";
import PrintFiltersLine from "../../../shared/components/layout/PrintFiltersLine";
import { formatPrintDate } from "../../../lib/printDate.js";
import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { clampFilterDates } from "../../../lib/fiscalYearDateRange";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Plus, RefreshCw, FileSpreadsheet, FileDown } from "lucide-react";
import {
  useGetInvoicesForSummaryQuery,
  useGetInvoicesQuery,
  useLazyGetInvoiceByIdQuery, // ← جديد
} from "../../invoices/invoicesApi";
import SalesStatsCards from "../components/SalesStatsCards";
import SalesFiltersCard from "../components/SalesFiltersCard";
import SalesInvoicesTable from "../components/SalesInvoicesTable";
import Button from "../../../shared/components/ui/Button";
import { useInvoiceListPrint } from "../../../shared/hooks/useInvoiceListPrint";
import InvoiceListPrintTemplate from "../../../shared/components/print/InvoiceListPrintTemplate";
import PrintPreviewDialog from "../../../shared/print/PrintPreviewDialog";

import { t } from "../../../i18n";
import ErrorBoundary from "../../../shared/components/ErrorBoundary";
import { asList } from "../../../lib/asList.js";
const emptyFilters = {
  invoiceNumber: "",
  movementType: "",
  partyId: "",
  country: "",
  storeId: "",
  driverId: "",
  paymentMethod: "",
  priceStatuses: [],
  itemId: "",
  fromDate: "",
  toDate: "",
};

export default function SalesPage() {
  const navigate = useNavigate();

  const [draft, setDraft] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);

  // عند تغيير السنة: صفّر الصفحة، وامسح أي تاريخ فلتر برّه حدودها
  useOnFiscalYearChange((fy) => {
    const fix = (f) => clampFilterDates(f, ["fromDate", "toDate"], fy);
    setDraft(fix);
    setAppliedFilters(fix);
    setPage(1);
  });
  const [pageSize, setPageSize] = useState(25);
  const [triggerExport, setTriggerExport] = useState(null); // "xlsx" | "csv"

  // بيانات الفواتير التفصيلية (بأصنافها) — بتتجهز وقت الطباعة بس
  const [printInvoices, setPrintInvoices] = useState(null);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);

  const { data: exportData, isFetching: isExporting } =
    useGetInvoicesForSummaryQuery(appliedFilters, {
      skip: !triggerExport,
    });
  useEffect(() => {
    if (triggerExport && exportData) {
      const fileName =
        appliedFilters.movementType === "purchase"
          ? t("فواتير-المشتريات")
          : t("فواتير-المبيعات");

      const format = triggerExport;

      import("../../../shared/hooks/exportInvoicesToExcel").then((m) =>
        format === "csv"
          ? m.exportInvoicesToCsv(exportData.items, fileName)
          : m.exportInvoicesToExcel(exportData.items, fileName),
      );

      setTriggerExport(null);

      if (exportData.items?.length) {
        toast.success(t("تم تصدير {0} فاتورة", { 0: exportData.items.length }));
      } else {
        toast.info(t("لا توجد فواتير مطابقة للتصدير"));
      }
    }
  }, [triggerExport, exportData, appliedFilters.movementType]);

  const handleExport = (format) => {
    toast.info(t("جاري تجهيز الملف..."));
    setTriggerExport(format);
  };

  const queryParams = {
    ...appliedFilters,
    page,
    pageSize,
  };

  const { data, isLoading, isFetching, isError, refetch } =
    useGetInvoicesQuery(queryParams);

  const handleSearch = () => {
    setAppliedFilters(draft);
    setPage(1);
  };

  const handleReset = () => {
    setDraft(emptyFilters);
    setAppliedFilters(emptyFilters);
    setPage(1);
  };

  const {
    printList,
    printRef,
    paper,
    setPaper,
    orientation,
    setOrientation,
    margin,
    setMargin,
  } = useInvoiceListPrint({
    title: t("فواتير-{0}", { 0: appliedFilters.movementType === "purchase" ? "المشتريات" : "المبيعات" }),
  });

  const [fetchInvoiceById] = useLazyGetInvoiceByIdQuery();

  // لما printInvoices تتجهز بنفتح المعاينة، والطباعة بتبدأ من زر الطباعة
  // جوه المعاينة بعد ما الصفحة تتأكد.
  const closePreview = () => setPrintInvoices(null);

  const handlePrint = async () => {
    const items = data?.items || [];

    if (!items.length) {
      toast.info(t("لا توجد فواتير للطباعة"));
      return;
    }

    setIsPreparingPrint(true);

    try {
      // بنجيب تفاصيل كل فاتورة (بأصنافها) بالتوازي
      const detailedInvoices = await Promise.all(
        asList(items).map(
          (invoice) =>
            fetchInvoiceById(invoice.id)
              .unwrap()
              .catch(() => null), // لو فاتورة معينة فشلت، منوقفش باقي الطباعة
        ),
      );

      // fallback للفاتورة اللي فشل تحميلها: نستخدم بيانات القايمة بس من غير أصناف
      const merged = detailedInvoices.map(
        (detail, index) => detail ?? { ...items[index], lines: [] },
      );

      setPrintInvoices(merged);
    } catch (error) {
      console.error(t("فشل تجهيز بيانات الطباعة"), error);
      toast.error(t("حصلت مشكلة أثناء تجهيز الفواتير للطباعة"));
    } finally {
      setIsPreparingPrint(false);
    }
  };

  const Summary = data?.summary;

  return (
    <ErrorBoundary>
    <div className="animate-fadeUp">
      <PrintLandscape />

      <h1 className="sr-only print:not-sr-only print:mb-1 print:font-display print:text-2xl print:font-bold print:text-ink-900">{t("المبيعات")}</h1>

      <PrintFiltersLine
        items={[
          { label: "من تاريخ", value: formatPrintDate(appliedFilters.fromDate) },
          { label: "إلى تاريخ", value: formatPrintDate(appliedFilters.toDate) },
          { label: "رقم الفاتورة", value: appliedFilters.invoiceNumber },
        ]}
      />
      <div className="flex flex-wrap items-center justify-end gap-2 mb-5 print:hidden">
        <Button onClick={() => navigate("/dashboard/sales/new")}>
          <Plus size={16} />
          {t("فاتورة جديدة")}
        </Button>

        <PrintButton onClick={handlePrint} disabled={isPreparingPrint} loading={isPreparingPrint} title={t("طباعة")} />

        <Button variant="outline" onClick={refetch}>
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          {t("تحديث")}
        </Button>

        <Button variant="outline" onClick={() => handleExport("xlsx")} disabled={isExporting} title={t("تصدير Excel")} aria-label={t("تصدير Excel")}>
          <FileSpreadsheet size={16} />
          {isExporting ? t("جاري التصدير...") : t("تصدير Excel")}
        </Button>

        <Button variant="outline" onClick={() => handleExport("csv")} disabled={isExporting} title={t("تصدير CSV")} aria-label={t("تصدير CSV")}>
          <FileDown size={16} />
          {isExporting ? t("جاري التصدير...") : t("تصدير CSV")}
        </Button>
      </div>

      <SalesFiltersCard
        draft={draft}
        onChange={setDraft}
        onSearch={handleSearch}
        onReset={handleReset}
      />

      <SalesStatsCards summary={Summary} />

      <SalesInvoicesTable
        data={data}
        isLoading={isLoading}
        isFetching={isFetching}
        isError={isError}
        refetch={refetch}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />

      <PrintPreviewDialog
        isOpen={Boolean(printInvoices)}
        onClose={closePreview}
        onPrint={printList}
        paper={paper}
        onPaperChange={setPaper}
        orientation={orientation}
        onOrientationChange={setOrientation}
        margin={margin}
        onMarginChange={setMargin}
        printRef={printRef}
      >
        <InvoiceListPrintTemplate
          invoices={printInvoices || []}
          filters={appliedFilters}
          summary={Summary}
        />
      </PrintPreviewDialog>
    </div>
    </ErrorBoundary>
  );
}
