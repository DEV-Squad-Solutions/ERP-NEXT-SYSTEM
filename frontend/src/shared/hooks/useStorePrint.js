import { useEffect, useState } from "react";

import { usePrintDocument } from "../../shared/hooks/usePrintDocument";

/**
 * طباعة بيانات مخزن واحد. القالب المخفي بيتعرض أول ما نضغط طباعة،
 * وبعد ما الـ DOM يتحدّث بنستدعي الطباعة.
 */
export function useStorePrint() {
  const [storeToPrint, setStoreToPrint] = useState(null);
  const [printCount, setPrintCount] = useState(0);

  const { printRef, print } = usePrintDocument({
    documentTitle: storeToPrint
      ? `store-${storeToPrint.code || storeToPrint.id}`
      : "store",
    paper: "a4",
    orientation: "portrait",
    margin: "12mm",
  });

  useEffect(() => {
    if (printCount > 0) print();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printCount]);

  const printStore = (store) => {
    setStoreToPrint(store);
    setPrintCount((n) => n + 1);
  };

  return { printStore, printRef, storeToPrint };
}
