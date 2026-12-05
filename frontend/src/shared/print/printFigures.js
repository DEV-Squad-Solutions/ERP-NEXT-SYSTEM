/**
 * Figures must survive the printer.
 *
 * A money figure carries the Arabic thousands separator (U+066C) and the decimal
 * separator, both of which are line-break opportunities: on a narrow print column
 * "١٬٠٠٠" printed as "١٬٠٠" with a lonely "٠" under it. Wrapping the whole table in
 * `white-space: nowrap` is not an option - description columns need to wrap - so
 * only the short cells that hold a figure (optionally followed by a currency) are
 * frozen.
 */

const HAS_DIGIT = /[\d\u0660-\u0669\u06F0-\u06F9]/;
const MAX_FIGURE_LENGTH = 24;
const MAX_WORDS = 3;

/** True when the text is a short cell holding a figure, like "١٬٠٠٠" or "١٬٠٠٠ EGP" or "٥٠٠٫٠٠ ج.م". */
export function isFigureText(text) {
  const value = String(text ?? "").trim().replace(/\s+/g, " ");
  if (!value || value.length > MAX_FIGURE_LENGTH) return false;
  if (!HAS_DIGIT.test(value)) return false;
  return value.split(" ").length <= MAX_WORDS;
}

/** Freeze every figure cell inside `target` so no figure can break across two lines. */
export function freezeFigureCells(target) {
  if (!target || typeof target.querySelectorAll !== "function") return 0;
  let frozen = 0;
  target.querySelectorAll("td,th,span,strong,b,p,div,li").forEach((node) => {
    if (node.children.length > 0) return;
    if (!isFigureText(node.textContent)) return;
    node.style.whiteSpace = "nowrap";
    frozen += 1;
  });
  return frozen;
}
