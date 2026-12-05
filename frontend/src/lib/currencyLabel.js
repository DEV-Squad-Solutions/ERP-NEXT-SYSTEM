/** "EGP" in English, "ج.م EGP" in Arabic - never "EGP EGP" when the symbol and the code are the same word. */
export function currencyLabel(symbols, currency) {
  if (!currency) return "";
  const sym = symbols?.[currency];
  return !sym || sym === currency ? currency : `${sym} ${currency}`;
}
