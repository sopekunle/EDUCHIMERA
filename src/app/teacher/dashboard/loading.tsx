import { LoadingSpinner } from '@/components/ui/LoadingSpinner'

export default function TeacherDashboardLoading() {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header skeleton */}
      <div className="mb-8">
        <div className="h-8 bg-slate-800 rounded w-64 mb-2 animate-pulse" />
        <div className="h-4 bg-slate-800 rounded w-80 animate-pulse" />
      </div>

      {/* Stats skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card">
            <div className="h-8 bg-slate-800 rounded w-12 mb-2 animate-pulse" />
            <div className="h-3 bg-slate-800 rounded w-16 animate-pulse" />
          </div>
        ))}
      </div>

      {/* Loading spinner */}
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size={28} />
      </div>
    </div>
  )
}
