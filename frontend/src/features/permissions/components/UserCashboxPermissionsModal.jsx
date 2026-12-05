import { useEffect, useMemo, useState } from "react";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { useSelector } from "react-redux";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import StepUpDialog from "../../../shared/components/StepUpDialog";

import { useGetCashboxOptionsQuery } from "../../cashboxes/cashboxesApi";
import {
  useGetUserCashboxPermissionsQuery,
  useReplaceUserCashboxPermissionsMutation,
} from "../../cashboxes/cashboxPermissionsApi";

import { t } from "../../../i18n";
import { asList } from "../../../lib/asList.js";
const emptyGrant = { canView: false, canExecute: false };

/**
 * إدارة صلاحيات خزائن مستخدم للشركة المختارة (Admin فقط).
 *
 * GET  /Users/{userId}/cashbox-permissions
 * PUT  /Users/{userId}/cashbox-permissions
 *
 * - allCashboxes=true يمنح كل الخزائن الحالية والمستقبلية.
 * - canExecute يستلزم canView (بيتم ضبطه تلقائيًا في الواجهة).
 * - بنرسل آخر revision راجع من GET؛ لو السيرفر رد 409 (حد غيّر
 *   الصلاحيات) بنعيد التحميل ونبلّغ المستخدم.
 *
 * @param {{
 *   isOpen: boolean,
 *   onClose: () => void,
 *   user: Object | null,
 * }} props
 */
export default function UserCashboxPermissionsModal({ isOpen, onClose, user }) {
  const userId = user?.id;
  // الصلاحيات بتتحدد لكل شركة، والخزائن بتاعة الشركة المختارة بس.
  const selectedCompany = useSelector((state) => state.auth.selectedCompany);
  const userCompanies = user?.companies || [];
  const inCurrentCompany =
    !user || userCompanies.some((c) => c.id === selectedCompany?.id);

  const {
    data: permissionData,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetUserCashboxPermissionsQuery(userId, {
    skip: !isOpen || !userId || !inCurrentCompany,
  });

  // /Cashboxes/select بيرجّع كل الخزائن المتاحة للمستخدم بدون ترقيم
  // (المستخدم Admin هنا فبيرجّع كل خزائن الشركة). تجنّبًا لحد pageSize
  // الأقصى (100) في GET /Cashboxes.
  const { data: cashboxesData, isLoading: isLoadingCashboxes } =
    useGetCashboxOptionsQuery(undefined, { skip: !isOpen || !inCurrentCompany });

  const [replacePermissions, { isLoading: isSaving }] =
    useReplaceUserCashboxPermissionsMutation();

  const [allCashboxes, setAllCashboxes] = useState(false);
  const [grants, setGrants] = useState({});

  // تعبئة الحالة من الاستجابة كل ما المودال يفتح أو البيانات تتحدث
  useEffect(() => {
    if (!isOpen || !permissionData) return;

    setAllCashboxes(Boolean(permissionData.allCashboxes));

    const map = {};
    (permissionData.permissions || []).forEach((grant) => {
      map[grant.cashboxId] = {
        canView: Boolean(grant.canView),
        canExecute: Boolean(grant.canExecute),
      };
    });
    setGrants(map);
  }, [isOpen, permissionData]);

  const cashboxes = cashboxesData || [];

  const grantedCount = useMemo(
    () => Object.values(grants).filter((g) => g.canView).length,
    [grants],
  );

  const setGrant = (cashboxId, patch) => {
    setGrants((prev) => {
      const current = prev[cashboxId] || emptyGrant;
      const next = { ...current, ...patch };

      // canExecute يستلزم canView
      if (next.canExecute) next.canView = true;
      // لو العرض اتقفل، التنفيذ لازم يتقفل
      if (!next.canView) next.canExecute = false;

      return { ...prev, [cashboxId]: next };
    });
  };

  const [pendingSave, setPendingSave] = useState(null);

  const handleSave = () => {
    if (!userId) return;

    const permissions = allCashboxes
      ? []
      : Object.entries(grants)
          .filter(([, g]) => g.canView || g.canExecute)
          .map(([cashboxId, g]) => ({
            cashboxId: Number(cashboxId),
            canView: Boolean(g.canView),
            canExecute: Boolean(g.canExecute),
          }));

    setPendingSave({
      userId,
      allCashboxes,
      revision: permissionData?.revision,
      permissions,
    });
  };

  const confirmSave = async (confirmationToken) => {
    if (!pendingSave) return;
    try {
      await replacePermissions({ ...pendingSave, confirmationToken }).unwrap();

      toast.success(t("تم حفظ صلاحيات الخزائن"));
      setPendingSave(null);
      onClose();
    } catch (err) {
      if (err?.status === 409) {
        toast.error(t("حدّثت الصلاحيات من مكان تاني — أعدنا التحميل"));
        refetch();
      } else if (err?.status === 403) {
        toast.error(t("مش مسموح لك بتعديل صلاحيات الخزائن"));
      } else {
        toast.error(err?.data?.detail || t("تعذر حفظ الصلاحيات"));
      }
    }
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("صلاحيات خزائن {0}", { 0: user?.userName || "" })}
    >
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-10 animate-pulse rounded-xl bg-ink-400/5"
            />
          ))}
        </div>
      ) : !inCurrentCompany ? (
        <div className="rounded-xl border border-amber-300/50 bg-amber-50 px-4 py-6 text-center text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {t("المستخدم ده مش مسند للشركة المختارة حاليا")} ({selectedCompany?.name || "—"}).{" "}
          {t("صلاحيات الخزائن بتتحدد لكل شركة. بدّل الشركة من القائمة لشركة المستخدم")}
          {userCompanies.length > 0 && <> ({userCompanies.map((c) => c.name).join("، ")})</>}
          {t("، أو أسنده للشركة الحالية الأول من تعديل المستخدم.")}
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-negative/25 bg-negative/[0.02] px-4 py-6 text-center text-sm text-negative">
          {t("تعذر تحميل صلاحيات الخزائن.")}
          <button
            type="button"
            onClick={refetch}
            className="me-2 font-medium underline"
          >
            {t("إعادة المحاولة")}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs leading-5 text-ink-400">
            {t("الصلاحيات على الشركة المختارة حاليًا، ومرتبطة بالمستخدم نفسه (مش بالسنة المالية). «تنفيذ» بيشمل «عرض» تلقائيًا. من غير أي منح، المستخدم مش هيشوف أي خزنة.")}
          </p>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-primary-400/20 bg-primary-400/5 p-3">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={allCashboxes}
              onChange={(e) => setAllCashboxes(e.target.checked)}
            />

            <span className="flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium text-ink-900">
                <ShieldCheck size={15} className="text-primary-500" />
                {t("كل الخزائن")}
              </span>
              <span className="mt-0.5 block text-[0.6875rem] text-ink-400">
                {t("يمنح كل خزائن الشركة الحالية والمستقبلية (صلاحية عرض وتنفيذ).")}
              </span>
            </span>
          </label>

          {!allCashboxes && (
            <div className="overflow-hidden rounded-xl border border-ink-400/10">
              <div className="flex items-center justify-between border-b border-ink-400/10 bg-ink-50 px-3 py-2 text-xs font-semibold text-ink-500">
                <span>{t("الخزنة")}</span>
                <span className="flex gap-6">
                  <span className="w-12 text-center">{t("عرض")}</span>
                  <span className="w-12 text-center">{t("تنفيذ")}</span>
                </span>
              </div>

              {isLoadingCashboxes ? (
                <div className="px-3 py-6 text-center text-sm text-ink-400">
                  {t("جاري تحميل الخزائن...")}
                </div>
              ) : cashboxes.length === 0 ? (
                <div className="px-3 py-6 text-center text-sm text-ink-400">
                  {t("لا توجد خزائن في هذه الشركة.")}
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto custom-scroll">
                  {asList(cashboxes).map((cashbox) => {
                    const grant = grants[cashbox.id] || emptyGrant;
                    return (
                      <div
                        key={cashbox.id}
                        className="flex items-center justify-between border-b border-ink-400/5 px-3 py-2 last:border-0"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-ink-900">
                            {cashbox.name}
                          </div>
                          <div className="text-[0.6875rem] text-ink-400">
                            {cashbox.currency}
                          </div>
                        </div>

                        <div className="flex shrink-0 gap-6">
                          <div className="flex w-12 justify-center">
                            <input
                              type="checkbox"
                              className="h-4 w-4"
                              checked={grant.canView}
                              onChange={(e) =>
                                setGrant(cashbox.id, {
                                  canView: e.target.checked,
                                })
                              }
                            />
                          </div>

                          <div className="flex w-12 justify-center">
                            <input
                              type="checkbox"
                              className="h-4 w-4"
                              checked={grant.canExecute}
                              onChange={(e) =>
                                setGrant(cashbox.id, {
                                  canExecute: e.target.checked,
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-ink-400/10 pt-4">
            <span className="text-xs text-ink-400">
              {allCashboxes
                ? t("كل الخزائن ممنوحة")
                : t("{0} خزنة ممنوحة عرض", { 0: grantedCount })}
            </span>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSaving}
              >
                {t("إلغاء")}
              </Button>

              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving || isFetching}
              >
                {isSaving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                {t("حفظ")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
    <StepUpDialog
      isOpen={Boolean(pendingSave)}
      onClose={() => setPendingSave(null)}
      action="user-cashbox-permissions.set"
      targetId={userId}
      title={t("تأكيد هوية المدير")}
      description={t("تغيير صلاحيات الخزائن لمستخدم إجراء حساس. أدخل اسم المستخدم وكلمة المرور للمتابعة.")}
      confirmLabel={t("تأكيد الحفظ")}
      onConfirmed={confirmSave}
    />
    </>
  );
}
