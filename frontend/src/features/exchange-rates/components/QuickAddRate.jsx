import { useMemo, useState } from "react";
import { useFormValidation } from "../../../shared/hooks/useFormValidation";
import { validateQuickRate } from "../../../lib/formValidators";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { Plus } from "lucide-react";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
import { useCreateExchangeRateMutation } from "../exchangeRatesApi";
import { useGetCurrenciesSelectQuery } from "../../currencies/currenciesApi";
import { t } from "../../../i18n";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Inline "add a rate" card at the top of the currencies page: pick the currency, type the rate, the date
 * defaults to today, press Add. The row shows up in the table right away and the card is ready for the next
 * currency. The full form (notes, edit) stays in the dialog.
 */
export default function QuickAddRate({ disabled, onSaved }) {
  const fiscalYear = useSelector(selectSelectedFiscalYear);
  const { data: currencies } = useGetCurrenciesSelectQuery();
  const [createRate, { isLoading }] = useCreateExchangeRateMutation();
  const [currency, setCurrency] = useState("");
  const [rate, setRate] = useState("");
  const [date, setDate] = useState(today());
  const values = useMemo(() => ({ currency, rate, date }), [currency, rate, date]);
  const v = useFormValidation(values, validateQuickRate);

  const options =
    (Array.isArray(currencies) ? currencies : []).map((c) => ({ value: c.value, label: c.description ? `${c.value} — ${c.description}` : c.value }));

  async function submit(e) {
    e.preventDefault();
    const n = Number(rate);
    v.touchAll();
    if (!v.isValid) return;
    const warning = getFiscalYearDateWarning(date, fiscalYear);
    if (warning) return toast.error(warning);
    try {
      await createRate({ currency, rate: n, rateDate: date, source: "Manual" }).unwrap();
      toast.success(t("تمت إضافة سعر العملة بنجاح"));
      setCurrency("");
      setRate("");
      onSaved?.();
    } catch (err) {
      toast.error(err?.data?.detail || err?.data?.title || t("حصل خطأ أثناء الحفظ، حاول تاني"));
    }
  }

  const field = "block w-full rounded-xl border border-ink-400/20 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-primary-500/50 dark:bg-ink-900";
  return (
    <form
      onSubmit={submit}
      className="grid gap-3 rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end dark:bg-ink-900"
    >
      <div className="min-w-0">
        <label className="mb-1 block text-xs font-medium text-ink-400">{t("العملة")}</label>
        <CompactSelect options={options} value={currency} onChange={setCurrency} placeholder={t("اختر العملة")} disabled={disabled} />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-400">{t("السعر")}</label>
        <input type="number" inputMode="decimal" step="any" min="0" value={rate} onChange={(e) => setRate(e.target.value)} onBlur={() => v.touch("rate")} className={field} disabled={disabled} />
        {v.shown.rate && <p role="alert" className="field-error">{v.shown.rate}</p>}
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-400">{t("تاريخ السعر")}</label>
        <input type="date" value={date} min={fiscalYear?.startDate} max={fiscalYear?.endDate} onChange={(e) => setDate(e.target.value)} onBlur={() => v.touch("date")} className={field} disabled={disabled} />
        {v.shown.date && <p role="alert" className="field-error">{v.shown.date}</p>}
      </div>
      <Button type="submit" disabled={disabled || isLoading || !v.isValid} className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto">
        <Plus size={16} />
        {isLoading ? t("جارِ الحفظ...") : t("إضافة")}
      </Button>
    </form>
  );
}
