import type { ComponentProps } from "react";
import { SpinnerIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

type ButtonVariant = "primary" | "secondary";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  isLoading?: boolean;
  loadingText?: string;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: cn(
    "bg-ops-accent px-5 py-3 text-white shadow-none hover:bg-ops-accent-hover",
    "disabled:hover:bg-ops-accent",
  ),
  secondary: cn(
    "border border-ops-line bg-ops-surface px-3.5 py-2 text-ops-ink shadow-none hover:bg-ops-alt",
    "disabled:hover:bg-ops-surface",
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
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-semibold",
        "transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent",
        "disabled:cursor-not-allowed disabled:opacity-70",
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
