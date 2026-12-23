"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col justify-center px-4 py-16">
      <div className="ops-glass p-8">
        <h1 className="ops-h1 text-ops-ink">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-ops-secondary">
          The page could not be loaded. Try again, or return home if the problem continues.
        </p>
        <Button className="mt-6 w-fit" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
