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
import {
  useCreateExchangeRateMutation,
  useUpdateExchangeRateMutation,
} from "../exchangeRatesApi";
import { useGetCurrenciesSelectQuery } from "../../currencies/currenciesApi";

import { t } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
import { asList } from "../../../lib/asList.js";
const schema = z.object({
  currency: z.string().min(1, t("اختر العملة")),
  rate: z.coerce.number().positive(t("السعر لازم يكون أكبر من صفر")),
  rateDate: z.string().min(1, t("التاريخ مطلوب")),
  notes: z.string().optional(),
  updateLinkedTransactions: z.boolean().optional(),
});

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    rate: rules.rate(v.rate, { required: true }),
    rateDate: rules.date(v.rateDate),
    notes: rules.text(v.notes, { max: 500 }),
  });
});

const defaultValues = {
  currency: "",
  rate: 0,
  rateDate: "",
  notes: "",
  updateLinkedTransactions: false,
};

export default function CurrencyFormModal({ isOpen, rate, onClose, onSaved }) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const isEdit = Boolean(rate);
  const wasOpenRef = useRef(false);

  const { data: currencies } = useGetCurrenciesSelectQuery();

  const [createExchangeRate, { isLoading: isCreating }] =
    useCreateExchangeRateMutation();

  const [updateExchangeRate, { isLoading: isUpdating }] =
    useUpdateExchangeRateMutation();

  const isSubmitting = isCreating || isUpdating;

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues,
  });

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (rate) {
        reset({
          currency: rate.currency,
          rate: rate.rate,
          rateDate: rate.rateDate,
          notes: rate.notes || "",
          updateLinkedTransactions: false,
        });
      } else {
        reset(defaultValues);
      }
    }

    wasOpenRef.current = isOpen;
  }, [isOpen, rate, reset]);

  if (!isOpen) return null;

  const onSubmit = async (data) => {
    const fiscalYearWarning = [data.rateDate]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    try {
      if (isEdit) {
        await updateExchangeRate({
          id: rate.id,
          currency: data.currency,
          rate: data.rate,
          rateDate: data.rateDate,
          source: rate.source || "Manual",
          provider: rate.provider || undefined,
          notes: data.notes,
          updateLinkedTransactions: data.updateLinkedTransactions,
          rowVersion: rate.rowVersion,
        }).unwrap();

        toast.success(t("تم تحديث سعر العملة بنجاح"));
      } else {
        await createExchangeRate({
          currency: data.currency,
          rate: data.rate,
          rateDate: data.rateDate,
          source: "Manual",
          notes: data.notes,
        }).unwrap();

        toast.success(t("تمت إضافة سعر العملة بنجاح"));
      }

      onSaved();
    } catch (error) {
      const message =
        error?.data?.detail ||
        error?.data?.title ||
        t("حصل خطأ أثناء الحفظ، حاول تاني");

      toast.error(message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل سعر {0}", { 0: rate.currency }) : t("إضافة سعر عملة")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-ink-400 mb-1">
            {t("العملة")}
          </label>

          <Controller
            name="currency"
            control={control}
            render={({ field }) => (
              <CompactSelect
                options={
                  asList(currencies).map((c) => ({
                    value: c.value,
                    label: c.description
                      ? `${c.value} — ${c.description}`
                      : c.value,
                  })) || []
                }
                value={field.value}
                onChange={field.onChange}
                placeholder={t("اختر العملة")}
                disabled={isEdit}
              />
            )}
          />

          {errors.currency && (
            <p className="text-xs text-negative mt-1">
              {errors.currency.message}
            </p>
          )}
        </div>

        <Input
          label={t("السعر")}
          type="number"
          step="0.01"
          {...register("rate")}
          error={errors.rate?.message}
        />

        <Input
          label={t("تاريخ السعر")}
          type="date"
          min={selectedFiscalYear?.startDate}
          max={selectedFiscalYear?.endDate}
          {...register("rateDate")}
          error={errors.rateDate?.message}
        />

        <Input
          label={t("ملاحظات (اختياري)")}
          {...register("notes")}
          error={errors.notes?.message}
        />

        {isEdit && (
          <label className="flex items-start gap-2 rounded-xl bg-amber-500/5 border border-amber-500/20 p-3 text-sm text-ink-700">
            <input
              type="checkbox"
              {...register("updateLinkedTransactions")}
              className="mt-0.5 rounded border-ink-400/30"
            />

            <span>
              {t("تحديث كل الفواتير والسندات وتحويلات الخزائن والأرصدة المرتبطة بنفس سعر الصرف")}
              <span className="mt-0.5 block text-xs text-amber-600">
                {t("تنبيه: ده هيعيد حساب حركات قديمة مرتبطة بالسعر ده — استخدمه بحذر.")}
              </span>
            </span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-ink-400/10">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("إلغاء")}
          </Button>

          <Button type="submit" disabled={isSubmitting || !isValid}>
            {isSubmitting ? t("جارِ الحفظ...") : t("حفظ")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
