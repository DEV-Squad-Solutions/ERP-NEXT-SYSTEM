import { useState } from "react";
import { toast } from "sonner";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
import {
  useGetKpisQuery,
  useGetAnomaliesQuery,
  useGetAnalyticsQuery,
  useGetSalesForecastQuery,
  useAskAiMutation,
  useGetAiHistoryQuery,
  useDeleteAiHistoryItemMutation,
  useClearAiHistoryMutation,
} from "../aiCenterApi";

const card =
  "rounded-2xl border border-ink-400/15 bg-white p-4 dark:border-white/10 dark:bg-ink-900";
const num = (v) =>
  v == null ? "-" : Number(v).toLocaleString("en-GB", { maximumFractionDigits: 2 });
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const AGING_LABELS = [
  ["notDue", "لم يستحق"],
  ["days1To30", "1-30 يوم"],
  ["days31To60", "31-60 يوم"],
  ["days61To90", "61-90 يوم"],
  ["over90", "أكثر من 90 يوم"],
];

function RankTable({ title, rows, valueKey, valueLabel, nameLabel }) {
  return (
    <div className="rounded-xl border border-ink-400/15 p-3">
      <div className="mb-2 text-[0.8125rem] font-bold text-ink-900 dark:text-white">{title}</div>
      {rows?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[0.75rem]">
            <thead className="text-ink-600 dark:text-white/70">
              <tr>
                <th className="px-1 py-1 text-start">{nameLabel}</th>
                <th className="px-1 py-1 text-start">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {asList(rows).map((r, i) => (
                <tr key={`${r.itemId ?? r.partnerId ?? i}`} className="border-t border-ink-400/10">
                  <td className="px-1 py-1">{r.name}</td>
                  <td className="px-1 py-1">{num(r[valueKey])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[0.75rem] text-ink-500">{t("لا توجد بيانات")}</p>
      )}
    </div>
  );
}

const KIND_AR = { Sales: "مبيعات", Purchase: "مشتريات" };

export default function AiCenterPage() {
  const { data: kpis, isError: kpiErr } = useGetKpisQuery();
  const { data: anomalies } = useGetAnomaliesQuery();
  const { data: analytics, isError: analyticsErr } = useGetAnalyticsQuery();
  const { data: forecast } = useGetSalesForecastQuery();
  const [ask, { isLoading: asking }] = useAskAiMutation();
  const { data: history, refetch: refetchHistory } = useGetAiHistoryQuery();
  const [delItem] = useDeleteAiHistoryItemMutation();
  const [clearAll] = useClearAiHistoryMutation();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);

  const onAsk = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;
    try {
      setAnswer(await ask({ question }).unwrap());
      refetchHistory();
    } catch {
      toast.error(t("تعذر تنفيذ السؤال الآن"));
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-ink-900 dark:text-white">{t("مركز الذكاء الاصطناعي")}</h1>
        <p className="text-[0.8125rem] text-ink-500 dark:text-white/60">
          {t("كل الأرقام محسوبة من النظام. الذكاء الاصطناعي يشرحها فقط ولا يحسبها.")}
        </p>
      </div>

      <section className={card}>
        <h2 className="mb-3 text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("المؤشرات الرئيسية")}</h2>
        {kpiErr && <p className="text-[0.8125rem] text-red-600">{t("تعذر تحميل المؤشرات")}</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(kpis?.items ?? []).map((k) => (
            <div key={k.code} className="rounded-xl border border-ink-400/15 p-3">
              <div className="text-[0.75rem] text-ink-500 dark:text-white/60">{k.name}</div>
              <div className="mt-1 text-lg font-bold text-ink-900 dark:text-white">
                {num(k.value)} <span className="text-[0.75rem] font-normal">{k.value == null ? "" : k.unit}</span>
              </div>
              <div className="mt-1 text-[0.6875rem] text-ink-500 dark:text-white/50">{k.formula}</div>
              {k.note && <div className="mt-1 text-[0.6875rem] text-amber-700">{k.note}</div>}
            </div>
          ))}
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-1 text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("تحليل البيانات")}</h2>
        {analyticsErr && <p className="text-[0.8125rem] text-ink-600 dark:text-white/70">{t("التحليل متاح للمدير والمحاسب فقط")}</p>}
        {analytics && (
          <>
            {analytics.period && (
              <p className="mb-3 text-[0.6875rem] text-ink-500">
                {`${analytics.period.fromDate} → ${analytics.period.toDate} (${analytics.period.currency})`}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <RankTable title={t("الأصناف الأكثر مبيعا")} rows={analytics.topItems} valueKey="revenue" valueLabel={t("الإيراد")} nameLabel={t("الصنف")} />
              <RankTable title={t("أصناف راكدة (بدون مبيعات)")} rows={analytics.slowItems} valueKey="quantity" valueLabel={t("الكمية")} nameLabel={t("الصنف")} />
              <RankTable title={t("أفضل العملاء")} rows={analytics.topCustomers} valueKey="total" valueLabel={t("الإجمالي")} nameLabel={t("العميل")} />
              <RankTable title={t("أكبر الموردين")} rows={analytics.topSuppliers} valueKey="total" valueLabel={t("الإجمالي")} nameLabel={t("المورد")} />
            </div>
            <div className="mt-3 rounded-xl border border-ink-400/15 p-3">
              <div className="mb-2 text-[0.8125rem] font-bold">{t("اتجاه المبيعات والمشتريات الشهري")}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-[0.75rem]">
                  <thead className="text-ink-600 dark:text-white/70">
                    <tr>
                      <th className="px-1 py-1 text-start">{t("الشهر")}</th>
                      <th className="px-1 py-1 text-start">{t("مبيعات")}</th>
                      <th className="px-1 py-1 text-start">{t("مشتريات")}</th>
                      <th className="px-1 py-1 text-start">{t("تغير المبيعات %")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {asList(analytics.trend).map((m) => (
                      <tr key={`${m.year}-${m.month}`} className="border-t border-ink-400/10">
                        <td className="px-1 py-1">{`${m.year}-${String(m.month).padStart(2, "0")}`}</td>
                        <td className="px-1 py-1">{num(m.sales)}</td>
                        <td className="px-1 py-1">{num(m.purchases)}</td>
                        <td className="px-1 py-1">{m.salesChangePercent == null ? "-" : num(m.salesChangePercent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {[["receivables", "أعمار الديون (العملاء)"], ["payables", "أعمار الديون (الموردين)"]].map(([k, title]) => (
                <div key={k} className="rounded-xl border border-ink-400/15 p-3">
                  <div className="mb-2 text-[0.8125rem] font-bold">{t(title)}</div>
                  <div className="overflow-x-auto"><table className="w-full text-[0.75rem]">
                    <tbody>
                      {AGING_LABELS.map(([f, label]) => (
                        <tr key={f} className="border-t border-ink-400/10">
                          <td className="px-1 py-1">{t(label)}</td>
                          <td className="px-1 py-1">{num(analytics.aging?.[k]?.[f])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("توقع المبيعات")}</h2>
        {forecast && !forecast.produced && (
          <p className="text-[0.8125rem] text-ink-600 dark:text-white/70">
            {t("لا توجد بيانات كافية للتوقع. نحتاج 6 شهور كاملة على الأقل.")} ({forecast.monthsOfHistory} {t("شهر متاح")})
          </p>
        )}
        {forecast?.produced && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {asList(forecast.months).map((m) => (
              <div key={`${m.year}-${m.month}`} className="rounded-xl border border-ink-400/15 p-3">
                <div className="text-[0.75rem] text-ink-500">{`${t(MONTHS[m.month - 1])} ${m.year}`}</div>
                <div className="mt-1 text-lg font-bold">{num(m.expected)}</div>
                <div className="text-[0.6875rem] text-ink-500">{`${num(m.low)} - ${num(m.high)}`}</div>
              </div>
            ))}
          </div>
        )}
        {forecast?.produced && <p className="mt-2 text-[0.6875rem] text-ink-500">{t("تقدير فقط بناءً على الشهور السابقة.")}</p>}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("حالات تحتاج مراجعتك")}</h2>
        {anomalies?.note && (
          <p className="mb-2 text-[0.75rem] text-amber-700">
            {t("بيانات غير كافية للحكم (8 فواتير على الأقل لكل نوع) في:")}{" "}
            {((anomalies.note.match(/for: (.*?)\. Nothing/) || [])[1] || "")
              .split(", ")
              .map((k) => t(KIND_AR[k] ?? k))
              .join("، ") || t("كل الأنواع")}
          </p>
        )}
        {(anomalies?.items ?? []).length === 0 ? (
          <p className="text-[0.8125rem] text-ink-600 dark:text-white/70">{t("لا توجد حالات غير طبيعية.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[0.8125rem]">
              <thead className="text-ink-600 dark:text-white/70">
                <tr>
                  <th className="px-2 py-1 text-start">{t("الفاتورة")}</th>
                  <th className="px-2 py-1 text-start">{t("النوع")}</th>
                  <th className="px-2 py-1 text-start">{t("التاريخ")}</th>
                  <th className="px-2 py-1 text-start">{t("المبلغ")}</th>
                  <th className="px-2 py-1 text-start">{t("المعتاد")}</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.items.map((a) => (
                  <tr key={a.reference} className="border-t border-ink-400/10">
                    <td className="px-2 py-1">{a.reference}</td>
                    <td className="px-2 py-1">{t(KIND_AR[a.kind] ?? a.kind)}</td>
                    <td className="px-2 py-1">{a.date}</td>
                    <td className="px-2 py-1">{num(a.amount)}</td>
                    <td className="px-2 py-1">{num(a.median)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-[0.6875rem] text-ink-500">{t("هذه مجرد تنبيهات. لا يتم تغيير أو منع أي شيء تلقائيا.")}</p>
      </section>

      <section className={card}>
        <h2 className="mb-3 text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("اسأل عن أرقامك")}</h2>
        <form onSubmit={onAsk} className="flex flex-col gap-2 sm:flex-row">
          <input
            className="h-[40px] flex-1 rounded-lg border border-ink-400/25 bg-white px-3 text-[0.8125rem] dark:bg-ink-900 dark:text-white"
            value={question}
            maxLength={500}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t("مثال: كم صافي المبيعات هذه السنة؟")}
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="h-[40px] rounded-lg bg-ink-900 px-5 text-[0.8125rem] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-ink-900"
          >
            {asking ? t("جاري...") : t("اسأل")}
          </button>
        </form>
        {answer && (
          <div className="mt-3 space-y-2 text-[0.8125rem]">
            {answer.answer ? (
              <p className="whitespace-pre-wrap text-ink-900 dark:text-white">{answer.answer}</p>
            ) : (
              <p className="text-amber-700">{answer.note}</p>
            )}
            <p className="text-[0.6875rem] text-ink-500">{t("المصدر: أرقام النظام المحسوبة")}</p>
          </div>
        )}
      </section>

      <section className={card}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-[0.9375rem] font-bold text-ink-900 dark:text-white">{t("أسئلتي السابقة")}</h2>
          {history?.length > 0 && (
            <button
              type="button"
              onClick={async () => { await clearAll(); refetchHistory(); }}
              className="text-[0.75rem] font-semibold text-red-600"
            >
              {t("مسح الكل")}
            </button>
          )}
        </div>
        {!history?.length ? (
          <p className="text-[0.8125rem] text-ink-500">{t("لا توجد أسئلة محفوظة. أسئلتك تظهر لك أنت فقط ويمكنك حذفها.")}</p>
        ) : (
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id} className="rounded-xl border border-ink-400/15 p-3 text-[0.8125rem]">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-ink-900 dark:text-white">{h.question}</p>
                  <button
                    type="button"
                    onClick={async () => { await delItem(h.id); refetchHistory(); }}
                    className="shrink-0 text-[0.75rem] text-red-600"
                  >
                    {t("حذف")}
                  </button>
                </div>
                {h.answer && <p className="mt-1 whitespace-pre-wrap text-ink-600 dark:text-white/70">{h.answer}</p>}
                <p className="mt-1 text-[0.6875rem] text-ink-500">{new Date(h.askedOn + "Z").toLocaleString("ar-EG")}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
