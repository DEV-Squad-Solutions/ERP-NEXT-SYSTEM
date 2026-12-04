import { t } from "../../../i18n";

/**
 * Loading placeholder for list tables.
 *
 * Every screen used to build its own pulsing rows, with different row counts,
 * gaps and bar widths, so "loading" looked different on every page. One shape
 * here keeps it identical everywhere, and it is announced to screen readers
 * instead of being silent.
 *
 * @param {{
 *   rows?: number,
 *   columns?: number,
 *   header?: boolean,
 *   className?: string,
 * }} props
 */

const WIDTHS = ["w-28", "w-20", "w-24", "w-16", "w-32", "w-20", "w-16", "w-24"];

export default function TableSkeleton({
  rows = 6,
  columns = 4,
  header = true,
  className = "",
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`overflow-hidden rounded-2xl border border-ink-400/10 bg-white shadow-card ${className}`}
    >
      <span className="sr-only">{t("جاري التحميل...")}</span>

      {header && <div className="h-10 border-b border-ink-400/10 bg-ink-400/5" />}

      <div className="divide-y divide-ink-400/5">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="flex items-center gap-4 px-3 py-3">
            {Array.from({ length: columns }).map((_, colIndex) => (
              <div
                key={colIndex}
                className={`h-3.5 animate-pulse rounded bg-ink-400/10 ${
                  WIDTHS[colIndex % WIDTHS.length]
                }`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
