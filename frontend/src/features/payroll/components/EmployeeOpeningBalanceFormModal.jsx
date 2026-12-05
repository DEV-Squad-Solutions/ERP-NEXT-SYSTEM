import { useSelector } from "react-redux";
import { selectSelectedFiscalYear } from "../../fiscalYears/fiscalYearSlice";
import { getFiscalYearDateWarning } from "../../../lib/fiscalYearDateRange";
// features/payroll/components/EmployeeOpeningBalanceFormModal.jsx

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save, Loader2 } from "lucide-react";
import {
  useCreateEmployeeOpeningBalanceMutation,
  useUpdateEmployeeOpeningBalanceMutation,
  useGetEmployeesSelectQuery,
} from "../payrollApi";
import { balanceTypeOptions } from "../payroll.constants";
import Modal from "../../../shared/components/ui/Modal";
import Input from "../../../shared/components/ui/Input";
import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Button from "../../../shared/components/ui/Button";

import { t } from "../../../i18n";
import { useFormValidation } from "../../../shared/hooks/useFormValidation";
import { validateEmployeeOpeningBalance } from "../../../lib/formValidators";
import { asList } from "../../../lib/asList.js";
function getToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const emptyForm = {
  employeeId: "",
  documentDate: getToday(),
  balanceType: "Debit",
  amount: "",
  notes: "",
};

export default function EmployeeOpeningBalanceFormModal({
  isOpen,
  onClose,
  balance,
  onSaved,
}) {
  const selectedFiscalYear = useSelector(selectSelectedFiscalYear);
  const [form, setForm] = useState(emptyForm);
  const v = useFormValidation(form, validateEmployeeOpeningBalance, undefined);

  const { data: employees } = useGetEmployeesSelectQuery();

  const [createBalance, { isLoading: isCreating }] =
    useCreateEmployeeOpeningBalanceMutation();

  const [updateBalance, { isLoading: isUpdating }] =
    useUpdateEmployeeOpeningBalanceMutation();

  const isEditing = Boolean(balance?.id);
  const isSaving = isCreating || isUpdating;

  useEffect(() => {
    if (!isOpen) return;

    if (balance) {
      setForm({
        employeeId: String(balance.employeeId || ""),
        documentDate: balance.documentDate || getToday(),
        balanceType: balance.balanceType || "Debit",
        amount: balance.amount ?? "",
        notes: balance.notes || "",
      });
    } else {
      setForm({
        ...emptyForm,
        documentDate: getToday(),
      });
    }
  }, [isOpen, balance]);

  const setField = (key, value) => {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSubmit = async () => {
    v.touchAll();
    if (!v.isValid) return;
    const fiscalYearWarning = [form.documentDate]
      .map((value) => getFiscalYearDateWarning(value, selectedFiscalYear))
      .find(Boolean);

    if (fiscalYearWarning) {
      toast.error(fiscalYearWarning);
      return;
    }

    if (!form.employeeId) {
      toast.error(t("اختر الموظف أولاً"));
      return;
    }

    if (!form.documentDate) {
      toast.error(t("حدد تاريخ المستند"));
      return;
    }

    if (!form.amount || Number(form.amount) <= 0) {
      toast.error(t("أدخل قيمة صحيحة للرصيد"));
      return;
    }

    const payload = {
      employeeId: Number(form.employeeId),
      documentDate: form.documentDate,

      // العملة ثابتة بالجنيه المصري
      currency: "EGP",

      balanceType: form.balanceType,
      amount: Number(form.amount),
      notes: form.notes || undefined,
    };

    try {
      if (isEditing) {
        await updateBalance({
          id: balance.id,
          ...payload,
        }).unwrap();

        toast.success(t("تم تعديل الرصيد الافتتاحي بنجاح"));
      } else {
        await createBalance(payload).unwrap();

        toast.success(t("تم إنشاء الرصيد الافتتاحي بنجاح"));
      }

      onSaved?.();
    } catch (error) {
      console.error("Employee opening balance save error:", error);

      toast.error(
        error?.data?.message ||
          error?.data?.title ||
          t("حدث خطأ أثناء الحفظ، حاول تاني"),
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? t("تعديل رصيد افتتاحي") : t("رصيد افتتاحي جديد")}
    >
      <div className="space-y-3">
        {/* الموظف */}
        <div>
          <label className="block text-xs font-medium text-ink-400 mb-1">
            {t("الموظف")}
          </label>

          <CompactSelect
            options={
              asList(employees).map((employee) => ({
                value: String(employee.id),
                label: employee.name,
              })) || []
            }
            value={form.employeeId}
            onChange={(value) => setField("employeeId", value)}
            placeholder={t("اختر موظف")}
            disabled={isEditing}
          />
{v.shown.employeeId && (<p role="alert" className="field-error">{v.shown.employeeId}</p>)}
        </div>

        {/* التاريخ + نوع الرصيد */}
        <div className="grid grid-cols-2 gap-3">
          <Input onBlur={() => v.touch("documentDate")} error={v.shown.documentDate}
            label={t("تاريخ المستند")}
            type="date"
            min={selectedFiscalYear?.startDate}
            max={selectedFiscalYear?.endDate}
            value={form.documentDate}
            onChange={(event) => setField("documentDate", event.target.value)}
          />

          <div>
            <label className="block text-xs font-medium text-ink-400 mb-1">
              {t("نوع الرصيد")}
            </label>

            <CompactSelect
              options={balanceTypeOptions}
              value={form.balanceType}
              onChange={(value) => setField("balanceType", value)}
            />
          </div>
        </div>

        {/* القيمة */}
        <Input onBlur={() => v.touch("amount")} error={v.shown.amount}
          label={t("القيمة بالجنيه المصري")}
          type="number"
          min="0"
          step="0.01"
          value={form.amount}
          onChange={(event) => setField("amount", event.target.value)}
          placeholder="0.00"
        />

        {/* العملة ثابتة */}
        <div className="rounded-lg bg-ink-50 border border-ink-100 px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink-500">{t("العملة")}</span>

            <span className="text-sm font-semibold text-ink-900">
              {t("جنيه مصري (EGP)")}
            </span>
          </div>
        </div>

        {/* الملاحظات */}
        <div>
          <label className="block text-xs font-medium text-ink-400 mb-1">
            {t("ملاحظات")}
          </label>

          <textarea maxLength={1000} onBlur={() => v.touch("notes")}
            value={form.notes}
            onChange={(event) => setField("notes", event.target.value)}
            rows={2}
            className="w-full rounded-lg border border-ink-400/15 bg-white px-3 py-2 text-sm outline-none focus:border-primary-500 transition-colors resize-none"
            placeholder={t("ملاحظات اختيارية...")}
          />
{v.shown.notes && (<p role="alert" className="field-error">{v.shown.notes}</p>)}
        </div>

        {/* الأزرار */}
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("إلغاء")}
          </Button>

          <Button onClick={handleSubmit} disabled={isSaving || !v.isValid}>
            {isSaving ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}

            {isSaving ? t("جارِ الحفظ...") : t("حفظ")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
