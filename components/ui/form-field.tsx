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
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = cn(hintId, errorId) || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-ops-ink">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-ops-danger">
            *
          </span>
        )}
      </label>

      <div className="mt-1.5">
        {children({
          id,
          required,
          "aria-invalid": Boolean(error),
          "aria-describedby": describedBy,
        })}
      </div>

      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-ops-secondary">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          className="mt-1.5 flex items-start gap-1.5 text-sm text-ops-danger"
        >
          <ExclamationCircleIcon className="mt-px size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
