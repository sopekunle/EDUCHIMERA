'use client'

import { AlertTriangle } from 'lucide-react'

export default function TeacherDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6 text-red-400" />
        </div>
        <h2 className="text-slate-200 font-semibold text-lg mb-2">Failed to load dashboard</h2>
        <p className="text-slate-500 text-sm max-w-md mb-4">
          {error.message || 'Something went wrong loading your classes and lessons.'}
        </p>
        <button
          onClick={() => reset()}
          className="btn-primary text-sm"
        >
          Try again
        </button>
      </div>
    </div>
  )
}
