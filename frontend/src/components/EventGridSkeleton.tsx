export function EventGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading events"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {[0, 1, 2].map((placeholder) => (
        <div
          key={placeholder}
          className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
          aria-hidden="true"
        >
          <div className="h-4 w-20 rounded bg-slate-200" />
          <div className="mt-4 h-5 w-3/4 rounded bg-slate-200" />
          <div className="mt-2 h-4 w-1/2 rounded bg-slate-200" />
          <div className="mt-8 h-6 w-1/3 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}
