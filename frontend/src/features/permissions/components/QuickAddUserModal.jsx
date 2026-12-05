// src/features/permissions/components/QuickAddUserModal.jsx
import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import {
  useCreateUserMutation,
  useUpdateUserMutation,
  useGetRolesQuery,
} from "../usersApi";
import { useGetCompaniesForSelectQuery } from "../companiesApi";
import StepUpDialog from "../../../shared/components/StepUpDialog";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const baseShape = {
  userName: z.string().trim().min(1, t("اسم المستخدم مطلوب")).max(256, t("يجب ألا يتجاوز {max} حرفًا", { max: 256 })),
  email: z.string().trim().min(1, t("الإيميل مطلوب")).email(t("إيميل غير صحيح")).max(256, t("يجب ألا يتجاوز {max} حرفًا", { max: 256 })),
  firstName: z.string().trim().min(1, t("الاسم الأول مطلوب")).max(100, t("يجب ألا يتجاوز {max} حرفًا", { max: 100 })),
  lastName: z.string().trim().min(1, t("اسم العائلة مطلوب")).max(100, t("يجب ألا يتجاوز {max} حرفًا", { max: 100 })),
  phoneNumber: z.string().trim().max(50, t("يجب ألا يتجاوز {max} حرفًا", { max: 50 })).optional().or(z.literal("")),
  roles: z.array(z.string()).min(1, t("اختر دور واحد على الأقل")),
  companyIds: z.array(z.number()).min(1, t("اختر شركة واحدة على الأقل")),
};

const createSchema = z.object({
  ...baseShape,
  password: z.string().min(8, t("8 أحرف على الأقل")).max(128, t("يجب ألا يتجاوز {max} حرفًا", { max: 128 })),
});
const editSchema = z.object(baseShape);

const emptyValues = {
  userName: "",
  email: "",
  firstName: "",
  lastName: "",
  phoneNumber: "",
  roles: [],
  companyIds: [],
  password: "",
};

/**
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   onSaved?: (user: Object) => void,
 *   user?: Object | null
 * }} props
 */
export default function QuickAddUserModal({
  isOpen,
  onClose,
  onSaved,
  user = null,
}) {
  const isEdit = Boolean(user);
  const { data: roles } = useGetRolesQuery();
  const { data: companies } = useGetCompaniesForSelectQuery();
  const [createUser, { isLoading: isCreating }] = useCreateUserMutation();
  const [updateUser, { isLoading: isUpdating }] = useUpdateUserMutation();
  const isLoading = isCreating || isUpdating;

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(isEdit ? editSchema : createSchema),
    defaultValues: emptyValues,
  });

  useEffect(() => {
    if (!isOpen) return;
    reset(
      user
        ? {
            userName: user.userName ?? "",
            email: user.email ?? "",
            firstName: user.firstName ?? "",
            lastName: user.lastName ?? "",
            phoneNumber: user.phoneNumber ?? "",
            roles: user.roles ?? [],
            companyIds: user.companies?.map((c) => c.id) ?? [],
            password: "",
          }
        : emptyValues,
    );
  }, [user, isOpen, reset]);

  // إضافة أو تعديل مستخدم إجراء حساس: أكّد هوية المدير أولا (step-up)
  const [pendingData, setPendingData] = useState(null);

  const onSubmit = (data) => setPendingData(data);

  const confirmSave = async (confirmationToken) => {
    const data = pendingData;
    if (!data) return;
    try {
      const response = isEdit
        ? await updateUser({
            id: user.id,
            ...data,
            password: undefined,
            confirmationToken,
          }).unwrap()
        : await createUser({ ...data, confirmationToken }).unwrap();

      toast.success(
        isEdit ? t("تم تحديث بيانات المستخدم") : t("تم إضافة المستخدم بنجاح"),
      );

      const savedUser = response?.data ?? response;
      setPendingData(null);
      onSaved?.(savedUser);
      onClose();
    } catch (err) {
      const message =
        err?.status === 409
          ? t("اسم المستخدم أو الإيميل مستخدم بالفعل")
          : t("تعذر الحفظ، حاول مرة أخرى");
      toast.error(message);
      setPendingData(null);
    }
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل مستخدم") : t("إضافة مستخدم جديد")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t("الاسم الأول")}
            {...register("firstName")}
            error={errors.firstName?.message}
          />
          <Input
            label={t("اسم العائلة")}
            {...register("lastName")}
            error={errors.lastName?.message}
          />
        </div>

        <Input
          label={t("اسم المستخدم")}
          disabled={isEdit}
          {...register("userName")}
          error={errors.userName?.message}
        />

        <Input
          label={t("الإيميل")}
          {...register("email")}
          error={errors.email?.message}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={t("رقم الهاتف")}
            {...register("phoneNumber")}
            error={errors.phoneNumber?.message}
          />
          {!isEdit && (
            <Input
              label={t("كلمة المرور")}
              type="password"
              {...register("password")}
              error={errors.password?.message}
            />
          )}
        </div>

        <div>
          <label className="block mb-1.5 text-sm font-medium text-ink-900">
            {t("الأدوار (الصلاحيات)")}
          </label>
          <Controller
            name="roles"
            control={control}
            render={({ field }) => (
              <div className="flex flex-wrap gap-2">
                {asList(roles).map((role) => {
                  const checked = field.value?.includes(role);
                  return (
                    <button
                      type="button"
                      key={role}
                      onClick={() =>
                        field.onChange(
                          checked
                            ? field.value.filter((r) => r !== role)
                            : [...field.value, role],
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-sm border transition-colors ${
                        checked
                          ? "bg-primary-500 text-white border-primary-500"
                          : "border-ink-400/15 text-ink-700 bg-white"
                      }`}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            )}
          />
          {errors.roles?.message && (
            <p className="field-error">{errors.roles.message}</p>
          )}
        </div>

        <div>
          <label className="block mb-1.5 text-sm font-medium text-ink-900">
            {t("الشركات المتاحة له")}
          </label>
          <Controller
            name="companyIds"
            control={control}
            render={({ field }) => (
              <div className="flex flex-wrap gap-2">
                {asList(companies).map((c) => {
                  const checked = field.value?.includes(c.id);
                  return (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() =>
                        field.onChange(
                          checked
                            ? field.value.filter((id) => id !== c.id)
                            : [...field.value, c.id],
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-sm border transition-colors ${
                        checked
                          ? "bg-primary-500 text-white border-primary-500"
                          : "border-ink-400/15 text-ink-700 bg-white"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            )}
          />
          {errors.companyIds?.message && (
            <p className="field-error">
              {errors.companyIds.message}
            </p>
          )}
        </div>

        <Button type="submit" disabled={isLoading || !isValid} className="w-full">
          {isLoading ? t("جاري الحفظ...") : isEdit ? t("حفظ التعديلات") : t("إضافة")}
        </Button>
      </form>
    </Modal>
    <StepUpDialog
      isOpen={Boolean(pendingData)}
      onClose={() => setPendingData(null)}
      action={isEdit ? "users.update" : "users.create"}
      targetId={isEdit ? user?.id : null}
      title={t("تأكيد هوية المدير")}
      description={isEdit
        ? t("تعديل بيانات مستخدم إجراء حساس. أدخل اسم المستخدم وكلمة المرور للمتابعة.")
        : t("إضافة مستخدم جديد إجراء حساس. أدخل اسم المستخدم وكلمة المرور للمتابعة.")}
      confirmLabel={isEdit ? t("تأكيد التعديل") : t("تأكيد الإضافة")}
      onConfirmed={confirmSave}
    />
    </>
  );
}
