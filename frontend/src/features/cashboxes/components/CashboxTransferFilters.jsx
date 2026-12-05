import { RotateCcw, Search } from "lucide-react";
import CompactSelect from "../../../shared/components/ui/CompactSelect"; // عدّل المسار حسب مكانه عندك
import { useGetCashboxOptionsQuery } from "../cashboxesApi";
import DateInput from "../../../shared/components/ui/DateInput.jsx"; // عدّل المسار/اسم الهوك حسب اللي عندك

const fieldCls =
  "w-full rounded-lg border border-ink-400/20 bg-white px-3 py-1.5 text-sm text-ink-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
export default function CashboxTransferFilters({
  draft,
  onChange,
  onSearch,
  onReset,
}) {
  const { data: cashboxes = [] } = useGetCashboxOptionsQuery();

  const set = (key) => (e) => onChange({ ...draft, [key]: e.target.value });
  const setSelect = (key) => (value) => onChange({ ...draft, [key]: value });

  return (
    <div className="mb-4 rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-400">{t("بحث")}</span>
          <input
            className={fieldCls}
            placeholder={t("رقم التحويل")}
            value={draft.Search}
            onChange={set("Search")}
          />
        </label>

        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-400">{t("من خزينة")}</span>
          <CompactSelect
            options={asList(cashboxes).map((c) => ({
              value: String(c.id),
              label: c.name,
            }))}
            value={draft.SourceCashboxId}
            onChange={setSelect("SourceCashboxId")}
            placeholder={t("الكل")}
          />
        </div>

        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-400">{t("إلى خزينة")}</span>
          <CompactSelect
            options={asList(cashboxes).map((c) => ({
              value: String(c.id),
              label: c.name,
            }))}
            value={draft.DestinationCashboxId}
            onChange={setSelect("DestinationCashboxId")}
            placeholder={t("الكل")}
          />
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-400">{t("من تاريخ")}</span>
          <DateInput
            type="date"
            className={fieldCls}
            value={draft.FromDate}
            onChange={set("FromDate")}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink-400">{t("إلى تاريخ")}</span>
          <DateInput
            type="date"
            className={fieldCls}
            value={draft.ToDate}
            onChange={set("ToDate")}
          />
        </label>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-400/20 px-3 py-1.5 text-sm text-ink-400 hover:text-ink-900"
        >
          <RotateCcw size={14} />
          {t("إعادة تعيين")}
        </button>
        <button
          onClick={onSearch}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-500 px-4 py-1.5 text-sm font-medium text-white hover:opacity-90"
        >
          <Search size={14} />
          {t("بحث")}
        </button>
      </div>
    </div>
  );
}
