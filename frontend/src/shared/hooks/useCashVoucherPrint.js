import { useCallback, useEffect, useState } from "react";

import { usePrintDocument } from "../../shared/hooks/usePrintDocument";
import { t } from "../../i18n";

/**
 * Prints one cash voucher as its own sheet, the paper the cashier hands over.
 *
 * Same shape as useInvoicePrint: the voucher goes into state, the hidden
 * template renders it, and the print runs on the next render so the template is
 * in the DOM before react-to-print clones it.
 */
export function useCashVoucherPrint({ paper, orientation, margin } = {}) {
  const [voucherToPrint, setVoucherToPrint] = useState(null);

  const { printRef, print } = usePrintDocument({
    documentTitle: voucherToPrint
      ? t("سند-{0}", { 0: voucherToPrint.voucherNumber })
      : t("سند"),
    paper,
    orientation,
    margin,
    onAfterPrint: () => setVoucherToPrint(null),
  });

  useEffect(() => {
    if (voucherToPrint) {
      print();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voucherToPrint]);

  const printVoucher = useCallback((voucher) => {
    setVoucherToPrint(voucher);
  }, []);

  return { printVoucher, printRef, voucherToPrint };
}

export default useCashVoucherPrint;
