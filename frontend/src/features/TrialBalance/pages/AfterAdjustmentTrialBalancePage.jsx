import { useOnFiscalYearChange } from "../../../lib/useOnFiscalYearChange";
import { resetRangeIfOutside } from "../../../lib/fiscalYearDateRange";
import { useState } from "react";
import { Scale, RefreshCw } from "lucide-react";
import { useGetOperationalTrialBalanceQuery } from "../../statements/statementsApi";
import DateInput from "../../../shared/components/ui/DateInput.jsx";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const CATEGORY_LABELS = {
  Cashbox: t("خزينة"),
  Partner: t("عميل / مورد"),
  Driver: t("سائق"),
  Employee: t("موظف"),
  Revenue: t("إيراد"),
  Expense: t("مصروف"),
};

const CATEGORY_OPTIONS = [
  { value: "", label: t("كل التصنيفات") },
  { value: "Cashbox", label: t("خزائن") },
  { value: "Partner", label: t("عملاء وموردين") },
  { value: "Driver", label: t("سائقين") },
  { value: "Employee", label: t("موظفين") },
  { value: "Revenue", label: t("إيرادات") },
  { value: "Expense", label: t("مصروفات") },
];

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function firstOfMonthISO() {
  const d = new Date();

  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function fmt(n) {
  return new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 2,
  }).format(n ?? 0);
}

export default function AfterAdjustmentTrialBalancePage() {
  const [draft, setDraft] = useState({
    fromDate: firstOfMonthISO(),
    toDate: todayISO(),
    viewMode: "Summary",
    category: "",
    includeZeroBalances: false,
  });

  const [applied, setApplied] = useState(draft);

  // عند تغيير السنة: لو الفترة خرجت من حدودها ارجع للفترة الافتراضية
  useOnFiscalYearChange((fy) => {
    const fix = (f) => resetRangeIfOutside(f, "fromDate", "toDate", fy);
    setDraft(fix);
    setApplied(fix);
  });

  const { data, isLoading, isFetching, isError, refetch } =
    useGetOperationalTrialBalanceQuery({
      ...applied,
      AdjustmentView: "AfterAdjustments",
    });

  const items = data?.items ?? [];
  const totals = data?.totals;

  function handleShow() {
    setApplied(draft);
  }

  return (
    <div className="animate-fadeUp">
      {" "}
      <div className="mb-5 flex items-start justify-between gap-4">
        {" "}
        <div>
          {" "}
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink-900">
            {" "}
            <Scale size={20} className="text-primary-500" />
            {t("ميزان المراجعة بعد التسوية")}{" "}
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {t("أرصدة وحركات الخزائن والعملاء والموردين والسائقين والموظفين والإيرادات والمصروفات بعملة الشركة الأساسية بعد قيود التسوية")}
          </p>
        </div>
        <button
          type="button"
          onClick={refetch}
          className="inline-flex items-center gap-2 rounded-xl border border-ink-400/20 px-4 py-2.5 text-sm font-medium text-ink-600 transition hover:bg-ink-400/5 print:hidden"
        >
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          {t("تحديث")}
        </button>
      </div>
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-ink-400/10 bg-white p-4 shadow-card">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-400">{t("من تاريخ")}</label>

          <DateInput
            type="date"
            value={draft.fromDate}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                fromDate: e.target.value,
              }))
            }
            className="rounded-xl border border-ink-400/20 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-400">{t("إلى تاريخ")}</label>

          <DateInput
            type="date"
            value={draft.toDate}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                toDate: e.target.value,
              }))
            }
            className="rounded-xl border border-ink-400/20 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-400">{t("التصنيف")}</label>

          <select
            value={draft.category}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                category: e.target.value,
              }))
            }
            className="rounded-xl border border-ink-400/20 px-3 py-2 text-sm"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value || "all"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-ink-400">{t("طريقة العرض")}</label>

          <div className="flex overflow-hidden rounded-xl border border-ink-400/20">
            {["Summary", "Detailed"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    viewMode: mode,
                  }))
                }
                className={`px-3 py-2 text-sm transition ${
                  draft.viewMode === mode
                    ? "bg-primary-500 text-white"
                    : "bg-white text-ink-600 hover:bg-ink-400/5"
                }`}
              >
                {mode === "Summary" ? t("إجمالي") : t("تفصيلي")}
              </button>
            ))}
          </div>
        </div>

        <label className="mb-2 flex items-center gap-2 text-sm text-ink-600">
          <input
            type="checkbox"
            checked={draft.includeZeroBalances}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                includeZeroBalances: e.target.checked,
              }))
            }
            className="rounded border-ink-400/30"
          />
          {t("إظهار الحسابات الصفرية")}
        </label>

        <button
          type="button"
          onClick={handleShow}
          className="mb-0 rounded-xl bg-primary-500 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-primary-600 print:hidden"
        >
          {t("عرض")}
        </button>
      </div>
      {isLoading && (
        <div className="rounded-2xl border border-dashed border-ink-400/20 py-16 text-center text-ink-400">
          {t("جاري تحميل ميزان المراجعة...")}
        </div>
      )}
      {isError && (
        <div className="flex items-center justify-between rounded-2xl border p-4 text-sm error-banner">
          <span>{t("حدث خطأ أثناء تحميل ميزان المراجعة.")}</span>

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
            <table className="cards-on-phone w-full min-w-[900px] text-sm" dir={getDir()}>
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("التصنيف")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">{t("الحساب")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("مدين أول المدة")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("دائن أول المدة")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("مدين الفترة")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("دائن الفترة")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("مدين آخر المدة")}
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    {t("دائن آخر المدة")}
                  </th>
                </tr>
              </thead>

              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-3 py-14 text-center text-ink-400"
                    >
                      {t("لا توجد بيانات لهذه الفترة")}
                    </td>
                  </tr>
                ) : (
                  asList(items).map((row, idx) => (
                    <tr
                      key={`${row.category}-${row.accountId ?? idx}`}
                      className="border-t border-ink-400/10 transition-colors hover:bg-ink-900/[0.015]"
                    >
                      <td className="px-3 py-2.5">
                        <span className="inline-flex whitespace-nowrap rounded-md bg-primary-500/10 px-2 py-1 text-[0.6875rem] text-primary-600">
                          {CATEGORY_LABELS[row.category] ||
                            row.categoryName ||
                            row.category}
                        </span>
                      </td>

                      <td className="px-3 py-2.5">
                        <span className="block truncate font-medium text-ink-800">
                          {row.accountName || "—"}
                        </span>

                        {row.accountCode && (
                          <span className="text-[0.6875rem] text-ink-400">
                            {row.accountCode}
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-700">
                        {fmt(row.openingDebit)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-700">
                        {fmt(row.openingCredit)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-primary-600">
                        {fmt(row.periodDebit)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 error-text">
                        {fmt(row.periodCredit)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink-800">
                        {fmt(row.closingDebit)}
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-ink-800">
                        {fmt(row.closingCredit)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>

              {totals && items.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-ink-400/20 bg-ink-400/5 font-bold text-ink-900">
                    <td className="px-3 py-3" colSpan={2}>
                      {t("الإجمالي")}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {fmt(totals.openingDebit)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {fmt(totals.openingCredit)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 text-primary-700">
                      {fmt(totals.periodDebit)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 text-rose-700">
                      {fmt(totals.periodCredit)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {fmt(totals.closingDebit)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3">
                      {fmt(totals.closingCredit)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>

            {totals && items.length > 0 && (
              <p className="mt-3 text-[0.75rem] leading-5 text-ink-500" role="note">
                {t("هذا ميزان تشغيلي: يعرض الخزائن والعملاء والموردين والسائقين والموظفين والإيرادات والمصروفات فقط، ولا يشمل حسابات حقوق الملكية (مثل مقابل الأرصدة الافتتاحية) والمخزون، لذلك قد لا يتساوى المدين والدائن فيه. القيود المحاسبية نفسها متزنة.")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
