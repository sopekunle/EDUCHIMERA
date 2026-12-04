'use client'

import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type { ConceptMastery } from '@/types'

interface Props {
  assessmentId: string
  attemptId: string
  isDemo?: boolean
}

export function LearningGapChart({ assessmentId, isDemo }: Props) {
  const [mastery, setMastery] = useState<ConceptMastery[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/learning-gap?assessment_id=${assessmentId}`)
      .then((r) => r.json())
      .then((data) => {
        setMastery(data.mastery ?? [])
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [assessmentId])

  if (loading) return <LoadingSpinner className="py-10" label="Calculating gaps…" />
  if (error) return <div className="text-red-400 text-sm p-4">Error: {error}</div>
  if (!mastery.length) return <div className="text-slate-500 text-sm p-4">No gap data available yet.</div>

  const chartData = mastery.map((m) => ({
    name: m.concept.replace(/-/g, ' '),
    mastery: m.mastery_pct,
    correct: m.correct,
    total: m.total,
    sufficient: m.sufficient_data,
  }))

  return (
    <div className="card">
      <h2 className="font-semibold text-slate-100 mb-1">Learning Gap Analysis</h2>
      {isDemo && (
        <p className="text-xs text-amber-300 mb-2">
          🧪 Sample data — based on seeded demo answers, not a quiz you took.
        </p>
      )}
      <p className="text-xs text-slate-500 mb-6">
        Accuracy per concept from your answers. Concepts below 60% need revision.
      </p>

      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`}
            tick={{ fill: '#64748b', fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={150}
            tick={{ fill: '#94a3b8', fontSize: 11 }} />
          <Tooltip
            contentStyle={{ background: '#1a2235', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter={(value: any, _name: any, entry: any) => [
              `${value}% (${entry?.payload?.correct ?? 0}/${entry?.payload?.total ?? 0})`,
              'Mastery',
            ]}
          />
          <Bar dataKey="mastery" radius={[0, 4, 4, 0]}>
            {chartData.map((entry, index) => (
              <Cell
                key={index}
                fill={
                  !entry.sufficient ? '#475569'
                  : entry.mastery >= 80 ? '#14B8A6'
                  : entry.mastery >= 60 ? '#6366F1'
                  : '#ef4444'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-teal-500 inline-block" /> Strong (≥80%)</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-indigo-500 inline-block" /> Adequate (60–79%)</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-red-500 inline-block" /> Needs revision (&lt;60%)</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-500 inline-block" /> Insufficient data</span>
      </div>

      {mastery.filter((m) => m.mastery_pct < 60 && m.sufficient_data).length > 0 && (
        <div className="mt-4 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
          <p className="text-amber-300 text-xs font-medium mb-1">Concepts to revise:</p>
          <ul className="space-y-0.5">
            {mastery
              .filter((m) => m.mastery_pct < 60 && m.sufficient_data)
              .map((m) => (
                <li key={m.concept} className="text-xs text-amber-200">
                  · {m.concept.replace(/-/g, ' ')} ({m.mastery_pct}%)
                </li>
              ))}
          </ul>
        </div>
      )}
    </div>
  )
}
