// features/company/pages/CompanyDetailsPage.jsx
//
// صفحة بيانات الشركة الحالية: بطاقة البيانات الأساسية، بطاقة الإعدادات،
// عدادات (السنوات المالية / الحسابات / المخازن)، وسطر المطوّر DevSquad.
// نفس مصدر بيانات CompanyDetailsModal (companyApi.getCompanyById).

import { useSelector } from "react-redux";
import { Building2, CalendarRange, Landmark, Store } from "lucide-react";

import { useGetCompanyByIdQuery } from "../companyApi";
import { useGetFiscalYearsQuery } from "../../fiscalYears/fiscalYearsApi";
import { useGetAccountsQuery } from "../../accounts/accountsApi";
import { useGetStoresQuery } from "../../stores/storesApi";
import { EmptyState, ErrorState } from "../../../shared/components/ui/StateBlock";
import { t } from "../../../i18n";

const BASIC_ROWS = [
  { key: "name", label: t("اسم الشركة") },
  { key: "commercialRegister", label: t("السجل التجاري") },
  { key: "taxNumber", label: t("الرقم الضريبي") },
  { key: "address", label: t("العنوان") },
  { key: "managerName", label: t("مدير الشركة") },
];

const STOCK_MODE_LABELS = {
  None: t("بدون فحص"),
  DateCheck: t("فحص بالتاريخ"),
  FinalCheck: t("فحص نهائي"),
  Both: t("الاثنين معًا"),
};

const INVOICE_MODE_LABELS = {
  Auto: t("تلقائي (يولّده النظام)"),
  Manual: t("يدوي (يدخله المستخدم)"),
};

function Card({ title, icon: Icon, children }) {
  return (
    <section className="rounded-xl border border-ink-400/20 bg-white p-5 shadow-sm">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink-900">
        {Icon && <Icon size={16} className="text-primary-600" aria-hidden="true" />}
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-stretch border-b border-ink-400/10 last:border-0">
      <div className="w-40 shrink-0 px-3 py-2.5 text-sm font-medium text-ink-900">
        {label}
      </div>
      <div className="flex-1 px-3 py-2.5 text-sm text-ink-600">
        {value || "—"}
      </div>
    </div>
  );
}

function Counter({ icon: Icon, label, value, loading }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-ink-400/20 bg-white p-4 shadow-sm">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-500/10 text-primary-600">
        {Icon && <Icon size={18} aria-hidden="true" />}
      </span>
      <div>
        <p className="text-xs text-ink-400">{label}</p>
        <p className="num text-lg font-bold text-ink-900">
          {loading ? "…" : (value ?? 0)}
        </p>
      </div>
    </div>
  );
}

export default function CompanyDetailsPage() {
  const selectedCompanyId = useSelector(
    (state) => state.auth.selectedCompany?.id
  );

  const { data: company, isLoading, isError } = useGetCompanyByIdQuery(
    selectedCompanyId,
    { skip: !selectedCompanyId }
  );

  const { data: fiscalYears, isLoading: fiscalLoading } = useGetFiscalYearsQuery(
    { pageNumber: 1, pageSize: 1 }
  );
  const { data: accounts, isLoading: accountsLoading } = useGetAccountsQuery({
    pageNumber: 1,
    pageSize: 1,
  });
  const { data: stores, isLoading: storesLoading } = useGetStoresQuery({
    pageNumber: 1,
    pageSize: 1,
  });

  if (!selectedCompanyId) {
    return (
      <EmptyState
        title={t("لا توجد شركة مختارة")}
        description={t("اختر شركة من قائمة الشركات أولًا.")}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-lg bg-ink-400/5" />
        ))}
      </div>
    );
  }

  if (isError || !company) {
    return (
      <ErrorState
        title={t("تعذر تحميل بيانات الشركة")}
        description={t("حاول تحديث الصفحة أو تسجيل الدخول مرة أخرى.")}
      />
    );
  }

  return (
    <div className="animate-fadeUp space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink-900">{t("بيانات الشركة")}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {t("بيانات الشركة الحالية وإعداداتها وملخص محتواها.")}
        </p>
      </div>

      <Card title={t("البيانات الأساسية")} icon={Building2}>
        <div className="overflow-hidden rounded-lg border border-ink-400/10">
          {BASIC_ROWS.map((row) => (
            <Row key={row.key} label={row.label} value={company[row.key]} />
          ))}
        </div>
      </Card>

      <Card title={t("الإعدادات")} icon={Landmark}>
        <div className="overflow-hidden rounded-lg border border-ink-400/10">
          <Row
            label={t("فحص رصيد المخزون")}
            value={STOCK_MODE_LABELS[company.stockBalanceCheckMode] || "—"}
          />
          <Row
            label={t("العملة الأساسية")}
            value={company.baseCurrency || "—"}
          />
          <Row
            label={t("ترقيم الفواتير")}
            value={INVOICE_MODE_LABELS[company.invoiceNumberMode] || "—"}
          />
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Counter
          icon={CalendarRange}
          label={t("السنوات المالية")}
          value={fiscalYears?.totalCount ?? fiscalYears?.items?.length}
          loading={fiscalLoading}
        />
        <Counter
          icon={Landmark}
          label={t("الحسابات")}
          value={accounts?.totalCount ?? accounts?.items?.length}
          loading={accountsLoading}
        />
        <Counter
          icon={Store}
          label={t("المخازن")}
          value={stores?.totalCount ?? stores?.items?.length}
          loading={storesLoading}
        />
      </div>

      <p className="pt-2 text-center text-xs text-ink-400">
        {t("تم التطوير بواسطة DevSquad Solutions")}
      </p>
    </div>
  );
}
