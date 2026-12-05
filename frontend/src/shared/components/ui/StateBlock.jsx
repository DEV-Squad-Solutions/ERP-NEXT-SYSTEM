import { AlertCircle, Inbox } from "lucide-react";

import Button from "./Button";
import { t } from "../../../i18n";

/**
 * The two inline states every list screen needs, in one place.
 *
 * They used to be hand-rolled in each page (72 different dashed boxes), which
 * is why the same "no data" screen looked different from page to page.
 *
 * @param {{
 *   icon?: any,
 *   title: string,
 *   description?: string,
 *   children?: any,
 *   size?: "sm" | "md" | "lg",
 *   className?: string,
 * }} props
 */

const SIZES = {
  sm: "py-10",
  md: "py-14",
  lg: "py-20",
};

function Frame({ tone, icon: Icon, title, description, children, size, className }) {
  const isError = tone === "error";

  return (
    <div
      className={[
        "rounded-2xl border border-dashed px-6 text-center",
        isError
          ? "border-negative/25 bg-negative/[0.02]"
          : "border-ink-400/20 bg-ink-50/40 dark:border-white/10 dark:bg-white/[0.04]",
        SIZES[size] || SIZES.md,
        className,
      ].join(" ")}
    >
      {Icon && (
        <div
          className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full ${
            isError ? "bg-negative/10" : "bg-ink-400/5"
          }`}
        >
          <Icon
            size={26}
            strokeWidth={1.6}
            className={isError ? "text-negative/70" : "text-ink-400/50"}
          />
        </div>
      )}

      <p className="text-sm font-medium text-ink-900">{title}</p>

      {description && (
        <p className="mt-1 text-xs leading-6 text-ink-400">{description}</p>
      )}

      {children && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  icon = Inbox,
  title,
  description,
  children,
  size = "md",
  className = "",
}) {
  return (
    <Frame
      tone="empty"
      icon={icon}
      title={title}
      description={description}
      size={size}
      className={className}
    >
      {children}
    </Frame>
  );
}

export function ErrorState({
  icon = AlertCircle,
  title,
  description,
  children,
  onRetry,
  retryLabel = t("إعادة المحاولة"),
  size = "md",
  className = "",
}) {
  return (
    <Frame
      tone="error"
      icon={icon}
      title={title}
      description={description}
      size={size}
      className={className}
    >
      {children ||
        (onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {retryLabel}
          </Button>
        ))}
    </Frame>
  );
}

export default EmptyState;
