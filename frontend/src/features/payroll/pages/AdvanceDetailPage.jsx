// features/payroll/pages/AdvanceDetailPage.jsx
//
// MOCK: جدول الأقساط بالكامل مبني client-side لغاية ما يتوفر endpoint حقيقي
// للسلف بالأقساط (installments schema) من الباك إند. القيمة الأساسية للسلفة
// وتاريخها حقيقيين (من EmployeeTransactions)، لكن تقسيمها لأقساط شهرية
// ومتابعة "مدفوع/مستحق" كله تقريبي وموضح بشارة واضحة في الصفحة.

import { useParams, useNavigate } from "react-router-dom";
import { ArrowRight, AlertTriangle } from "lucide-react";
import { useGetEmployeeTransactionsQuery } from "../payrollApi";
import { parseCategory, fmtMoney } from "../payroll.constants";
import { formatDate } from "../../../lib/date.js";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
const MOCK_INSTALLMENT_MONTHS = 3;

function buildMockInstallments(advance) {
  const monthly =
    Math.round((advance.amount / MOCK_INSTALLMENT_MONTHS) * 100) / 100;
  const startDate = new Date(advance.transactionDate);
  return Array.from({ length: MOCK_INSTALLMENT_MONTHS }).map((_, i) => {
    const d = new Date(startDate);
    d.setMonth(d.getMonth() + i + 1);
    const label = d.toLocaleDateString(getLocale(), {
      month: "long",
      year: "numeric",
    });
    return {
      month: label,
      amount: monthly,
      dueDate: d.toISOString().slice(0, 10),
      status: i === 0 && advance.isProcessed ? t("مدفوع") : t("مستحق"),
    };
  });
}

export default function AdvanceDetailPage() {
  const { advanceId } = useParams();
  const navigate = useNavigate();

  // TODO INTEGRATION: مفيش getEmployeeTransactionById في الـAPI، فبنجيب
  // الليستة كلها ونفلتر عليها. لو فيه endpoint by id استبدل الاستدعاء ده.
  const { data, isLoading } = useGetEmployeeTransactionsQuery({
    PageSize: 200,
  });
  const advance = data?.items?.find((t) => String(t.id) === String(advanceId));

  if (isLoading) return <div className="p-6 text-ink-400">{t("جاري التحميل...")}</div>;
  if (!advance)
    return <div className="p-6 error-text">{t("تعذر إيجاد السلفة")}</div>;

  const { cleanNotes } = parseCategory(advance.notes);
  const installments = buildMockInstallments(advance);
  const paid = installments
    .filter((i) => i.status === "مدفوع")
    .reduce((s, i) => s + i.amount, 0);
  const remaining = advance.amount - paid;

  return (
    <div className="animate-fadeUp space-y-6">
      <button
        onClick={() => navigate("/dashboard/payroll/advances")}
        className="flex items-center gap-1.5 text-sm text-emerald-700 hover:underline"
      >
        <ArrowRight size={14} />
        {t("رجوع لقائمة السلف")}
      </button>

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
        <p>
          {t("جدول الأقساط ده بيانات تجريبية (Mock) لحد ما يتوفر endpoint حقيقي لتفاصيل أقساط السلف من الباك إند. القيمة الإجمالية وتاريخ السلفة بس هما البيانات الحقيقية.")}
        </p>
      </div>

      <div className="rounded-xl border border-ink-400/20 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-ink-900 mb-1">
          {advance.employeeName}
        </h1>
        <p className="text-sm text-ink-400 mb-6">{cleanNotes || t("سلفة")}</p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6">
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("قيمة السلفة")}</p>
            <p className="text-lg font-bold num text-ink-900">
              {fmtMoney(advance.amount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("إجمالي المدفوع")}</p>
            <p className="text-lg font-bold num text-positive">
              {fmtMoney(paid)}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("المتبقي")}</p>
            <p className="text-lg font-bold num text-negative">
              {fmtMoney(remaining)}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("القسط الشهري")}</p>
            <p className="text-lg font-bold num text-ink-900">
              {fmtMoney(advance.amount / MOCK_INSTALLMENT_MONTHS)}
            </p>
          </div>
        </div>

        <h3 className="text-sm font-semibold text-ink-900 mb-3">
          {t("جدول الأقساط")}
        </h3>
        <div className="overflow-x-auto custom-scroll rounded-xl border border-ink-400/10">
          <table className="cards-on-phone w-full text-start border-collapse">
            <thead>
              <tr className="bg-ink-400/5 text-xs text-ink-400">
                <th className="p-2.5 font-medium border-e border-ink-400/5">
                  {t("الشهر")}
                </th>
                <th className="p-2.5 font-medium border-e border-ink-400/5">
                  {t("قيمة القسط")}
                </th>
                <th className="p-2.5 font-medium border-e border-ink-400/5">
                  {t("تاريخ الاستحقاق")}
                </th>
                <th className="p-2.5 font-medium">{t("الحالة")}</th>
              </tr>
            </thead>
            <tbody>
              {installments.map((i, idx) => (
                <tr
                  key={idx}
                  className="border-b border-ink-400/5 last:border-0"
                >
                  <td data-label={t("الشهر")} className="p-2.5 text-sm text-ink-900 border-e border-ink-400/5">
                    {i.month}
                  </td>
                  <td data-label={t("قيمة القسط")} className="p-2.5 num text-[0.8125rem] border-e border-ink-400/5">
                    {fmtMoney(i.amount)}
                  </td>
                  <td data-label={t("تاريخ الاستحقاق")} className="p-2.5 num text-[0.8125rem] border-e border-ink-400/5">
                    {formatDate(i.dueDate)}
                  </td>
                  <td data-label={t("الحالة")} className="p-2.5">
                    <span
                      className={
                        i.status === "مدفوع"
                          ? "inline-block text-emerald-700 text-xs font-semibold bg-emerald-700/10 px-2 py-0.5 rounded-full"
                          : "inline-block text-amber-600 text-xs font-semibold bg-amber-50 px-2 py-0.5 rounded-full"
                      }
                    >
                      {i.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
