import { t } from "../../../i18n";

/**
 * One compact line under the print header that states the filters actually
 * applied, so a printed list still says what it covers once the filter panel is
 * hidden on paper. Invisible on screen; the values are already formatted by the
 * page that owns the filter state.
 */
/** Format an ISO date for the printed line in the active language. */
export const formatPrintDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export default function PrintFiltersLine({ items = [] }) {
  const parts = items.filter((item) => item && item.value !== "" && item.value != null);

  return (
    <p className="hidden text-[0.6875rem] leading-5 text-ink-600 print:mb-2 print:block" data-print-filters>
      {parts.length
        ? parts.map((item, index) => (
            <span key={item.label}>
              {index ? " · " : ""}
              {t(item.label)}: {item.value}
            </span>
          ))
        : t("كل السجلات (بدون فلاتر)")}
    </p>
  );
}
