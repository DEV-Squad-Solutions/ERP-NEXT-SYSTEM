import { useEffect, useState } from "react";
import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import { useCreateStoreMutation, useUpdateStoreMutation } from "../storesApi";

import { t } from "../../../i18n";
import { useFormValidation } from "../../../shared/hooks/useFormValidation";
import { validateStore } from "../../../lib/formValidators";
const emptyForm = {
  name: "",
  address: "",
  isActive: true,
};

export default function StoreFormModal({ isOpen, onClose, store, onSaved }) {
  const isEdit = Boolean(store);
  const [form, setForm] = useState(emptyForm);
  const v = useFormValidation(form, validateStore, undefined);
  const [nameError, setNameError] = useState("");

  const [createStore, { isLoading: isCreating }] = useCreateStoreMutation();
  const [updateStore, { isLoading: isUpdating }] = useUpdateStoreMutation();
  const isSaving = isCreating || isUpdating;

  useEffect(() => {
    if (store) {
      setForm({
        name: store.name ?? "",
        address: store.address ?? "",
        isActive: store.isActive ?? true,
      });
    } else {
      setForm(emptyForm);
    }
  }, [store, isOpen]);

  const handleChange = (key) => (e) => {
    const value =
      e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    v.touchAll();
    if (!v.isValid) return;
    if (!form.name.trim()) {
      setNameError(t("أدخل اسم المخزن"));
      return;
    }
    setNameError("");
    try {
      const result = isEdit
        ? await updateStore({ id: store.id, ...form }).unwrap()
        : await createStore(form).unwrap();
      onSaved?.(result);
      onClose();
    } catch (err) {
      console.error(t("فشل حفظ المخزن"), err);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل المخزن") : t("مخزن جديد")}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label className="block text-xs text-ink-400 mb-1.5">
            {t("اسم المخزن")}
          </label>
          <input maxLength={200} onBlur={() => v.touch("name")}
            value={form.name}
            onChange={(e) => {
              setNameError("");
              handleChange("name")(e);
            }}
            aria-invalid={Boolean(nameError)}
            className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
          />
{v.shown.name && (<p role="alert" className="field-error">{v.shown.name}</p>)}
          {nameError && (
            <p role="alert" className="field-error">{nameError}</p>
          )}
        </div>

        <div>
          <label className="block text-xs text-ink-400 mb-1.5">{t("العنوان")}</label>
          <input maxLength={500} onBlur={() => v.touch("address")}
            value={form.address}
            onChange={handleChange("address")}
            className="w-full border border-ink-400/15 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-700/50 focus:ring-2 focus:ring-emerald-700/10"
          />
{v.shown.address && (<p role="alert" className="field-error">{v.shown.address}</p>)}
        </div>

        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={handleChange("isActive")}
            className="rounded border-ink-400/30"
          />
          {t("مخزن نشط")}
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("إلغاء")}
          </Button>
          <Button type="submit" disabled={isSaving || !v.isValid}>
            {isSaving
              ? t("جاري الحفظ...")
              : isEdit
                ? t("حفظ التعديلات")
                : t("إنشاء المخزن")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
