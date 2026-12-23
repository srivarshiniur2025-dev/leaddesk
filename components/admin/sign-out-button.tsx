"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SignOutIcon } from "@/components/ui/icons";
import { logoutAdmin } from "@/lib/api-client/auth";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";

export function SignOutButton({
  className,
  collapsed = false,
}: {
  className?: string;
  collapsed?: boolean;
}) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setIsSigningOut(true);
    setError(null);

    const result = await logoutAdmin();

    if (result.ok) {
      // A full page load discards the client-side router cache, so pressing
      // Back can't show admin pages rendered before sign-out.
      window.location.replace(ADMIN_LOGIN_PATH);
      return;
    }

    setError(result.message);
    setIsSigningOut(false);
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Button
        variant="secondary"
        onClick={handleSignOut}
        isLoading={isSigningOut}
        loadingText="Signing out…"
      >
        <SignOutIcon className="size-4" />
        {collapsed ? <span className="sr-only">Sign out</span> : "Sign out"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-ops-danger">
          {error}
        </p>
      )}
    </div>
  );
}
