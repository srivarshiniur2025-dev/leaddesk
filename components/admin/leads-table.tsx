import Link from "next/link";
import { StatusSelect } from "@/components/admin/status-select";
import { adminLeadPath } from "@/lib/auth/paths";
import { formatDate, formatPhone } from "@/lib/utils/format";
import { LEAD_BUDGET_LABELS, type LeadListItem, type LeadStatus } from "@/types/lead";

interface LeadsTableProps {
  leads: LeadListItem[];
  pendingStatuses: Record<string, LeadStatus>;
  detailQuery?: string;
  onStatusChange: (lead: Pick<LeadListItem, "id" | "name">, status: LeadStatus) => void;
}

const headerCell = "px-4 py-3 text-left text-xs font-medium tracking-wide text-ops-secondary uppercase";

export function LeadsTable({ leads, pendingStatuses, detailQuery, onStatusChange }: LeadsTableProps) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-3xl divide-y divide-ops-line text-sm">
        <caption className="sr-only">Leads, newest first</caption>
        <thead className="ops-table-header">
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
        <tbody className="divide-y divide-ops-line">
          {leads.map((lead) => {
            const pendingStatus = pendingStatuses[lead.id];
            const href = detailQuery
              ? `${adminLeadPath(lead.id)}?${detailQuery}`
              : adminLeadPath(lead.id);

            return (
              <tr key={lead.id} className="ops-row-hover transition-colors duration-200">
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
                  <Link
                    href={href}
                    className="inline-flex min-h-11 items-center rounded-md px-2.5 font-medium text-ops-link transition-colors duration-150 hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-ops-focus"
                  >
                    View Details<span className="sr-only"> for {lead.name}</span>
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
