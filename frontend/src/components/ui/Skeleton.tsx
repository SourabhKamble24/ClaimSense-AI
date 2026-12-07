export function KpiSkeletonGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="h-3 w-24 rounded bg-slate-200" />
          <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-36 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="flex h-12 animate-pulse items-center justify-between gap-4 rounded-xl bg-slate-50 px-4"
          >
            <div className="h-3 w-28 rounded bg-slate-200" />
            <div className="h-3 w-36 rounded bg-slate-200" />
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="h-5 w-20 rounded-full bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-28 rounded-2xl bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-44 rounded-2xl bg-slate-100" />
        <div className="h-44 rounded-2xl bg-slate-100" />
      </div>
      <div className="h-36 rounded-2xl bg-slate-100" />
    </div>
  );
}
