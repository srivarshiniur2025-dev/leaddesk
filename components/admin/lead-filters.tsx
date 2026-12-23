import { Input, Select } from "@/components/ui/form-controls";
import { MagnifyingGlassIcon, XMarkIcon } from "@/components/ui/icons";
import { MAX_LEAD_SEARCH_LENGTH } from "@/lib/validation/lead-query.schema";
import {
  LEAD_BUDGET_LABELS,
  LEAD_BUDGETS,
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  type LeadBudget,
  type LeadStatus,
} from "@/types/lead";

interface LeadFiltersProps {
  search: string;
  onSearchChange: (search: string) => void;
  budget: LeadBudget | "";
  onBudgetChange: (budget: LeadBudget | "") => void;
  status: LeadStatus | "";
  onStatusChange: (status: LeadStatus | "") => void;
  onClear: () => void;
}

export function LeadFilters({
  search,
  onSearchChange,
  budget,
  onBudgetChange,
  status,
  onStatusChange,
  onClear,
}: LeadFiltersProps) {
  const hasFilters = search !== "" || budget !== "" || status !== "";

  return (
    <div role="search" className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <label htmlFor="lead-search" className="sr-only">
          Search leads by name, email or phone
        </label>
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ops-muted" />
        <Input
          id="lead-search"
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          maxLength={MAX_LEAD_SEARCH_LENGTH}
          placeholder="Search by name, email or phone"
          autoComplete="off"
          className="pl-10"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
        <div className="sm:w-52">
          <label htmlFor="budget-filter" className="sr-only">
            Filter by budget
          </label>
          <Select
            id="budget-filter"
            value={budget}
            onChange={(event) => onBudgetChange(event.target.value as LeadBudget | "")}
          >
            <option value="">All budgets</option>
            {LEAD_BUDGETS.map((value) => (
              <option key={value} value={value}>
                {LEAD_BUDGET_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>

        <div className="sm:w-40">
          <label htmlFor="status-filter" className="sr-only">
            Filter by status
          </label>
          <Select
            id="status-filter"
            value={status}
            onChange={(event) => onStatusChange(event.target.value as LeadStatus | "")}
          >
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((value) => (
              <option key={value} value={value}>
                {LEAD_STATUS_LABELS[value]}
              </option>
            ))}
          </Select>
        </div>

        <button
          type="button"
          onClick={onClear}
          disabled={!hasFilters}
          className="col-span-2 inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-medium text-ops-secondary transition-colors duration-150 hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-focus disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-1"
        >
          <XMarkIcon className="size-4" />
          Clear Filters
        </button>
      </div>
    </div>
  );
}
