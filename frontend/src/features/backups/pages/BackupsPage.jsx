import { useState } from "react";
import { toast } from "sonner";

import Button from "../../../shared/components/ui/Button";
import Modal from "../../../shared/components/ui/Modal";
import Pagination from "../../../shared/components/ui/Pagination";
import Input from "../../../shared/components/ui/Input";
import { t } from "../../../i18n";
import {
  useCreateBackupMutation,
  useGetBackupDashboardQuery,
  useGetBackupHistoryQuery,
  useGetBackupSettingsQuery,
  useLazyGetRestorePreviewQuery,
  useRestoreBackupMutation,
  useUpdateBackupSettingsMutation,
} from "../backupsApi";

const selectCls =
  "h-11 w-full rounded-xl border border-ink-400/25 bg-white px-3 text-[14px] text-ink-800 outline-none focus:ring-4 focus:ring-primary-500/15 dark:bg-ink-900 dark:text-white";
const cardCls = "rounded-2xl border border-ink-400/15 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-ink-900";
const btnGhost = "min-h-10 rounded-xl border border-ink-400/25 px-3 text-[13px] font-semibold text-ink-800 disabled:opacity-50 dark:text-white";
const labelCls = "mb-1 block text-[12px] font-medium text-ink-500 dark:text-white/60";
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
const retentionText = (s) =>
  `${t("اليومي وكل 3 أيام والأسبوعي والشهري: نحتفظ بأحدث")} ${s.retentionCount} ${t("نسخة.")} ${t("نسخ الـ 6 ساعات: نحتفظ بأحدث")} ${s.sixHourlyRetentionCount}` +
  (s.sixHourlyRetentionDays > 0 ? ` ${t("وبحد أقصى")} ${s.sixHourlyRetentionDays} ${t("يوم")}` : "") +
  `. ${t("النسخ اليدوية والاحترازية لا تُحذف تلقائياً، وأحدث نسخة سليمة لا تُحذف أبداً.")}`;
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const errMsg = (e) => e?.data?.detail || e?.data?.errors?.[0]?.description || e?.data?.title || t("حدث خطأ");

function Stat({ label, children, tone: tn = "", sub }) {
  return (
    <div className={cardCls}>
      <div className="text-[12px] text-ink-500 dark:text-white/60">{label}</div>
      <div className={`mt-1 text-[15px] font-bold text-ink-900 dark:text-white ${tn}`}>{children}</div>
      {sub ? <div className="mt-0.5 text-[12px] text-ink-500 dark:text-white/60">{sub}</div> : null}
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
        <span className="block text-[14px] font-semibold text-ink-900 dark:text-white">{title}</span>
        {hint ? <span className="block text-[12px] text-ink-500 dark:text-white/60">{hint}</span> : null}
      </span>
    </label>
  );
}

function SettingsForm({ settings, driveReady }) {
  const [form, setForm] = useState(() => ({
    ...settings,
    frequency: typeof settings.frequency === "number" ? settings.frequency : Object.keys(FREQ_NAME).indexOf(settings.frequency) + 1,
    weeklyDay: typeof settings.weeklyDay === "number" ? settings.weeklyDay : EN_DAYS.indexOf(settings.weeklyDay),
  }));
  const [save, { isLoading }] = useUpdateBackupSettingsMutation();
  const set = (k, num) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: num ? (v === "" ? null : Number(v)) : v }));
  };
  const onSave = async () => {
    try {
      await save({
        ...form,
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
  const [hh, mm] = String(form.timeOfDay || "01:00").slice(0, 5).split(":");
  const setTime = (h, m) => setForm((f) => ({ ...f, timeOfDay: `${h}:${m}` }));
  const minutes = MINUTES.includes(mm) ? MINUTES : [...MINUTES, mm].sort();
  const zones = ZONES.includes(form.timeZoneId) ? ZONES : [form.timeZoneId, ...ZONES];
  const driveStuck = !!form.googleDriveEnabled && !driveReady;
  return (
    <div className={`${cardCls} space-y-4`}>
      <h2 className="text-[16px] font-bold text-ink-900 dark:text-white">{t("إعدادات الجدولة")}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className={labelCls}>{t("التكرار")}</span>
          <select className={selectCls} value={form.frequency} onChange={set("frequency")}>
            {FREQ.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
          </select>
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
        <div className="mb-2 text-[13px] font-bold text-ink-900 dark:text-white">{t("الاحتفاظ بالنسخ")}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input type="number" inputMode="numeric" label={t("عدد النسخ المحتفظ بها (يومي/3 أيام/أسبوعي/شهري)")} value={form.retentionCount} onChange={set("retentionCount", true)} />
          <Input type="number" inputMode="numeric" label={t("عدد نسخ الـ 6 ساعات المحتفظ بها")} value={form.sixHourlyRetentionCount} onChange={set("sixHourlyRetentionCount", true)} />
          <Input type="number" inputMode="numeric" label={t("حد أقصى بالأيام لنسخ الـ 6 ساعات (اختياري)")} value={form.sixHourlyRetentionDays ?? ""} onChange={set("sixHourlyRetentionDays", true)} />
        </div>
        <p className="mt-2 text-[12px] leading-5 text-ink-500 dark:text-white/60">{retentionText(form)}</p>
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
        <div className="rounded-xl bg-amber-500/10 p-3 text-[13px] text-amber-700 dark:text-amber-300">
          {t("رفع Google Drive مفعّل لكنه غير مُعدّ على الخادم، فلن يتم الرفع. ألغِ التفعيل ثم احفظ، أو اطلب من المسؤول إعداده.")}
        </div>
      )}
      <Button className="w-full sm:w-auto" onClick={onSave} loading={isLoading}>{t("حفظ الإعدادات")}</Button>
    </div>
  );
}

function RestoreModal({ backup, onClose }) {
  const [source, setSource] = useState(backup.localStatus === "Succeeded" ? 1 : 2);
  const [phrase, setPhrase] = useState("");
  const [loadPreview, { data: preview, isFetching, isError, error }] = useLazyGetRestorePreviewQuery();
  const [restore, { isLoading, data: result }] = useRestoreBackupMutation();
  const [fail, setFail] = useState(null);

  const run = async () => {
    setFail(null);
    try {
      await restore({ id: backup.id, source, confirmationPhrase: phrase }).unwrap();
    } catch (e) {
      setFail(errMsg(e));
    }
  };

  return (
    <Modal isOpen onClose={isLoading ? () => {} : onClose} title={t("استعادة هذه النسخة")} wide>
      <div className="space-y-3 text-[13px] text-ink-800 dark:text-white">
        <div className="rounded-lg bg-red-500/10 p-3 text-red-700 dark:text-red-300">
          {t("تحذير: الاستعادة تستبدل كل بيانات النظام الحالية ببيانات هذه النسخة. أي شيء أُدخل بعد وقت النسخة سيضيع (تؤخذ نسخة احترازية أولاً).")}
        </div>
        <div dir="ltr" className="rounded-lg bg-ink-400/5 p-2 text-[12px]">
          {backup.fileName}<br />ID: {backup.id}<br />{fmt(backup.createdAtUtc)} - {size(backup.sizeBytes)} - {backup.databaseName}
        </div>
        <div className="flex items-center gap-3">
          <label className="text-[12px] text-ink-500">{t("المصدر")}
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
            <ul className="list-disc space-y-1 ps-5 text-[12px]">{preview.warnings.map((w, i) => <li key={i}>{/[\u0600-\u06FF]/.test(w) ? w : <Ltr>{w}</Ltr>}</li>)}</ul>
            <div className="text-[12px]">{t("اكتب العبارة التالية بالضبط للتأكيد:")}</div>
            <code dir="ltr" className="block select-all rounded-lg bg-ink-400/10 p-2 text-[12px]">{preview.confirmationPhrase}</code>
            <input dir="ltr" className={selectCls} value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="RESTORE ..." disabled={isLoading} />
            {isLoading && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded bg-ink-400/15"><div className="h-full w-1/3 animate-pulse rounded bg-primary-500" /></div>
                <div className="text-[12px] text-ink-500">{t("جاري الاستعادة: التحقق، نسخة احترازية، استعادة، فحص سلامة. لا تغلق الصفحة. النظام في وضع الصيانة.")}</div>
              </div>
            )}
            {fail && <div className="text-red-600">{fail}</div>}
            <Button variant="danger" className="w-full sm:w-auto" onClick={run} loading={isLoading} disabled={phrase.trim() !== preview.confirmationPhrase}>
              {t("تأكيد الاستعادة")}
            </Button>
          </>
        )}
        {result && (
          <div className={`rounded-lg p-3 ${result.status === "Succeeded" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
            <div className="font-bold">{result.message}</div>
            <div className="text-[12px]">{t("رقم العملية")}: <Ltr>{result.operationId}</Ltr><br />{t("النسخة الاحترازية")}: <Ltr>{result.safetyBackupId ?? "-"}</Ltr></div>
            <button type="button" className={`${btnGhost} mt-2`} onClick={onClose}>{t("إغلاق")}</button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function BackupsContent() {
  const [filters, setFilters] = useState({ sortBy: "createdAt", descending: true });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [restoring, setRestoring] = useState(null);

  const params = { ...filters, pageNumber: page, pageSize };
  Object.keys(params).forEach((k) => (params[k] === "" || params[k] == null) && delete params[k]);

  const { data: settings } = useGetBackupSettingsQuery();
  const { data: dash } = useGetBackupDashboardQuery(undefined, { pollingInterval: 30000 });
  const { data, isFetching, isError } = useGetBackupHistoryQuery(params, { pollingInterval: 15000 });
  const [create, { isLoading: creating }] = useCreateBackupMutation();
  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };
  const items = data?.items ?? [];

  const onCreate = async () => {
    try {
      const r = await create({ confirm: true }).unwrap();
      toast[r.overallStatus === "Succeeded" ? "success" : "warning"](`${t("النسخة")}: ${st(r.overallStatus)}`);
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
          <p className="text-[13px] text-ink-500 dark:text-white/60">{t("جدولة، سجل النسخ، واستعادة نسخة محددة")}</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={onCreate} loading={creating} loadingText={t("جاري النسخ...")} disabled={dash?.isRestoring}>
          {t("نسخة احتياطية الآن")}
        </Button>
      </div>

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

      {settings && <SettingsForm key={JSON.stringify(settings)} settings={settings} driveReady={!/not configured/i.test(dash?.googleDriveHealth?.message || "")} />}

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
        <table className="cards-on-phone w-full min-w-[980px] text-[13px]">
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
            {items.map((r) => (
              <tr key={r.id} className="border-t border-ink-400/10 align-top" >
                <td data-label={t("التاريخ")} className="whitespace-nowrap px-3 py-2"><Ltr>{fmt(r.createdAtUtc)}</Ltr></td>
                <td data-label={t("النوع")} className="px-3 py-2">{t(TYPE_AR[r.type] ?? r.type)}</td>
                <td data-label={t("التكرار")} className="px-3 py-2">{t(FREQ_NAME[r.frequency] ?? r.frequency)}</td>
                <td data-label={t("الحجم")} className="whitespace-nowrap px-3 py-2"><Ltr>{size(r.sizeBytes)}</Ltr></td>
                <td data-label={t("محلي")} className={`px-3 py-2 ${tone(r.localStatus)}`}>{st(r.localStatus)}</td>
                <td data-label="Drive" className={`px-3 py-2 ${tone(r.googleDriveStatus)}`}>{st(r.googleDriveStatus)}</td>
                <td data-label={t("التحقق")} className={`px-3 py-2 ${tone(r.verificationStatus)}`}>{st(r.verificationStatus)}</td>
                <td data-label={t("الحالة")} className={`px-3 py-2 font-semibold ${tone(r.overallStatus)}`}>
                  {st(r.overallStatus)}
                  {r.errorDetails && <div className="max-w-[220px] truncate text-[11px] font-normal text-ink-500" dir="ltr" title={r.errorDetails}>{r.errorDetails}</div>}
                </td>
                <td data-label={t("بواسطة")} className="px-3 py-2">{r.createdBy === "system" ? t("النظام") : t("مستخدم")}</td>
                <td data-wide className="px-3 py-2">
                  <button type="button" className={`${btnGhost} w-full sm:w-auto`} disabled={!r.canRestore || !dash?.restoreEnabled || dash?.isRestoring} onClick={() => setRestoring(r)}
                    title={!dash?.restoreEnabled ? t("الاستعادة غير مفعّلة على الخادم") : undefined}>
                    {t("استعادة هذه النسخة")}
                  </button>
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
    </div>
  );
}

const isUnavailable = (e) =>
  !!e && (e.status === 404 || e.status === "FETCH_ERROR" || e.status === "PARSING_ERROR" || (typeof e.status === "number" && e.status >= 502));

export default function BackupsPage() {
  const { error, isLoading } = useGetBackupSettingsQuery();
  if (!isLoading && isUnavailable(error)) {
    return (
      <div className={`${cardCls} mx-auto mt-8 max-w-xl text-center`} role="status">
        <div className="text-[16px] font-bold text-ink-900 dark:text-white">{t("خدمة النسخ الاحتياطي غير متاحة حالياً")}</div>
        <p className="mt-2 text-[13px] text-ink-600 dark:text-ink-300">
          {t("خادم النظام لم يتم تحديثه بعد ليدعم النسخ الاحتياطي والاستعادة. ستعمل الشاشة تلقائياً بمجرد تحديث الخادم، ولا يوجد أي إجراء مطلوب منك الآن.")}
        </p>
      </div>
    );
  }
  return <BackupsContent />;
}
