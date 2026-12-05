import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";

import Button from "../../../shared/components/ui/Button";
import Modal from "../../../shared/components/ui/Modal";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import StepUpDialog from "../../../shared/components/StepUpDialog";
import Pagination from "../../../shared/components/ui/Pagination";
import Input from "../../../shared/components/ui/Input";
import { t } from "../../../i18n";
import { saveBlob } from "../../../lib/native";
import { validateBackupSettings } from "../../../lib/formValidators";
import { failureToShow, toastDetail } from "../lib/lastFailure";
import { asList } from "../../../lib/asList.js";
import {
  useCreateBackupMutation,
  useGetBackupDashboardQuery,
  useGetBackupHistoryQuery,
  useGetBackupSettingsQuery,
  useGetGoogleStatusQuery,
  useSaveGoogleClientMutation,
  useConnectGoogleMutation,
  useDisconnectGoogleMutation,
  useGetBackupFoldersQuery,
  useAddBackupFolderMutation,
  useTestBackupFolderMutation,
  useToggleBackupFolderMutation,
  useRemoveBackupFolderMutation,
  useGetBackupKeyQuery,
  useEnsureBackupKeyMutation,
  useRotateBackupKeyMutation,
  useRevealBackupKeyMutation,
  useLazyGetRestorePreviewQuery,
  useRestoreBackupMutation,
  useGetUploadRestoreInfoQuery,
  useRestoreUploadMutation,
  useDeleteBackupMutation,
  useStepUpConfirmMutation,
  useUpdateBackupSettingsMutation,
} from "../backupsApi";

const selectCls =
  "h-11 w-full rounded-xl border border-ink-400/25 bg-white px-3 text-[0.875rem] text-ink-800 outline-none focus:ring-4 focus:ring-primary-500/15 dark:bg-ink-900 dark:text-white";
const cardCls = "rounded-2xl border border-ink-400/15 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-ink-900";
const btnGhost = "min-h-10 rounded-xl border border-ink-400/25 px-3 text-[0.8125rem] font-semibold text-ink-800 disabled:opacity-50 dark:text-white";
const labelCls = "mb-1 block text-[0.75rem] font-medium text-ink-500 dark:text-white/60";
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = ["00", "15", "30", "45"];
const ZONES = ["Africa/Cairo", "Asia/Riyadh", "Asia/Dubai", "Europe/London", "UTC"];

// Backend texts are English. Show them in Arabic (or the active language).
const serverText = (m) => {
  if (!m) return "";
  if (m === "Writable.") return t("جاهز للحفظ");
  if (m === "Disabled") return t("غير مفعّل");
  if (/not configured/i.test(m)) return t("غير مُعدّ على الخادم بعد");
  return null;
};

const FREQ = [
  [1, "كل 6 ساعات"], [2, "يومياً"], [3, "كل 3 أيام"], [4, "أسبوعياً"], [5, "شهرياً"],
];
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const TYPE_AR = { Scheduled: "مجدولة", Manual: "يدوية", PreRestore: "احترازية قبل الاستعادة" };
const STATUS_AR = {
  Running: "قيد التنفيذ", Succeeded: "ناجحة", PartiallySucceeded: "نجحت جزئياً", Failed: "فاشلة",
  NotRequested: "غير مفعّل", Pending: "قيد الانتظار", Deleted: "محذوفة بالاحتفاظ",
  NotVerified: "لم يتم التحقق", Verified: "تم التحقق", TestRestored: "تمت استعادة تجريبية",
};
const FREQ_NAME = { EverySixHours: "كل 6 ساعات", Daily: "يومياً", EveryThreeDays: "كل 3 أيام", Weekly: "أسبوعياً", Monthly: "شهرياً" };
const tone = (s) =>
  s === "Succeeded" || s === "Verified" || s === "TestRestored" ? "text-emerald-600 dark:text-primary-300"
    : s === "Failed" ? "text-red-600 dark:text-red-400" : s === "PartiallySucceeded" ? "text-amber-600 dark:text-amber-400" : "text-ink-500 dark:text-white/60";
const st = (s) => (STATUS_AR[s] ? t(STATUS_AR[s]) : s);

const fmt = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
function Ltr({ children, className = "" }) {
  return <span dir="ltr" className={`inline-block ${className}`}>{children}</span>;
}
const DAYS_PER_COPY = { 1: 0.25, 2: 1, 3: 3, 4: 7, 5: 30 };
const keepDaysText = (n, freq) => {
  const d = Math.round(n * (DAYS_PER_COPY[freq] ?? 1));
  return n > 0 ? `${t("يعني تقريباً آخر")} ${d} ${t("يوم من النسخ.")}` : "";
};
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const errMsg = (e) => e?.data?.detail || e?.data?.errors?.[0]?.description || e?.data?.title || t("حدث خطأ");

function Stat({ label, children, tone: tn = "", sub }) {
  return (
    <div className={cardCls}>
      <div className="text-[0.75rem] text-ink-500 dark:text-white/60">{label}</div>
      <div className={`mt-1 text-[0.9375rem] font-bold text-ink-900 dark:text-white ${tn}`}>{children}</div>
      {sub ? <div className="mt-0.5 text-[0.75rem] text-ink-500 dark:text-white/60">{sub}</div> : null}
    </div>
  );
}

function Health({ label, h }) {
  const msg = serverText(h?.message);
  return (
    <Stat
      label={label}
      tone={!h?.enabled ? "!text-ink-500" : h.healthy ? "!text-emerald-600 dark:!text-primary-300" : "!text-red-600 dark:!text-red-400"}
      sub={msg ?? (h?.message ? <Ltr className="break-words">{h.message}</Ltr> : null)}
    >
      {!h?.enabled ? t("غير مفعّل") : h.healthy ? t("سليم") : t("غير جاهز")}
    </Stat>
  );
}

function Switch({ checked, onChange, disabled, title, hint }) {
  return (
    <label className={`flex items-start gap-3 rounded-xl border border-ink-400/15 p-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-primary-500" checked={checked} onChange={onChange} disabled={disabled} />
      <span>
        <span className="block text-[0.875rem] font-semibold text-ink-900 dark:text-white">{title}</span>
        {hint ? <span className="block text-[0.75rem] text-ink-500 dark:text-white/60">{hint}</span> : null}
      </span>
    </label>
  );
}

function SettingsForm({ settings, driveReady }) {
  // A payload that is not a settings object (an array or a scalar from a bad
  // response) used to throw here and take the page down; render nothing instead.
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return null;
  return <SettingsFormBody settings={settings} driveReady={driveReady} />;
}

function SettingsFormBody({ settings, driveReady }) {
  const [form, setForm] = useState(() => ({
    ...settings,
    frequency: typeof settings.frequency === "number" ? settings.frequency : Math.max(1, Object.keys(FREQ_NAME).indexOf(settings.frequency) + 1),
    weeklyDay: typeof settings.weeklyDay === "number" ? settings.weeklyDay : EN_DAYS.indexOf(settings.weeklyDay),
  }));
  const [save, { isLoading }] = useUpdateBackupSettingsMutation();
  const [adv, setAdv] = useState(false);
  const set = (k, num) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: num ? (v === "" ? null : Number(v)) : v }));
  };
  const onSave = async () => {
    if (Object.values(validateBackupSettings(form, { frequency: Number(form.frequency), advanced: adv })).some(Boolean)) return;
    try {
      // Simple mode: one number drives both counts and clears the day limit.
      const keep = Math.max(1, Number(form.retentionCount) || 1);
      const simple = adv ? {} : { retentionCount: keep, sixHourlyRetentionCount: keep, sixHourlyRetentionDays: null };
      await save({
        ...form,
        ...simple,
        frequency: Number(form.frequency),
        weeklyDay: Number(form.weeklyDay),
        monthlyDay: Number(form.monthlyDay),
      }).unwrap();
      toast.success(t("تم حفظ إعدادات النسخ الاحتياطي"));
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const freq = Number(form.frequency);
  const backupErrors = validateBackupSettings(form, { frequency: freq, advanced: adv });
  const backupInvalid = Object.values(backupErrors).some(Boolean);
  const [hh, mm] = String(form.timeOfDay || "01:00").slice(0, 5).split(":");
  const setTime = (h, m) => setForm((f) => ({ ...f, timeOfDay: `${h}:${m}` }));
  const minutes = MINUTES.includes(mm) ? MINUTES : [...MINUTES, mm].sort();
  const zones = ZONES.includes(form.timeZoneId) ? ZONES : [form.timeZoneId, ...ZONES].filter((z) => typeof z === "string" && z);
  const driveStuck = !!form.googleDriveEnabled && !driveReady;
  return (
    <div className={`${cardCls} space-y-4`}>
      <h2 className="text-[1rem] font-bold text-ink-900 dark:text-white">{t("إعدادات الجدولة")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className={labelCls}>{t("التكرار")}</span>
          <select className={selectCls} value={form.frequency} onChange={set("frequency")}>
            {FREQ.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>{t("طريقة النسخ")}</span>
          <select className={selectCls} value={form.mode ?? "NativeSql"} onChange={set("mode")}>
            <option value="NativeSql">{t("نسخة SQL أصلية")}</option>
            <option value="Logical">{t("نسخة من داخل التطبيق")}</option>
          </select>
          <span className="mt-1 block text-[0.6875rem] leading-4 text-ink-500 dark:text-white/60">
            {(form.mode ?? "NativeSql") === "Logical"
              ? t("للاستضافات المحدودة: التطبيق يقرأ البيانات بنفسه ويحفظ ملفاً مشفراً على الخادم. الاستعادة الذاتية غير متاحة لهذا النوع بعد.")
              : t("يستخدم أمر BACKUP الخاص بـ SQL Server (يحتاج استضافة تسمح به).")}
          </span>
        </label>
        <div>
          <span className={labelCls}>{freq === 1 ? t("وقت أول نسخة في اليوم") : t("الوقت")} <span className="opacity-70">({t("24 ساعة")})</span></span>
          <div dir="ltr" className="flex items-center gap-2">
            <select aria-label={t("الساعة")} className={selectCls} value={hh} onChange={(e) => setTime(e.target.value, mm)}>
              {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <span className="font-bold">:</span>
            <select aria-label={t("الدقيقة")} className={selectCls} value={mm} onChange={(e) => setTime(hh, e.target.value)}>
              {minutes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <label className="block">
          <span className={labelCls}>{t("المنطقة الزمنية")}</span>
          <select dir="ltr" className={selectCls} value={form.timeZoneId} onChange={set("timeZoneId")}>
            {zones.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </label>
        {freq === 4 && (
          <label className="block">
            <span className={labelCls}>{t("يوم الأسبوع")}</span>
            <select className={selectCls} value={form.weeklyDay} onChange={set("weeklyDay")}>
              {DAYS.map((d, i) => <option key={d} value={i}>{t(d)}</option>)}
            </select>
          </label>
        )}
        {freq === 5 && <Input type="number" label={t("يوم الشهر")} value={form.monthlyDay} onChange={set("monthlyDay")} />}
        {freq === 3 && <Input type="date" label={t("بداية دورة الثلاثة أيام")} value={form.threeDayAnchor} onChange={set("threeDayAnchor")} />}
      </div>

      <div className="rounded-xl bg-ink-400/5 p-3">
        <div className="mb-2 text-[0.8125rem] font-bold text-ink-900 dark:text-white">{t("كم نسخة نحتفظ بها؟")}</div>
        <Input type="number" min={1} inputMode="numeric" label={t("عدد النسخ المحفوظة")} value={form.retentionCount} onChange={set("retentionCount", true)} />
        <p className="mt-2 text-[0.75rem] leading-5 text-ink-500 dark:text-white/60">
          {keepDaysText(Number(form.retentionCount) || 0, freq)}
          {" "}{t("لما يزيد العدد عن ده، أقدم نسخة تلقائية بتتمسح. النسخ اليدوية والاحترازية مبتتمسحش، وآخر نسخة سليمة مبتتمسحش أبداً.")}
        </p>
        <button type="button" className="mt-2 text-[0.75rem] font-semibold text-primary-600 underline dark:text-primary-300" onClick={() => setAdv((v) => !v)}>
          {adv ? t("إخفاء الإعدادات المتقدمة") : t("إعدادات متقدمة للاحتفاظ")}
        </button>
        {adv && (
          <div className="mt-3 space-y-3 border-t border-ink-400/15 pt-3">
            <p className="text-[0.75rem] text-ink-500 dark:text-white/60">{t("للمستخدم المتقدم فقط: نسخ \"كل 6 ساعات\" ليها عدد مستقل عن باقي النسخ الدورية.")}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input type="number" inputMode="numeric" label={t("عدد النسخ المحفوظة لنظام \"كل 6 ساعات\"")} value={form.sixHourlyRetentionCount} onChange={set("sixHourlyRetentionCount", true)} />
              <Input type="number" inputMode="numeric" label={t("أقصى مدة بالأيام لنسخ الـ 6 ساعات (اختياري)")} value={form.sixHourlyRetentionDays ?? ""} onChange={set("sixHourlyRetentionDays", true)} />
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Switch title={t("حفظ محلي")} hint={t("نسخة على خادم النظام")} checked={!!form.localEnabled} onChange={set("localEnabled")} />
        <Switch
          title={t("رفع إلى Google Drive")}
          hint={driveReady ? t("نسخة إضافية على حساب Google") : t("غير مُعدّ على الخادم، لذلك لا يمكن تفعيله الآن")}
          checked={!!form.googleDriveEnabled}
          onChange={set("googleDriveEnabled")}
          disabled={!driveReady && !form.googleDriveEnabled}
        />
        <Switch title={t("الجدولة مفعّلة")} hint={t("تشغيل النسخ تلقائياً في المواعيد")} checked={!!form.scheduleEnabled} onChange={set("scheduleEnabled")} />
      </div>
      {driveStuck && (
        <div className="rounded-xl bg-amber-500/10 p-3 text-[0.8125rem] text-amber-700 dark:text-amber-300">
          {t("رفع Google Drive مفعّل لكنه غير مُعدّ على الخادم، فلن يتم الرفع. ألغِ التفعيل ثم احفظ، أو اطلب من المسؤول إعداده.")}
        </div>
      )}
      {backupInvalid && <p role="alert" className="text-[0.75rem] text-red-600">{Object.values(backupErrors).find(Boolean)}</p>}
      <Button className="w-full sm:w-auto" onClick={onSave} loading={isLoading} disabled={backupInvalid}>{t("حفظ الإعدادات")}</Button>
    </div>
  );
}

const unavailable = (e) => !!e && (e.status === 404 || e.status === "FETCH_ERROR" || e.status === "PARSING_ERROR" || (typeof e.status === "number" && e.status >= 502));
const STATUS_FOLDER = { 1: "متصل", 2: "غير متاح", 3: "للقراءة فقط", 4: "المساحة قليلة", 0: "لم يُفحص", Connected: "متصل", Unavailable: "غير متاح", ReadOnly: "للقراءة فقط", LowSpace: "المساحة قليلة", Unknown: "لم يُفحص" };
const GOOGLE_REASON = {
  denied: "تم إلغاء الربط من جوجل.", state: "انتهت صلاحية طلب الربط. ابدأ من جديد.", token: "جوجل رفض بيانات الربط. راجع Client ID و Client secret و Redirect URI.",
  norefresh: "جوجل لم يرسل إذن الدخول الدائم. افصل الربط ثم اربط من جديد.", folder: "تم الربط لكن تعذر إنشاء مجلد النسخ على Drive.", error: "حدث خطأ أثناء الربط.",
};

function GoogleDriveCard() {
  const { data: g, error, isLoading } = useGetGoogleStatusQuery();
  const [saveClient, { isLoading: saving }] = useSaveGoogleClientMutation();
  const [connect, { isLoading: connecting }] = useConnectGoogleMutation();
  const [disconnect, { isLoading: disconnecting }] = useDisconnectGoogleMutation();
  const [cid, setCid] = useState("");
  const [secret, setSecret] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("google");
    if (!r) return;
    if (r === "connected") toast.success(t("تم ربط Google Drive بنجاح"));
    else toast.error(t(GOOGLE_REASON[q.get("reason")] ?? GOOGLE_REASON.error));
    q.delete("google"); q.delete("reason");
    const rest = q.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
  }, []);

  if (isLoading || unavailable(error) || !g) return null;
  const copy = () => navigator.clipboard?.writeText(g.redirectUri).then(() => toast.success(t("تم النسخ")));
  const onSave = async () => {
    try { await saveClient({ clientId: cid.trim(), clientSecret: secret.trim() }).unwrap(); setCid(""); setSecret(""); setEditing(false); toast.success(t("تم حفظ بيانات الربط")); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const onConnect = async () => {
    try {
      const r = await connect({ returnUrl: `${window.location.origin}/dashboard/backups` }).unwrap();
      window.location.assign(r.authUrl);
    } catch (e) { toast.error(errMsg(e)); }
  };
  const onDisconnect = () => setConfirmDisconnect(true);
  const doDisconnect = async () => {
    try { await disconnect().unwrap(); toast.success(t("تم فصل الحساب")); setConfirmDisconnect(false); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className={`${cardCls} space-y-3`}>
      <h2 className="text-[1rem] font-bold text-ink-900 dark:text-white">{t("ربط Google Drive")}</h2>
      {g.connected ? (
        <>
          <p className="text-[0.8125rem] text-ink-700 dark:text-white/80">
            {t("متصل بحساب")} <Ltr className="font-semibold">{g.accountEmail || "Google"}</Ltr>. {t("النسخ بتتحفظ في مجلد MiniERP Backups على Drive الخاص بك.")}
          </p>
          <Button variant="outline" onClick={onDisconnect} loading={disconnecting}>{t("فصل الحساب")}</Button>
        </>
      ) : (
        <>
          {g.clientConfigured && !editing ? (
            <div className="space-y-2">
              <p className="text-[0.8125rem] text-ink-700 dark:text-white/80">{t("بيانات الربط محفوظة. اضغط الزر وسجّل الدخول بحساب Google وسيتم الربط.")}</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="w-full sm:w-auto" onClick={onConnect} loading={connecting}>{t("ربط حساب Google")}</Button>
                <Button variant="outline" className="w-full sm:w-auto" onClick={() => setEditing(true)}>{t("تغيير بيانات الربط")}</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <ol className="list-decimal space-y-1 ps-5 text-[0.75rem] leading-5 text-ink-600 dark:text-white/70">
                <li>{t("افتح console.cloud.google.com وأنشئ مشروعاً جديداً (مجاني).")}</li>
                <li>{t("من APIs & Services فعّل Google Drive API.")}</li>
                <li>{t("من OAuth consent screen اختر External وأضف بريدك في Test users.")}</li>
                <li>{t("من Credentials أنشئ OAuth client ID من نوع Web application.")}</li>
                <li>{t("في Authorized redirect URIs الصق العنوان التالي بالضبط:")}</li>
              </ol>
              <div className="flex items-center gap-2">
                <code dir="ltr" className="min-w-0 flex-1 select-all break-all rounded-lg bg-ink-400/10 p-2 text-[0.75rem]">{g.redirectUri}</code>
                <Button variant="outline" onClick={copy}>{t("نسخ")}</Button>
              </div>
              <p className="text-[0.75rem] text-ink-600 dark:text-white/70">{t("ثم الصق Client ID و Client secret هنا (يتم حفظ السر مشفراً على الخادم، ولا تُرسله لأي شخص).")}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input dir="ltr" label="Client ID" value={cid} onChange={(e) => setCid(e.target.value)} autoComplete="off" />
                <Input dir="ltr" type="password" label="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
              </div>
              <div className="flex gap-2">
                <Button className="w-full sm:w-auto" onClick={onSave} loading={saving} disabled={!cid.trim() || !secret.trim()}>{t("حفظ بيانات الربط")}</Button>
                {editing && <Button variant="outline" onClick={() => setEditing(false)}>{t("إلغاء")}</Button>}
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        isOpen={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={doDisconnect}
        message={t("فصل حساب Google؟ الملفات الموجودة على Drive تفضل كما هي، لكن النسخ الجديدة لن تُرفع.")}
        isBusy={disconnecting}
      />
    </div>
  );
}

function KeyCard() {
  const { data: k, error, isLoading } = useGetBackupKeyQuery();
  const [ensure, { isLoading: creating }] = useEnsureBackupKeyMutation();
  const [rotate, { isLoading: rotating }] = useRotateBackupKeyMutation();
  const [reveal, { isLoading: revealing }] = useRevealBackupKeyMutation();
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  if (isLoading || unavailable(error) || !k) return null;
  const run = (fn, okMsg) => async () => {
    try { const r = await fn().unwrap(); if (okMsg) toast.success(t(okMsg)); return r; } catch (e) { toast.error(errMsg(e)); return null; }
  };
  const needPw = () => { if (!password) { toast.error(t("اكتب كلمة السر الحالية أولا")); return false; } return true; };
  const onReveal = async () => {
    if (!needPw()) return;
    const r = await run(() => reveal({ password }))();
    setPassword("");
    if (r) setShown(r);
  };
  const onRotate = () => {
    if (!needPw()) return;
    setConfirmRotate(true);
  };
  const doRotate = async () => {
    await run(() => rotate({ password }), "تم إنشاء مفتاح جديد")();
    setPassword(""); setShown(null); setConfirmRotate(false);
  };
  const download = () => saveBlob(shown.fileName, new Blob([`${shown.keyBase64}\n`], { type: "text/plain" }));
  const SOURCE = { config: "المفتاح محدد من إعدادات الخادم", app: "المفتاح اتولد تلقائيا ومحفوظ مشفر", none: "لسه مفيش مفتاح. هيتولد تلقائيا مع أول نسخة" };
  return (
    <div className={`${cardCls} space-y-3`}>
      <h2 className="text-[1rem] font-bold text-ink-900 dark:text-white">{t("مفتاح تشفير النسخ")}</h2>
      <p className="text-[0.8125rem] text-ink-700 dark:text-white/80">{t(SOURCE[k.source] || "")}</p>
      {k.activeKeyId && <p className="text-[0.8125rem]">{t("المفتاح الحالي")}: <Ltr className="font-semibold">{k.activeKeyId}</Ltr> ({k.keys.length} {t("مفتاح محفوظ")})</p>}
      <p className="rounded-lg bg-amber-50 p-3 text-[0.75rem] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
        {t("نزّل ملف المفتاح واحتفظ به في مكان آمن خارج الخادم. لو ضاع المفتاح مفيش طريقة تفتح بيها النسخ المشفرة.")}
      </p>
      {k.source === "none" && <Button onClick={run(() => ensure(), "تم إنشاء المفتاح")} loading={creating}>{t("إنشاء المفتاح الآن")}</Button>}
      {k.source === "app" && (
        <div className="space-y-2">
          <Input type="password" autoComplete="current-password" label={t("كلمة سرك الحالية (للإظهار أو التغيير)")} value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onReveal} loading={revealing}>{t("إظهار المفتاح")}</Button>
            <Button variant="outline" onClick={onRotate} loading={rotating}>{t("إنشاء مفتاح جديد")}</Button>
          </div>
          {shown && (
            <div className="space-y-2 rounded-lg border border-ink-400/30 p-3">
              <Ltr className="block break-all text-[0.75rem] font-mono">{shown.keyBase64}</Ltr>
              <div className="flex gap-2">
                <Button onClick={download}>{t("تنزيل ملف المفتاح")}</Button>
                <Button variant="ghost" onClick={() => setShown(null)}>{t("إخفاء")}</Button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmRotate}
        onClose={() => setConfirmRotate(false)}
        onConfirm={doRotate}
        message={t("إنشاء مفتاح جديد؟ النسخ الجديدة تستخدمه، والمفتاح القديم يفضل محفوظ عشان النسخ القديمة تتفتح. احتفظ بنسخة من المفتاح الجديد.")}
        isBusy={rotating}
      />
    </div>
  );
}

function FoldersCard() {
  const { data, error, isLoading } = useGetBackupFoldersQuery();
  const [add, { isLoading: adding }] = useAddBackupFolderMutation();
  const [test] = useTestBackupFolderMutation();
  const [toggle] = useToggleBackupFolderMutation();
  const [remove] = useRemoveBackupFolderMutation();
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [pendingRemove, setPendingRemove] = useState(null);
  if (isLoading || unavailable(error)) return null;
  const list = Array.isArray(data) ? data : data?.items ?? [];
  const run = (fn, okMsg) => async (...a) => {
    try { await fn(...a).unwrap(); if (okMsg) toast.success(t(okMsg)); } catch (e) { toast.error(errMsg(e)); }
  };
  const onAdd = async () => {
    try {
      await add({ displayName: name.trim(), providerType: path.startsWith("\\\\") ? 2 : 1, path: path.trim(), enabled: true, automaticBackupEnabled: true }).unwrap();
      setName(""); setPath(""); toast.success(t("تمت إضافة المجلد"));
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className={`${cardCls} space-y-3`}>
      <h2 className="text-[1rem] font-bold text-ink-900 dark:text-white">{t("مجلدات إضافية لحفظ النسخ")}</h2>
      <p className="text-[0.75rem] leading-5 text-ink-500 dark:text-white/60">
        {t("اكتب المسار الكامل للمجلد كما يراه الخادم، مثل D:\\Backups أو \\\\NAS\\Share. على استضافة مشتركة مجانية (مثل MonsterASP) لا يستطيع الخادم الكتابة خارج مساحة موقعه، فاستخدم Google Drive. المجلدات الخارجية تعمل عندما يكون النظام على جهاز أو خادم تتحكم فيه.")}
      </p>
      {list.map((d) => (
        <div key={d.id} className="rounded-xl border border-ink-400/15 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[0.875rem] font-semibold text-ink-900 dark:text-white">{d.displayName}</div>
              <Ltr className="break-all text-[0.75rem] text-ink-500">{d.path}</Ltr>
              <div className="text-[0.75rem] text-ink-500 dark:text-white/60">
                {t(STATUS_FOLDER[d.connectionStatus] ?? "لم يُفحص")}{d.enabled ? "" : ` - ${t("متوقف")}`}
              </div>
              {d.lastError && <div className="text-[0.75rem] text-red-600 dark:text-red-400">{d.lastError}</div>}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btnGhost} onClick={() => run(test, "تم فحص المجلد")(d.id)}>{t("فحص")}</button>
            <button type="button" className={btnGhost} onClick={() => run(toggle)({ id: d.id, enable: !d.enabled })}>{d.enabled ? t("إيقاف") : t("تشغيل")}</button>
            <button type="button" className={btnGhost} onClick={() => setPendingRemove(d.id)}>{t("حذف")}</button>
          </div>
        </div>
      ))}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t("اسم المجلد")} value={name} onChange={(e) => setName(e.target.value)} />
        <Input dir="ltr" label={t("المسار الكامل")} value={path} onChange={(e) => setPath(e.target.value)} placeholder={"D:\\Backups"} />
      </div>
      <Button className="w-full sm:w-auto" onClick={onAdd} loading={adding} disabled={!name.trim() || !path.trim()}>{t("إضافة مجلد")}</Button>

      <ConfirmModal
        isOpen={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        onConfirm={async () => {
          await run(remove, "تم حذف إعداد المجلد")(pendingRemove);
          setPendingRemove(null);
        }}
        message={t("حذف إعداد المجلد؟ الملفات الموجودة فيه لا تُحذف.")}
        confirmLabel={t("تأكيد الحذف")}
      />
    </div>
  );
}

function DeleteModal({ backup, onClose }) {
  const [del, { isLoading }] = useDeleteBackupMutation();
  const [stepUpConfirm, { isLoading: suBusy }] = useStepUpConfirmMutation();
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [fail, setFail] = useState(null);
  const busy = isLoading || suBusy;
  const run = async () => {
    setFail(null);
    try {
      const { confirmationToken } = await stepUpConfirm({
        userName: userName.trim(),
        password,
        action: "backups.delete",
        targetId: String(backup.id),
      }).unwrap();
      await del({ id: backup.id, confirmationToken }).unwrap();
      toast.success(t("تم حذف النسخة الاحتياطية"));
      onClose();
    } catch (e) {
      setFail(errMsg(e));
    } finally {
      setPassword("");
    }
  };
  return (
    <Modal isOpen onClose={busy ? () => {} : onClose} title={t("حذف هذه النسخة")}>
      <div className="space-y-3 text-[0.8125rem] text-ink-800 dark:text-white">
        <div className="rounded-lg bg-red-500/10 p-3 text-red-700 dark:text-red-300">
          {t("سيتم حذف ملف النسخة من الخادم ومن Google Drive وسجلها نهائياً. لا يمكن التراجع عن هذا الإجراء.")}
        </div>
        <div dir="ltr" className="rounded-lg bg-ink-400/5 p-2 text-[0.75rem]">
          {backup.fileName}<br />ID: {backup.id}<br />{fmt(backup.createdAtUtc)} - {size(backup.sizeBytes)} - {backup.databaseName}
        </div>
        <div className="space-y-2 rounded-xl border border-ink-400/10 bg-ink-400/5 px-4 py-3">
          <p className="text-[0.75rem] font-semibold">{t("تأكيد هوية المدير (مطلوب لتنفيذ الحذف)")}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder={t("اسم المستخدم")}
              autoComplete="username"
              className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500 dark:bg-ink-900"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("كلمة المرور")}
              autoComplete="current-password"
              className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500 dark:bg-ink-900"
            />
          </div>
        </div>
        {fail && <div className="rounded-lg bg-red-500/10 p-2 text-red-700 dark:text-red-300">{fail}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose} disabled={busy}>{t("إلغاء")}</button>
          <Button variant="danger" onClick={run} loading={busy} disabled={!userName.trim() || !password}>{t("تأكيد الحذف")}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Which logins survive a restore. 0 = this system's current logins (safe default), 1 = logins from the file. */
function CredentialModePicker({ value, onChange, disabled }) {
  const { data: dash } = useGetBackupDashboardQuery();
  const allowFromFile = !!dash?.allowFromFileCredentials;
  const opt = (v, title, hint) => (
    <label className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2 ${value === v ? "border-primary-500 bg-primary-500/10" : "border-ink-400/25"}`}>
      <input type="radio" className="mt-1" checked={value === v} onChange={() => onChange(v)} disabled={disabled} />
      <span><span className="block font-semibold">{title}</span><span className="block text-[0.75rem] text-ink-500 dark:text-white/60">{hint}</span></span>
    </label>
  );
  return (
    <div className="space-y-2" data-testid="credential-mode">
      <div className="text-[0.75rem] font-semibold">{t("تسجيل الدخول بعد الاستعادة")}</div>
      {opt(0, t("الاحتفاظ بكلمات المرور الحالية (موصى به)"), t("كلمات المرور الحالية تفضل زي ما هي ومحدش من القديم يرجع. المستخدمين الموجودين في النسخة فقط يتقفلوا لحد ما المدير يعيّن لهم كلمة مرور."))}
      {allowFromFile && opt(1, t("أخذ تسجيل الدخول من الملف"), t("تحذير: كلمات المرور تبقى هي اللي في الملف (استخدمها فقط لملف من بيئة تانية). كل الجلسات بتتقفل في الحالتين."))}
    </div>
  );
}

function RestoreModal({ backup, onClose }) {
  const [source, setSource] = useState(backup.localStatus === "Succeeded" ? 1 : 2);
  const [phrase, setPhrase] = useState("");
  const [credentialMode, setCredentialMode] = useState(0);
  const [loadPreview, { data: preview, isFetching, isError, error }] = useLazyGetRestorePreviewQuery();
  const [restore, { isLoading, data: result }] = useRestoreBackupMutation();
  const [fail, setFail] = useState(null);

  // الاستعادة إجراء خطير: تأكيد هوية المدير (step-up) بعد كتابة عبارة التأكيد
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const run = async (confirmationToken) => {
    setFail(null);
    try {
      await restore({ id: backup.id, source, confirmationPhrase: phrase, credentialMode, confirmationToken }).unwrap();
      setStepUpOpen(false);
    } catch (e) {
      setFail(errMsg(e));
      setStepUpOpen(false);
    }
  };

  return (
    <Modal isOpen onClose={isLoading ? () => {} : onClose} title={t("استعادة هذه النسخة")} wide>
      <div className="space-y-3 text-[0.8125rem] text-ink-800 dark:text-white">
        <div className="rounded-lg bg-red-500/10 p-3 text-red-700 dark:text-red-300">
          {t("تحذير: الاستعادة تستبدل كل بيانات النظام الحالية ببيانات هذه النسخة. أي شيء أُدخل بعد وقت النسخة سيضيع (تؤخذ نسخة احترازية أولاً).")}
        </div>
        <div dir="ltr" className="rounded-lg bg-ink-400/5 p-2 text-[0.75rem]">
          {backup.fileName}<br />ID: {backup.id}<br />{fmt(backup.createdAtUtc)} - {size(backup.sizeBytes)} - {backup.databaseName}
        </div>
        <div className="flex items-center gap-3">
          <label className="text-[0.75rem] text-ink-500">{t("المصدر")}
            <select className={`${selectCls} mt-1`} value={source} onChange={(e) => setSource(Number(e.target.value))} disabled={!!preview || isLoading}>
              {backup.localStatus === "Succeeded" && <option value={1}>{t("محلي")}</option>}
              {backup.googleDriveStatus === "Succeeded" && <option value={2}>Google Drive</option>}
            </select>
          </label>
          {!preview && <Button onClick={() => loadPreview({ id: backup.id, source })} loading={isFetching}>{t("عرض ملخص التأكيد")}</Button>}
        </div>
        {isError && <div className="text-red-600">{errMsg(error)}</div>}
        {preview && !result && (
          <>
            <ul className="list-disc space-y-1 ps-5 text-[0.75rem]">{preview.warnings.map((w, i) => <li key={i}>{/[\u0600-\u06FF]/.test(w) ? w : <Ltr>{w}</Ltr>}</li>)}</ul>
            <div className="text-[0.75rem]">{t("اكتب العبارة التالية بالضبط للتأكيد:")}</div>
            <code dir="ltr" className="block select-all rounded-lg bg-ink-400/10 p-2 text-[0.75rem]">{preview.confirmationPhrase}</code>
            <input dir="ltr" className={selectCls} value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="RESTORE ..." disabled={isLoading} />
            <CredentialModePicker value={credentialMode} onChange={setCredentialMode} disabled={isLoading} />
            {isLoading && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded bg-ink-400/15"><div className="h-full w-1/3 animate-pulse rounded bg-primary-500" /></div>
                <div className="text-[0.75rem] text-ink-500">{t("جاري الاستعادة: التحقق، نسخة احترازية، استعادة، فحص سلامة. لا تغلق الصفحة. النظام في وضع الصيانة.")}</div>
              </div>
            )}
            {fail && <div className="text-red-600">{fail}</div>}
            <Button variant="danger" className="w-full sm:w-auto" onClick={() => setStepUpOpen(true)} loading={isLoading} disabled={phrase.trim() !== preview.confirmationPhrase}>
              {t("تأكيد الاستعادة")}
            </Button>
            <StepUpDialog
              isOpen={stepUpOpen}
              onClose={() => setStepUpOpen(false)}
              action="backups.restore"
              targetId={backup.id}
              title={t("تأكيد هوية المدير")}
              description={t("الاستعادة تستبدل كل البيانات الحالية. أدخل اسم المستخدم وكلمة المرور لتنفيذ الاستعادة.")}
              confirmLabel={t("تنفيذ الاستعادة")}
              onConfirmed={run}
            />
          </>
        )}
        {result && (
          <div className={`rounded-lg p-3 ${result.status === "Succeeded" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
            <div className="font-bold">{result.message}</div>
            <div className="text-[0.75rem]">{t("رقم العملية")}: <Ltr>{result.operationId}</Ltr><br />{t("النسخة الاحترازية")}: <Ltr>{result.safetyBackupId ?? "-"}</Ltr></div>
            <button type="button" className={`${btnGhost} mt-2`} onClick={onClose}>{t("إغلاق")}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function UploadRestoreModal({ onClose }) {
  const { data: info, isFetching, isError, error } = useGetUploadRestoreInfoQuery();
  const [restoreUpload, { isLoading, data: result }] = useRestoreUploadMutation();
  const [file, setFile] = useState(null);
  const [keyFile, setKeyFile] = useState(null);
  const [phrase, setPhrase] = useState("");
  const [credentialMode, setCredentialMode] = useState(0);
  const [fail, setFail] = useState(null);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const run = async (confirmationToken) => {
    setFail(null);
    try {
      await restoreUpload({ file, keyFile, confirmationPhrase: phrase, credentialMode, confirmationToken }).unwrap();
    } catch (e) {
      setFail(errMsg(e));
    }
    setStepUpOpen(false);
  };
  const ready = !!file && !!keyFile && !!info && phrase.trim() === info.confirmationPhrase && info.restoreEnabled;
  return (
    <Modal isOpen onClose={isLoading ? () => {} : onClose} title={t("استعادة من ملف")} wide>
      <div className="space-y-3 text-[0.8125rem] text-ink-800 dark:text-white">
        <div className="rounded-lg bg-red-500/10 p-3 text-red-700 dark:text-red-300">
          {t("تحذير: الاستعادة من ملف تستبدل كل بيانات النظام الحالية ببيانات الملف (تؤخذ نسخة احترازية أولاً).")}
        </div>
        {isFetching && <div className="text-ink-500">{t("جاري التحميل...")}</div>}
        {isError && <div className="text-red-600">{errMsg(error)}</div>}
        {info && !result && (
          <>
            <ul className="list-disc space-y-1 ps-5 text-[0.75rem]">{info.warnings.map((w, i) => <li key={i}>{/[\u0600-\u06FF]/.test(w) ? w : <Ltr>{w}</Ltr>}</li>)}</ul>
            <label className="block text-[0.75rem] text-ink-500">{t("ملف النسخة الاحتياطية (.enc)")}
              <input type="file" accept=".enc,application/octet-stream" className={`${selectCls} mt-1 w-full`} disabled={isLoading} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <label className="block text-[0.75rem] text-ink-500">{t("ملف مفتاح التشفير من البيئة اللي عملت النسخة")}
              <input type="file" accept=".txt,.key,text/plain" className={`${selectCls} mt-1 w-full`} disabled={isLoading} onChange={(e) => setKeyFile(e.target.files?.[0] ?? null)} />
            </label>
            <div className="text-[0.75rem]">{t("اكتب العبارة التالية بالضبط للتأكيد:")}</div>
            <code dir="ltr" className="block select-all break-all rounded-lg bg-ink-400/10 p-2 text-[0.75rem]">{info.confirmationPhrase}</code>
            <input dir="ltr" className={selectCls} value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="RESTORE ..." disabled={isLoading} />
            <CredentialModePicker value={credentialMode} onChange={setCredentialMode} disabled={isLoading} />
            {isLoading && <div className="text-[0.75rem] text-ink-500">{t("جاري الرفع والاستعادة. لا تغلق الصفحة. النظام في وضع الصيانة.")}</div>}
            {fail && <div className="text-red-600">{fail}</div>}
            <Button variant="danger" className="w-full sm:w-auto" onClick={() => setStepUpOpen(true)} loading={isLoading} disabled={!ready}>
              {t("تأكيد الاستعادة")}
            </Button>
            <StepUpDialog
              isOpen={stepUpOpen}
              onClose={() => setStepUpOpen(false)}
              action="backups.restore"
              title={t("تأكيد هوية المدير")}
              description={t("الاستعادة تستبدل كل البيانات الحالية. أدخل اسم المستخدم وكلمة المرور لتنفيذ الاستعادة.")}
              confirmLabel={t("تنفيذ الاستعادة")}
              onConfirmed={run}
            />
          </>
        )}
        {result && (
          <div className={`rounded-lg p-3 ${result.status === "Succeeded" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
            <div className="font-bold">{result.message}</div>
            <div className="text-[0.75rem]">{t("رقم العملية")}: <Ltr>{result.operationId}</Ltr><br />{t("النسخة الاحترازية")}: <Ltr>{result.safetyBackupId ?? "-"}</Ltr></div>
            <button type="button" className={`${btnGhost} mt-2`} onClick={onClose}>{t("إغلاق")}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function BackupsContent() {
  const accessToken = useSelector((s) => s.auth?.accessToken);
  const [downloadingId, setDownloadingId] = useState(null);
  const [filters, setFilters] = useState({ sortBy: "createdAt", descending: true });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [restoring, setRestoring] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [pairRow, setPairRow] = useState(null);
  const [pairPw, setPairPw] = useState("");
  const [pairBusy, setPairBusy] = useState(false);
  const [revealKey] = useRevealBackupKeyMutation();
  const { data: keyStatus } = useGetBackupKeyQuery();

  // تنزيل الملف المشفر كما هو مخزن على الخادم (يفتح بمفتاح النسخ الاحتياطي)
  const downloadBackup = async (r) => {
    setDownloadingId(r.id);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/Backups/${r.id}/download`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) throw new Error(String(res.status));
      saveBlob(r.fileName, await res.blob());
    } catch {
      toast.error(t("تعذر تنزيل النسخة الاحتياطية"));
    } finally {
      setDownloadingId(null);
    }
  };

  // تنزيل النسخة وملف مفتاحها مع بعض، بشرط إن المفتاح هو فعلاً مفتاح النسخة دي.
  const keyFileName = (r) => `${r.fileName}.key.txt`;
  const keyMismatch = (r) => {
    if (!r.encryptionKeyId) return t("النسخة دي مش مسجّل معاها رقم المفتاح اللي شفرها، فمش هنقدر نتأكد إن المفتاح اللي هينزل هو مفتاحها. نزّل النسخة لوحدها.");
    if (keyStatus?.activeKeyId && keyStatus.activeKeyId !== r.encryptionKeyId) {
      return t("النسخة دي متشفرة بمفتاح تاني ({a})، والمفتاح اللي على السيرفر دلوقتي هو ({b}). مفيش طريقة نطلع المفتاح القديم من هنا، فاستعمل ملف المفتاح اللي حفظته وقتها.")
        .replace("{a}", r.encryptionKeyId).replace("{b}", keyStatus.activeKeyId);
    }
    return "";
  };
  const downloadWithKey = async (r) => {
    const mismatch = keyMismatch(r);
    if (mismatch) { toast.error(mismatch); return; }
    if (keyStatus?.source === "config") {
      toast.error(t("المفتاح في هذه البيئة جاي من إعدادات الخادم، فمفيش ملف مفتاح ينزل من هنا. هاته من مسؤول الخادم."));
      return;
    }
    if (keyStatus?.source === "none") {
      toast.error(t("لسه مفيش مفتاح محفوظ على الخادم، اعمل مفتاح من كارت مفتاح التشفير الأول."));
      return;
    }
    await downloadBackup(r);
    setPairPw("");
    setPairRow(r);
  };
  const confirmPairKey = async () => {
    if (!pairPw) { toast.error(t("اكتب كلمة السر الحالية أولا")); return; }
    setPairBusy(true);
    try {
      const k = await revealKey({ password: pairPw }).unwrap();
      if (pairRow?.encryptionKeyId && k.keyId !== pairRow.encryptionKeyId) {
        toast.error(t("المفتاح اللي رجع من السيرفر مش مفتاح النسخة دي، فمش هنحفظه معاها."));
        return;
      }
      saveBlob(keyFileName(pairRow), new Blob([`${k.keyBase64}\n`], { type: "text/plain" }));
      toast.success(t("نزلت النسخة وملف المفتاح. خزّنهم في نفس المكان."));
      setPairRow(null); setPairPw("");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setPairBusy(false);
    }
  };

  const params = { ...filters, pageNumber: page, pageSize };
  Object.keys(params).forEach((k) => (params[k] === "" || params[k] == null) && delete params[k]);

  const { data: settings } = useGetBackupSettingsQuery();
  const { data: googleStatus } = useGetGoogleStatusQuery();
  const googleConnected = googleStatus?.connected;
  const { data: dash } = useGetBackupDashboardQuery(undefined, { pollingInterval: 30000 });
  const { data, isFetching, isError } = useGetBackupHistoryQuery(params, { pollingInterval: 15000 });
  const [create, { isLoading: creating }] = useCreateBackupMutation();
  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };
  const items = data?.items ?? [];

  const onCreate = async () => {
    try {
      const r = await create({ confirm: true }).unwrap();
      const ok = r.overallStatus === "Succeeded";
      const detail = toastDetail(r);
      toast[ok ? "success" : "warning"](`${t("النسخة")}: ${st(r.overallStatus)}`, detail ? { description: detail, duration: 15000 } : undefined);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const sortBy = (k) => () => setFilters((f) => ({ ...f, sortBy: k, descending: f.sortBy === k ? !f.descending : true }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink-900 dark:text-white">{t("النسخ الاحتياطي والاستعادة")}</h1>
          <p className="text-[0.8125rem] text-ink-500 dark:text-white/60">{t("جدولة، سجل النسخ، واستعادة نسخة محددة")}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
        <button type="button" className={`${btnGhost} flex-1 sm:flex-none`} onClick={() => setUploading(true)} disabled={!dash?.restoreEnabled || dash?.isRestoring}
          title={dash?.restoreEnabled ? t("استعادة من ملف") : t("الاستعادة غير مفعّلة على الخادم")}>{t("استعادة من ملف")}</button>
        <Button className="flex-1 sm:flex-none" onClick={onCreate} loading={creating} loadingText={t("جاري النسخ...")} disabled={dash?.isRestoring}>
          {t("نسخة احتياطية الآن")}
        </Button>
        </div>
      </div>

      <LastFailure item={failureToShow(items, dash?.lastSuccessfulBackupUtc)} />

      {dash && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t("آخر نسخة ناجحة")}>{dash.lastSuccessfulBackupUtc ? <Ltr>{fmt(dash.lastSuccessfulBackupUtc)}</Ltr> : t("لا توجد بعد")}</Stat>
          <Stat label={t("النسخة القادمة")}>{dash.nextScheduledBackupUtc ? <Ltr>{fmt(dash.nextScheduledBackupUtc)}</Ltr> : t("غير مجدولة")}</Stat>
          <Stat label={t("إجمالي النسخ")} sub={dash.failedBackups ? `${t("فاشلة")}: ${dash.failedBackups}` : t("لا توجد نسخ فاشلة")} tone={dash.failedBackups ? "" : ""}>{dash.totalBackups}</Stat>
          <Stat label={t("الاستعادة")} tone={dash.isRestoring ? "!text-amber-600" : ""}>{dash.isRestoring ? t("جارية الآن") : dash.restoreEnabled ? t("مفعّلة") : t("غير مفعّلة على الخادم")}</Stat>
          <Health label={t("التخزين المحلي")} h={dash.localHealth} />
          <Health label="Google Drive" h={dash.googleDriveHealth} />
        </div>
      )}

      <GoogleDriveCard />
      <FoldersCard />
      <KeyCard />

      {settings && <SettingsForm key={JSON.stringify(settings)} settings={settings} driveReady={!/not configured/i.test(dash?.googleDriveHealth?.message || "") || !!googleConnected} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label={t("بحث")} value={filters.search ?? ""} onChange={set("search")} />
        <select className={selectCls} value={filters.type ?? ""} onChange={set("type")}>
          <option value="">{t("كل الأنواع")}</option>
          {["Scheduled", "Manual", "PreRestore"].map((x) => <option key={x} value={x}>{t(TYPE_AR[x])}</option>)}
        </select>
        <select className={selectCls} value={filters.status ?? ""} onChange={set("status")}>
          <option value="">{t("كل الحالات")}</option>
          {["Succeeded", "PartiallySucceeded", "Failed", "Running"].map((x) => <option key={x} value={x}>{st(x)}</option>)}
        </select>
        <select className={selectCls} value={filters.frequency ?? ""} onChange={set("frequency")}>
          <option value="">{t("كل التكرارات")}</option>
          {Object.entries(FREQ_NAME).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-ink-400/15 bg-white dark:border-white/10 dark:bg-ink-900">
        <table className="cards-on-phone w-full min-w-[980px] text-[0.8125rem]">
          <thead className="bg-ink-400/5 text-ink-600 dark:text-white/70">
            <tr>
              <th className="cursor-pointer px-3 py-2 text-start" onClick={sortBy("createdAt")}>{t("التاريخ")}</th>
              <th className="cursor-pointer px-3 py-2 text-start" onClick={sortBy("type")}>{t("النوع")}</th>
              <th className="px-3 py-2 text-start">{t("التكرار")}</th>
              <th className="cursor-pointer px-3 py-2 text-start" onClick={sortBy("size")}>{t("الحجم")}</th>
              <th className="px-3 py-2 text-start">{t("محلي")}</th>
              <th className="px-3 py-2 text-start">Drive</th>
              <th className="px-3 py-2 text-start">{t("التحقق")}</th>
              <th className="cursor-pointer px-3 py-2 text-start" onClick={sortBy("status")}>{t("الحالة")}</th>
              <th className="px-3 py-2 text-start">{t("بواسطة")}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {asList(items).map((r) => (
              <tr key={r.id} className="border-t border-ink-400/10 align-top" >
                <td data-label={t("التاريخ")} className="whitespace-nowrap px-3 py-2"><Ltr>{fmt(r.createdAtUtc)}</Ltr></td>
                <td data-label={t("النوع")} className="px-3 py-2">{t(TYPE_AR[r.type] ?? r.type)}
                  <div className="text-[0.6875rem] font-normal text-ink-500 dark:text-white/50">{r.kind === "Logical" ? t("من التطبيق") : t("SQL")}</div>
                </td>
                <td data-label={t("التكرار")} className="px-3 py-2">{t(FREQ_NAME[r.frequency] ?? r.frequency)}</td>
                <td data-label={t("الحجم")} className="whitespace-nowrap px-3 py-2"><Ltr>{size(r.sizeBytes)}</Ltr></td>
                <td data-label={t("محلي")} className={`px-3 py-2 ${tone(r.localStatus)}`}>{st(r.localStatus)}</td>
                <td data-label="Drive" className={`px-3 py-2 ${tone(r.googleDriveStatus)}`}>{st(r.googleDriveStatus)}</td>
                <td data-label={t("التحقق")} className={`px-3 py-2 ${tone(r.verificationStatus)}`}>{st(r.verificationStatus)}</td>
                <td data-label={t("الحالة")} className={`px-3 py-2 font-semibold ${tone(r.overallStatus)}`}>
                  {st(r.overallStatus)}
                  {r.failureHint && <div className="mt-1 max-w-[260px] whitespace-normal break-words text-[0.75rem] font-normal text-amber-700 dark:text-amber-300" data-testid="failure-hint">{r.failureHint}</div>}
                  {r.errorDetails && <div className="max-w-[260px] whitespace-normal break-words text-[0.6875rem] font-normal text-ink-500" dir="ltr" title={r.errorDetails}>{r.errorDetails}</div>}
                </td>
                <td data-label={t("بواسطة")} className="px-3 py-2">{r.createdBy === "system" ? t("النظام") : t("مستخدم")}</td>
                <td data-wide className="px-3 py-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button type="button" className={`${btnGhost} w-full sm:w-auto`} disabled={!r.canRestore || !dash?.restoreEnabled || dash?.isRestoring} onClick={() => setRestoring(r)}
                      title={restoreBlockedReason(r, dash)}>
                      {t("استعادة هذه النسخة")}
                    </button>
                    <button type="button" className={`${btnGhost} w-full sm:w-auto`}
                      disabled={r.localStatus !== "Succeeded" || downloadingId === r.id}
                      onClick={() => downloadBackup(r)}
                      title={r.localStatus !== "Succeeded" ? t("التنزيل متاح للنسخ الموجودة على الخادم فقط") : t("تنزيل الملف المشفر كما هو")}>
                      {downloadingId === r.id ? t("جاري التنزيل...") : t("تنزيل")}
                    </button>
                    <button type="button" className={`${btnGhost} w-full sm:w-auto`}
                      disabled={r.localStatus !== "Succeeded" || downloadingId === r.id}
                      onClick={() => downloadWithKey(r)}
                      title={r.localStatus !== "Succeeded" ? t("التنزيل متاح للنسخ الموجودة على الخادم فقط") : t("تنزيل النسخة مع ملف مفتاحها في نفس الوقت")}>
                      {t("تنزيل + المفتاح")}
                    </button>
                    <button type="button" className={`${btnGhost} w-full border-red-400/40 text-red-600 hover:bg-red-500/10 sm:w-auto dark:text-red-300`}
                      disabled={r.overallStatus === "Running"} onClick={() => setDeleting(r)}>
                      {t("حذف")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr><td data-wide colSpan={10} className="px-3 py-10 text-center text-ink-500">{isFetching ? t("جاري التحميل...") : isError ? t("تعذر تحميل السجل") : t("لا توجد نسخ احتياطية")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pageSize={pageSize} totalCount={data?.totalCount ?? 0} onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} />

      {restoring && <RestoreModal key={restoring.id} backup={restoring} onClose={() => setRestoring(null)} />}
      {uploading && <UploadRestoreModal onClose={() => setUploading(false)} />}
      {deleting && <DeleteModal key={deleting.id} backup={deleting} onClose={() => setDeleting(null)} />}
      <Modal isOpen={!!pairRow} onClose={pairBusy ? () => {} : () => setPairRow(null)} title={t("تنزيل ملف المفتاح مع النسخة")}>
        <div className="space-y-3">
          <p className="text-[0.8125rem] text-ink-700 dark:text-white/80">
            {t("النسخة نزلت. اكتب كلمة السر الحالية عشان ننزل ملف المفتاح اللي بيفتحها، وخزّن الاتنين في نفس المكان.")}
          </p>
          {pairRow && (
            <p className="rounded-lg bg-ink-400/10 p-2 text-[0.75rem]" dir="ltr">
              <span className="font-mono break-all">{keyFileName(pairRow)}</span>
            </p>
          )}
          <p className="rounded-lg bg-ink-400/10 p-3 text-[0.75rem]" dir="ltr">
            {t("مفتاح النسخة")}: <span className="font-mono">{pairRow?.encryptionKeyId}</span>
          </p>
          <p className="rounded-lg bg-amber-50 p-3 text-[0.75rem] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            {t("الملف اللي هينزل هو مفتاح الخادم الحالي، وبنسأل قبل الحفظ إنه نفس مفتاح النسخة دي. لو المفتاح اتغير بعد ما النسخة دي اتعملت، الاستخدام هيترفض ومحتاج المفتاح القديم اللي حفظته وقتها.")}
          </p>
          <Input type="password" autoComplete="current-password" label={t("كلمة سرك الحالية")} value={pairPw} onChange={(e) => setPairPw(e.target.value)} />
          <div className="flex gap-2">
            <Button onClick={confirmPairKey} loading={pairBusy} disabled={!pairPw}>{t("تنزيل المفتاح")}</Button>
            <Button variant="ghost" onClick={() => setPairRow(null)} disabled={pairBusy}>{t("إلغاء")}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

const isUnavailable = (e) =>
  !!e && (e.status === 404 || e.status === "FETCH_ERROR" || e.status === "PARSING_ERROR" || (typeof e.status === "number" && e.status >= 502));

function LastFailure({ item }) {
  if (!item) return null;
  return (
    <div role="alert" data-testid="last-failure" className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-[0.8125rem]">
      <div className="font-semibold text-red-700 dark:text-red-300">{t("آخر نسخة فشلت")} <Ltr>{fmt(item.createdAtUtc)}</Ltr></div>
      {item.failureHint && <div className="mt-1 text-ink-900 dark:text-white">{item.failureHint}</div>}
      {item.errorDetails && <div className="mt-1 break-words text-[0.6875rem] text-ink-500 dark:text-white/60" dir="ltr">{item.errorDetails}</div>}
    </div>
  );
}

function restoreBlockedReason(r, dash) {
  if (r.kind === "Logical") return t("هذه نسخة من داخل التطبيق: للأرشيف والاسترجاع اليدوي ولا تُستعاد من التطبيق.");
  if (!r.canRestore) return t("لا يمكن استعادة هذه النسخة (فاشلة أو لم يتم التحقق منها).");
  if (!dash?.restoreEnabled) return t("الاستعادة غير مفعّلة على الخادم");
  return undefined;
}

export default function BackupsPage() {
  const { error, isLoading } = useGetBackupSettingsQuery();
  if (!isLoading && isUnavailable(error)) {
    return (
      <div className={`${cardCls} mx-auto mt-8 max-w-xl text-center`} role="status">
        <div className="text-[1rem] font-bold text-ink-900 dark:text-white">{t("خدمة النسخ الاحتياطي غير متاحة حالياً")}</div>
        <p className="mt-2 text-[0.8125rem] text-ink-600 dark:text-ink-300">
          {t("خادم النظام لم يتم تحديثه بعد ليدعم النسخ الاحتياطي والاستعادة. ستعمل الشاشة تلقائياً بمجرد تحديث الخادم، ولا يوجد أي إجراء مطلوب منك الآن.")}
        </p>
      </div>
    );
  }
  return <BackupsContent />;
}
