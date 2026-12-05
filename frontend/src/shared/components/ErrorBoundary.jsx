import { Component } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

import StatePanel from "./ui/StatePanel";
import { t } from "../../i18n";

/**
 * Keeps a render failure inside the page it belongs to. Without it a single bad
 * response shape takes the whole screen down to a blank page, which is what a
 * user reads as "the program is broken" with nothing to act on.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // Keep the detail in the console for support; the screen stays readable.
    console.error("Page render failed", error, info?.componentStack);
  }

  retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <StatePanel
        tone="error"
        icon={AlertCircle}
        title={t("تعذر عرض هذه الصفحة")}
        description={t("حصلت مشكلة أثناء عرض البيانات. جرّب تاني، ولو المشكلة استمرت حدّث الصفحة.")}
      >
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={this.retry}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-500 px-5 py-2 text-sm font-semibold text-white hover:bg-primary-600"
          >
            <RefreshCw size={16} />
            {t("إعادة المحاولة")}
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl border border-ink-400/30 px-5 py-2 text-sm font-semibold"
          >
            {t("تحديث الصفحة")}
          </button>
        </div>
      </StatePanel>
    );
  }
}
