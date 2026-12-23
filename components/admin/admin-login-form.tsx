"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { PasswordInput } from "@/components/ui/password-input";
import { loginAdmin } from "@/lib/api-client/auth";
import { ADMIN_HOME_PATH } from "@/lib/auth/paths";
import { adminLoginSchema, type AdminLoginInput } from "@/lib/validation/auth.schema";

export function AdminLoginForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  // Keeps the button disabled between a successful login and the page change.
  const [isRedirecting, setIsRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    resetField,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginInput>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { password: "" },
  });

  const isBusy = isSubmitting || isRedirecting;

  async function onSubmit(values: AdminLoginInput) {
    if (isBusy) {
      return;
    }
    setFormError(null);

    const result = await loginAdmin(values);

    if (result.ok) {
      setIsRedirecting(true);
      router.replace(ADMIN_HOME_PATH);
      return;
    }

    const passwordError = result.fieldErrors?.password?.[0];
    if (passwordError) {
      setError("password", { type: "server", message: passwordError }, { shouldFocus: true });
      return;
    }

    setFormError(result.message);
    resetField("password");
    setFocus("password");
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} aria-busy={isBusy} className="space-y-6">
      <FormField id="password" label="Password" error={errors.password?.message}>
        {(control) => (
          <PasswordInput
            {...control}
            {...register("password")}
            autoComplete="current-password"
            autoFocus
            placeholder="Enter the admin password"
          />
        )}
      </FormField>

      {formError && (
        <Alert variant="error" title="Couldn't sign you in">
          {formError}
        </Alert>
      )}

      <Button type="submit" isLoading={isBusy} loadingText="Signing in…" className="w-full">
        Sign in
      </Button>
    </form>
  );
}
