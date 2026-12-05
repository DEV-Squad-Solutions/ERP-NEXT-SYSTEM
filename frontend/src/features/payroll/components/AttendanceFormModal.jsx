import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
import { useEffect, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";

import {
  useCreateEmployeeAttendanceMutation,
  useUpdateEmployeeAttendanceMutation,
  useGetEmployeeAttendancesSelectQuery,
} from "../payrollApi";

import { attendanceStatusOptions, dayRatioOptions } from "../payroll.constants";

import { t } from "../../../i18n";
import { rules, applyChecks, LIMITS } from "../../../lib/formRules";
import { asList } from "../../../lib/asList.js";
const schema = z
  .object({
    employeeId: z.string().min(1, t("الموظف مطلوب")),

    workDate: z.string().min(1, t("التاريخ مطلوب")),

    status: z.enum(["Present", "Absent"], {
      errorMap: () => ({
        message: t("الحالة غير صحيحة"),
      }),
    }),

    checkIn: z.string().optional(),
    checkOut: z.string().optional(),

    workDayRatio: z.string().optional(),
    workOverTimeRatio: z.string().optional(),
    workDaysDeductionRatio: z.string().optional(),

    workLocation: z.string().optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "Present" && !data.checkIn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t("وقت الحضور مطلوب للحاضر"),
        path: ["checkIn"],
      });
    }

    if (data.checkOut && !data.checkIn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t("يجب تحديد وقت الحضور أولاً"),
        path: ["checkIn"],
      });
    }
  });

const schemaChecked = schema.superRefine((v, ctx) => {
  applyChecks(ctx, {
    workDate: rules.date(v.workDate),
    workLocation: rules.text(v.workLocation, { max: LIMITS.workLocation }),
    notes: rules.text(v.notes, { max: LIMITS.shortNotes }),
  });
});

const defaultValues = {
  employeeId: "",
  workDate: "",
  status: "Present",
  checkIn: "",
  checkOut: "",
  workDayRatio: "1",
  workOverTimeRatio: "",
  workDaysDeductionRatio: "",
  workLocation: "",
  notes: "",
};

function normalizeValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}

function normalizeStatus(status) {
  if (status === "Present" || status === 1 || status === "1") {
    return "Present";
  }

  if (status === "Absent" || status === 0 || status === "0") {
    return "Absent";
  }

  return "Present";
}

function normalizeRatio(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const map = {
    OneDay: "1",
    FullDay: "1",
    TwoDays: "2",
    ThreeDays: "3",
    FourDays: "4",
    FiveDays: "5",
    ThreeQuarterDay: "6",
    TwoThirdsDay: "7",
    HalfDay: "8",
    ThirdDay: "9",
    QuarterDay: "10",
  };

  if (map[value]) {
    return map[value];
  }

  return String(value);
}

function normalizeTime(value) {
  if (!value) return "";

  const stringValue = String(value);

  if (stringValue.includes("T")) {
    const timePart = stringValue.split("T")[1];

    return timePart?.slice(0, 5) || "";
  }

  return stringValue.slice(0, 5);
}

function toApiTime(value) {
  if (!value) return null;

  return value.length === 5 ? `${value}:00` : value;
}

export default function AttendanceFormModal({ isOpen, onClose, attendance }) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const isEdit = Boolean(attendance);

  const { data: employeesData = [], isLoading: employeesLoading } =
    useGetEmployeeAttendancesSelectQuery();

  const [createAttendance, { isLoading: isCreating }] =
    useCreateEmployeeAttendanceMutation();

  const [updateAttendance, { isLoading: isUpdating }] =
    useUpdateEmployeeAttendanceMutation();

  const isSubmitting = isCreating || isUpdating;

  const employees = useMemo(() => {
    if (!Array.isArray(employeesData)) {
      return [];
    }

    return employeesData
      .filter((employee) => employee?.id != null)
      .map((employee) => ({
        id: Number(employee.id),
        name: employee.name || t("موظف #{0}", { 0: employee.id }),
      }));
  }, [employeesData]);

  const employeeOptions = useMemo(
    () =>
      asList(employees).map((employee) => ({
        value: String(employee.id),
        label: employee.name,
      })),
    [employees],
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isValid },
  } = useForm({
    mode: "onChange",
    resolver: zodResolver(schemaChecked),
    defaultValues,
  });

  const status = watch("status");
  const needsTimes = status === "Present";

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (attendance) {
      reset({
        employeeId: normalizeValue(attendance.employeeId),

        workDate: attendance.workDate
          ? String(attendance.workDate).split("T")[0]
          : "",

        status: normalizeStatus(attendance.status),

        checkIn: normalizeTime(attendance.checkIn),

        checkOut: normalizeTime(attendance.checkOut),

        workDayRatio: normalizeRatio(attendance.workDayRatio) || "1",

        workOverTimeRatio: normalizeRatio(attendance.workOverTimeRatio),

        workDaysDeductionRatio: normalizeRatio(
          attendance.workDaysDeductionRatio,
        ),

        workLocation: attendance.workLocation || "",

        notes: attendance.notes || "",
      });

      return;
    }

    reset(defaultValues);
  }, [isOpen, attendance, reset]);

  const onSubmit = async (data) => {
    const fiscalYearWarning = [data.workDate]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    const payload = {
      employeeId: Number(data.employeeId),

      workDate: data.workDate,

      status: data.status,

      checkIn:
        data.status === "Present" && data.checkIn
          ? toApiTime(data.checkIn)
          : null,

      checkOut:
        data.status === "Present" && data.checkOut
          ? toApiTime(data.checkOut)
          : null,

      workDayRatio:
        data.status === "Present" ? Number(data.workDayRatio || 1) : null,

      workOverTimeRatio: data.workOverTimeRatio
        ? Number(data.workOverTimeRatio)
        : null,

      workDaysDeductionRatio: data.workDaysDeductionRatio
        ? Number(data.workDaysDeductionRatio)
        : null,

      workLocation: data.workLocation?.trim() || null,

      notes: data.notes?.trim() || null,
    };

    try {
      if (isEdit) {
        await updateAttendance({
          id: attendance.id,
          ...payload,
        }).unwrap();

        toast.success(t("تم تحديث سجل الحضور بنجاح"));
      } else {
        await createAttendance(payload).unwrap();

        toast.success(t("تم تسجيل الحضور بنجاح"));
      }

      onClose();
    } catch (error) {
      console.error("Attendance save error:", error);

      const validationErrors = error?.data?.errors;

      const firstValidationError = validationErrors
        ? Object.values(validationErrors).flat().find(Boolean)
        : null;

      toast.error(
        firstValidationError ||
          error?.data?.message ||
          error?.data?.title ||
          t("حصل خطأ أثناء حفظ سجل الحضور، حاول تاني"),
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? t("تعديل سجل حضور") : t("تسجيل حضور / غياب")}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-ink-400 mb-1">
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
                placeholder={
                  employeesLoading ? t("جاري تحميل الموظفين...") : t("اختر الموظف")
                }
                isDisabled={isEdit || employeesLoading}
              />
            )}
          />

          {errors.employeeId && (
            <p className="text-xs text-negative mt-1">
              {errors.employeeId.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t("التاريخ")}
            type="date"
            min={selectedFiscalYear?.startDate}
            max={selectedFiscalYear?.endDate}
            {...register("workDate")}
            error={errors.workDate?.message}
          />

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("الحالة")}
            </label>

            <Controller
              name="status"
              control={control}
              render={({ field }) => (
                <CompactSelect
                  options={attendanceStatusOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("اختر الحالة")}
                />
              )}
            />

            {errors.status && (
              <p className="text-xs text-negative mt-1">
                {errors.status.message}
              </p>
            )}
          </div>
        </div>

        {needsTimes && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("وقت الحضور")}
              type="time"
              {...register("checkIn")}
              error={errors.checkIn?.message}
            />

            <Input
              label={t("وقت الانصراف")}
              type="time"
              {...register("checkOut")}
              error={errors.checkOut?.message}
            />
          </div>
        )}

        <div className="rounded-xl border border-ink-400/10 bg-ink-900/[0.02] p-3">
          <div className="mb-3">
            <p className="text-sm font-semibold text-ink-900">
              {t("احتساب يوم العمل")}
            </p>

            <p className="text-[0.6875rem] text-ink-400 mt-0.5">
              {t("تحديد نسبة اليوم والإضافي والخصم")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-400 mb-1">
                {t("نسبة اليوم")}
              </label>

              <Controller
                name="workDayRatio"
                control={control}
                render={({ field }) => (
                  <CompactSelect
                    options={dayRatioOptions}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("نسبة اليوم")}
                    isDisabled={status === "Absent"}
                  />
                )}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-400 mb-1">
                {t("الإضافي")}
              </label>

              <Controller
                name="workOverTimeRatio"
                control={control}
                render={({ field }) => (
                  <CompactSelect
                    options={dayRatioOptions}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("بدون إضافي")}
                  />
                )}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-400 mb-1">
                {t("الخصم")}
              </label>

              <Controller
                name="workDaysDeductionRatio"
                control={control}
                render={({ field }) => (
                  <CompactSelect
                    options={dayRatioOptions}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("بدون خصم")}
                  />
                )}
              />
            </div>
          </div>
        </div>

        <Input
          label={t("مكان العمل")}
          placeholder={t("مثال: المكتب الرئيسي")}
          {...register("workLocation")}
          error={errors.workLocation?.message}
        />

        <Input
          label={t("ملاحظات")}
          placeholder={t("أضف ملاحظات على سجل الحضور...")}
          {...register("notes")}
          error={errors.notes?.message}
        />

        <div className="flex justify-end gap-2 pt-3 border-t border-ink-400/10">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            {t("إلغاء")}
          </Button>

          <Button type="submit" disabled={isSubmitting || !isValid}>
            {isSubmitting
              ? t("جارِ الحفظ...")
              : isEdit
                ? t("حفظ التعديلات")
                : t("تسجيل الحضور")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
