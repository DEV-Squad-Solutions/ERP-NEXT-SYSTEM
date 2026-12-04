import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

import { t } from "../../i18n";

/**
 * Hook لطباعة قائمة الدخل
 */
export function useIncomeStatementPrint({
  title = t("قائمة الدخل"),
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

  return { printReport: print, printRef };
}
