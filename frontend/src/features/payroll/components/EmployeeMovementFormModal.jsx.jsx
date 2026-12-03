import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
import { useEffect, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";

import { useCreateEmployeeMovementMutation } from "../payrollApi";
import {
  currencyOptions,
  createMovementTypeOptions,
} from "../payroll.constants";

import { t } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
function getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

const schema = z
  .object({
    employeeId: z.string().min(1, t("اختر الموظف")),
    type: z.string().min(1, t("نوع الحركة مطلوب")),
    amount: z.coerce.number().positive(t("أدخل مبلغ صحيح")),
    currency: z.string().min(1, t("اختر العملة")),
    exchangeRate: z.coerce.number().optional(),
    movementDate: z.string().min(1, t("تاريخ الحركة مطلوب")),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.currency !== "EGP" && !(data.exchangeRate > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["exchangeRate"],
        message: t("أدخل سعر الصرف"),
      });
    }
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    amount: rules.amount(v.amount),
    exchangeRate: v.currency !== "EGP" ? rules.rate(v.exchangeRate) : null,
    movementDate: rules.date(v.movementDate),
    notes: rules.text(v.notes, { max: LIMITS.notes }),
  });
});

const defaultValues = {
  employeeId: "",
  type: "Deduction", // الأكثر استخدامًا يوميًا
  amount: "",
  currency: "EGP",
  exchangeRate: "",
  movementDate: getToday(),
  notes: "",
};

export default function EmployeeMovementFormModal({
  isOpen,
  onClose,
  employeeOptions = [],
  onSaved,
  defaultType, // اختياري: تقدر تفتح المودال بنوع محدد مسبقًا (مثلاً من زرار "خصم سريع")
}) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const [createMovement, { isLoading: isSubmitting }] =
    useCreateEmployeeMovementMutation();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues,
  });

  const currency = watch("currency");
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      reset({
        ...defaultValues,
        type: defaultType || defaultValues.type,
        movementDate: getToday(),
      });
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, reset, defaultType]);

  const onSubmit = async (data) => {
    const fiscalYearWarning = [data.movementDate]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    const payload = {
      employeeId: Number(data.employeeId),
      type: data.type,
      amount: Number(data.amount),
      currency: data.currency,
      exchangeRate: data.currency === "EGP" ? 1 : Number(data.exchangeRate),
      movementDate: data.movementDate,
      notes: data.notes?.trim() || null,
    };

    try {
      await createMovement(payload).unwrap();
      toast.success(t("تم تسجيل الحركة بنجاح"));
      onSaved?.();
      onClose();
    } catch (error) {
      console.error("Create employee movement error:", error);
      toast.error(
        error?.data?.message ||
          error?.data?.title ||
          t("حدث خطأ أثناء تسجيل الحركة"),
      );
    }
  };

  const quickAmounts = [100, 200, 500, 1000];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t("تسجيل حركة موظف")}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Employee */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("الموظف")}
            </label>
            <Controller
              name="employeeId"
              control={control}
              render={({ field }) => (
                <CompactSelect
                  options={employeeOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("اختر الموظف")}
                />
              )}
            />
            {errors.employeeId && (
              <p className="mt-1 text-xs text-negative">
                {errors.employeeId.message}
              </p>
            )}
          </div>

          {/* Movement Type */}
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("نوع الحركة")}
            </label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <CompactSelect
                  options={createMovementTypeOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("اختر نوع الحركة")}
                />
              )}
            />
            {errors.type && (
              <p className="mt-1 text-xs text-negative">
                {errors.type.message}
              </p>
            )}
          </div>

          {/* Date */}
          <Input
            label={t("تاريخ الحركة")}
            type="date"
            min={selectedFiscalYear?.startDate}
            max={selectedFiscalYear?.endDate}
            {...register("movementDate")}
            error={errors.movementDate?.message}
          />

          {/* Amount */}
          <div className="sm:col-span-2">
            <Input
              label={t("المبلغ")}
              type="number"
              step="0.01"
              min="0"
              {...register("amount")}
              error={errors.amount?.message}
            />
            <div className="mt-1.5 flex gap-1.5">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setValue("amount", amt)}
                  className="rounded-md border border-ink-400/15 px-2 py-1 text-[0.6875rem] text-ink-500 hover:border-primary-500 hover:text-primary-600"
                >
                  {amt}
                </button>
              ))}
            </div>
          </div>

          {/* Currency */}
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("العملة")}
            </label>
            <Controller
              name="currency"
              control={control}
              render={({ field }) => (
                <CompactSelect
                  options={currencyOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("اختر العملة")}
                />
              )}
            />
            {errors.currency && (
              <p className="mt-1 text-xs text-negative">
                {errors.currency.message}
              </p>
            )}
          </div>

          {/* Exchange Rate - يظهر بس لو العملة مش EGP */}
          {currency !== "EGP" && (
            <Input
              label={t("سعر الصرف")}
              type="number"
              step="0.01"
              min="0"
              {...register("exchangeRate")}
              error={errors.exchangeRate?.message}
            />
          )}

          {/* Notes */}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-ink-400">
              {t("ملاحظات")}
            </label>
            <textarea
              {...register("notes")}
              rows={2}
              placeholder={t("أضف ملاحظات إن وجدت...")}
              className="w-full rounded-lg border border-ink-400/15 bg-white px-3 py-2 text-sm outline-none transition focus:border-primary-500"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 border-t border-ink-400/10 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {t("إلغاء")}
          </Button>
          <Button type="submit" disabled={isSubmitting || !isValid}>
            {isSubmitting ? t("جارِ الحفظ...") : t("حفظ الحركة")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
