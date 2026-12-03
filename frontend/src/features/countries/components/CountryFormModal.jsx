import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import {
  useCreateCountryMutation,
  useUpdateCountryMutation,
} from "../countriesApi";

import { t } from "../../../i18n";
import { getDir } from "../../../i18n";
const countrySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, t("الاسم بالعربي مطلوب"))
    .max(200, t("الاسم بالعربي يجب ألا يتجاوز 200 حرف")),

  englishName: z
    .string()
    .trim()
    .min(1, t("الاسم بالإنجليزي مطلوب"))
    .max(200, t("الاسم بالإنجليزي يجب ألا يتجاوز 200 حرف")),

  isActive: z.preprocess((value) => {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }, z.boolean()),
});

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   onSaved?: (country: Object) => void,
 *   country?: Object | null
 * }} props
 */
export default function CountryFormModal({
  isOpen,
  onClose,
  onSaved,
  country = null,
}) {
  const isEditing = Boolean(country);

  const [createCountry, { isLoading: isCreating }] = useCreateCountryMutation();

  const [updateCountry, { isLoading: isUpdating }] = useUpdateCountryMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(countrySchema),
    defaultValues: {
      name: "",
      englishName: "",
      isActive: true,
    },
  });

  const isLoading = isCreating || isUpdating;

  useEffect(() => {
    if (!isOpen) return;

    if (country) {
      reset({
        name: country.name || "",
        englishName: country.englishName || "",
        isActive: country.isActive ?? true,
      });
    } else {
      reset({
        name: "",
        englishName: "",
        isActive: true,
      });
    }
  }, [isOpen, country, reset]);

  async function onSubmit(values) {
    try {
      const payload = {
        name: values.name.trim(),
        englishName: values.englishName.trim(),
        isActive: values.isActive,
      };

      let savedCountry;

      if (isEditing) {
        savedCountry = await updateCountry({
          id: country.id,
          ...payload,
        }).unwrap();

        toast.success(t("تم تحديث الدولة بنجاح"));
      } else {
        savedCountry = await createCountry(payload).unwrap();

        toast.success(t("تم إضافة الدولة بنجاح"));
      }

      // مهم جدًا:
      // إرسال الدولة التي تم إنشاؤها/تعديلها إلى الأب
      onSaved?.(savedCountry);

      onClose();
    } catch (err) {
      const message = err?.data?.message || err?.data?.title || err?.message;

      if (err?.status === 409) {
        toast.error(t("كود الدولة مستخدم بالفعل"));
      } else {
        toast.error(message || t("حدث خطأ أثناء حفظ الدولة"));
      }
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? t("تعديل دولة") : t("دولة جديدة")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" dir={getDir()}>
        {/* الاسم بالعربي */}
        <div>
          <label className="mb-1.5 block text-xs text-ink-400">
            {t("الاسم بالعربي")}
          </label>

          <input
            type="text"
            placeholder={t("مثال: مصر")}
            className="w-full rounded-xl border border-ink-400/15 px-3 py-2 text-sm focus:border-emerald-700/50 focus:outline-none focus:ring-2 focus:ring-emerald-700/10"
            {...register("name")}
          />

          {errors.name && (
            <p className="field-error">{errors.name.message}</p>
          )}
        </div>

        {/* الاسم بالإنجليزي */}
        <div>
          <label className="mb-1.5 block text-xs text-ink-400">
            {t("الاسم بالإنجليزي")}
          </label>

          <input
            type="text"
            dir="ltr"
            placeholder="Example: Egypt"
            className="w-full rounded-xl border border-ink-400/15 px-3 py-2 text-sm focus:border-emerald-700/50 focus:outline-none focus:ring-2 focus:ring-emerald-700/10"
            {...register("englishName")}
          />

          {errors.englishName && (
            <p className="field-error">
              {errors.englishName.message}
            </p>
          )}
        </div>

        {/* الحالة */}
        <div>
          <label className="mb-1.5 block text-xs text-ink-400">{t("الحالة")}</label>

          <select
            className="w-full rounded-xl border border-ink-400/15 px-3 py-2 text-sm focus:border-emerald-700/50 focus:outline-none focus:ring-2 focus:ring-emerald-700/10"
            {...register("isActive")}
          >
            <option value="true">{t("نشطة")}</option>
            <option value="false">{t("غير نشطة")}</option>
          </select>
        </div>

        {/* الأزرار */}
        <div className="flex justify-end gap-2 pt-2">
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
              ? t("جاري الحفظ...")
              : isEditing
                ? t("حفظ التعديلات")
                : t("إضافة")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
