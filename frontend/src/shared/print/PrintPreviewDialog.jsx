import { useState } from "react";
import { Printer } from "lucide-react";

import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import { t } from "../../i18n";
import { MARGIN_PRESETS, PAPER_SIZES, previewSheet } from "./printService";
import PrintDevFooter from "../components/print/PrintDevFooter";

const ZOOMS = [0.5, 0.75, 1];

/**
 * Show the page before it goes to the printer.
 *
 * The sheet is drawn at the real paper size and only scaled on screen, so the
 * user sees the page they are about to print and can change paper, orientation
 * and margins. The template passed as children is the print target: it carries
 * the print ref, so what is previewed is exactly what is printed.
 */
export default function PrintPreviewDialog({
  isOpen,
  onClose,
  onPrint,
  paper,
  onPaperChange,
  orientation,
  onOrientationChange,
  margin,
  onMarginChange,
  printRef,
  scopeNote,
  extraControls,
  children,
}) {
  const [zoom, setZoom] = useState(0.75);

  const sheet = previewSheet({ paper, orientation });

  const controlClass =
    "h-9 rounded-lg border border-ink-400/25 bg-white px-2 text-sm text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 dark:border-dark-border dark:bg-ink-900 dark:text-ink-100";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("معاينة الطباعة")}
      size="xl"
    >
      <div className="flex flex-col gap-4 p-4">
        {/* PAGE CONTROLS */}

        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-ink-200/80 bg-ink-400/[0.04] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
          <Field label={t("حجم الورق")}>
            <select
              value={paper}
              onChange={(event) => onPaperChange(event.target.value)}
              className={controlClass}
            >
              {Object.entries(PAPER_SIZES).map(([key, size]) => (
                <option key={key} value={key}>
                  {size.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t("اتجاه الورق")}>
            <div className="flex overflow-hidden rounded-lg border border-ink-400/25 dark:border-dark-border">
              {["portrait", "landscape"].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={orientation === value}
                  onClick={() => onOrientationChange(value)}
                  className={[
                    "h-9 px-3 text-sm transition-colors",
                    orientation === value
                      ? "bg-primary-500 text-white dark:bg-primary-400"
                      : "bg-white text-ink-600 hover:bg-ink-400/5 dark:bg-ink-900 dark:text-ink-300 dark:hover:bg-white/[0.06]",
                  ].join(" ")}
                >
                  {value === "portrait" ? t("طولي") : t("عرضي")}
                </button>
              ))}
            </div>
          </Field>

          <Field label={t("الهوامش")}>
            <select
              value={margin}
              onChange={(event) => onMarginChange(event.target.value)}
              className={controlClass}
            >
              {MARGIN_PRESETS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t("تكبير")}>
            <select
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
              className={controlClass}
            >
              {ZOOMS.map((value) => (
                <option key={value} value={value}>
                  {Math.round(value * 100)}%
                </option>
              ))}
            </select>
          </Field>

          {extraControls}

          <p className="ms-auto max-w-[16rem] text-xs text-ink-500 dark:text-ink-400">
            {t("المعاينة تقريبية، وعدد الصفحات النهائي يظهر في نافذة الطباعة")}
          </p>
        </div>

        {/* THE SHEET: real paper size, the page margin as padding, and only
            the scale changes on screen so the preview shows the printed box */}

        <div className="max-h-[55vh] overflow-auto rounded-xl bg-ink-400/10 p-4 dark:bg-black/30">
          <div
            className="relative mx-auto"
            style={{
              width: `calc(${sheet.width} * ${zoom})`,
              height: `calc(${sheet.height} * ${zoom})`,
            }}
          >
            <div
              className="absolute top-0 left-1/2 overflow-hidden bg-white shadow-[0_10px_40px_rgba(15,23,42,0.18)]"
              style={{
                width: sheet.width,
                height: sheet.height,
                padding: margin,
                transform: `translateX(-50%) scale(${zoom})`,
                transformOrigin: "top center",
              }}
            >
              {/* the print ref sits here, unstyled: the printed clone is the
                  template alone, without the preview sizing or margin */}
              <div ref={printRef}>
                {children}
                <PrintDevFooter />
              </div>
            </div>
          </div>
        </div>

        {/* ACTIONS */}

        <div className="flex items-center justify-end gap-2">
          {scopeNote ? (
            <p className="me-auto text-xs font-medium text-ink-500 dark:text-ink-400">
              {scopeNote}
            </p>
          ) : null}
          <Button variant="ghost" onClick={onClose}>
            {t("إلغاء")}
          </Button>
          <Button onClick={onPrint}>
            <Printer size={16} aria-hidden="true" />
            {t("طباعة")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-500 dark:text-ink-400">
        {label}
      </span>
      {children}
    </label>
  );
}
