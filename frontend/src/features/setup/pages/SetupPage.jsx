import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { baseApi } from "../../../lib/baseApi";
import { useLoginMutation } from "../../auth/authApi";
import {
  useCreateCompanyMutation,
  useGetCompaniesForSelectQuery,
} from "../../permissions/companiesApi";
import { useCreateUserMutation } from "../../permissions/usersApi";
import {
  useGetSetupStatusQuery,
  useInitializeSetupMutation,
  useRestoreBackupMutation,
} from "../setupApi";

import { t } from "../../../i18n";
import { validateAdminUser, validateCompanyBasic } from "../../../lib/formValidators";
import { getDir } from "../../../i18n";
const ALL_ROLES = ["Admin", "User", "Accountant", "Cashier"];

const emptyAdmin = {
  userName: "",
  email: "",
  firstName: "",
  lastName: "",
  phoneNumber: "",
  password: "",
};

const emptyCompany = {
  name: "",
  address: "",
  commercialRegister: "",
  taxNumber: "",
  managerName: "",
};

const errorText = (error) => {
  const data = error?.data;
  if (data?.errors && typeof data.errors === "object") {
    const first = Object.values(data.errors).flat()[0];
    if (first) return String(first);
  }
  return (
    data?.detail ||
    data?.message ||
    data?.title ||
    t("تعذر تنفيذ العملية، راجع البيانات وحاول مرة أخرى.")
  );
};

const LIMIT_BY_FIELD = { phoneNumber: 50, password: 128, userName: 256, email: 256, firstName: 100, lastName: 100, name: 200, managerName: 200, commercialRegister: 50, taxNumber: 50, address: 500 };
const visibleErrors = (errs, values) =>
  Object.fromEntries(Object.entries(errs).map(([k, v]) => [k, v && String(values[k] ?? "") !== "" ? v : null]));
const hasErrors = (errs) => Object.values(errs).some(Boolean);

function Field({ label, value, onChange, type = "text", dir, optional, error, maxLength }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.6875rem] font-semibold text-ink-600">
        {label}
        {optional ? t(" (اختياري)") : ""}
      </span>
      <input
        type={type}
        value={value}
        dir={dir}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm outline-none focus:border-primary-500"
      />
      {error && <span role="alert" className="mt-1 block text-[0.6875rem] text-red-600">{error}</span>}
    </label>
  );
}

function FileField({ label, hint, accept, file, onChange }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.6875rem] font-semibold text-ink-600">{label}</span>
      <input
        type="file"
        accept={accept}
        onChange={(e) => onChange(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
        className="block w-full cursor-pointer rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-700 focus:border-primary-500"
      />
      <span className="mt-1 block text-[0.6875rem] text-ink-400">
        {file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : hint}
      </span>
    </label>
  );
}

function AdminFields({ admin, setAdmin }) {
  const errs = visibleErrors(validateAdminUser(admin), admin);
  const set = (key) => (value) => setAdmin((prev) => ({ ...prev, [key]: value }));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("الاسم الأول")} value={admin.firstName} onChange={set("firstName")} error={errs.firstName} maxLength={LIMIT_BY_FIELD.firstName} />
      <Field label={t("الاسم الأخير")} value={admin.lastName} onChange={set("lastName")} error={errs.lastName} maxLength={LIMIT_BY_FIELD.lastName} />
      <Field label={t("اسم المستخدم")} value={admin.userName} onChange={set("userName")} error={errs.userName} maxLength={LIMIT_BY_FIELD.userName} dir="ltr" />
      <Field label={t("البريد الإلكتروني")} type="email" value={admin.email} onChange={set("email")} error={errs.email} maxLength={LIMIT_BY_FIELD.email} dir="ltr" />
      <Field label={t("الهاتف")} value={admin.phoneNumber} onChange={set("phoneNumber")} error={errs.phoneNumber} maxLength={LIMIT_BY_FIELD.phoneNumber} dir="ltr" optional />
      <Field label={t("كلمة المرور (8 أحرف على الأقل)")} type="password" value={admin.password} onChange={set("password")} error={errs.password} maxLength={LIMIT_BY_FIELD.password} dir="ltr" />
    </div>
  );
}

function CompanyFields({ company, setCompany }) {
  const errs = visibleErrors(validateCompanyBasic(company), company);
  const set = (key) => (value) => setCompany((prev) => ({ ...prev, [key]: value }));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("اسم الشركة")} value={company.name} onChange={set("name")} error={errs.name} maxLength={LIMIT_BY_FIELD.name} />
      <Field label={t("اسم المدير")} value={company.managerName} onChange={set("managerName")} error={errs.managerName} maxLength={LIMIT_BY_FIELD.managerName} />
      <Field label={t("السجل التجاري")} value={company.commercialRegister} onChange={set("commercialRegister")} error={errs.commercialRegister} maxLength={LIMIT_BY_FIELD.commercialRegister} />
      <Field label={t("الرقم الضريبي")} value={company.taxNumber} onChange={set("taxNumber")} error={errs.taxNumber} maxLength={LIMIT_BY_FIELD.taxNumber} />
      <div className="sm:col-span-2">
        <Field label={t("العنوان")} value={company.address} onChange={set("address")} error={errs.address} maxLength={LIMIT_BY_FIELD.address} />
      </div>
    </div>
  );
}

const Card = ({ title, children }) => (
  <section className="rounded-2xl border border-ink-200/70 bg-white p-5 shadow-card">
    <h2 className="mb-4 font-display text-base font-bold text-ink-900">{title}</h2>
    {children}
  </section>
);

const Button = ({ loading, children, type = "submit", ...props }) => (
  <button
    type={type}
    disabled={loading}
    className="mt-4 h-11 rounded-xl bg-primary-500 px-6 text-sm font-semibold text-white disabled:opacity-60"
    {...props}
  >
    {loading ? t("جارٍ الحفظ...") : children}
  </button>
);

/**
 * First-run import: take the data from a backup instead of starting empty.
 * The server refuses unless the target is blank and first-run import is enabled,
 * and its message is what the operator sees.
 */
function RestoreFromBackup({ tokenRequired, serverToken }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [restore, { isLoading }] = useRestoreBackupMutation();
  const [file, setFile] = useState(null);
  const [keyFile, setKeyFile] = useState(null);
  const [typedToken, setTypedToken] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!file || !keyFile) {
      setError(t("اختر ملف النسخة الاحتياطية وملف المفتاح."));
      return;
    }
    try {
      const result = await restore({ file, keyFile, setupToken: serverToken || typedToken || null }).unwrap();
      setDone(result || { tables: [], totalRows: 0 });
      dispatch(baseApi.util.resetApiState());
      toast.success(t("تمت استعادة البيانات"));
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (done) {
    return (
      <Card title={t("تمت الاستعادة")}>
        <p className="text-sm text-ink-700">
          {t("تم استيراد {0} صف في {1} جدول. يمكنك الدخول ببيانات المستخدمين الموجودة في النسخة.", {
            0: Number(done.totalRows || 0).toLocaleString("en-US"),
            1: Number((done.tables || []).length).toLocaleString("en-US"),
          })}
        </p>
        <Button type="button" onClick={() => navigate("/login", { replace: true })}>
          {t("الانتقال لتسجيل الدخول")}
        </Button>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card title={t("استعادة من نسخة احتياطية")}>
        <div className="space-y-3">
          <FileField
            label={t("ملف النسخة الاحتياطية")}
            hint={t("الملف المشفر الناتج من النسخ الاحتياطي.")}
            accept=".enc,.bak,.zip"
            file={file}
            onChange={setFile}
          />
          <FileField
            label={t("ملف المفتاح")}
            hint={t("من صفحة النسخ الاحتياطية: بطاقة مفتاح التشفير، إظهار المفتاح، تنزيل ملف المفتاح.")}
            accept=".key,.txt,.b64"
            file={keyFile}
            onChange={setKeyFile}
          />
          {serverToken ? (
            <div>
              <span className="mb-1.5 block text-[0.6875rem] font-semibold text-ink-600">
                {t("رمز الإعداد (من السيرفر)")}
              </span>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={serverToken}
                  dir="ltr"
                  aria-label={t("رمز الإعداد (من السيرفر)")}
                  className="h-11 w-full rounded-xl border border-ink-200 bg-ink-50 px-3 font-mono text-sm text-ink-900 focus:border-primary-500"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(serverToken);
                      toast.success(t("تم نسخ الرمز"));
                    } catch {
                      toast.error(t("تعذر النسخ، حدد الرمز وانسخه يدويًا"));
                    }
                  }}
                  className="h-11 shrink-0 rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 hover:bg-ink-400/5"
                >
                  {t("نسخ")}
                </button>
              </div>
              <span className="mt-1 block text-[0.6875rem] text-ink-400">
                {t("السيرفر يولّده تلقائيًا ويحفظه مع التثبيت، فلا حاجة لكتابته أو البحث عنه.")}
              </span>
            </div>
          ) : tokenRequired ? (
            <>
              <Field label="Setup token" value={typedToken} onChange={setTypedToken} type="password" dir="ltr" />
              <p className="text-[0.6875rem] text-amber-700">
                {t("السيرفر يطلب رمز إعداد لكنه لا يعرضه لأن الرمز محدد في إعدادات الخادم. حدد Setup:Token في appsettings أو في متغيرات البيئة ثم ضعه هنا.")}
              </p>
            </>
          ) : null}
          <p className="text-[0.6875rem] text-ink-400">
            {t("الاستعادة مسموحة على تثبيت جديد فقط: إذا كانت قاعدة البيانات تحتوي بيانات سيرفض السيرفر العملية ويوضح السبب.")}
          </p>
        </div>
      </Card>
      {error && <p className="text-sm error-text">{error}</p>}
      <Button loading={isLoading} disabled={!file || !keyFile}>{t("استعادة البيانات")}</Button>
    </form>
  );
}

/** First-run: creates the first admin + first company in one request, then signs in. */
function FirstRunSetup() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { data: status } = useGetSetupStatusQuery();
  const [initialize, { isLoading }] = useInitializeSetupMutation();
  const [login, { isLoading: loggingIn }] = useLoginMutation();
  const [admin, setAdmin] = useState(emptyAdmin);
  const [company, setCompany] = useState(emptyCompany);
  const [setupToken, setSetupToken] = useState("");
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (hasErrors(validateAdminUser(admin)) || hasErrors(validateCompanyBasic(company))) return;
    try {
      await initialize({
        admin: { ...admin, phoneNumber: admin.phoneNumber || null },
        company,
        setupToken: setupToken || null,
      }).unwrap();
    } catch (err) {
      setError(errorText(err));
      return;
    }
    toast.success(t("تم إنشاء الأدمن والشركة"));
    dispatch(baseApi.util.resetApiState());
    await login({ userName: admin.userName.trim(), password: admin.password });
    navigate("/", { replace: true });
  };

  const [path, setPath] = useState("new");

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={t("طريقة بدء التشغيل")} className="flex gap-2 rounded-xl border border-ink-200/70 bg-white p-1">
        {[
          ["new", t("بدء نظام جديد")],
          ["restore", t("استعادة من نسخة احتياطية")],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={path === id}
            onClick={() => setPath(id)}
            className={`h-9 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              path === id ? "bg-primary-500 text-white" : "text-ink-600 hover:bg-ink-400/10"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {path === "restore" ? (
        <RestoreFromBackup tokenRequired={Boolean(status?.tokenRequired)} serverToken={status?.setupToken || ""} />
      ) : (
    <form onSubmit={submit} className="space-y-4">
      <Card title={t("1) بيانات الأدمن")}>
        <AdminFields admin={admin} setAdmin={setAdmin} />
      </Card>
      <Card title={t("2) بيانات أول شركة")}>
        <CompanyFields company={company} setCompany={setCompany} />
      </Card>
      {status?.tokenRequired && (
        <Card title={t("رمز الإعداد")}>
          <Field label="Setup token" value={setupToken} onChange={setSetupToken} type="password" dir="ltr" />
        </Card>
      )}
      {error && <p className="text-sm error-text">{error}</p>}
      <Button loading={isLoading || loggingIn} disabled={hasErrors(validateAdminUser(admin)) || hasErrors(validateCompanyBasic(company))}>{t("إنشاء وبدء الاستخدام")}</Button>
    </form>
      )}
    </div>
  );
}

/** Admin mode: add more companies and more admins from inside the app. */
function AdminSetup() {
  const [createCompany, { isLoading: addingCompany }] = useCreateCompanyMutation();
  const [createUser, { isLoading: addingUser }] = useCreateUserMutation();
  const { data: companies } = useGetCompaniesForSelectQuery();
  const [company, setCompany] = useState(emptyCompany);
  const [admin, setAdmin] = useState(emptyAdmin);
  const [error, setError] = useState("");

  const submitCompany = async (e) => {
    e.preventDefault();
    setError("");
    if (hasErrors(validateCompanyBasic(company))) return;
    try {
      await createCompany(company).unwrap();
      toast.success(t("تمت إضافة الشركة"));
      setCompany(emptyCompany);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const submitAdmin = async (e) => {
    e.preventDefault();
    setError("");
    if (hasErrors(validateAdminUser(admin))) return;
    const companyIds = (Array.isArray(companies) ? companies : [])
      .map((c) => c.id ?? c.value)
      .filter(Boolean);
    try {
      await createUser({
        ...admin,
        phoneNumber: admin.phoneNumber || null,
        roles: ALL_ROLES,
        companyIds,
      }).unwrap();
      toast.success(t("تمت إضافة الأدمن"));
      setAdmin(emptyAdmin);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submitCompany}>
        <Card title={t("إضافة شركة")}>
          <CompanyFields company={company} setCompany={setCompany} />
          <Button loading={addingCompany} disabled={hasErrors(validateCompanyBasic(company))}>{t("إضافة الشركة")}</Button>
        </Card>
      </form>
      <form onSubmit={submitAdmin}>
        <Card title={t("إضافة أدمن (يُربط بكل الشركات الحالية)")}>
          <AdminFields admin={admin} setAdmin={setAdmin} />
          <Button loading={addingUser} disabled={hasErrors(validateAdminUser(admin))}>{t("إضافة الأدمن")}</Button>
        </Card>
      </form>
      {error && <p className="text-sm error-text">{error}</p>}
    </div>
  );
}

export default function SetupPage({ mode = "first-run" }) {
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const { data: status, isLoading, isError } = useGetSetupStatusQuery(undefined, {
    skip: mode !== "first-run",
  });

  if (mode === "admin") {
    return (
      <div dir={getDir()} className="mx-auto max-w-3xl p-4">
        <h1 className="mb-4 font-display text-xl font-bold">{t("إعداد النظام: الأدمن والشركات")}</h1>
        <AdminSetup />
      </div>
    );
  }

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  if (!isLoading && status && !status.requiresSetup) {
    return <Navigate to="/" replace />;
  }

  return (
    <main dir={getDir()} className="min-h-[100dvh] bg-paper px-4 py-8 text-ink-900">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-2xl font-bold text-primary-500">
          {t("إعداد النظام لأول مرة")}
        </h1>
        <p className="mb-6 mt-1 text-xs text-ink-400">
          {t("أضف الأدمن وأول شركة. بعد كده تقدر تضيف باقي الأدمن والشركات من قسم الإدارة داخل النظام.")}
        </p>
        {isLoading && <p className="text-sm">{t("جارٍ التحميل...")}</p>}
        {isError && (
          <p className="text-sm error-text">
            {t("تعذر الاتصال بالسيرفر.")} <Link to="/">{t("رجوع")}</Link>
          </p>
        )}
        {status?.requiresSetup && <FirstRunSetup />}
      </div>
    </main>
  );
}
