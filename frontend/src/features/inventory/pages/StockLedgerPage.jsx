import { useState } from "react";

import StockLedgerFilters from "../components/StockLedgerFilters";
import StockLedgerTable from "../components/StockLedgerTable";

import { t } from "../../../i18n";

// دفتر حركة المخزون: كل حركة على المخزون في صفحة واحدة،
// والرصيد اللي بعد كل حركة جاي من الحركة نفسها مش محسوب على الصفحة.
export default function StockLedgerPage() {
  const [filters, setFilters] = useState({
    movementType: "all",
    from: "",
    to: "",
    itemId: "",
    storeId: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const handleFilters = (next) => {
    setFilters(next);
    setPage(1);
  };

  const query = {
    movementType:
      filters.movementType && filters.movementType !== "all"
        ? filters.movementType
        : undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    itemId: filters.itemId || undefined,
    storeId: filters.storeId || undefined,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-display text-xl font-bold text-ink-900">
            {t("دفتر حركة المخزون")}
          </h1>
          <p className="text-sm text-ink-400">
            {t("كل حركة على المخزون والرصيد بعدها")}
          </p>
        </div>
      </div>

      <StockLedgerFilters filters={filters} onChange={handleFilters} />

      <StockLedgerTable
        filters={query}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}
