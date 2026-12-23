import type { ComponentProps } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

// Shared look for every text-like control. Invalid styling is driven by the
// aria-invalid attribute, so the visual state always matches what assistive
// technology announces.
const controlClasses = cn(
  "block min-h-11 w-full rounded-lg border border-ops-line bg-ops-input px-3.5 py-2.5 text-base text-ops-ink shadow-none sm:min-h-10 sm:text-sm",
  "placeholder:text-ops-placeholder",
  "transition-[border-color,box-shadow] duration-150",
  "focus:border-ops-focus focus:outline-none focus:shadow-[0_0_0_3px_rgb(139_124_255_/_0.4)]",
  "aria-[invalid=true]:border-ops-danger aria-[invalid=true]:focus:border-ops-danger aria-[invalid=true]:focus:shadow-[0_0_0_3px_rgb(251_113_133_/_0.28)]",
  "disabled:cursor-not-allowed disabled:bg-ops-alt disabled:text-ops-secondary",
);

// React 19 passes `ref` as a normal prop, so React Hook Form's `register()`
// ref reaches the DOM element without forwardRef.
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlClasses, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn(controlClasses, "min-h-20 resize-y", className)} {...props} />
  );
}

export function Select({
  className,
  children,
  ...props
}: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(controlClasses, "cursor-pointer appearance-none pr-10", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-[18px] -translate-y-1/2 text-ops-muted" />
    </div>
  );
}
