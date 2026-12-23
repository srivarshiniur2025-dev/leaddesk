export function DistributionBars({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: number }[];
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return (
    <section className="ops-glass p-5">
      <h2 className="ops-h3 text-ops-ink">{title}</h2>
      {total === 0 ? (
        <p className="mt-3 text-sm text-ops-secondary">No leads recorded yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                <span className="text-ops-secondary">{row.label}</span>
                <span className="tabular-nums text-ops-ink">{row.value}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-ops-alt" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-[image:linear-gradient(90deg,#8f43e3,#0bd1f6)]"
                  style={{ width: `${Math.round((row.value / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Label</th>
            <th>Count</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
