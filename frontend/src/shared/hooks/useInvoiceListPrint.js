import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

import { t } from "../../i18n";

/**
 * Hook لطباعة قائمة فواتير (تقرير) - مختلف عن طباعة فاتورة واحدة
 */
export function useInvoiceListPrint({
  title = t("تقرير الفواتير"),
  paper,
  orientation,
  margin,
} = {}) {
  // الصفحة والورق والاتجاه والهوامش بتيجي من خدمة الطباعة المركزية،
  // وأي شاشة تقدر تعدّلها لما تستدعي الهوك.
  const { printRef, print } = usePrintDocument({
    documentTitle: title,
    paper: paper ?? "a4",
    orientation: orientation ?? "landscape",
    margin: margin ?? "12mm",
  });

  return { printList: print, printRef };
}
