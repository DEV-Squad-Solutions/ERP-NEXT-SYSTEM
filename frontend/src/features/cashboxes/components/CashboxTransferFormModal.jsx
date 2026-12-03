import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
import { todayInCairo } from "../../../lib/date";
import { round2 } from "../../../lib/number";
import { useEffect, useMemo, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  Info,
  CircleDollarSign,
  Loader2,
} from "lucide-react";

import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";

import {
  useCreateCashboxTransferMutation,
  useUpdateCashboxTransferMutation,
} from "../cashboxTransfersApi";
import { useLazyResolveExchangeRateQuery } from "../../exchange-rates/exchangeRatesApi";

import { t } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
const today = todayInCairo();

// ⚠️ افتراض — استبدلها بمصدر عملة الشركة الأساسية الفعلي عندك
// (context / config) لو مختلف عن EGP أو مش ثابت.
const COMPANY_BASE_CURRENCY = "EGP";

// =========================================================
// Validation
// =========================================================

const schema = z
  .object({
    sourceCashboxId: z.coerce
      .number({
        invalid_type_error: t("اختر الخزنة المحوّل منها"),
      })
      .positive(t("اختر الخزنة المحوّل منها")),

    destinationCashboxId: z.coerce
      .number({
        invalid_type_error: t("اختر الخزنة المحوّل إليها"),
      })
      .positive(t("اختر الخزنة المحوّل إليها")),

    amount: z.coerce
      .number({
        invalid_type_error: t("أدخل مبلغ صحيح"),
      })
      .positive(t("المبلغ لازم يكون أكبر من صفر")),

    transferDate: z.string().min(1, t("التاريخ مطلوب")),

    description: z.string().optional(),

    notes: z.string().optional(),

    // =====================================================
    // conversionRate
    // 1 source currency = X destination currency
    // =====================================================
    conversionRate: z
      .union([
        z.coerce
          .number({
            invalid_type_error: t("أدخل سعر تحويل صحيح"),
          })
          .positive(t("سعر التحويل لازم يكون أكبر من صفر")),
        z.literal(""),
      ])
      .optional(),
  })
  .refine((data) => data.sourceCashboxId !== data.destinationCashboxId, {
    message: t("لا يمكن التحويل لنفس الخزنة"),
    path: ["destinationCashboxId"],
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    amount: rules.amount(v.amount),
    transferDate: rules.date(v.transferDate),
    description: rules.text(v.description, { max: LIMITS.description }),
    notes: rules.text(v.notes, { max: LIMITS.notes }),
    conversionRate: rules.rate(v.conversionRate),
  });
});

const emptyValues = {
  sourceCashboxId: "",
  destinationCashboxId: "",
  amount: "",
  transferDate: today,
  description: "",
  notes: "",
  conversionRate: "",
};

// =========================================================
// Helpers
// =========================================================

function formatNumber(value) {
  if (value === null || value === undefined || value === "") {
    return "0";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "0";
  }

  return number.toLocaleString(getLocale(), {
    maximumFractionDigits: 2,
  });
}

function getCurrency(cashbox) {
  return (
    cashbox?.currency || cashbox?.currencyCode || cashbox?.currencyName || ""
  );
}

function getBalance(cashbox) {
  return Number(
    cashbox?.currentBalance ??
      cashbox?.balance ??
      cashbox?.availableBalance ??
      0,
  );
}

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   cashboxes?: Array,
 *   transfer?: object|null,
 *   onSaved?: (saved: object) => void
 * }} props
 */

export default function CashboxTransferFormModal({
  isOpen,
  onClose,
  cashboxes = [],
  transfer = null,
  onSaved,
}) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const isEdit = Boolean(transfer);

  const cashboxOptions = Array.isArray(cashboxes) ? cashboxes : [];

  const [createTransfer, { isLoading: isCreating }] =
    useCreateCashboxTransferMutation();

  const [updateTransfer, { isLoading: isUpdating }] =
    useUpdateCashboxTransferMutation();

  const isLoading = isCreating || isUpdating;

  const [resolveExchangeRate] = useLazyResolveExchangeRateQuery();

  // =========================================================
  // Form
  // =========================================================

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues: emptyValues,
  });

  const sourceCashboxId = watch("sourceCashboxId");
  const destinationCashboxId = watch("destinationCashboxId");
  const amount = watch("amount");
  const conversionRate = watch("conversionRate");
  const transferDate = watch("transferDate");

  // =========================================================
  // Selected Cashboxes
  // =========================================================

  const sourceCashbox = useMemo(
    () =>
      cashboxOptions.find(
        (cashbox) => Number(cashbox.id) === Number(sourceCashboxId),
      ),
    [cashboxOptions, sourceCashboxId],
  );

  const destinationCashbox = useMemo(
    () =>
      cashboxOptions.find(
        (cashbox) => Number(cashbox.id) === Number(destinationCashboxId),
      ),
    [cashboxOptions, destinationCashboxId],
  );

  const sourceCurrency = getCurrency(sourceCashbox);
  const destinationCurrency = getCurrency(destinationCashbox);

  const isDifferentCurrency =
    Boolean(sourceCurrency) &&
    Boolean(destinationCurrency) &&
    sourceCurrency !== destinationCurrency;

  // =========================================================
  // Balance
  //
  // الرصيد بيتعرض كما هو (ممكن يكون سالب) — مفيش منع للتحويل
  // بسبب نقص الرصيد، لأن النظام بيسمح بالأرصدة السالبة.
  // =========================================================

  const sourceBalance = getBalance(sourceCashbox);

  // =========================================================
  // Destination Amount Preview
  // =========================================================

  const convertedAmount = useMemo(() => {
    const numericSourceAmount = Number(amount);
    const numericConversionRate = Number(conversionRate);

    if (!isDifferentCurrency) {
      return null;
    }

    if (!Number.isFinite(numericSourceAmount) || numericSourceAmount <= 0) {
      return null;
    }

    if (!Number.isFinite(numericConversionRate) || numericConversionRate <= 0) {
      return null;
    }

    return numericSourceAmount * numericConversionRate;
  }, [amount, conversionRate, isDifferentCurrency]);

  // =========================================================
  // Reset Form
  // =========================================================

  useEffect(() => {
    if (!isOpen) return;

    if (transfer) {
      reset({
        sourceCashboxId:
          transfer.sourceCashboxId ?? transfer.fromCashboxId ?? "",

        destinationCashboxId:
          transfer.destinationCashboxId ?? transfer.toCashboxId ?? "",

        amount: transfer.amount ?? "",

        transferDate:
          transfer.transferDate?.slice(0, 10) ??
          transfer.date?.slice(0, 10) ??
          today,

        description: transfer.description ?? "",

        notes: transfer.notes ?? "",

        conversionRate:
          transfer.conversionRate ?? transfer.conversionRateValue ?? "",
      });
    } else {
      reset(emptyValues);
    }
  }, [transfer, isOpen, reset]);

  // =========================================================
  // Auto-resolve Conversion Rate
  //
  // كل ما (عملة المصدر، عملة الوجهة، تاريخ التحويل) يتغيروا،
  // بنجيب سعر كل عملة بالنسبة لعملة الشركة الأساسية بنفس
  // التاريخ، ونحسب نسبة التحويل بينهم:
  //
  //   conversionRate = sourceRate / destinationRate
  //
  // لو أي عملة هي عملة الشركة الأساسية، سعرها = 1 من غير
  // نداء API. لو فشل الجلب لأي طرف، الخانة بتفضل زي ما هي
  // عشان المستخدم يدخلها يدويًا.
  // =========================================================

  const isResolvingRateRef = useRef(false);
  const lastResolvedKeyRef = useRef(null);

  useEffect(() => {
    if (
      !isOpen ||
      !isDifferentCurrency ||
      !sourceCurrency ||
      !destinationCurrency ||
      !transferDate
    ) {
      return;
    }

    const key = `${sourceCurrency}|${destinationCurrency}|${transferDate}`;

    if (lastResolvedKeyRef.current === key) return;

    async function resolveRate() {
      isResolvingRateRef.current = true;

      try {
        const [sourceRate, destinationRate] = await Promise.all([
          sourceCurrency === COMPANY_BASE_CURRENCY
            ? Promise.resolve({ rate: 1 })
            : resolveExchangeRate({
                currency: sourceCurrency,
                date: transferDate,
              }).unwrap(),

          destinationCurrency === COMPANY_BASE_CURRENCY
            ? Promise.resolve({ rate: 1 })
            : resolveExchangeRate({
                currency: destinationCurrency,
                date: transferDate,
              }).unwrap(),
        ]);

        lastResolvedKeyRef.current = key;

        if (sourceRate?.rate && destinationRate?.rate) {
          const computed = sourceRate.rate / destinationRate.rate;

          setValue("conversionRate", String(round2(computed)), {
            shouldValidate: false,
          });
        }
      } catch {
        // مفيش سعر متاح لواحدة من العملتين بنفس التاريخ —
        // سيب الخانة عشان المستخدم يدخلها يدويًا
        lastResolvedKeyRef.current = key;
      } finally {
        isResolvingRateRef.current = false;
      }
    }

    resolveRate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen,
    isDifferentCurrency,
    sourceCurrency,
    destinationCurrency,
    transferDate,
  ]);

  // =========================================================
  // Submit
  // =========================================================

  const onSubmit = async (values) => {
    const fiscalYearWarning = [values.transferDate]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    if (
      isDifferentCurrency &&
      (!values.conversionRate || Number(values.conversionRate) <= 0)
    ) {
      toast.error(t("يجب إدخال سعر التحويل بين العملتين"));
      return;
    }

    try {
      const payload = {
        transferDate: values.transferDate,

        sourceCashboxId: Number(values.sourceCashboxId),

        destinationCashboxId: Number(values.destinationCashboxId),

        amount: Number(values.amount),

        description: values.description?.trim() || "",

        notes: values.notes?.trim() || "",
      };

      // =====================================================
      // Different currencies
      //
      // API:
      // conversionRate =
      // destination currency units per 1 source unit
      //
      // Example:
      // 1 USD = 50.25 EGP
      // conversionRate = 50.25
      // =====================================================

      if (isDifferentCurrency) {
        payload.conversionRate = Number(values.conversionRate);

        // لا نرسل destinationAmount عمدًا.
        // الـ API سيحسبه:
        //
        // destinationAmount =
        // amount * conversionRate
        //
        // وهذا يمنع اختلافات التقريب بين Frontend و Backend.
      }

      const saved = isEdit
        ? await updateTransfer({
            id: transfer.id,
            rowVersion: transfer.rowVersion,
            ...payload,
          }).unwrap()
        : await createTransfer(payload).unwrap();

      toast.success(
        isEdit ? t("تم تعديل التحويل بنجاح") : t("تم التحويل بين الخزائن بنجاح"),
      );

      onSaved?.(saved);

      onClose();
    } catch (err) {
      const message =
        err?.data?.message ||
        err?.data?.title ||
        err?.data?.detail ||
        err?.data?.errors?.[0] ||
        t("حدث خطأ أثناء تنفيذ التحويل");

      toast.error(message);
    }
  };

  // =========================================================
  // Render
  // =========================================================

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل تحويل بين الخزائن") : t("تحويل بين الخزائن")}
      wide
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" dir={getDir()}>
        {/* =====================================================
            Source / Destination
        ====================================================== */}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Source */}

          <Controller
            control={control}
            name="sourceCashboxId"
            render={({ field }) => (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-900">
                  {t("من خزنة")}
                </label>

                <select
                  {...field}
                  className="w-full rounded-xl border border-ink-400/15 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10"
                >
                  <option value="">{t("اختر الخزنة المحوّل منها")}</option>

                  {cashboxOptions.map((cashbox) => (
                    <option
                      key={cashbox.id}
                      value={cashbox.id}
                      disabled={cashbox.isActive === false}
                    >
                      {cashbox.name}
                      {cashbox.code ? ` (${cashbox.code})` : ""}
                      {" — "}
                      {formatNumber(getBalance(cashbox))} {getCurrency(cashbox)}
                      {cashbox.isActive === false ? t(" — غير نشطة") : ""}
                    </option>
                  ))}
                </select>

                {errors.sourceCashboxId && (
                  <p className="field-error">
                    {errors.sourceCashboxId.message}
                  </p>
                )}

                {sourceCashbox && (
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-ink-400/5 px-3 py-2 text-xs text-ink-500">
                    <span>{t("الرصيد الحالي")}</span>

                    <strong className="text-ink-900">
                      {formatNumber(sourceBalance)} {sourceCurrency}
                    </strong>
                  </div>
                )}
              </div>
            )}
          />

          {/* Destination */}

          <Controller
            control={control}
            name="destinationCashboxId"
            render={({ field }) => (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-900">
                  {t("إلى خزنة")}
                </label>

                <select
                  {...field}
                  className="w-full rounded-xl border border-ink-400/15 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10"
                >
                  <option value="">{t("اختر الخزنة المحوّل إليها")}</option>

                  {cashboxOptions.map((cashbox) => (
                    <option
                      key={cashbox.id}
                      value={cashbox.id}
                      disabled={cashbox.isActive === false}
                    >
                      {cashbox.name}
                      {cashbox.code ? ` (${cashbox.code})` : ""}
                      {" — "}
                      {formatNumber(getBalance(cashbox))} {getCurrency(cashbox)}
                      {cashbox.isActive === false ? t(" — غير نشطة") : ""}
                    </option>
                  ))}
                </select>

                {errors.destinationCashboxId && (
                  <p className="field-error">
                    {errors.destinationCashboxId.message}
                  </p>
                )}

                {destinationCashbox && (
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-ink-400/5 px-3 py-2 text-xs text-ink-500">
                    <span>{t("الرصيد الحالي")}</span>

                    <strong className="text-ink-900">
                      {formatNumber(getBalance(destinationCashbox))}{" "}
                      {destinationCurrency}
                    </strong>
                  </div>
                )}
              </div>
            )}
          />
        </div>

        {/* =====================================================
            Currency Information
        ====================================================== */}

        {sourceCashbox &&
          destinationCashbox &&
          sourceCurrency &&
          destinationCurrency && (
            <div
              className={`rounded-xl border px-4 py-3 ${
                isDifferentCurrency
                  ? "border-amber-200 bg-amber-50"
                  : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <div className="flex items-center gap-2">
                <ArrowRightLeft
                  size={17}
                  className={
                    isDifferentCurrency ? "text-amber-600" : "text-emerald-600"
                  }
                />

                <span className="text-sm font-medium text-ink-900">
                  {sourceCurrency} → {destinationCurrency}
                </span>
              </div>

              {isDifferentCurrency ? (
                <p className="mt-1 text-xs text-amber-700">
                  {t("العملات مختلفة، تم تحميل سعر التحويل تلقائيًا — يمكنك تعديله.")}
                </p>
              ) : (
                <p className="mt-1 text-xs text-emerald-700">
                  {t("نفس العملة، لا يحتاج التحويل إلى سعر تحويل.")}
                </p>
              )}
            </div>
          )}

        {/* =====================================================
            Amount / Conversion Rate
        ====================================================== */}

        <div
          className={`grid grid-cols-1 gap-4 ${
            isDifferentCurrency ? "md:grid-cols-2" : "md:grid-cols-1"
          }`}
        >
          <Input
            label={
              sourceCurrency ? t("المبلغ المحوّل ({0})", { 0: sourceCurrency }) : t("المبلغ")
            }
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            error={errors.amount?.message}
            {...register("amount")}
          />

          {isDifferentCurrency && (
            <div>
              <Input
                label={t("سعر التحويل ({0} → {1})", { 0: sourceCurrency, 1: destinationCurrency })}
                type="number"
                step="0.01"
                min="0.01"
                placeholder={t("بيتحمّل تلقائيًا حسب تاريخ التحويل")}
                error={errors.conversionRate?.message}
                {...register("conversionRate")}
              />

              {isResolvingRateRef.current && (
                <p className="mt-1 flex items-center gap-1 text-[0.6875rem] text-ink-400">
                  <Loader2 size={11} className="animate-spin" />
                  {t("جاري جلب سعر التحويل...")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* =====================================================
            Conversion Preview
        ====================================================== */}

        {isDifferentCurrency && convertedAmount !== null && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="flex items-start gap-2">
              <Info size={17} className="mt-0.5 shrink-0 text-blue-600" />

              <div className="text-sm">
                <p className="font-medium text-blue-900">
                  {t("قيمة التحويل المتوقعة")}
                </p>

                <p className="mt-1 text-blue-700">
                  {t("سيتم خصم")}{" "}
                  <strong>
                    {formatNumber(amount)} {sourceCurrency}
                  </strong>{" "}
                  {t("من الخزنة الأولى، وستصل للخزنة الثانية قيمة تقريبية:")}
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <CircleDollarSign size={16} className="text-blue-600" />

                  <strong className="text-blue-900">
                    {formatNumber(convertedAmount)} {destinationCurrency}
                  </strong>
                </div>

                <p className="mt-1 text-xs text-blue-600">
                  1 {sourceCurrency} = {formatNumber(conversionRate)}{" "}
                  {destinationCurrency}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================
            Date
        ====================================================== */}

        <Input
          label={t("تاريخ التحويل")}
          type="date"
          error={errors.transferDate?.message}
          min={selectedFiscalYear?.startDate}
          max={selectedFiscalYear?.endDate}
          {...register("transferDate")}
        />

        {/* =====================================================
            Description
        ====================================================== */}

        <Input
          label={t("البيان")}
          placeholder={t("مثال: تحويل نقدية من الخزنة الرئيسية إلى خزنة المبيعات")}
          error={errors.description?.message}
          {...register("description")}
        />

        {/* =====================================================
            Notes
        ====================================================== */}

        <Input
          label={t("ملاحظات")}
          placeholder={t("ملاحظات إضافية (اختياري)")}
          error={errors.notes?.message}
          {...register("notes")}
        />

        {/* =====================================================
            Actions
        ====================================================== */}

        <div className="flex items-center justify-end gap-2 border-t border-ink-400/10 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            {t("إلغاء")}
          </Button>

          <Button type="submit" disabled={isLoading || !isValid}>
            {isLoading
              ? t("جاري تنفيذ التحويل...")
              : isEdit
                ? t("حفظ التعديلات")
                : t("تنفيذ التحويل")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
