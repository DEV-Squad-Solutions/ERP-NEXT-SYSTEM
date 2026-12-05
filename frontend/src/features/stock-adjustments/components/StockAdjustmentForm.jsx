import { useEffect } from "react";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import Select from "react-select";
import { Plus, Trash2, ArrowUpCircle, ArrowDownCircle } from "lucide-react";
import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";

import {
  useCreateStockAdjustmentMutation,
  useUpdateStockAdjustmentMutation,
} from "../stockAdjustmentsApi";
import { useGetStoresSelectQuery } from "../../stores/storesApi";
import { useGetItemsSelectQuery } from "../../inventory/inventoryApi";
import Input from "../../../shared/components/ui/Input"; // عدّل المسار حسب مكانك
import Button from "../../../shared/components/ui/Button"; // عدّل المسار حسب مكانك

// ---------- Validation ----------
const lineSchema = z.object({
  itemId: z.coerce.number().min(1, t("اختر الصنف")),
  quantity: z.coerce.number().positive(t("الكمية يجب أن تكون أكبر من صفر")),
  reason: z.string().optional(),
  // مطلوب فقط لسطور الزيادة (بيتحقق منه في superRefine تحت لأنه بيعتمد
  // على direction المستند ككل، مش على السطر نفسه)
  unitCost: z.union([z.coerce.number().min(0, t("القيمة لا يمكن أن تكون سالبة")), z.literal("")]).optional(),
});

import { t } from "../../../i18n";
import { getDir } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
import { asList } from "../../../lib/asList.js";
const schema = z
  .object({
    storeId: z.coerce.number().min(1, t("اختر المخزن")),
    documentNumber: z.string().min(1, t("رقم المستند مطلوب")),
    documentDate: z.string().min(1, t("التاريخ مطلوب")),
    direction: z.enum(["Increase", "Decrease"], {
      required_error: t("اختر نوع التسوية"),
    }),
    reason: z.string().optional(),
    lines: z.array(lineSchema).min(1, t("أضف سطر واحد على الأقل")),
  })
  .superRefine((data, ctx) => {
    if (data.direction === "Increase") {
      data.lines.forEach((line, idx) => {
        if (
          line.unitCost === undefined ||
          line.unitCost === "" ||
          line.unitCost === null ||
          Number.isNaN(Number(line.unitCost))
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: t("تكلفة الوحدة مطلوبة لسطور الزيادة"),
            path: ["lines", idx, "unitCost"],
          });
        }
      });
    }
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    documentNumber: rules.text(v.documentNumber, { required: true, max: LIMITS.code }),
    documentDate: rules.date(v.documentDate),
    reason: rules.text(v.reason, { max: LIMITS.description }),
  });
  (v.lines || []).forEach((line, i) => {
    applyChecks(ctx, {
      [`lines.${i}.quantity`]: rules.quantity(line.quantity),
      [`lines.${i}.unitCost`]: rules.unitCost(line.unitCost, { required: false }),
      [`lines.${i}.reason`]: rules.text(line.reason, { max: LIMITS.description }),
    });
  });
});

const emptyLine = { itemId: "", quantity: "", reason: "", unitCost: "" };

const defaultValues = {
  storeId: "",
  documentNumber: "",
  documentDate: new Date().toISOString().slice(0, 10),
  direction: "Increase",
  reason: "",
  lines: [emptyLine],
};

// تحويل بيانات الفورم لشكل الـ payload المطلوب في POST/PUT بالظبط:
// - unitCost بيتشال تمامًا من السطور لو direction = Decrease (السيرفر
//   بيرفض الطلب لو بعتناها أصلًا حسب توصيف الـ API).
function buildPayload(data) {
  return {
    storeId: data.storeId,
    documentNumber: data.documentNumber,
    documentDate: data.documentDate,
    direction: data.direction,
    reason: data.reason || undefined,
    lines: data.lines.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity,
      reason: line.reason || undefined,
      ...(data.direction === "Increase"
        ? { unitCost: Number(line.unitCost) }
        : {}),
    })),
  };
}

/**
 * فورم موحّد للإنشاء والتعديل (parity زي CreateInvoiceForm/InvoiceEditPage).
 * لو اتبعت `adjustment` (من useGetStockAdjustmentByIdQuery) بيشتغل في وضع تعديل.
 */
export default function StockAdjustmentForm({ adjustment, isEditMode }) {
  const navigate = useNavigate();

  const { data: stores } = useGetStoresSelectQuery();
  const { data: items } = useGetItemsSelectQuery();
  const [createStockAdjustment, { isLoading: isCreating }] =
    useCreateStockAdjustmentMutation();
  const [updateStockAdjustment, { isLoading: isUpdating }] =
    useUpdateStockAdjustmentMutation();
  const isSaving = isCreating || isUpdating;

  const {
    control,
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues,
  });

  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const direction = watch("direction");
  const isIncrease = direction === "Increase";
  const documentDate = watch("documentDate");

  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const dateWarning = getFiscalYearDateWarning(documentDate, selectedFiscalYear);

  // تعبئة الفورم في وضع التعديل
  useEffect(() => {
    if (isEditMode && adjustment) {
      reset({
        storeId: adjustment.storeId,
        documentNumber: adjustment.documentNumber,
        documentDate: adjustment.documentDate?.slice(0, 10),
        direction: adjustment.direction,
        reason: adjustment.reason ?? "",
        lines: adjustment.lines?.length
          ? adjustment.lines.map((l) => ({
              itemId: l.itemId,
              quantity: l.quantity,
              reason: l.reason ?? "",
              unitCost: l.unitCost ?? "",
            }))
          : [emptyLine],
      });
    }
  }, [isEditMode, adjustment, reset]);

  const itemOptions =
    asList(items).map((i) => ({ value: i.id, label: `${i.code} - ${i.name}` })) ?? [];

  const onSubmit = async (data) => {
    if (getFiscalYearDateWarning(data.documentDate, selectedFiscalYear)) {
      toast.error(
        getFiscalYearDateWarning(data.documentDate, selectedFiscalYear),
      );
      return;
    }

    try {
      const payload = buildPayload(data);

      if (isEditMode) {
        await updateStockAdjustment({
          id: adjustment.id,
          ...payload,
          rowVersion: adjustment.rowVersion, // إجباري لـ optimistic concurrency
        }).unwrap();
        toast.success(t("تم تحديث التسوية بنجاح"));
      } else {
        await createStockAdjustment(payload).unwrap();
        toast.success(t("تم إنشاء التسوية بنجاح"));
      }
      navigate("/dashboard/inventory/adjustments");
    } catch (err) {
      // الباك اند بيرجع 409 (تعارض rowVersion) لو حد عدّل نفس التسوية في نفس الوقت
      if (err?.status === 409) {
        toast.error(
          t("التسوية دي اتعدّلت من حد تاني في نفس الوقت. حدّث الصفحة وحاول تاني."),
        );
      } else {
        toast.error(
          err?.data?.title ||
            (isEditMode ? t("فشل تحديث التسوية") : t("فشل إنشاء التسوية")),
        );
      }
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" dir={getDir()}>
      {/* بيانات الهيدر */}
      <div className="bg-white rounded-2xl shadow-card p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("المخزن")}
            </label>
            <select
              {...register("storeId")}
              className="w-full rounded-xl border border-ink-400/15 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:border-primary-500"
            >
              <option value="">{t("اختر المخزن")}</option>
              {asList(stores).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {errors.storeId && (
              <p className="text-negative text-xs mt-1">
                {errors.storeId.message}
              </p>
            )}
          </div>

          <Input
            label={t("رقم المستند")}
            {...register("documentNumber")}
            error={errors.documentNumber?.message}
          />

          <Input
            type="date"
            label={t("التاريخ")}
            {...register("documentDate")}
            error={errors.documentDate?.message || dateWarning}
          />

          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("نوع التسوية")}
            </label>
            <div className="flex items-center gap-1 bg-ink-50 rounded-xl p-1">
              <DirectionToggle
                control={control}
                value="Increase"
                label={t("زيادة")}
                icon={ArrowUpCircle}
                activeClass="bg-emerald-500 text-white"
              />
              <DirectionToggle
                control={control}
                value="Decrease"
                label={t("نقص")}
                icon={ArrowDownCircle}
                activeClass="bg-rose-500 text-white"
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <Input
            label={t("سبب التسوية (اختياري)")}
            {...register("reason")}
            error={errors.reason?.message}
          />
        </div>
      </div>

      {/* السطور */}
      <div className="bg-white rounded-2xl shadow-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-sm font-semibold text-ink-900">
            {t("أصناف التسوية")}
          </h3>
          <button
            type="button"
            onClick={() => append(emptyLine)}
            className="flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-900 bg-ink-50 hover:bg-ink-100 px-3 py-1.5 rounded-lg transition-colors"
          >
            <Plus size={14} />
            {t("إضافة صنف")}
          </button>
        </div>

        {errors.lines?.root && (
          <p className="text-negative text-xs mb-3">
            {errors.lines.root.message}
          </p>
        )}

        <div className="space-y-3">
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start border-b border-ink-50 pb-3 last:border-0"
            >
              <div className="sm:col-span-4">
                <Controller
                  control={control}
                  name={`lines.${index}.itemId`}
                  render={({ field: f }) => (
                    <Select
                      isRtl={getDir() === "rtl"}
                      options={itemOptions}
                      value={
                        itemOptions.find((o) => o.value === f.value) || null
                      }
                      onChange={(opt) => f.onChange(opt?.value)}
                      placeholder={t("ابحث عن صنف...")}
                      classNamePrefix="rs"
          menuPlacement="bottom"
          maxMenuHeight={220}
          menuPortalTarget={typeof document !== "undefined" ? document.body : null}
          menuPosition="fixed"
          styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }}
                    />
                  )}
                />
                {errors.lines?.[index]?.itemId && (
                  <p className="text-negative text-xs mt-1">
                    {errors.lines[index].itemId.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <Input
                  type="number"
                  step="any"
                  placeholder={t("الكمية")}
                  {...register(`lines.${index}.quantity`)}
                  error={errors.lines?.[index]?.quantity?.message}
                />
              </div>

              {/* تكلفة الوحدة تظهر بس مع الزيادة - في النقص السيرفر بيحسبها */}
              {isIncrease ? (
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    step="any"
                    placeholder={t("تكلفة الوحدة")}
                    {...register(`lines.${index}.unitCost`)}
                    error={errors.lines?.[index]?.unitCost?.message}
                  />
                </div>
              ) : (
                <div className="sm:col-span-2 flex items-center">
                  <span className="text-xs text-ink-400">
                    {t("تُحسب تلقائيًا من متوسط التكلفة")}
                  </span>
                </div>
              )}

              <div className="sm:col-span-3">
                <Input
                  placeholder={t("سبب السطر (اختياري)")}
                  {...register(`lines.${index}.reason`)}
                />
              </div>

              <div className="sm:col-span-1 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => fields.length > 1 && remove(index)}
                  disabled={fields.length <= 1}
                  className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                  title={t("حذف السطر")}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isSaving || !isValid}>
          {isSaving
            ? t("جاري الحفظ...")
            : isEditMode
              ? t("حفظ التعديلات")
              : t("إنشاء التسوية")}
        </Button>
        <button
          type="button"
          onClick={() => navigate("/dashboard/inventory/adjustments")}
          className="px-4 py-2.5 rounded-xl text-sm font-medium text-ink-600 hover:bg-ink-50 transition-colors"
        >
          {t("إلغاء")}
        </button>
      </div>
    </form>
  );
}

function DirectionToggle({ control, value, label, icon: Icon, activeClass }) {
  return (
    <Controller
      control={control}
      name="direction"
      render={({ field }) => (
        <button
          type="button"
          onClick={() => field.onChange(value)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            field.value === value
              ? activeClass
              : "text-ink-500 hover:text-ink-700"
          }`}
        >
          <Icon size={14} />
          {label}
        </button>
      )}
    />
  );
}
