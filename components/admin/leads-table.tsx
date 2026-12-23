import { StatusSelect } from "@/components/admin/status-select";
import { formatDate, formatPhone } from "@/lib/utils/format";
import { LEAD_BUDGET_LABELS, type LeadListItem, type LeadStatus } from "@/types/lead";

interface LeadsTableProps {
  leads: LeadListItem[];
  /** Status being saved for each lead id, shown in place of the stored one until the save finishes. */
  pendingStatuses: Record<string, LeadStatus>;
  onStatusChange: (lead: Pick<LeadListItem, "id" | "name">, status: LeadStatus) => void;
  onView: (leadId: string) => void;
}

const headerCell = "px-4 py-3 text-left text-xs font-medium tracking-wide text-ops-secondary uppercase";

export function LeadsTable({ leads, pendingStatuses, onStatusChange, onView }: LeadsTableProps) {
  // `relative` keeps the absolutely positioned sr-only text inside the scroll
  // area; without it that text widens the whole page on narrow screens.
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-3xl divide-y divide-ops-line text-sm">
        <caption className="sr-only">Leads, newest first</caption>
        <thead className="bg-ops-alt">
          <tr>
            <th scope="col" className={headerCell}>Lead</th>
            <th scope="col" className={headerCell}>Phone</th>
            <th scope="col" className={headerCell}>Company</th>
            <th scope="col" className={headerCell}>Budget</th>
            <th scope="col" className={headerCell}>Status</th>
            <th scope="col" className={headerCell}>Received</th>
            <th scope="col" className={headerCell}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ops-line bg-ops-surface">
          {leads.map((lead) => {
            const pendingStatus = pendingStatuses[lead.id];

            return (
              <tr key={lead.id} className="transition-colors duration-150 hover:bg-ops-alt">
                <td className="max-w-64 px-4 py-3">
                  <p className="truncate font-medium text-ops-ink">{lead.name}</p>
                  <p className="truncate text-ops-secondary">{lead.email}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-ops-ink tabular-nums">
                  {formatPhone(lead.phone)}
                </td>
                <td className="max-w-48 truncate px-4 py-3 text-ops-ink">{lead.company}</td>
                <td className="px-4 py-3 whitespace-nowrap text-ops-ink">
                  {LEAD_BUDGET_LABELS[lead.budget]}
                </td>
                <td className="w-40 px-4 py-2">
                  <StatusSelect
                    value={pendingStatus ?? lead.status}
                    onChange={(status) => onStatusChange(lead, status)}
                    disabled={pendingStatus !== undefined}
                    aria-label={`Status for ${lead.name}`}
                  />
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-ops-secondary">
                  {formatDate(lead.createdAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onView(lead.id)}
                    className="cursor-pointer rounded-md px-2.5 py-1.5 font-medium text-ops-accent transition-colors duration-150 hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-ops-accent"
                  >
                    View<span className="sr-only"> details for {lead.name}</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
