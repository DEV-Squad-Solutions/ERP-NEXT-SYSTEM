// Permanent company delete: shows what will be removed, asks for the typed company name.
import { useState } from "react";
import { toast } from "sonner";
import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import {
  useGetCompanyDeletionPreviewQuery,
  usePermanentDeleteCompanyMutation,
} from "../companiesApi";

import { t } from "../../../i18n";

export default function DeleteCompanyPermanentlyModal({ company, onClose }) {
  const [typed, setTyped] = useState("");
  const { data, isLoading, isError, error } = useGetCompanyDeletionPreviewQuery(
    company.id,
  );
  const [permanentDelete, { isLoading: deleting }] =
    usePermanentDeleteCompanyMutation();

  const nameMatches = typed.trim() === company.name.trim();
  const blocked =
    !data?.deletionEnabled || data?.isCurrentCompany || data?.isLastCompany;
  const canDelete = nameMatches && !blocked && !deleting;

  const handleDelete = async () => {
    try {
      await permanentDelete({ id: company.id, confirmName: typed.trim() }).unwrap();
      toast.success(t("تم حذف الشركة نهائيًا"));
      onClose();
    } catch (err) {
      toast.error(err?.data?.detail || t("تعذر حذف الشركة"));
    }
  };

  let blockedReason = null;
  if (data && !data.deletionEnabled) {
    blockedReason = t("حذف الشركة نهائيًا غير مفعّل على هذا الخادم.");
  } else if (data?.isCurrentCompany) {
    blockedReason = t("لا يمكن حذف الشركة التي أنت داخلها الآن. بدّل إلى شركة أخرى أولًا.");
  } else if (data?.isLastCompany) {
    blockedReason = t("لا يمكن حذف آخر شركة في النظام.");
  }

  return (
    <Modal isOpen onClose={onClose} title={t("حذف الشركة نهائيًا")}>
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border border-negative/30 bg-negative/[0.04] p-3 font-medium text-negative">
          {t("هل تريد حذف الشركة \"{0}\" بحساباتها وكل ما فيها؟ الحذف نهائي ولا يمكن التراجع عنه.", { 0: company.name })}
        </div>

        {isLoading && <p className="text-ink-500">{t("جاري تحميل ملخص ما سيُحذف...")}</p>}
        {isError && (
          <p className="text-negative">
            {error?.data?.detail || t("تعذر تحميل ملخص الحذف")}
          </p>
        )}

        {data && (
          <>
            <div>
              <p className="mb-1 font-semibold text-ink-900">
                {t("سيتم حذف {0} سجل:", { 0: data.totalRows })}
              </p>
              <ul className="max-h-44 space-y-0.5 overflow-y-auto rounded-lg bg-ink-400/5 p-2 text-ink-600">
                {data.tables.map((row) => (
                  <li key={row.table} className="flex justify-between gap-3">
                    <span dir="ltr">{row.table}</span>
                    <span className="num">{row.rows}</span>
                  </li>
                ))}
              </ul>
            </div>

            {data.users.length > 0 && (
              <div>
                <p className="mb-1 font-semibold text-ink-900">
                  {t("المستخدمون (لا يُحذفون، فقط يُفصل ارتباطهم بالشركة):")}
                </p>
                <ul className="space-y-0.5 text-ink-600">
                  {data.users.map((u) => (
                    <li key={u.userId}>
                      {u.userName}
                      {u.becomesWithoutCompany
                        ? ` - ${t("لن يبقى له أي شركة ولن يستطيع الدخول")}`
                        : ` - ${t("يبقى في {0} شركة أخرى", { 0: u.otherCompanies })}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {blockedReason && (
              <p className="rounded-lg bg-gold-500/10 p-2 text-ink-700">{blockedReason}</p>
            )}

            <div>
              <label className="mb-1 block font-medium text-ink-900">
                {t("اكتب اسم الشركة تمامًا لتأكيد الحذف:")}
              </label>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={blocked}
                className="w-full rounded-lg border border-ink-400/25 px-3 py-2 outline-none focus:border-primary-500 disabled:opacity-50"
                placeholder={company.name}
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose}>
            {t("إلغاء")}
          </Button>
          <Button
            variant="danger"
            onClick={handleDelete}
            disabled={!canDelete}
            loading={deleting}
          >
            {t("حذف نهائي")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
