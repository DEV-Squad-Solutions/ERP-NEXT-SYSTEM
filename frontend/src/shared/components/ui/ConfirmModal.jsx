import { AlertTriangle, Info, Loader2 } from "lucide-react";
import Modal from "./Modal";
import Button from "./Button";

import { t } from "../../../i18n";

/**
 * Generic confirmation dialog.
 *
 * Use it instead of window.confirm(): the native dialog blocks the whole tab,
 * ignores the design system and cannot be styled or read properly in RTL.
 * DeleteConfirmModal stays the dedicated dialog for plain deletes; this one
 * carries any other yes/no question (activate/deactivate, disconnect, rotate…).
 *
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   onConfirm: () => void | Promise<void>,
 *   title?: string,
 *   message: string,
 *   description?: string,
 *   confirmLabel?: string,
 *   cancelLabel?: string,
 *   busyLabel?: string,
 *   tone?: "danger" | "primary",
 *   isBusy?: boolean,
 *   icon?: any,
 * }} props
 */

const TONES = {
  danger: {
    badge: "bg-red-50 text-red-600",
    button: "danger",
    icon: AlertTriangle,
  },
  primary: {
    badge: "bg-primary-50 text-primary-600",
    button: "primary",
    icon: Info,
  },
};

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = t("تأكيد"),
  message,
  description,
  confirmLabel = t("تأكيد"),
  cancelLabel = t("إلغاء"),
  busyLabel = t("جاري التنفيذ..."),
  tone = "danger",
  isBusy = false,
  icon,
}) {
  const style = TONES[tone] ?? TONES.danger;
  const Icon = icon ?? style.icon;

  return (
    <Modal
      isOpen={isOpen}
      onClose={isBusy ? () => {} : onClose}
      title={title}
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full ${style.badge}`}
          >
            <Icon size={28} />
          </div>

          <h4 className="mt-4 text-base font-bold text-ink-900">{message}</h4>

          {description && (
            <p className="mt-2 text-xs leading-6 text-ink-400">{description}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-ink-400/10 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isBusy}
          >
            {cancelLabel}
          </Button>

          <Button
            type="button"
            variant={style.button}
            onClick={onConfirm}
            disabled={isBusy}
          >
            {isBusy ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                {busyLabel}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
