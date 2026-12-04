'use client'

import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type { ConceptMastery } from '@/types'

interface Props {
  classId: string
  assessmentId: string
  lessonTitle: string
}

interface ApiResponse {
  mastery: (ConceptMastery & { weak_student_ids?: string[] })[]
  studentProfiles: Record<string, string>
  totalStudents: number
}

export function ClassGapChart({ classId, assessmentId, lessonTitle }: Props) {
  const [data, setData] = useState<ApiResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    fetch(`/api/teacher/class-gap?class_id=${classId}&assessment_id=${assessmentId}`)
      .then(async (r) => {
        if (!r.ok) {
          throw new Error('Failed to load class gap data.')
        }
        return r.json()
      })
      .then((json) => {
        setData(json)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [classId, assessmentId])

  if (loading) return <LoadingSpinner className="py-10" label="Calculating class gaps…" />
  if (error) {
    return (
      <div className="card border-red-500/30 bg-red-500/5">
        <div className="flex flex-col items-center text-center py-8">
          <div className="text-red-400 text-sm font-medium mb-2">Failed to load gap data</div>
          <p className="text-slate-500 text-xs mb-4 max-w-sm">
            {error}
          </p>
          <button
            onClick={() => {
              setLoading(true)
              setError(null)
              fetch(`/api/teacher/class-gap?class_id=${classId}&assessment_id=${assessmentId}`)
                .then(async (r) => {
                  if (!r.ok) {
                    throw new Error('Failed to load class gap data.')
                  }
                  return r.json()
                })
                .then((json) => {
                  setData(json)
                  setLoading(false)
                })
                .catch((err) => {
                  setError(err.message)
                  setLoading(false)
                })
            }}
            className="btn-primary text-sm"
          >
            Try again
          </button>
        </div>
      </div>
    )
  }
  if (!data?.mastery.length) {
    return (
      <div className="text-slate-500 text-sm p-4">
        No gap data available yet. Students must submit the assessment first.
      </div>
    )
  }

  const chartData = data.mastery.map((m) => ({
    name: m.concept.replace(/-/g, ' '),
    mastery: m.mastery_pct,
    correct: m.correct,
    total: m.total,
    sufficient: m.sufficient_data,
    weakStudentIds: m.weak_student_ids ?? [],
  }))

  return (
    <div className="card">
      <h2 className="font-semibold text-slate-100 mb-1">Class-level Learning Gap</h2>
      <p className="text-xs text-slate-500 mb-6">
        Lesson: {lessonTitle} · {data.totalStudents} student
        {data.totalStudents !== 1 ? 's' : ''} attempted · aggregated concept accuracy
      </p>

      {/* Horizontally scrollable on small screens so the Y-axis labels don't crush the bars */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
      <div className="min-w-[480px]">
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis
            type="number"
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={{ fill: '#64748b', fontSize: 11 }}
          />
          <YAxis type="category" dataKey="name" width={180} tick={{ fill: '#94a3b8', fontSize: 11 }} />
          <Tooltip
            contentStyle={{
              background: '#1a2235',
              border: '1px solid #1e293b',
              borderRadius: 8,
              fontSize: 12,
            }}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter={(value: any, _name: any, entry: any) => [
              `${value}% (${entry?.payload?.correct ?? 0}/${entry?.payload?.total ?? 0})`,
              'Class Mastery',
            ]}
          />
          <Bar dataKey="mastery" radius={[0, 4, 4, 0]}>
            {chartData.map((entry, index) => (
              <Cell
                key={index}
                fill={
                  !entry.sufficient
                    ? '#475569'
                    : entry.mastery >= 80
                    ? '#14B8A6'
                    : entry.mastery >= 60
                    ? '#6366F1'
                    : '#ef4444'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      </div>{/* min-w */}
      </div>{/* overflow-x-auto */}

      <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-teal-500 inline-block" /> Strong (≥80%)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-indigo-500 inline-block" /> Adequate (60–79%)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-red-500 inline-block" /> Needs revision (&lt;60%)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-slate-500 inline-block" /> Insufficient data
        </span>
      </div>

      {data.mastery.filter((m) => m.mastery_pct < 60 && m.sufficient_data).length > 0 && (
        <div className="mt-6 bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
          <p className="text-amber-300 text-sm font-medium mb-3">Concepts needing class attention:</p>
          <div className="space-y-3">
            {data.mastery
              .filter((m) => m.mastery_pct < 60 && m.sufficient_data)
              .map((m) => {
                const weakStudents = (m.weak_student_ids ?? [])
                  .map((id) => data.studentProfiles[id] ?? 'Student')
                  .sort()
                return (
                  <div key={m.concept} className="text-xs">
                    <div className="text-amber-200 font-medium">
                      {m.concept.replace(/-/g, ' ')} ({m.mastery_pct}%)
                    </div>
                    {weakStudents.length > 0 && (
                      <div className="text-slate-400 mt-1 ml-3">
                        Students struggling: {weakStudents.join(', ')}
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
        </div>
      )}
    </div>
  )
}
