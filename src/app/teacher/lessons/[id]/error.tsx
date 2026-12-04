'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'

export default function LessonError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="p-6 max-w-4xl mx-auto">
      <Link
        href="/teacher/dashboard"
        className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-4"
      >
        ← Back to Dashboard
      </Link>
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6 text-red-400" />
        </div>
        <h2 className="text-slate-200 font-semibold text-lg mb-2">Failed to load lesson</h2>
        <p className="text-slate-500 text-sm max-w-md mb-2">
          {error.message || 'Something went wrong loading this lesson.'}
        </p>
        {error.digest && (
          <p className="text-slate-600 text-xs mb-4 font-mono">digest: {error.digest}</p>
        )}
        <div className="flex gap-3">
          <button onClick={() => reset()} className="btn-primary text-sm">Try again</button>
          <Link href="/teacher/dashboard" className="btn-secondary text-sm">Back to Dashboard</Link>
        </div>
      </div>
    </div>
  )
}
