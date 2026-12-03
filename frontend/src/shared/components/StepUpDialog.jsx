import { useEffect, useState } from "react";

import Modal from "./ui/Modal";
import Button from "./ui/Button";
import { useStepUpConfirmMutation } from "../../lib/stepUpApi";
import { t } from "../../i18n";

/**
 * مودال تأكيد الهوية للإجراءات الحساسة (step-up):
 * يطلب اسم المستخدم وكلمة المرور، وعند النجاح يستدعي onConfirmed برمز التأكيد.
 */
export default function StepUpDialog({
  isOpen,
  onClose,
  action,
  targetId = null,
  title,
  description,
  confirmLabel,
  onConfirmed,
}) {
  const [stepUpConfirm, { isLoading }] = useStepUpConfirmMutation();
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [fail, setFail] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setUserName("");
      setPassword("");
      setFail(null);
    }
  }, [isOpen]);

  const run = async () => {
    setFail(null);
    try {
      const { confirmationToken } = await stepUpConfirm({
        userName: userName.trim(),
        password,
        action,
        targetId: targetId == null ? null : String(targetId),
      }).unwrap();
      setPassword("");
      onConfirmed?.(confirmationToken);
    } catch (e) {
      setFail(
        e?.data?.detail || e?.data?.title || t("بيانات غير صحيحة، حاول تاني"),
      );
      setPassword("");
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      title={title || t("تأكيد هوية المدير")}
    >
      <div className="space-y-3 text-[0.8125rem] text-ink-800 dark:text-white">
        {description && (
          <p className="text-ink-500 dark:text-white/60">{description}</p>
        )}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder={t("اسم المستخدم")}
            autoComplete="username"
            className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500 dark:bg-ink-900"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("كلمة المرور")}
            autoComplete="current-password"
            className="h-9 rounded-lg border border-ink-400/15 bg-white px-3 text-sm outline-none transition-colors focus:border-primary-500 dark:bg-ink-900"
          />
        </div>
        {fail && (
          <div className="rounded-lg bg-red-500/10 p-2 text-red-700 dark:text-red-300">
            {fail}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t border-ink-400/10 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            {t("إلغاء")}
          </Button>
          <Button
            variant="danger"
            onClick={run}
            loading={isLoading}
            disabled={!userName.trim() || !password}
          >
            {confirmLabel || t("تأكيد")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
