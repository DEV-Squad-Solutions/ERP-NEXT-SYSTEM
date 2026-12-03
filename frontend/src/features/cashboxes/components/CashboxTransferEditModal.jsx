import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import { useUpdateCashboxTransferMutation } from "../cashboxTransfersApi";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
const schema = z
  .object({
    fromCashboxId: z.coerce.number({
      invalid_type_error: t("اختر الخزنة المحوّل منها"),
    }),
    toCashboxId: z.coerce.number({
      invalid_type_error: t("اختر الخزنة المحوّل إليها"),
    }),
    amount: z.coerce
      .number({ invalid_type_error: t("أدخل مبلغ صحيح") })
      .positive(t("المبلغ لازم يكون أكبر من صفر")),
    date: z.string().min(1, t("التاريخ مطلوب")),
    notes: z.string().optional(),
  })
  .refine((data) => data.fromCashboxId !== data.toCashboxId, {
    message: t("لا يمكن التحويل لنفس الخزنة"),
    path: ["toCashboxId"],
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    amount: rules.amount(v.amount),
    date: rules.date(v.date),
    notes: rules.text(v.notes, { max: LIMITS.notes }),
  });
});

/**
 * @param {{ isOpen: boolean, onClose: () => void, cashboxes: Array, transfer: object|null, onDone?: () => void }} props
 */
export default function CashboxTransferEditModal({
  isOpen,
  onClose,
  cashboxes,
  transfer,
  onDone,
}) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const cashboxOptions = Array.isArray(cashboxes) ? cashboxes : [];

  const [updateTransfer, { isLoading }] = useUpdateCashboxTransferMutation();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    values: transfer
      ? {
          fromCashboxId: transfer.sourceCashboxId,
          toCashboxId: transfer.destinationCashboxId,
          amount: transfer.amount,
          date: transfer.transferDate?.slice(0, 10),
          notes: transfer.notes ?? "",
        }
      : undefined,
  });

  const onSubmit = async (values) => {
    const fiscalYearWarning = [values.date]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    try {
      await updateTransfer({
        id: transfer.id,
        rowVersion: transfer.rowVersion,
        ...values,
      }).unwrap();
      toast.success(t("تم تعديل التحويل بنجاح"));
      onDone?.();
      onClose();
    } catch (err) {
      const message = err?.data?.message ?? err?.data?.detail;
      toast.error(message ?? t("تعذر تعديل التحويل"));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t("تعديل تحويل")}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Controller
          control={control}
          name="fromCashboxId"
          render={({ field }) => (
            <div>
              <label className="mb-1 block text-sm font-medium">{t("من خزنة")}</label>
              <select {...field} className="w-full rounded-lg border px-3 py-2">
                <option value="">{t("اختر الخزنة")}</option>
                {cashboxOptions.map((cb) => (
                  <option key={cb.id} value={cb.id}>
                    {cb.name} ({cb.code}) —{" "}
                    {cb.currentBalance?.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {cb.currency}
                  </option>
                ))}
              </select>
              {errors.fromCashboxId && (
                <p className="field-error">
                  {errors.fromCashboxId.message}
                </p>
              )}
            </div>
          )}
        />

        <Controller
          control={control}
          name="toCashboxId"
          render={({ field }) => (
            <div>
              <label className="mb-1 block text-sm font-medium">{t("إلى خزنة")}</label>
              <select {...field} className="w-full rounded-lg border px-3 py-2">
                <option value="">{t("اختر الخزنة")}</option>
                {cashboxOptions.map((cb) => (
                  <option key={cb.id} value={cb.id}>
                    {cb.name} ({cb.code}) —{" "}
                    {cb.currentBalance?.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {cb.currency}
                  </option>
                ))}
              </select>
              {errors.toCashboxId && (
                <p className="field-error">
                  {errors.toCashboxId.message}
                </p>
              )}
            </div>
          )}
        />

        <Input
          label={t("المبلغ")}
          type="number"
          step="0.01"
          error={errors.amount?.message}
          {...register("amount")}
        />

        <Input
          label={t("التاريخ")}
          type="date"
          error={errors.date?.message}
          min={selectedFiscalYear?.startDate}
          max={selectedFiscalYear?.endDate}
          {...register("date")}
        />

        <Input
          label={t("ملاحظات (اختياري)")}
          placeholder="..."
          {...register("notes")}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("إلغاء")}
          </Button>
          <Button type="submit" disabled={isLoading || !isValid}>
            {isLoading ? t("جاري الحفظ...") : t("حفظ التعديلات")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
