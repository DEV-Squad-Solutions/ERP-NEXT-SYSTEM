import { useEffect, useMemo } from "react";
import { validateUserProfile } from "../../../lib/formValidators";
import { useForm } from "react-hook-form";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Save, UserCog } from "lucide-react";
import { toast } from "sonner";
import {
  useGetUserByIdQuery,
  useUpdateUserMutation,
} from "../../../features/users/usersApi";
import { selectIsAdmin, selectUserId } from "../../auth/authSlice";

import { t } from "../../../i18n";
export default function EditProfilePage() {
  const navigate = useNavigate();

  const userId = useSelector(selectUserId);
  const isAdmin = useSelector(selectIsAdmin);

  const {
    data: user,
    isLoading,
    isError,
  } = useGetUserByIdQuery(userId, {
    skip: !userId || !isAdmin,
  });

  const [updateUser, { isLoading: isSaving }] = useUpdateUserMutation();

  const { register, handleSubmit, reset, watch } = useForm({
    defaultValues: {
      userName: "",
      email: "",
      firstName: "",
      lastName: "",
      phoneNumber: "",
    },
  });

  const profileValues = watch();
  const profileErrors = validateUserProfile(profileValues);
  const profileInvalid = Object.values(profileErrors).some(Boolean);

  useEffect(() => {
    if (!user) return;

    reset({
      userName: user.userName || "",
      email: user.email || "",
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      phoneNumber: user.phoneNumber || "",
    });
  }, [user, reset]);

  const companyIds = useMemo(
    () => user?.companies?.map((company) => company.id) || [],
    [user],
  );

  const roles = useMemo(() => user?.roles || [], [user]);

  const onSubmit = async (values) => {
    if (!userId) return;

    const profileError = Object.values(validateUserProfile(values)).find(Boolean);
    if (profileError) {
      toast.error(profileError);
      return;
    }

    if (!roles.length) {
      toast.error(t("يجب أن يمتلك المستخدم دورًا واحدًا على الأقل"));
      return;
    }

    if (!companyIds.length) {
      toast.error(t("يجب ربط المستخدم بشركة واحدة على الأقل"));
      return;
    }

    try {
      await updateUser({
        id: userId,
        userName: values.userName.trim(),
        email: values.email.trim(),
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        phoneNumber: values.phoneNumber.trim() || null,
        roles,
        companyIds,
      }).unwrap();

      toast.success(t("تم تحديث الملف الشخصي بنجاح"));

      navigate("/dashboard/profile");
    } catch (error) {
      const message =
        error?.data?.detail || error?.data?.title || t("تعذر تحديث الملف الشخصي");

      toast.error(message);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-4 lg:p-6">
        <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center dark:border-red-500/10 dark:bg-red-500/5">
          <p className="text-sm font-semibold error-text">
            {t("لا تملك صلاحية تعديل المستخدم")}
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return <EditProfileSkeleton />;
  }

  if (isError || !user) {
    return (
      <div className="p-4 lg:p-6">
        <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center dark:border-red-500/10 dark:bg-red-500/5">
          <p className="text-sm font-semibold error-text">
            {t("تعذر تحميل بيانات المستخدم")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-500 transition-all hover:border-primary-200 hover:bg-primary-50 hover:text-primary-600 active:scale-95 dark:border-white/[0.07] dark:bg-ink-900 dark:text-ink-400"
        >
          <ArrowRight size={17} />
        </button>

        <div>
          <h2 className="font-display text-lg font-bold text-ink-900 dark:text-white">
            {t("تعديل الملف الشخصي")}
          </h2>

          <p className="mt-0.5 text-xs text-ink-400 dark:text-ink-500">
            {t("تعديل بيانات الحساب")}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-2xl border border-ink-200/70 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-ink-900"
      >
        <div className="mb-5 flex items-center gap-3 border-b border-ink-100 pb-4 dark:border-white/[0.06]">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-500 dark:bg-primary-500/10 dark:text-primary-400">
            <UserCog size={18} />
          </div>

          <div>
            <h3 className="text-sm font-bold text-ink-800 dark:text-white">
              {t("بيانات الحساب")}
            </h3>

            <p className="text-[0.625rem] text-ink-400 dark:text-ink-500">
              {t("تحديث المعلومات الأساسية للمستخدم")}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t("اسم المستخدم")}
            maxLength={256}
            {...register("userName", {
              required: true,
            })}
          />

          <Field
            label={t("البريد الإلكتروني")}
            type="email"
            maxLength={256}
            {...register("email", {
              required: true,
            })}
          />

          <Field
            label={t("الاسم الأول")}
            maxLength={100}
            {...register("firstName", {
              required: true,
            })}
          />

          <Field
            label={t("اسم العائلة")}
            maxLength={100}
            {...register("lastName", {
              required: true,
            })}
          />

          <Field label={t("رقم الهاتف")} maxLength={50}
            {...register("phoneNumber")} />
        </div>

        <div className="mt-4 rounded-xl bg-ink-50 p-3 dark:bg-white/[0.03]">
          <p className="text-[0.625rem] font-semibold text-ink-500 dark:text-ink-400">
            {t("الأدوار")}
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {roles.map((role) => (
              <span
                key={role}
                className="rounded-lg bg-primary-50 px-2 py-1 text-[0.625rem] font-semibold text-primary-600 dark:bg-primary-500/10 dark:text-primary-400"
              >
                {role}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-ink-50 p-3 dark:bg-white/[0.03]">
          <p className="text-[0.625rem] font-semibold text-ink-500 dark:text-ink-400">
            {t("الشركات")}
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {user.companies?.map((company) => (
              <span
                key={company.id}
                className="rounded-lg bg-white px-2 py-1 text-[0.625rem] font-medium text-ink-600 shadow-sm dark:bg-white/[0.05] dark:text-ink-300"
              >
                {company.name}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-xl border border-ink-200 px-4 py-2 text-xs font-semibold text-ink-600 transition-all hover:bg-ink-50 dark:border-white/[0.08] dark:text-ink-300 dark:hover:bg-white/[0.04]"
          >
            {t("إلغاء")}
          </button>

          <button
            type="submit"
            disabled={isSaving || profileInvalid}
            className="flex items-center gap-2 rounded-xl bg-primary-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-primary-600 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={15} />

            {isSaving ? t("جارٍ الحفظ...") : t("حفظ التعديلات")}
          </button>
        </div>
      </form>
    </div>
  );
}

function EditProfileSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 lg:p-6">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 animate-pulse rounded-xl bg-ink-100 dark:bg-white/5" />

        <div className="space-y-1.5">
          <div className="h-5 w-36 animate-pulse rounded-md bg-ink-100 dark:bg-white/5" />

          <div className="h-3 w-28 animate-pulse rounded-md bg-ink-100 dark:bg-white/5" />
        </div>
      </div>

      <div className="rounded-2xl border border-ink-200/70 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-ink-900">
        <div className="mb-5 flex items-center gap-3 border-b border-ink-100 pb-4 dark:border-white/[0.06]">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-ink-100 dark:bg-white/5" />

          <div className="space-y-1.5">
            <div className="h-4 w-24 animate-pulse rounded-md bg-ink-100 dark:bg-white/5" />

            <div className="h-2.5 w-44 animate-pulse rounded-md bg-ink-100 dark:bg-white/5" />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
          <FieldSkeleton />
        </div>

        <div className="mt-4 rounded-xl bg-ink-50 p-3 dark:bg-white/[0.03]">
          <div className="h-2.5 w-12 animate-pulse rounded bg-ink-200 dark:bg-white/10" />

          <div className="mt-2 flex gap-1.5">
            <div className="h-5 w-14 animate-pulse rounded-lg bg-ink-100 dark:bg-white/5" />
            <div className="h-5 w-20 animate-pulse rounded-lg bg-ink-100 dark:bg-white/5" />
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-ink-50 p-3 dark:bg-white/[0.03]">
          <div className="h-2.5 w-14 animate-pulse rounded bg-ink-200 dark:bg-white/10" />

          <div className="mt-2 flex gap-1.5">
            <div className="h-5 w-24 animate-pulse rounded-lg bg-ink-100 dark:bg-white/5" />
            <div className="h-5 w-28 animate-pulse rounded-lg bg-ink-100 dark:bg-white/5" />
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <div className="h-9 w-16 animate-pulse rounded-xl bg-ink-100 dark:bg-white/5" />

          <div className="h-9 w-28 animate-pulse rounded-xl bg-ink-100 dark:bg-white/5" />
        </div>
      </div>
    </div>
  );
}

function FieldSkeleton() {
  return (
    <div>
      <div className="mb-1.5 h-2.5 w-20 animate-pulse rounded bg-ink-100 dark:bg-white/5" />

      <div className="h-10 w-full animate-pulse rounded-xl bg-ink-100 dark:bg-white/5" />
    </div>
  );
}

const Field = ({ label, type = "text", ...props }) => {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.625rem] font-semibold text-ink-500 dark:text-ink-400">
        {label}
      </span>

      <input
        type={type}
        {...props}
        className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-xs text-ink-800 outline-none transition-all placeholder:text-ink-300 focus:border-primary-400 focus:ring-3 focus:ring-primary-500/10 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white dark:placeholder:text-ink-600"
      />
    </label>
  );
};
