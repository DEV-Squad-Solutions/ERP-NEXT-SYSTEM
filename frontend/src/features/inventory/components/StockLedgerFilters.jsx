import { useGetItemsSelectQuery } from "../inventoryApi";
import { useGetStoresSelectQuery } from "../../stores/storesApi";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const movementTabs = [
  { value: "all", label: t("الكل") },
  { value: "purchase", label: t("شراء") },
  { value: "sale", label: t("بيع") },
];

/**
 * @param {{ filters: Object, onChange: (filters: Object) => void }} props
 */
export default function StockLedgerFilters({ filters, onChange }) {
  const { data: items, isLoading } = useGetItemsSelectQuery();
  const { data: stores, isLoading: storesLoading } = useGetStoresSelectQuery();

  return (
    <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 mb-4">
      <div className="flex flex-col justify-center items-center lg:flex-row lg:items-end gap-3">
        <div className="inline-flex bg-ink-400/5 rounded-xl p-1 shrink-0">
          {movementTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => onChange({ ...filters, movementType: tab.value })}
              className={`px-4 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                filters.movementType === tab.value
                  ? "bg-white text-primary-500 font-medium shadow-sm"
                  : "text-ink-400 hover:text-ink-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 grid grid-cols-1 justify-center sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            label={t("التاريخ من")}
            type="date"
            value={filters.from}
            onChange={(e) => onChange({ ...filters, from: e.target.value })}
          />
          <Input
            label={t("تاريخ إلى")}
            type="date"
            value={filters.to}
            onChange={(e) => onChange({ ...filters, to: e.target.value })}
          />
          <div className="p-2">
            {t("الصنف")}
            <CompactSelect
              label={t("الصنف")}
              options={
                asList(items).map((item) => ({
                  value: item.id,
                  label: item.name,
                })) || []
              }
              value={filters.itemId}
              onChange={(value) =>
                onChange({
                  ...filters,
                  itemId: value,
                })
              }
              isLoading={isLoading}
              placeholder={t("كل الأصناف")}
              isClearable
            />
          </div>

          <div className="p-2">
            {t("المخزن")}
            <CompactSelect
              label={t("المخزن")}
              options={
                asList(stores).map((store) => ({
                  value: store.id,
                  label: store.name,
                })) || []
              }
              value={filters.storeId}
              onChange={(value) =>
                onChange({
                  ...filters,
                  storeId: value,
                })
              }
              isLoading={storesLoading}
              placeholder={t("كل المخازن")}
              isClearable
            />
          </div>
        </div>
      </div>
    </div>
  );
}
