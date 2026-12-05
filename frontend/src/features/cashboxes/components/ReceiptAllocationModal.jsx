import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";

import Modal from "../../../shared/components/ui/Modal";
import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import InvoiceNumberLink from "../../../shared/components/InvoiceNumberLink";
import { formatDate } from "../../../lib/date";
import { asList } from "../../../lib/asList";
import { getAllocationState } from "../utils/allocationMath";

import { useGetInvoicesQuery } from "../../invoices/invoicesApi";
import {
  useGetCashVoucherAllocationsQuery,
  useAllocateCashVoucherMutation,
  useReverseCashVoucherAllocationMutation,
} from "../cashVouchersApi";

import { t } from "../../../i18n";
import { getLocale } from "../../../i18n";

const money = (value) =>
  Number(value ?? 0).toLocaleString(getLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const readError = (error) =>
  error?.data?.errors?.Lines?.[0] ||
  error?.data?.detail ||
  error?.data?.title ||
  t("تعذر تنفيذ العملية. حاول مرة أخرى.");

// تخصيص سند قبض على فواتير العميل.
// الشاشة بتقرأ التخصيصات الحالية من السيرفر (مصدر الحقيقة) وبتسمح بإضافة
// تخصيص جديد أو عكس تخصيص قائم. المبالغ كلها في نفس عملة السند.
export default function ReceiptAllocationModal({ isOpen, onClose, voucher }) {
  const voucherId = voucher?.id;
  const partnerId = voucher?.businessPartnerId;
  const currency = voucher?.currency;

  const { data, isLoading, isError, error } =
    useGetCashVoucherAllocationsQuery(voucherId, { skip: !isOpen || !voucherId });

  const { data: invoicesData, isLoading: invoicesLoading } = useGetInvoicesQuery(
    {
      partyId: partnerId || undefined,
      movementType: "sale",
      pageSize: 100,
    },
    { skip: !isOpen || !partnerId },
  );

  const [allocate, { isLoading: isAllocating }] = useAllocateCashVoucherMutation();
  const [reverse, { isLoading: isReversing }] =
    useReverseCashVoucherAllocationMutation();

  const [amounts, setAmounts] = useState({});
  const [busyInvoiceId, setBusyInvoiceId] = useState(null);

  useEffect(() => {
    if (!isOpen) setAmounts({});
  }, [isOpen]);

  const allocatedByInvoice = useMemo(() => {
    const map = new Map();
    asList(data?.lines).forEach((line) => map.set(line.invoiceId, line));
    return map;
  }, [data]);

  // الفواتير المعروضة: فواتير البيع اللي عليها متبقي في نفس عملة السند،
  // زائد أي فاتورة اتخصّص عليها السند بالفعل (حتى لو اتسددت بالكامل).
  const invoices = useMemo(() => {
    const list = asList(invoicesData?.items).filter(
      (invoice) =>
        invoice.currency === currency &&
        (Number(invoice.remainingAmount) > 0 || allocatedByInvoice.has(invoice.id)),
    );
    return list.sort((a, b) => b.id - a.id);
  }, [invoicesData, currency, allocatedByInvoice]);

  const unallocated = Number(data?.unallocatedAmount ?? voucher?.amount ?? 0);

  const remainingByInvoice = useMemo(() => {
    const map = {};
    invoices.forEach((invoice) => {
      map[invoice.id] = Number(invoice.remainingAmount ?? 0);
    });
    return map;
  }, [invoices]);

  const allocation = getAllocationState({
    amounts,
    unallocated,
    remainingByInvoice,
  });
  const { requested, remainingAfter, overVoucher } = allocation;
  const overInvoiceIds = new Set(allocation.overInvoice.map((line) => line.invoiceId));

  const handleSave = async () => {
    const lines = allocation.lines;

    if (!lines.length) {
      toast.error(t("أدخل مبلغًا لفاتورة واحدة على الأقل."));
      return;
    }

    try {
      await allocate({ id: voucherId, lines }).unwrap();
      toast.success(t("تم تخصيص السند على الفواتير."));
      setAmounts({});
    } catch (mutationError) {
      toast.error(readError(mutationError));
    }
  };

  const handleReverse = async (invoiceId) => {
    setBusyInvoiceId(invoiceId);
    try {
      await reverse({ id: voucherId, invoiceId }).unwrap();
      toast.success(t("تم عكس التخصيص ورجع المبلغ غير مخصص على السند."));
    } catch (mutationError) {
      toast.error(readError(mutationError));
    } finally {
      setBusyInvoiceId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("تخصيص سند القبض {0} على الفواتير", {
        0: voucher?.voucherNumber || "",
      })}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-ink-400/15 bg-ink-400/5 px-4 py-3 text-sm text-ink-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{voucher?.businessPartnerName || ""}</span>
            <span className="text-xs text-ink-400">
              {voucher?.voucherDate ? formatDate(voucher.voucherDate) : ""}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <div className="text-xs text-ink-400">{t("قيمة السند")}</div>
              <div className="whitespace-nowrap font-semibold tabular-nums text-ink-800">
                {money(data?.voucherAmount ?? voucher?.amount)} {currency || ""}
              </div>
            </div>
            <div>
              <div className="text-xs text-ink-400">{t("المخصص")}</div>
              <div className="whitespace-nowrap font-semibold tabular-nums text-ink-800">
                {money(data?.allocatedAmount)} {currency || ""}
              </div>
            </div>
            <div>
              <div className="text-xs text-ink-400">{t("غير مخصص")}</div>
              <div className="whitespace-nowrap font-semibold tabular-nums text-primary-600">
                {money(unallocated)} {currency || ""}
              </div>
            </div>
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-ink-500">
            <Loader2 size={14} className="animate-spin" />
            {t("جارٍ تحميل التخصيصات...")}
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {readError(error)}
          </div>
        )}

        {asList(data?.lines).length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-semibold text-ink-700">
              {t("مخصص بالفعل على")}
            </div>
            {asList(data.lines).map((line) => (
              <div
                key={line.invoicePaymentId || line.invoiceId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-400/15 px-3 py-2"
              >
                <div className="min-w-0">
                  <InvoiceNumberLink
                    invoiceId={line.invoiceId}
                    invoiceType="Sales"
                    invoiceNumber={line.invoiceNumber}
                    number={line.invoiceNumber}
                    className="text-sm font-semibold"
                  />
                  <div className="text-xs text-ink-400">
                    {t("مسدد")}: {money(line.invoicePaid)} · {t("متبقي")}:{" "}
                    {money(line.invoiceRemaining)}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="whitespace-nowrap font-semibold tabular-nums text-ink-800">
                    {money(line.amount)} {line.currency || currency || ""}
                  </span>
                  <button
                    type="button"
                    title={t("عكس التخصيص")}
                    disabled={isReversing || busyInvoiceId === line.invoiceId}
                    onClick={() => handleReverse(line.invoiceId)}
                    className="rounded-md p-1 text-ink-300 transition-all duration-150 hover:bg-amber-50 hover:text-amber-600 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busyInvoiceId === line.invoiceId ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Undo2 size={14} />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-sm font-semibold text-ink-700">
            {t("فواتير عليها متبقي")}
          </div>

          {invoicesLoading && (
            <div className="flex items-center gap-2 text-sm text-ink-500">
              <Loader2 size={14} className="animate-spin" />
              {t("جارٍ تحميل الفواتير...")}
            </div>
          )}

          {!invoicesLoading && invoices.length === 0 && (
            <div className="rounded-xl border border-ink-400/15 bg-ink-400/5 px-4 py-3 text-sm text-ink-600">
              {t("لا توجد فواتير عليها متبقي لهذا الطرف بعملة السند.")}
            </div>
          )}

          {invoices.map((invoice) => {
            const already = allocatedByInvoice.get(invoice.id);
            const remaining = Number(invoice.remainingAmount ?? 0);
            const value = amounts[invoice.id] ?? "";
            const tooMuch = overInvoiceIds.has(invoice.id);

            return (
              <div
                key={invoice.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-400/15 px-3 py-2"
              >
                <div className="min-w-0">
                  <InvoiceNumberLink
                    invoiceId={invoice.id}
                    invoiceType={invoice.invoiceType}
                    invoiceNumber={invoice.invoiceNumber}
                    number={invoice.invoiceNumber}
                    className="text-sm font-semibold"
                  />
                  <div className="text-xs text-ink-400">
                    {t("الإجمالي")}: {money(invoice.total)} · {t("مسدد")}:{" "}
                    {money(invoice.paidAmount)} · {t("متبقي")}:{" "}
                    {money(invoice.remainingAmount)}
                    {already ? ` · ${t("مخصص من السند")}: ${money(already.amount)}` : ""}
                  </div>
                </div>

                <div className="w-full shrink-0 sm:w-40">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={value}
                    disabled={remaining <= 0}
                    placeholder={remaining > 0 ? money(remaining) : "0"}
                    onChange={(event) =>
                      setAmounts((current) => ({
                        ...current,
                        [invoice.id]: event.target.value,
                      }))
                    }
                    className={tooMuch ? "border-red-400" : ""}
                  />
                  {tooMuch && (
                    <div className="mt-1 text-xs text-red-600">
                      {t("أكبر من المتبقي على الفاتورة ({0})", {
                        0: money(remaining),
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-400/15 bg-ink-400/5 px-4 py-3 text-sm">
          <span className="text-ink-500">{t("إجمالي المطلوب تخصيصه الآن")}</span>
          <span
            className={`whitespace-nowrap font-semibold tabular-nums ${
              overVoucher || remainingAfter < 0 ? "text-red-600" : "text-ink-800"
            }`}
          >
            {money(requested)} {currency || ""}
          </span>
        </div>

        {overVoucher && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {t("المبلغ المطلوب أكبر من المتبقي غير المخصص على السند ({0}).", {
              0: money(unallocated),
            })}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("إغلاق")}
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isAllocating || overVoucher || requested <= 0}
          >
            {isAllocating ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <ArrowLeftRight size={14} />
            )}
            {t("تخصيص")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
