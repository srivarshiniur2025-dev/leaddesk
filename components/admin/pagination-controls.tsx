import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils/cn";
import type { Pagination } from "@/types/lead";

interface PaginationControlsProps {
  pagination: Pagination;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}

const pageButton = cn(
  "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-ops-line bg-ops-surface px-3 py-2 text-sm font-medium text-ops-ink",
  "transition-colors duration-150 hover:bg-ops-alt",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent",
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-ops-surface",
);

export function PaginationControls({ pagination, onPageChange, disabled }: PaginationControlsProps) {
  const { page, limit, total, totalPages, hasPreviousPage, hasNextPage } = pagination;
  const first = total === 0 ? 0 : (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-3 border-t border-ops-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-ops-secondary">
        Showing <span className="font-medium text-ops-ink">{first}</span>–
        <span className="font-medium text-ops-ink">{last}</span> of{" "}
        <span className="font-medium text-ops-ink">{total}</span> {total === 1 ? "lead" : "leads"}
      </p>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className={pageButton}
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || !hasPreviousPage}
        >
          <ChevronLeftIcon className="size-4" />
          Previous
        </button>
        <span className="text-sm text-ops-secondary tabular-nums">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className={pageButton}
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || !hasNextPage}
        >
          Next
          <ChevronRightIcon className="size-4" />
        </button>
      </div>
    </nav>
  );
}
