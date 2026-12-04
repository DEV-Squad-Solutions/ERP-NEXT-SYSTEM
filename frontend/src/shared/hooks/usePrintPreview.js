import { useState } from "react";

import { DEFAULT_PAGE } from "../print/printService";
import { usePrintDocument } from "./usePrintDocument";

/**
 * Print with a page the user can see and change first.
 *
 * Same ref and same print call as usePrintDocument, plus the three choices the
 * preview offers: paper, orientation and margin. A document hook passes its own
 * defaults, so a screen that never opens the preview still prints on the right
 * page, and a screen that does gets live state to drive the controls.
 */
export function usePrintPreview({
  documentTitle,
  paper = DEFAULT_PAGE.paper,
  orientation = DEFAULT_PAGE.orientation,
  margin = DEFAULT_PAGE.margin,
  onAfterPrint,
} = {}) {
  const [paperChoice, setPaper] = useState(paper);
  const [orientationChoice, setOrientation] = useState(orientation);
  const [marginChoice, setMargin] = useState(margin);

  const { printRef, print } = usePrintDocument({
    documentTitle,
    paper: paperChoice,
    orientation: orientationChoice,
    margin: marginChoice,
    onAfterPrint,
  });

  return {
    printRef,
    print,
    paper: paperChoice,
    setPaper,
    orientation: orientationChoice,
    setOrientation,
    margin: marginChoice,
    setMargin,
  };
}

export default usePrintPreview;
