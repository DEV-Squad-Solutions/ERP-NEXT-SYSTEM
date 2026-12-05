// حساب تخصيص سند القبض على الفواتير — منطق خالص بدون React،
// عشان يتختبر لوحده (شوف allocationMath.test.js).
//
// القواعد (نفس قواعد السيرفر في InvoiceReceiptAllocationService):
// - التخصيص بمبلغ موجب فقط.
// - إجمالي المطلوب ما يزيدش عن المتبقي غير المخصص على السند.
// - مبلغ الفاتورة الواحدة ما يزيدش عن المتبقي عليها.

export const toAmount = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** تحويل خريطة {invoiceId: "مبلغ"} لأسطر تخصيص جاهزة للإرسال. */
export const buildAllocationLines = (amounts = {}) =>
  Object.entries(amounts)
    .map(([invoiceId, value]) => ({
      invoiceId: Number(invoiceId),
      amount: toAmount(value),
    }))
    .filter((line) => Number.isFinite(line.invoiceId) && line.amount > 0);

/** إجمالي المطلوب تخصيصه الآن. */
export const sumRequested = (amounts = {}) =>
  buildAllocationLines(amounts).reduce((sum, line) => sum + line.amount, 0);

/**
 * حالة التخصيص قبل الحفظ:
 * overVoucher  — المطلوب أكبر من المتبقي غير المخصص على السند
 * overInvoice  — فاتورة واحدة مطلوب لها أكثر من المتبقي عليها
 * canSave      — فيه سطر واحد على الأقل وصفر مخالفات
 */
export const getAllocationState = ({
  amounts = {},
  unallocated = 0,
  remainingByInvoice = {},
} = {}) => {
  const lines = buildAllocationLines(amounts);
  const requested = lines.reduce((sum, line) => sum + line.amount, 0);
  const unallocatedNumber = Number(unallocated) || 0;

  const overInvoice = lines.filter(
    (line) => line.amount > (Number(remainingByInvoice[line.invoiceId]) || 0),
  );
  const overVoucher = requested > unallocatedNumber + 1e-9;

  return {
    lines,
    requested,
    unallocated: unallocatedNumber,
    remainingAfter: unallocatedNumber - requested,
    overVoucher,
    overInvoice,
    canSave: lines.length > 0 && !overVoucher && overInvoice.length === 0,
  };
};
