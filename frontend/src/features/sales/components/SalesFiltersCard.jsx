import { useMemo, useState } from "react";
import { isPhone } from "../../../utils/viewport";
import { Search, RotateCcw, Filter, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useGetPartiesSelectQuery } from "../../partners/partiesApi";
import { asList } from "../../../lib/asList";
import { useGetStoresSelectQuery } from "../../stores/storesApi";
import { useGetDriversSelectQuery } from "../../drivers/driversApi";
import { useGetCountriesSelectQuery } from "../../countries/countriesApi";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import { useGetItemsSelectQuery } from "../../inventory/inventoryApi";
import { t } from "../../../i18n";
const typeOptions = [
  { value: "sale", label: t("بيع") },
  { value: "purchase", label: t("شراء") },
  { value: "sale_return", label: t("مرتجع بيع") },
  { value: "purchase_return", label: t("مرتجع شراء") },
];

const paymentOptions = [
  { value: "1", label: t("نقدي") },
  { value: "2", label: t("آجل") },
];

const priceStatusOptions = [
  { value: "3", label: t("غير مسعرة") },
  { value: "4", label: t("مسعرة جزئيا") },
  { value: "2", label: t("مسعرة بالكامل") },
];

export default function SalesFiltersCard({
  draft,
  onChange,
  onSearch,
  onReset,
}) {
  const [open, setOpen] = useState(() => !isPhone());

  const { data: parties, isLoading: isLoadingParties } =
    useGetPartiesSelectQuery();

  const { data: stores, isLoading: isLoadingStores } =
    useGetStoresSelectQuery();

  const { data: drivers, isLoading: isLoadingDrivers } =
    useGetDriversSelectQuery();

  const { data: countries, isLoading: isLoadingCountries } =
    useGetCountriesSelectQuery();
  const { data: items, isLoading: isLoadingItems } = useGetItemsSelectQuery();

  const set = (key, value) =>
    onChange({
      ...draft,
      [key]: value,
    });

  const activeFilters = useMemo(() => {
    return Object.values(draft).filter(
      (v) => v !== "" && v !== null && v !== undefined,
    ).length;
  }, [draft]);

  return (
    <div className="bg-white rounded-2xl border border-ink-400/20 shadow-sm overflow-hidden mb-4 print:hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-ink-50 transition"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center">
            <Filter size={18} className="text-primary-600" />
          </div>

          <div className="text-start">
            <h2 className="font-semibold">{t("فلاتر البحث")}</h2>

            <span className="text-xs text-ink-400">
              {activeFilters} {t("فلتر مفعل")}
            </span>
          </div>
        </div>

        <motion.div
          animate={{
            rotate: open ? 180 : 0,
          }}
        >
          <ChevronDown size={20} />
        </motion.div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.form
            onSubmit={(e) => {
              e.preventDefault();
              onSearch();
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
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                <Input
                  label={t("رقم الفاتورة")}
                  value={draft.invoiceNumber}
                  onChange={(e) => set("invoiceNumber", e.target.value)}
                />

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("نوع الفاتورة")}
                  </label>

                  <CompactSelect
                    options={typeOptions}
                    value={draft.movementType}
                    onChange={(v) => set("movementType", v)}
                    placeholder={t("الكل")}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("العميل / المورد")}
                  </label>

                  <CompactSelect
                    options={
                      asList(parties).map((p) => ({
                        value: p.id,
                        label: p.name,
                      }))
                    }
                    value={draft.partyId}
                    onChange={(v) => set("partyId", v)}
                    isLoading={isLoadingParties}
                    placeholder={t("الكل")}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("البلد")}
                  </label>

                  <CompactSelect
                    options={
                      asList(countries).map((c) => ({
                        value: c.id,
                        label: c.name,
                      })) || []
                    }
                    value={draft.country}
                    onChange={(v) => set("country", v)}
                    isLoading={isLoadingCountries}
                    placeholder={t("الكل")}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("المخزن")}
                  </label>

                  <CompactSelect
                    options={
                      asList(stores).map((s) => ({
                        value: s.id,
                        label: s.name,
                      })) || []
                    }
                    value={draft.storeId}
                    onChange={(v) => set("storeId", v)}
                    isLoading={isLoadingStores}
                    placeholder={t("الكل")}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("السائق")}
                  </label>

                  <CompactSelect
                    options={
                      asList(drivers).map((d) => ({
                        value: d.id,
                        label: d.name,
                      })) || []
                    }
                    value={draft.driverId}
                    onChange={(v) => set("driverId", v)}
                    isLoading={isLoadingDrivers}
                    placeholder={t("الكل")}
                  />
                </div>
                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("الصنف")}
                  </label>

                  <CompactSelect
                    options={
                      asList(items).map((i) => ({
                        value: i.id,
                        label: i.name,
                      })) || []
                    }
                    value={draft.itemId}
                    onChange={(v) => set("itemId", v)}
                    isLoading={isLoadingItems}
                    placeholder={t("الكل")}
                  />
                </div>
                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("طريقة الدفع")}
                  </label>

                  <CompactSelect
                    options={paymentOptions}
                    value={draft.paymentMethod}
                    onChange={(v) => set("paymentMethod", v)}
                    placeholder={t("الكل")}
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-sm font-medium">
                    {t("حالة التسعير")}
                  </label>

                  <div className="flex flex-wrap gap-1.5">
                    {priceStatusOptions.map((option) => {
                      const selected = (draft.priceStatuses || []).includes(
                        option.value,
                      );
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => {
                            const current = draft.priceStatuses || [];
                            set(
                              "priceStatuses",
                              selected
                                ? current.filter((v) => v !== option.value)
                                : [...current, option.value],
                            );
                          }}
                          className={`h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
                            selected
                              ? "border-primary-500 bg-primary-500 text-white"
                              : "border-ink-400/20 bg-white text-ink-600 hover:border-primary-400"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1 text-[0.6875rem] text-ink-400">
                    {t("من غير اختيار بيظهر الكل")}
                  </p>
                </div>

                <Input
                  type="date"
                  label={t("من تاريخ")}
                  value={draft.fromDate}
                  onChange={(e) => set("fromDate", e.target.value)}
                />

                <Input
                  type="date"
                  label={t("إلى تاريخ")}
                  value={draft.toDate}
                  onChange={(e) => set("toDate", e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-5 border-t border-ink-400/20">
                <Button type="button" variant="outline" onClick={onReset}>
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
  );
}
