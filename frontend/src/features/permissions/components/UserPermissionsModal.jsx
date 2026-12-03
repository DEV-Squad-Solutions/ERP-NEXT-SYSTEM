import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import {
  useGetPermissionDefinitionsQuery,
  useGetUserPermissionsQuery,
  useSetUserPermissionsMutation,
} from "../userPermissionsApi";
import StepUpDialog from "../../../shared/components/StepUpDialog";
import { t } from "../../../i18n";

/** الأدمن يحدد الصلاحيات الإضافية للمستخدم. الأدمن نفسه عنده كل الصلاحيات دائما. */
export default function UserPermissionsModal({ isOpen, onClose, user }) {
  const userId = user?.id;
  const { data: defs = [] } = useGetPermissionDefinitionsQuery(undefined, { skip: !isOpen });
  const { data, isLoading } = useGetUserPermissionsQuery(userId, { skip: !isOpen || !userId });
  const [save, { isLoading: saving }] = useSetUserPermissionsMutation();
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    setSelected(data?.permissions || []);
  }, [data, userId]);

  const toggle = (key) =>
    setSelected((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key]));

  const [stepUpOpen, setStepUpOpen] = useState(false);

  const onSave = () => setStepUpOpen(true);

  const confirmSave = async (confirmationToken) => {
    try {
      await save({ userId, permissions: selected, confirmationToken }).unwrap();
      toast.success(t("تم حفظ الصلاحيات"));
      setStepUpOpen(false);
      onClose();
    } catch {
      toast.error(t("تعذر حفظ الصلاحيات"));
    }
  };

  const isAdminUser = user?.roles?.some((r) => String(r).toLowerCase() === "admin");

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title={t("صلاحيات إضافية لـ {0}", { 0: user?.userName || "" })}>
      {isLoading ? (
        <div className="flex justify-center py-6"><Loader2 className="animate-spin" size={18} /></div>
      ) : (
        <div className="space-y-3">
          {isAdminUser && <p className="text-sm text-ink-500">{t("الأدمن عنده كل الصلاحيات دائما.")}</p>}
          <div className="space-y-1">
            {defs.map((d) => (
              <label key={d.key} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-primary-50">
                <input type="checkbox" checked={selected.includes(d.key)} onChange={() => toggle(d.key)} />
                <span>{d.labelAr}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={onSave} disabled={saving}><Save size={14} /> {t("حفظ")}</Button>
          </div>
        </div>
      )}
    </Modal>
    <StepUpDialog
      isOpen={stepUpOpen}
      onClose={() => setStepUpOpen(false)}
      action="user-permissions.set"
      targetId={userId}
      title={t("تأكيد هوية المدير")}
      description={t("تغيير صلاحيات مستخدم إجراء حساس. أدخل اسم المستخدم وكلمة المرور للمتابعة.")}
      confirmLabel={t("تأكيد الحفظ")}
      onConfirmed={confirmSave}
    />
    </>
  );
}
