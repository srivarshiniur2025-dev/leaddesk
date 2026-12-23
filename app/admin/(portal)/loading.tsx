export default function AdminLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="h-9 w-48 rounded-lg bg-ops-alt motion-safe:animate-pulse" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="ops-glass h-24 motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="ops-glass h-64 motion-safe:animate-pulse" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
