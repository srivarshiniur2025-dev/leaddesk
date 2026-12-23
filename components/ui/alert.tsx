import type { ReactNode } from "react";
import { CheckCircleIcon, ExclamationCircleIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

type AlertVariant = "success" | "error";

interface AlertProps {
  variant: AlertVariant;
  title: string;
  children?: ReactNode;
  className?: string;
}

const variantStyles: Record<AlertVariant, { container: string; icon: string }> = {
  success: {
    container: "border-ops-success/20 bg-ops-success-bg text-ops-success",
    icon: "text-ops-success",
  },
  error: {
    container: "border-ops-danger/20 bg-ops-danger-bg text-ops-danger",
    icon: "text-ops-danger",
  },
};

/**
 * A message box that screen readers announce when it appears.
 * Errors use role="alert" (announced immediately); success uses role="status"
 * (announced politely, without interrupting).
 */
export function Alert({ variant, title, children, className }: AlertProps) {
  const styles = variantStyles[variant];
  const Icon = variant === "success" ? CheckCircleIcon : ExclamationCircleIcon;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-4", styles.container, className)}
    >
      <Icon className={cn("size-5 shrink-0", styles.icon)} />
      <div className="text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </div>
  );
}
