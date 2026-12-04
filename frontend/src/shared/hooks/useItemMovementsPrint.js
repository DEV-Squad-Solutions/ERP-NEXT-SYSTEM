import { usePrintPreview } from "../../shared/hooks/usePrintPreview";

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
  const preview = usePrintPreview({
    documentTitle: title,
    paper: paper ?? "a4",
    orientation: orientation ?? "portrait",
    margin: margin ?? "12mm",
  });

  // نفس المخرجات القديمة، وزيها الورق والاتجاه والهوامش عشان شاشة المعاينة.
  return {
    printList: preview.print,
    printRef: preview.printRef,
    paper: preview.paper,
    setPaper: preview.setPaper,
    orientation: preview.orientation,
    setOrientation: preview.setOrientation,
    margin: preview.margin,
    setMargin: preview.setMargin,
  };
}
