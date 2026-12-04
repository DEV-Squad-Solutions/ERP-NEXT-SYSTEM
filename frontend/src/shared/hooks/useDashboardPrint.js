import { usePrintPreview } from "../../shared/hooks/usePrintPreview";

import { t } from "../../i18n";

export function useDashboardPrint({
  title = t("تقرير لوحة التحكم"),
  paper,
  orientation,
  margin,
} = {}) {
  // الصفحة والورق والاتجاه والهوامش بتيجي من خدمة الطباعة المركزية،
  // وأي شاشة تقدر تعدّلها لما تستدعي الهوك.
  const preview = usePrintPreview({
    documentTitle: title,
    paper: paper ?? "a4",
    orientation: orientation ?? "landscape",
    margin: margin ?? "10mm",
  });

  // نفس المخرجات القديمة، وزيها الورق والاتجاه والهوامش عشان شاشة المعاينة.
  return {
    printDashboard: preview.print,
    printRef: preview.printRef,
    paper: preview.paper,
    setPaper: preview.setPaper,
    orientation: preview.orientation,
    setOrientation: preview.setOrientation,
    margin: preview.margin,
    setMargin: preview.setMargin,
  };
}

export default useDashboardPrint;
