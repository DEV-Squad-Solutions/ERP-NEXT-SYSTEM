import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import {
  useCreateContainerMutation,
  useUpdateContainerMutation,
} from "../containersApi";

import { t } from "../../../i18n";
const containerSchema = z.object({
  name: z.string().trim().min(1, t("اسم العبوة مطلوب")).max(200, t("يجب ألا يتجاوز {max} حرفًا", { max: 200 })),
  description: z.string().trim().max(1000, t("يجب ألا يتجاوز {max} حرفًا", { max: 1000 })).optional(),
  isActive: z.preprocess((v) => v === "true" || v === true, z.boolean()),
});

/**
 * @param {{ isOpen: boolean, onClose: () => void, container?: object|null }} props
 */
export default function ContainerFormModal({ isOpen, onClose, container }) {
  const isEditing = Boolean(container);

  const [createContainer, { isLoading: isCreating }] =
    useCreateContainerMutation();
  const [updateContainer, { isLoading: isUpdating }] =
    useUpdateContainerMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(containerSchema),
    defaultValues: { name: "", description: "", isActive: true },
  });

  useEffect(() => {
    if (!isOpen) return;
    reset(
      container
        ? {
            name: container.name,
            description: container.description ?? "",
            isActive: container.isActive,
          }
        : { name: "", description: "", isActive: true },
    );
  }, [isOpen, container, reset]);

  async function onSubmit(values) {
    try {
      if (isEditing) {
        await updateContainer({ id: container.id, ...values }).unwrap();
        toast.success(t("تم تحديث العبوة بنجاح"));
      } else {
        await createContainer(values).unwrap();
        toast.success(t("تم إضافة العبوة بنجاح"));
      }
      onClose();
    } catch {
      toast.error(t("حصل خطأ، حاول تاني"));
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? t("تعديل عبوة") : t("عبوة جديدة")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-xs text-ink-400 mb-1.5">
            {t("اسم العبوة")}
          </label>
          <input
            type="text"
            placeholder={t("مثال: برميل 200 لتر")}
            className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
            {...register("name")}
          />
          {errors.name && (
            <p className="field-error">{errors.name.message}</p>
          )}
        </div>

        <div>
          <label className="block text-xs text-ink-400 mb-1.5">
            {t("الوصف (اختياري)")}
          </label>
          <textarea
            rows={2}
            placeholder={t("أي تفاصيل إضافية عن العبوة")}
            className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
            {...register("description")}
          />
        </div>

        <div>
          <label className="block text-xs text-ink-400 mb-1.5">{t("الحالة")}</label>
          <select
            className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
            {...register("isActive")}
          >
            <option value="true">{t("نشطة")}</option>
            <option value="false">{t("غير نشطة")}</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("إلغاء")}
          </Button>
          <Button type="submit" disabled={isCreating || isUpdating || !isValid}>
            {isEditing ? t("حفظ التعديلات") : t("إضافة")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
