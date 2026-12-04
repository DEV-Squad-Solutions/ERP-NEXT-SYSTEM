import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Users, Truck, Package, Clock } from "lucide-react";
import { useGetDashboardAnalyticsQuery } from "../dashboardApi";
import { t, getLocale } from "../../../i18n";
import useChartTokens from "../../../shared/theme/useChartTokens";


function Panel({ title, icon: Icon, children, className = "" }) {
  return (
    <div
      className={`rounded-2xl border border-ink-400/20 bg-white p-4 shadow-sm dark:border-ink-900 dark:bg-ink-900 ${className}`}
    >
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-700 dark:text-ink-200">
        {Icon && <Icon size={15} className="text-teal-600 dark:text-teal-400" />}
        {title}
      </h3>
      {children}
    </div>
  );
}

function Empty() {
  return (
    <p className="py-6 text-center text-sm text-ink-400">
      {t("لا توجد بيانات في هذه الفترة")}
    </p>
  );
}

function RankedList({ rows, currency, valueOf, subOf, linkOf, fmt }) {
  if (!rows?.length) return <Empty />;
  const max = Math.max(...rows.map((r) => Math.abs(valueOf(r))), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => {
        const name = (
          <span className="truncate text-sm font-medium text-ink-700 dark:text-ink-200">
            {r.name}
          </span>
        );
        const to = linkOf?.(r);
        return (
          <li key={r.partnerId ?? r.itemId ?? i}>
            <div className="flex items-baseline justify-between gap-2">
              {to ? (
                <Link to={to} className="min-w-0 hover:underline">
                  {name}
                </Link>
              ) : (
                name
              )}
              <span className="shrink-0 text-sm font-bold text-teal-700 dark:text-teal-400">
                {fmt(valueOf(r), currency)}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-900">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-600 to-amber-400"
                style={{ width: `${Math.max((Math.abs(valueOf(r)) / max) * 100, 3)}%` }}
              />
            </div>
            {subOf && (
              <p className="mt-0.5 text-xs text-ink-400">{subOf(r)}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * أقسام تحليلية في الداشبورد: أعمار الديون، أفضل العملاء والموردين والأصناف.
 * كلها من /Analytics/overview (بيانات الشركة الفعلية، من غير أي أرقام مفترضة).
 */
export default function DashboardInsights({ fromDate, toDate, currency, fmtMoney }) {
  const chart = useChartTokens();
  const fmt = fmtMoney;
  const { data, isLoading, isError } = useGetDashboardAnalyticsQuery(
    { fromDate, toDate, top: 5 },
    { skip: !fromDate || !toDate },
  );

  if (isError) return null;
  if (isLoading || !data) {
    return (
      <div className="h-40 animate-pulse rounded-2xl bg-ink-100 dark:bg-ink-900" />
    );
  }

  const a = data.aging;
  const buckets = [
    ["notDue", t("غير مستحق")],
    ["days1To30", t("١–٣٠ يوم")],
    ["days31To60", t("٣١–٦٠ يوم")],
    ["days61To90", t("٦١–٩٠ يوم")],
    ["over90", t("أكثر من ٩٠ يوم")],
  ];
  const agingData = buckets.map(([k, name]) => ({
    name,
    [t("مستحق لنا (عملاء)")]: a?.receivables?.[k] ?? 0,
    [t("مستحق علينا (موردين)")]: a?.payables?.[k] ?? 0,
  }));
  const hasAging = (a?.receivables?.total ?? 0) + (a?.payables?.total ?? 0) > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel
          title={t("أعمار الديون (عملاء / موردين)")}
          icon={Clock}
          className="lg:col-span-2"
        >
          {hasAging ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={agingData} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke={chart.grid} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: chart.axis }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: chart.axis }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v) => fmt(v, currency)}
                  contentStyle={{
                    borderRadius: 10,
                    fontSize: 12,
                    background: chart.surface,
                    border: `1px solid ${chart.border}`,
                    color: chart.text,
                  }}
                  itemStyle={{ color: chart.text }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey={t("مستحق لنا (عملاء)")} fill={chart.primary} radius={[6, 6, 0, 0]} />
                <Bar dataKey={t("مستحق علينا (موردين)")} fill={chart.accent} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
          {hasAging && (
            <p className="mt-2 text-xs text-ink-400">
              {t("إجمالي لنا: {0} • إجمالي علينا: {1}", {
                0: fmt(a.receivables.total, currency),
                1: fmt(a.payables.total, currency),
              })}
            </p>
          )}
        </Panel>

        <Panel title={t("أعلى الأصناف مبيعًا")} icon={Package}>
          <RankedList
            fmt={fmt}
            rows={data.topItems}
            currency={currency}
            valueOf={(r) => r.revenue}
            subOf={(r) =>
              t("الكمية: {0} • {1}% من المبيعات", {
                0: (r.quantity ?? 0).toLocaleString(getLocale(), { maximumFractionDigits: 2 }),
                1: (r.sharePercent ?? 0).toFixed(1),
              })
            }
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={t("أعلى العملاء")} icon={Users}>
          <RankedList
            fmt={fmt}
            rows={data.topCustomers}
            currency={currency}
            valueOf={(r) => r.total}
            subOf={(r) =>
              t("{0} فاتورة • مستحق: {1}", {
                0: r.invoiceCount,
                1: fmt(r.outstanding, currency),
              })
            }
          />
        </Panel>
        <Panel title={t("أعلى الموردين")} icon={Truck}>
          <RankedList
            fmt={fmt}
            rows={data.topSuppliers}
            currency={currency}
            valueOf={(r) => r.total}
            subOf={(r) =>
              t("{0} فاتورة • مستحق: {1}", {
                0: r.invoiceCount,
                1: fmt(r.outstanding, currency),
              })
            }
          />
        </Panel>
      </div>
    </div>
  );
}
