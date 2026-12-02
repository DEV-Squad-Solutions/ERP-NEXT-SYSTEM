import { Printer } from "lucide-react";

import Button from "./Button";
import { t } from "../../../i18n";
import { printPage } from "../../../lib/native";

/**
 * Toolbar button that prints the current screen only (sidebar, top bar and other chrome are hidden by
 * the print stylesheet; the company / title / date / user header comes from PrintHeader).
 */
export default function PrintButton({ className = "", compact = false }) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={() => printPage()}
        title={t("طباعة الصفحة")}
        aria-label={t("طباعة الصفحة")}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 transition-colors hover:border-primary-400/50 hover:bg-primary-500/[0.06] hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:border-white/10 dark:bg-ink-900 dark:text-ink-200 print:hidden ${className}`}
      >
        <Printer size={17} aria-hidden="true" data-generic-print />
      </button>
    );
  }
  return (
    <Button
      variant="outline"
      onClick={() => printPage()}
      title={t("طباعة الصفحة")}
      aria-label={t("طباعة الصفحة")}
      className={`print:hidden ${className}`}
    >
      <Printer size={16} aria-hidden="true" data-generic-print />
      {t("طباعة")}
    </Button>
  );
}
