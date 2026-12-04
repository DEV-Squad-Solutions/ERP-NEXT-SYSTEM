import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

import { t } from "../../i18n";

/**
 * Hook لطباعة تقرير الأجور والمرتبات
 */
export function usePayrollReportPrint({
  title = t("تقرير الأجور والمرتبات"),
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
    margin: margin ?? "10mm",
  });

  return { printReport: print, printRef };
}
