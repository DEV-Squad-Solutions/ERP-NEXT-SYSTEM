import { useRef } from "react";
import { useReactToPrint } from "react-to-print";

import {
  DEFAULT_PAGE,
  applyPageRule,
  buildPageRule,
  clearPageRule,
} from "../print/printService";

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
    },
    onAfterPrint: () => {
      clearPageRule(undefined, ruleId.current);
      onAfterPrint?.();
    },
  });

  return { printRef, print };
}

export default usePrintDocument;
