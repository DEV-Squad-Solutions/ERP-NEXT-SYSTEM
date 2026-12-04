import React from "react";
import { AlertTriangle } from "lucide-react";

import { t } from "../../../../i18n";
export function InvoiceDetailsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 animate-pulse">
      <div className="h-28 rounded-xl border border-ink-400/20 bg-white" />
      <div className="h-40 rounded-xl border border-ink-400/20 bg-white" />
      <div className="h-64 rounded-xl border border-ink-400/20 bg-white" />
      <div className="h-32 rounded-xl border border-ink-400/20 bg-white" />
    </div>
  );
}

export function InvoiceDetailsError({ onRetry, onBack }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-ink-400/20 bg-white px-6 py-16 text-center">
      <AlertTriangle className="h-8 w-8 error-text" />
      <p className="font-semibold text-ink-900">{t("تعذر تحميل بيانات الفاتورة")}</p>
      <p className="text-sm text-ink-400">
        {t("قد تكون الفاتورة غير موجودة، أو حدثت مشكلة في الاتصال.")}
      </p>
      <div className="mt-2 flex gap-2">
        <button
          onClick={onBack}
          className="rounded-lg border border-ink-400/20 px-4 py-2 text-sm font-medium text-ink-600 hover:bg-ink-50"
        >
          {t("رجوع")}
        </button>
        <button
          onClick={onRetry}
          className="rounded-lg bg-primary-500 px-4 py-2 text-sm font-medium text-white hover:bg-primary-600"
        >
          {t("إعادة المحاولة")}
        </button>
      </div>
    </div>
  );
}
