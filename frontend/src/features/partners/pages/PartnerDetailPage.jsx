import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Pencil,
  Trash2,
  Warehouse,
  Package,
  Star,
} from "lucide-react";
import { useState } from "react";

import { useGetPartyByIdQuery, useDeletePartyMutation } from "../partiesApi";

import Button from "../../../shared/components/ui/Button";
import EditPartyModal from "../components/EditPartyModal";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";
export default function PartnerDetailPage() {
  const { partnerId } = useParams();
  const navigate = useNavigate();

  const [editingParty, setEditingParty] = useState(null);

  const { data: party, isLoading, isError } = useGetPartyByIdQuery(partnerId);

  const [deleteParty] = useDeletePartyMutation();

  const handleDelete = () => {
    if (!party) return;

    toast(t("حذف \"{0}\"؟", { 0: party.name }), {
      description: t("الإجراء ده لا يمكن التراجع عنه"),

      action: {
        label: t("تأكيد الحذف"),

        onClick: async () => {
          try {
            await deleteParty(party.id).unwrap();

            toast.success(t("تم الحذف بنجاح"));

            navigate("/dashboard/partners");
          } catch {
            toast.error(t("حصل خطأ أثناء الحذف، حاول تاني"));
          }
        },
      },

      cancel: {
        label: t("إلغاء"),
      },

      duration: 6000,
    });
  };

  /**
   * الانتقال إلى صفحة مخزن العبوات.
   *
   * مهم:
   * نرسل partnerId وليس storeId.
   *
   * الصفحة نفسها مسؤولة عن:
   * - عرض المخزن إن وجد
   * - إنشاء مخزن إن لم يوجد
   * - تعديل المخزن
   * - إدارة الحاويات
   */
  const openContainerStore = () => {
    if (!party?.id) {
      toast.error(t("تعذر تحديد الشريك"));
      return;
    }

    navigate(`/dashboard/stores/containers/${party.id}`);
  };

  if (isLoading) {
    return <div className="p-6 text-ink-400">{t("جاري التحميل...")}</div>;
  }

  if (isError || !party) {
    return (
      <div className="p-6 error-text">{t("تعذر تحميل بيانات العميل/المورد")}</div>
    );
  }

  return (
    <div className="animate-fadeUp space-y-6">
      {/* Back */}
      <button
        onClick={() => navigate("/dashboard/partners")}
        className="flex items-center gap-1.5 text-sm text-emerald-700 hover:underline"
      >
        <ArrowRight size={14} />
        {t("رجوع للقائمة")}
      </button>

      {/* =========================
          Partner Information
      ========================= */}

      <div className="rounded-xl border border-ink-400/20 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between mb-6">
          <div>
            <span className="font-mono text-xs text-ink-400">{party.code}</span>

            <h1 className="flex items-center gap-2 text-xl font-bold text-ink-900 mt-1">
              {party.special && (
                <Star
                  size={18}
                  className="shrink-0 fill-amber-500 text-amber-500"
                />
              )}
              {party.name}
            </h1>

            <div className="flex items-center gap-2 mt-2">
              <span
                className={
                  party.isActive
                    ? "inline-block text-emerald-700 text-xs font-semibold bg-emerald-700/10 px-2 py-0.5 rounded-full"
                    : "inline-block text-red-500 text-xs font-semibold bg-red-500/10 px-2 py-0.5 rounded-full"
                }
              >
                {party.isActive ? t("نشط") : t("غير نشط")}
              </span>

              <span
                className={
                  party.special
                    ? "inline-block text-amber-600 text-xs font-semibold bg-amber-500/10 px-2 py-0.5 rounded-full"
                    : "inline-block text-ink-400 text-xs font-semibold bg-ink-400/10 px-2 py-0.5 rounded-full"
                }
              >
                {party.special ? t("شريك خاص") : t("شريك عادي")}
              </span>
            </div>
          </div>

          {/* Actions */}

          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setEditingParty(party)}>
              <Pencil size={14} />
              {t("تعديل")}
            </Button>

            <Button variant="outline" onClick={handleDelete}>
              <Trash2 size={14} className="error-text" />
              {t("حذف")}
            </Button>
          </div>
        </div>

        {/* Partner Data */}

        <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
          <Field label={t("رقم الهاتف")} value={party.phoneNumber} />

          <Field label={t("الإيميل")} value={party.email} />

          <Field label={t("العنوان")} value={party.address} />

          <Field label={t("الرقم الضريبي")} value={party.taxNumber} />

          <Field label={t("العملة")} value={party.currency} />

          <Field
            label={t("حد الائتمان")}
            value={
              party.creditLimit != null
                ? party.creditLimit.toLocaleString(getLocale(), { maximumFractionDigits: 2 })
                : null
            }
          />
        </div>
      </div>

      {/* =========================
          Container Store
      ========================= */}

      <div className="rounded-xl border border-ink-400/20 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-700/10 text-emerald-700">
              <Warehouse size={20} />
            </div>

            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-900">{t("مخزن العبوات")}</h3>

              {party.containerStore ? (
                <>
                  <p className="text-sm text-ink-700 mt-1">
                    {party.containerStore.name}
                  </p>

                  {party.containerStore.address && (
                    <p className="text-xs text-ink-400 mt-1">
                      {party.containerStore.address}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm text-ink-500 mt-1">
                    {t("لا يوجد مخزن عبوات مرتبط حاليًا.")}
                  </p>

                  <p className="text-xs text-ink-400 mt-1">
                    {t("يمكنك إنشاء المخزن وربط الحاويات من صفحة المخزن.")}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* سواء يوجد مخزن أو لا، ندخل نفس الصفحة */}

          <Button variant="outline" onClick={openContainerStore} className="w-full shrink-0 sm:w-auto">
            <Warehouse size={14} />

            {party.containerStore ? t("تفاصيل المخزن") : t("إدارة مخزن العبوات")}
          </Button>
        </div>
      </div>

      {/* =========================
          Containers
      ========================= */}

      {party.containers?.length > 0 && (
        <div className="rounded-xl border border-ink-400/20 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-ink-400/10">
            <div className="flex items-center gap-2">
              <Package size={16} className="text-emerald-700" />

              <h3 className="text-sm font-bold text-ink-900">
                {t("الحاويات المخصصة")}
              </h3>

              <span className="text-xs text-ink-400">
                ({party.containers.length})
              </span>
            </div>

            <Button
              variant="ghost"
              onClick={openContainerStore}
              className="text-xs"
            >
              {t("إدارة الحاويات")}
            </Button>
          </div>

          <div className="overflow-x-auto"><table className="cards-on-phone w-full text-start">
            <thead>
              <tr className="bg-ink-400/5 text-xs text-ink-400">
                <th className="py-2 px-4 font-medium">{t("الكود")}</th>

                <th className="py-2 px-4 font-medium">{t("الاسم")}</th>

                <th className="py-2 px-4 font-medium">{t("الحالة")}</th>
              </tr>
            </thead>

            <tbody>
              {party.containers.map((container) => (
                <tr key={container.id} className="border-t border-ink-400/10">
                  <td data-label={t("الكود")} className="py-2 px-4 font-mono text-xs text-ink-400">
                    {container.code}
                  </td>

                  <td data-label={t("الاسم")} className="py-2 px-4 text-ink-700">{container.name}</td>

                  <td data-label={t("الحالة")} className="py-2 px-4">
                    <span
                      className={
                        container.isActive
                          ? "text-emerald-700 text-xs font-semibold"
                          : "text-red-500 text-xs font-semibold"
                      }
                    >
                      {container.isActive ? t("نشط") : t("غير نشط")}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      {/* =========================
          Edit Partner
      ========================= */}

      <EditPartyModal
        isOpen={!!editingParty}
        party={editingParty}
        onClose={() => setEditingParty(null)}
      />
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-ink-400 mb-1">{label}</p>

      <p className="text-sm text-ink-900 [overflow-wrap:anywhere]">{value || "—"}</p>
    </div>
  );
}
