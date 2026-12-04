import { useState, useRef, useEffect, useCallback } from "react";

import { usePrintDocument } from "../../shared/hooks/usePrintDocument";
import { t } from "../../i18n";

/**
 * Hook موحّد لطباعة فاتورة واحدة من أي مكان (جدول أو صفحة تفاصيل)
 * بيرجع: printRef (يترّبط بالـ template المخفي)، invoiceToPrint (البيانات الحالية)، printInvoice (function تستدعيها بالفاتورة)
 *
 * الصفحة الافتراضية A4 طولي بهامش 12mm زي الأول بالظبط؛ الورق والمقاس
 * بيتحددوا من خدمة الطباعة المركزية مش من جوه القالب.
 */
export function useInvoicePrint({ paper, orientation, margin } = {}) {
  const [invoiceToPrint, setInvoiceToPrint] = useState(null);

  const { printRef, print } = usePrintDocument({
    documentTitle: invoiceToPrint
      ? t("فاتورة-{0}", { 0: invoiceToPrint.invoiceNumber })
      : t("فاتورة"),
    paper,
    orientation,
    margin,
    onAfterPrint: () => setInvoiceToPrint(null),
  });

  // لازم نستنى الـ state يترندر جوه الـ template المخفي الأول قبل ما نطبع فعليًا
  useEffect(() => {
    if (invoiceToPrint) {
      print();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceToPrint]);

  const printInvoice = useCallback((invoice) => {
    setInvoiceToPrint(invoice);
  }, []);

  return { printInvoice, printRef, invoiceToPrint };
}
