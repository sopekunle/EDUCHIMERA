import { LoadingSpinner } from '@/components/ui/LoadingSpinner'

export default function ClassGapLoading() {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Back link skeleton */}
      <div className="h-4 bg-slate-800 rounded w-32 mb-4 animate-pulse" />

      {/* Title skeleton */}
      <div className="mb-6">
        <div className="h-8 bg-slate-800 rounded w-56 mb-2 animate-pulse" />
        <div className="h-4 bg-slate-800 rounded w-72 animate-pulse" />
      </div>

      {/* Chart area spinner */}
      <div className="card flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <LoadingSpinner size={28} />
          <p className="text-sm text-slate-500">Loading class gap data…</p>
        </div>
      </div>
    </div>
  )
}
