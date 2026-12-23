import type { ReactNode } from "react";
import { ExclamationCircleIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

/** Accessibility attributes that link a control to its label, hint and error. */
export interface FieldControlProps {
  id: string;
  required: boolean;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  layout?: "stacked" | "inline";
  children: (controlProps: FieldControlProps) => ReactNode;
}

/**
 * Renders a label, the control, an optional hint and the field's error message.
 * The control is passed in as a render function so it receives the matching
 * id and aria attributes, whatever kind of control it is.
 */
export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  className,
  layout = "stacked",
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = cn(hintId, errorId) || undefined;

  return (
    <div
      className={cn(
        layout === "inline" && "md:grid md:grid-cols-[148px_minmax(0,1fr)] md:items-start md:gap-x-4",
        className,
      )}
    >
      <label
        htmlFor={id}
        className={cn(
          "block text-[13px] font-medium text-ops-ink",
          layout === "inline" && "md:pt-2.5",
        )}
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-[#e879f9]">
            *
          </span>
        )}
      </label>

      <div className={cn(layout === "inline" ? "mt-1.5 md:mt-0" : "mt-1.5")}>
        {children({
          id,
          required,
          "aria-invalid": Boolean(error),
          "aria-describedby": describedBy,
        })}
      </div>

      {hint && (
        <p
          id={hintId}
          className={cn(
            "mt-1.5 text-xs text-ops-secondary",
            layout === "inline" && "md:col-start-2",
          )}
        >
          {hint}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          className={cn(
            "mt-1.5 flex items-start gap-1.5 text-xs text-ops-danger",
            layout === "inline" && "md:col-start-2",
          )}
        >
          <ExclamationCircleIcon className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
