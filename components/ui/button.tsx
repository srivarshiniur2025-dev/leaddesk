import type { ComponentProps } from "react";
import { SpinnerIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

type ButtonVariant = "primary" | "cta" | "secondary" | "ghost";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  isLoading?: boolean;
  loadingText?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: cn(
    "ops-btn-primary min-h-11 px-5 py-2.5 text-white",
    "motion-safe:hover:-translate-y-0.5",
    "disabled:hover:translate-y-0 disabled:shadow-none",
  ),
  cta: cn(
    "ops-btn-cta min-h-12 w-full px-5 py-2.5 text-white",
    "motion-safe:hover:-translate-y-0.5",
    "disabled:hover:translate-y-0 disabled:shadow-none",
  ),
  secondary: cn(
    "min-h-11 border border-ops-line bg-ops-input px-3.5 py-2 text-ops-ink hover:bg-ops-alt",
    "disabled:hover:bg-ops-input",
  ),
  ghost: cn(
    "min-h-11 px-3.5 py-2 text-ops-secondary hover:bg-ops-alt hover:text-ops-ink",
  ),
};

export function Button({
  variant = "primary",
  isLoading = false,
  loadingText,
  disabled,
  type = "button",
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-[10px] text-[13px] font-semibold",
        "transition-[transform,background-color,box-shadow,filter] duration-200",
        "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_rgb(139_124_255_/_0.4)]",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
        "active:scale-[0.98]",
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {isLoading && <SpinnerIcon className="size-4 motion-safe:animate-spin" />}
      {isLoading && loadingText ? loadingText : children}
    </button>
  );
}
