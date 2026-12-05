import { useRef } from "react";
import { useReactToPrint } from "react-to-print";

import { getDir, t } from "../../i18n";
import {
  DEFAULT_PAGE,
  applyPageRule,
  buildPageRule,
  clearPageRule,
} from "../print/printService";
import { freezeFigureCells } from "../print/printFigures";

/**
 * One print hook for every document.
 *
 * Screens used to wrap react-to-print themselves, each with its own ref,
 * document title and page box. This owns the shared parts: the ref the hidden
 * template attaches to, the document title, and the @page rule for the paper
 * being printed (which is removed again after printing so it cannot leak into
 * the next document).
 *
 * @param {{
 *   documentTitle?: string,
 *   paper?: keyof typeof PAPER_SIZES,
 *   orientation?: "portrait" | "landscape",
 *   margin?: string,
 *   onAfterPrint?: () => void,
 * }} options
 */
/**
 * The developer line every printed document ends with. The preview dialog
 * renders it as part of the sheet; documents printed without the preview get
 * it appended to the print target just before printing and removed after, so
 * it is on the paper and never in the live page.
 */
function addDevFooter(target) {
  if (!target || target.querySelector("[data-print-dev-footer]")) return;
  const footer = document.createElement("div");
  footer.setAttribute("data-print-dev-footer", "");
  footer.setAttribute("dir", getDir());
  footer.style.cssText =
    "margin-top:14px;padding-top:6px;border-top:1px solid #C9D3CD;display:flex;justify-content:space-between;font-size:9px;color:#6F7C75;font-family:'Cairo','Tajawal',sans-serif";
  footer.innerHTML = `<span>${t("تم التطوير بواسطة DevSquad Solutions")}</span><span>devsquad.solutions</span>`;
  target.appendChild(footer);
}

function removeDevFooter(target) {
  if (!target) return;
  target.querySelectorAll("[data-print-dev-footer]").forEach((node) => node.remove());
}

export function usePrintDocument({
  documentTitle,
  paper = DEFAULT_PAGE.paper,
  orientation = DEFAULT_PAGE.orientation,
  margin = DEFAULT_PAGE.margin,
  onAfterPrint,
} = {}) {
  const printRef = useRef(null);
  const ruleId = useRef(`print-page-${Math.random().toString(36).slice(2, 9)}`);

  const print = useReactToPrint({
    contentRef: printRef,
    documentTitle,
    // react-to-print awaits this callback (its contract is `() => Promise<void>`),
    // so it has to be async: a plain function made the print call throw
    // "cannot read properties of undefined (reading 'then')" and nothing printed.
    onBeforePrint: async () => {
      applyPageRule(buildPageRule({ paper, orientation, margin }), undefined, ruleId.current);
      addDevFooter(printRef.current);
      freezeFigureCells(printRef.current);
    },
    onAfterPrint: () => {
      removeDevFooter(printRef.current);
      clearPageRule(undefined, ruleId.current);
      onAfterPrint?.();
    },
  });

  return { printRef, print };
}

export default usePrintDocument;
