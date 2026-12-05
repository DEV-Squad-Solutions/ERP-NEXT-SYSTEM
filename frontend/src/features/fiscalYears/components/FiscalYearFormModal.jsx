// features/fiscalYears/components/FiscalYearFormModal.jsx

import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";

import {
  applyServerFieldErrors,
  serverErrorMessage,
} from "../../../lib/serverFormErrors.js";
import { registerInlineFields } from "../../../lib/inlineErrorScope.js";
import { CalendarRange } from "lucide-react";
import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import {
  useCreateFiscalYearMutation,
  useUpdateFiscalYearMutation,
} from "../fiscalYearsApi";

import { t } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
const getDefaultDates = (year = new Date().getFullYear()) => ({
  startDate: `${year}-01-01`,
  endDate: `${year}-12-31`,
});

const currentYearDates = getDefaultDates();

const schema = z
  .object({
    name: z.string().min(1, t("اسم السنة المالية مطلوب")).max(200, t("يجب ألا يتجاوز {max} حرفًا", { max: 200 })),
    startDate: z.string().min(1, t("تاريخ البداية مطلوب")),
    endDate: z.string().min(1, t("تاريخ النهاية مطلوب")),
    isCurrent: z.boolean().default(true),
    rowVersion: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.startDate &&
      data.endDate &&
      new Date(data.startDate) >= new Date(data.endDate)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: t("يجب أن يكون تاريخ النهاية بعد تاريخ البداية"),
      });
    }
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    name: rules.text(v.name, { required: true, max: LIMITS.name }),
    startDate: rules.date(v.startDate),
    endDate: rules.date(v.endDate),
  });
});

const defaultValues = {
  name: String(new Date().getFullYear()),
  ...currentYearDates,
  isCurrent: true,
  rowVersion: "",
};

export default function FiscalYearFormModal({
  isOpen,
  onClose,
  fiscalYear,
  onSaved,
}) {
  const isEdit = Boolean(fiscalYear);

  const [createFiscalYear, { isLoading: isCreating }] =
    useCreateFiscalYearMutation();

  const [updateFiscalYear, { isLoading: isUpdating }] =
    useUpdateFiscalYearMutation();

  const isSubmitting = isCreating || isUpdating;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    setValue,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues,
  });

  const wasOpenRef = useRef(false);
  const previousYearRef = useRef(defaultValues.name);

  const name = watch("name");
  const startDate = watch("startDate");
  const endDate = watch("endDate");

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (fiscalYear) {
        reset({
          name: fiscalYear.name || "",
          startDate: fiscalYear.startDate || "",
          endDate: fiscalYear.endDate || "",
          isCurrent: fiscalYear.isCurrent ?? false,
          rowVersion: fiscalYear.rowVersion || "",
        });

        previousYearRef.current = fiscalYear.name || "";
      } else {
        const year = new Date().getFullYear();

        reset({
          name: String(year),
          ...getDefaultDates(year),
          isCurrent: true,
          rowVersion: "",
        });

        previousYearRef.current = String(year);
      }
    }

    wasOpenRef.current = isOpen;
  }, [isOpen, fiscalYear, reset]);

  useEffect(() => {
    if (isEdit || !isOpen) return;

    const year = String(name || "").trim();

    if (!/^\d{4}$/.test(year)) return;

    const previousYear = previousYearRef.current;

    const previousDates = getDefaultDates(Number(previousYear));

    const datesAreDefault =
      startDate === previousDates.startDate &&
      endDate === previousDates.endDate;

    if (datesAreDefault) {
      const newDates = getDefaultDates(Number(year));

      setValue("startDate", newDates.startDate);
      setValue("endDate", newDates.endDate);
    }

    previousYearRef.current = year;
  }, [name, startDate, endDate, isEdit, isOpen, setValue]);

  // الأخطاء بتظهر تحت الخانات، فبنبلّغ الطبقة العامة عشان ماتطلعش توست مكرر.
  useEffect(() => {
    if (!isOpen) return undefined;

    return registerInlineFields("fiscal-year-form", ["name", "startDate", "endDate"]);
  }, [isOpen]);

  const onSubmit = async (data) => {
    try {
      if (isEdit) {
        if (!data.rowVersion) {
          toast.error(
            t("تعذر التحقق من إصدار السجل، يرجى إعادة تحميل الصفحة والمحاولة مرة أخرى"),
          );
          return;
        }

        await updateFiscalYear({
          id: fiscalYear.id,
          name: data.name,
          startDate: data.startDate,
          endDate: data.endDate,
          isCurrent: data.isCurrent,
          rowVersion: data.rowVersion,
        }).unwrap();

        toast.success(t("تم تحديث السنة المالية بنجاح"));
      } else {
        await createFiscalYear({
          name: data.name,
          startDate: data.startDate,
          endDate: data.endDate,
          isCurrent: data.isCurrent,
        }).unwrap();

        toast.success(t("تم إنشاء السنة المالية بنجاح"));
      }

      onSaved?.();
      onClose();
    } catch (error) {
      console.error("Save fiscal year error:", error);

      const message = serverErrorMessage(
        error,
        t("حدث خطأ أثناء حفظ السنة المالية"),
      );

      // علّم الخانة اللي فيها المشكلة بدل رسالة عامة بس.
      let marked = applyServerFieldErrors(error, setError, {
        fields: ["name", "startDate", "endDate"],
      });

      // السيرفر بيرجّع بعض الأخطاء كنص واحد مش مربوط بخانة، فبنطابق نصها.
      if (!marked) {
        if (/اسم السنة|fiscal year name/i.test(message)) {
          setError("name", { type: "server", message });
          marked = true;
        } else if (/تاريخ البداية|تتداخل|تداخل|فترة|start date|overlap|period/i.test(message)) {
          setError("startDate", { type: "server", message });
          marked = true;
        } else if (/تاريخ النهاية|end date/i.test(message)) {
          setError("endDate", { type: "server", message });
          marked = true;
        }
      }

      // الرسالة اللي ظاهرة تحت الخانة مش محتاجة توست فوقها كمان.
      if (!marked) {
        toast.error(message);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل السنة المالية") : t("إضافة سنة مالية جديدة")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <input type="hidden" {...register("rowVersion")} />

        <div className="flex items-center gap-3 rounded-xl border border-primary-500/15 bg-primary-50/40 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-500/10 text-primary-600">
            <CalendarRange size={17} />
          </div>

          <p className="text-xs leading-relaxed text-ink-600">
            {t("حدد اسم السنة المالية وفترتها الزمنية. لن يمكن تعديل هذه البيانات بعد إغلاق السنة.")}
          </p>
        </div>

        <Input
          label={t("اسم السنة المالية")}
          placeholder={t("مثال: 2026")}
          {...register("name")}
          error={errors.name?.message}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t("تاريخ البداية")}
            type="date"
            {...register("startDate")}
            error={errors.startDate?.message}
          />

          <Input
            label={t("تاريخ النهاية")}
            type="date"
            {...register("endDate")}
            error={errors.endDate?.message}
          />
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2.5 rounded-xl border border-ink-400/10 bg-ink-400/[0.02] px-3.5 py-3 text-sm text-ink-700 transition-colors hover:bg-ink-400/5">
          <input
            type="checkbox"
            {...register("isCurrent")}
            className="h-4 w-4 rounded border-ink-400/30 accent-primary-500"
          />
          {t("جعلها السنة المالية الحالية")}
        </label>

        <div className="flex justify-end gap-2 border-t border-ink-400/10 pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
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
