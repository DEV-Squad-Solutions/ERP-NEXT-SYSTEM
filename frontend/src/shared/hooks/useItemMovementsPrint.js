import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

import { t } from "../../i18n";

/**
 * هوك طباعة حركة الصنف — بنفس نمط useInvoiceListPrint
 * @param {{ title?: string }} options
 */
export function useItemMovementsPrint({
  title = t("حركة-صنف"),
  paper,
  orientation,
  margin,
} = {}) {
  // الصفحة والورق والاتجاه والهوامش بتيجي من خدمة الطباعة المركزية،
  // وأي شاشة تقدر تعدّلها لما تستدعي الهوك.
  const { printRef, print } = usePrintDocument({
    documentTitle: title,
    paper: paper ?? "a4",
    orientation: orientation ?? "portrait",
    margin: margin ?? "12mm",
  });

  return { printList: print, printRef };
}
