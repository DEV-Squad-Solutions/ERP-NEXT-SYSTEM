import { Printer } from "lucide-react";

import { t } from "../../../i18n";
import { printPage } from "../../../lib/native";

/**
 * The one print button of the app: a small rounded-square icon button (grey printer, no text).
 * Without `onClick` it prints the current screen (sidebar, top bar and other chrome are hidden by the print
 * stylesheet; the company / title / date / user header comes from PrintHeader) and carries the
 * `data-generic-print` marker so PagePrintBar knows it is the generic one. Pages that ship their own print
 * template pass `onClick` and place it inline in their header action area.
 */
export default function PrintButton({
  onClick,
  disabled = false,
  title,
  className = "",
  compact: _compact = true,
  loading = false,
}) {
  const label = title || t("طباعة الصفحة");
  const own = typeof onClick === "function";
  return (
    <button
      type="button"
      onClick={own ? onClick : () => printPage()}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 transition-colors hover:border-primary-400/50 hover:bg-primary-500/[0.06] hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-ink-900 dark:text-ink-200 print:hidden ${className}`}
    >
      <Printer
        size={17}
        aria-hidden="true"
        className={loading ? "animate-pulse" : ""}
        {...(own ? {} : { "data-generic-print": true })}
      />
    </button>
  );
}
