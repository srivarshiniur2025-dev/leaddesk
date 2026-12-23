"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/form-controls";
import { EyeIcon, EyeSlashIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";

type PasswordInputProps = Omit<ComponentProps<"input">, "type">;

/** A password field with a button that shows or hides what has been typed. */
export function PasswordInput({ className, id, disabled, ...props }: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeSlashIcon : EyeIcon;

  return (
    <div className="relative">
      <Input
        {...props}
        id={id}
        disabled={disabled}
        type={isVisible ? "text" : "password"}
        // Stops mobile keyboards from capitalising or "correcting" a visible password.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-12", className)}
      />
      <button
        type="button"
        onClick={() => setIsVisible((visible) => !visible)}
        disabled={disabled}
        aria-label="Show password"
        aria-pressed={isVisible}
        aria-controls={id}
        className={cn(
          "absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-lg text-ops-secondary",
          "transition-colors duration-150 hover:text-ops-ink",
          "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ops-accent",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        <Icon className="size-5" />
      </button>
    </div>
  );
}
