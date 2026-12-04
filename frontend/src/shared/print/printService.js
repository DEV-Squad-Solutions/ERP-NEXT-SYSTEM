/**
 * Central print geometry.
 *
 * Before this file every print template declared its own page box: the invoice
 * capped itself at 210mm, the payroll list hardcoded 297mm, the partner
 * statement declared "@page size A4 landscape" inline, and the stylesheet also
 * declared "@page margin 12mm". Two templates on one page fought over the page
 * box and none of them could print A5, A3 or a thermal roll.
 *
 * One place now knows paper sizes, orientation and margins, and injects the
 * @page rule for the document being printed.
 */

export const PAPER_SIZES = {
  a4: { label: "A4", width: "210mm", height: "297mm" },
  a5: { label: "A5", width: "148mm", height: "210mm" },
  a3: { label: "A3", width: "297mm", height: "420mm" },
  thermal80: { label: "80mm", width: "80mm", height: null },
  thermal58: { label: "58mm", width: "58mm", height: null },
};

export const ORIENTATIONS = ["portrait", "landscape"];

export const DEFAULT_PAGE = {
  paper: "a4",
  orientation: "portrait",
  margin: "12mm",
};

export const PAGE_RULE_STYLE_ID = "print-page-rule";

export function resolvePaper(paper) {
  return PAPER_SIZES[paper] || PAPER_SIZES[DEFAULT_PAGE.paper];
}

export function isRollPaper(paper) {
  return resolvePaper(paper).height === null;
}

/** The value that goes inside `@page { size: ... }`. */
export function pageSizeValue({ paper, orientation } = {}) {
  const size = resolvePaper(paper);
  const landscape = orientation === "landscape";

  // Continuous roll (thermal): only the width is meaningful.
  if (!size.height) return size.width;

  return landscape ? `${size.height} ${size.width}` : `${size.width} ${size.height}`;
}

export function buildPageRule(options = {}) {
  const paper = options.paper ?? DEFAULT_PAGE.paper;
  const orientation = ORIENTATIONS.includes(options.orientation)
    ? options.orientation
    : DEFAULT_PAGE.orientation;
  const margin =
    typeof options.margin === "string" && options.margin.trim()
      ? options.margin.trim()
      : DEFAULT_PAGE.margin;

  return `@page { size: ${pageSizeValue({ paper, orientation })}; margin: ${margin}; }`;
}

/** Inject or update the single print rule element. Returns the element. */
export function applyPageRule(rule, doc, id = PAGE_RULE_STYLE_ID) {
  const target = doc || (typeof document === "undefined" ? null : document);
  if (!target) return null;

  let element = target.getElementById(id);

  if (!element) {
    element = target.createElement("style");
    element.id = id;
    target.head.appendChild(element);
  }

  element.textContent = rule;
  return element;
}

export function clearPageRule(doc, id = PAGE_RULE_STYLE_ID) {
  const target = doc || (typeof document === "undefined" ? null : document);
  const element = target?.getElementById(id);
  if (element) element.remove();
}

/**
 * The sheet the preview shows, in millimetres: the same box the printer will
 * use, so what the user sees is the page they are about to print.
 * Roll paper (thermal) has no fixed height, so the preview gets a tall strip.
 */
export function previewSheet({ paper, orientation } = {}) {
  const size = resolvePaper(paper);
  const landscape = orientation === "landscape";

  if (!size.height) {
    return { width: size.width, height: "160mm", roll: true };
  }

  return landscape
    ? { width: size.height, height: size.width, roll: false }
    : { width: size.width, height: size.height, roll: false };
}

/** Margin presets offered in the preview. */
export const MARGIN_PRESETS = ["8mm", "12mm", "20mm"];
