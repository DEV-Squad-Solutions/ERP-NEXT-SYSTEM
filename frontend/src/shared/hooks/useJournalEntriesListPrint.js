import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

import { t } from "../../i18n";

/**
 * Hook لطباعة قائمة قيود اليومية كتقرير
 */
export function useJournalEntriesListPrint({
  title = t("تقرير قيود اليومية"),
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
    margin: margin ?? "8mm",
  });

  return { printList: print, printRef };
}
