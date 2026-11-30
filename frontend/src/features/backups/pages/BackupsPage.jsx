import { useState } from "react";
import { toast } from "sonner";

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
  "h-[38px] w-full rounded-lg border border-ink-400/25 bg-white px-3 text-[13px] text-ink-800 dark:bg-ink-900 dark:text-white";
const cardCls = "rounded-2xl border border-ink-400/15 bg-white p-4 dark:border-white/10 dark:bg-ink-900";
const btnCls = "h-[38px] rounded-lg bg-brand-600 px-4 text-[13px] font-semibold text-white disabled:opacity-50";
const btnGhost = "h-[32px] rounded-lg border border-ink-400/25 px-3 text-[12px] font-semibold text-ink-800 disabled:opacity-50 dark:text-white";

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
  s === "Succeeded" || s === "Verified" || s === "TestRestored" ? "text-emerald-600"
    : s === "Failed" ? "text-red-600" : s === "PartiallySucceeded" ? "text-amber-600" : "text-ink-500";
const st = (s) => (STATUS_AR[s] ? t(STATUS_AR[s]) : s);

const fmt = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return d.toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
};
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const errMsg = (e) => e?.data?.detail || e?.data?.errors?.[0]?.description || e?.data?.title || t("حدث خطأ");

function Health({ label, h }) {
  return (
    <div className={cardCls}>
      <div className="text-[12px] text-ink-500 dark:text-white/60">{label}</div>
      <div className={`text-[14px] font-bold ${!h?.enabled ? "text-ink-500" : h.healthy ? "text-emerald-600" : "text-red-600"}`}>
        {!h?.enabled ? t("غير مفعّل") : h.healthy ? t("سليم") : t("به مشكلة")}
      </div>
      <div className="truncate text-[12px] text-ink-500" title={h?.message}>{h?.message}</div>
    </div>
  );
}

function SettingsForm({ settings }) {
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
  return (
    <div className={`${cardCls} space-y-3`}>
      <h2 className="text-[15px] font-bold text-ink-900 dark:text-white">{t("إعدادات الجدولة")}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-[12px] text-ink-500">{t("التكرار")}
          <select className={`${selectCls} mt-1`} value={form.frequency} onChange={set("frequency")}>
            {FREQ.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
          </select>
        </label>
        <Input type="time" label={freq === 1 ? t("وقت أول نسخة في اليوم") : t("الوقت")} value={form.timeOfDay} onChange={set("timeOfDay")} />
        <Input label={t("المنطقة الزمنية")} value={form.timeZoneId} onChange={set("timeZoneId")} />
        {freq === 4 && (
          <label className="text-[12px] text-ink-500">{t("يوم الأسبوع")}
            <select className={`${selectCls} mt-1`} value={form.weeklyDay} onChange={set("weeklyDay")}>
              {DAYS.map((d, i) => <option key={d} value={i}>{t(d)}</option>)}
            </select>
          </label>
        )}
        {freq === 5 && <Input type="number" label={t("يوم الشهر")} value={form.monthlyDay} onChange={set("monthlyDay")} />}
        {freq === 3 && <Input type="date" label={t("بداية دورة الثلاثة أيام")} value={form.threeDayAnchor} onChange={set("threeDayAnchor")} />}
        <Input type="number" label={t("عدد النسخ المحتفظ بها (يومي/3 أيام/أسبوعي/شهري)")} value={form.retentionCount} onChange={set("retentionCount", true)} />
        <Input type="number" label={t("عدد نسخ الـ 6 ساعات المحتفظ بها")} value={form.sixHourlyRetentionCount} onChange={set("sixHourlyRetentionCount", true)} />
        <Input type="number" label={t("حد أقصى بالأيام لنسخ الـ 6 ساعات (اختياري)")} value={form.sixHourlyRetentionDays ?? ""} onChange={set("sixHourlyRetentionDays", true)} />
      </div>
      <div className="flex flex-wrap items-center gap-5 text-[13px] text-ink-800 dark:text-white">
        {[["localEnabled", "حفظ محلي"], ["googleDriveEnabled", "رفع إلى Google Drive"], ["scheduleEnabled", "الجدولة مفعّلة"]].map(([k, l]) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" checked={!!form[k]} onChange={set(k)} /> {t(l)}
          </label>
        ))}
      </div>
      <p className="text-[12px] text-ink-500 dark:text-white/60">{settings.retentionSummary}</p>
      <button type="button" className={btnCls} onClick={onSave} disabled={isLoading}>{t("حفظ")}</button>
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
          {!preview && <button type="button" className={btnCls} onClick={() => loadPreview({ id: backup.id, source })} disabled={isFetching}>{t("عرض ملخص التأكيد")}</button>}
        </div>
        {isError && <div className="text-red-600">{errMsg(error)}</div>}
        {preview && !result && (
          <>
            <ul className="list-disc space-y-1 ps-5 text-[12px]">{preview.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            <div className="text-[12px]">{t("اكتب العبارة التالية بالضبط للتأكيد:")}</div>
            <code dir="ltr" className="block select-all rounded-lg bg-ink-400/10 p-2 text-[12px]">{preview.confirmationPhrase}</code>
            <input dir="ltr" className={selectCls} value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="RESTORE ..." disabled={isLoading} />
            {isLoading && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded bg-ink-400/15"><div className="h-full w-1/3 animate-pulse rounded bg-brand-600" /></div>
                <div className="text-[12px] text-ink-500">{t("جاري الاستعادة: التحقق، نسخة احترازية، استعادة، فحص سلامة. لا تغلق الصفحة. النظام في وضع الصيانة.")}</div>
              </div>
            )}
            {fail && <div className="text-red-600">{fail}</div>}
            <button type="button" className="h-[38px] rounded-lg bg-red-600 px-4 text-[13px] font-semibold text-white disabled:opacity-50"
              onClick={run} disabled={isLoading || phrase.trim() !== preview.confirmationPhrase}>
              {t("تأكيد الاستعادة")}
            </button>
          </>
        )}
        {result && (
          <div className={`rounded-lg p-3 ${result.status === "Succeeded" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
            <div className="font-bold">{result.message}</div>
            <div dir="ltr" className="text-[12px]">Operation: {result.operationId} | Safety backup: {result.safetyBackupId ?? "-"} | {result.status}</div>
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900 dark:text-white">{t("النسخ الاحتياطي والاستعادة")}</h1>
          <p className="text-[13px] text-ink-500 dark:text-white/60">{t("جدولة، سجل النسخ، واستعادة نسخة محددة")}</p>
        </div>
        <button type="button" className={btnCls} onClick={onCreate} disabled={creating || dash?.isRestoring}>
          {creating ? t("جاري النسخ...") : t("نسخة احتياطية الآن")}
        </button>
      </div>

      {dash && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={cardCls}><div className="text-[12px] text-ink-500">{t("آخر نسخة ناجحة")}</div><div className="font-bold">{fmt(dash.lastSuccessfulBackupUtc)}</div></div>
          <div className={cardCls}><div className="text-[12px] text-ink-500">{t("النسخة القادمة")}</div><div className="font-bold">{fmt(dash.nextScheduledBackupUtc)}</div></div>
          <div className={cardCls}><div className="text-[12px] text-ink-500">{t("إجمالي / فاشلة")}</div><div className="font-bold">{dash.totalBackups} / {dash.failedBackups}</div></div>
          <div className={cardCls}><div className="text-[12px] text-ink-500">{t("الاستعادة")}</div><div className="font-bold">{dash.isRestoring ? t("جارية الآن") : dash.restoreEnabled ? t("مفعّلة") : t("غير مفعّلة على الخادم")}</div></div>
          <Health label={t("التخزين المحلي")} h={dash.localHealth} />
          <Health label="Google Drive" h={dash.googleDriveHealth} />
          <div className={`${cardCls} col-span-2`}>
            <div className="text-[12px] text-ink-500">{t("سياسة الاحتفاظ")}</div>
            <div className="text-[12px]">{dash.retentionSummary}</div>
          </div>
        </div>
      )}

      {settings && <SettingsForm key={JSON.stringify(settings)} settings={settings} />}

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
              <tr key={r.id} className="border-t border-ink-400/10 align-top" title={r.errorDetails || r.id}>
                <td className="whitespace-nowrap px-3 py-2">{fmt(r.createdAtUtc)}</td>
                <td className="px-3 py-2">{t(TYPE_AR[r.type] ?? r.type)}</td>
                <td className="px-3 py-2">{t(FREQ_NAME[r.frequency] ?? r.frequency)}</td>
                <td className="whitespace-nowrap px-3 py-2">{size(r.sizeBytes)}</td>
                <td className={`px-3 py-2 ${tone(r.localStatus)}`}>{st(r.localStatus)}</td>
                <td className={`px-3 py-2 ${tone(r.googleDriveStatus)}`}>{st(r.googleDriveStatus)}</td>
                <td className={`px-3 py-2 ${tone(r.verificationStatus)}`}>{st(r.verificationStatus)}</td>
                <td className={`px-3 py-2 font-semibold ${tone(r.overallStatus)}`}>
                  {st(r.overallStatus)}
                  {r.errorDetails && <div className="max-w-[220px] truncate text-[11px] font-normal text-ink-500" dir="ltr">{r.errorDetails}</div>}
                </td>
                <td className="px-3 py-2">{r.createdBy === "system" ? t("النظام") : String(r.createdBy).slice(0, 8)}</td>
                <td className="px-3 py-2">
                  <button type="button" className={btnGhost} disabled={!r.canRestore || !dash?.restoreEnabled || dash?.isRestoring} onClick={() => setRestoring(r)}
                    title={!dash?.restoreEnabled ? t("الاستعادة غير مفعّلة على الخادم") : undefined}>
                    {t("استعادة هذه النسخة")}
                  </button>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr><td colSpan={10} className="px-3 py-10 text-center text-ink-500">{isFetching ? t("جاري التحميل...") : isError ? t("تعذر تحميل السجل") : t("لا توجد نسخ احتياطية")}</td></tr>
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
