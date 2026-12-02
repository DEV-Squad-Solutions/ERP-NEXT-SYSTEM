import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import PrintButton from "../ui/PrintButton";

/**
 * Print button for the current screen, shown as a small icon in the top bar toolbar, next to the language and theme buttons.
 * Screens that already ship their own print button/template (a printer icon inside the page) keep
 * it untouched: this bar hides itself there.
 */
export default function PagePrintBar({ mainRef, pathname }) {
  const [ownPrint, setOwnPrint] = useState(true);
  const [slot, setSlot] = useState(null);

  useEffect(() => {
    setSlot(document.getElementById("page-print-slot"));
  }, [pathname]);

  useEffect(() => {
    const root = mainRef?.current;
    if (!root) return undefined;
    const check = () =>
      setOwnPrint(!!root.querySelector("svg.lucide-printer:not([data-generic-print])"));
    setOwnPrint(true);
    const timer = setTimeout(check, 400);
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      check();
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [mainRef, pathname]);

  if (ownPrint) return null;
  // Compact icon in the top bar (no row of its own); falls back to the old bar only if the top bar slot is missing.
  if (slot) return createPortal(<PrintButton compact />, slot);
  return (
    <div className="mb-3 flex justify-end print:hidden" data-page-print-bar>
      <PrintButton />
    </div>
  );
}
