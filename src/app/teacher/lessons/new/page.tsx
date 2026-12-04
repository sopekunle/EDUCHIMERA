'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, ArrowLeft, Plus, X } from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { SCHOOL_LEVELS } from '@/lib/validation/schemas'
import type { Class } from '@/types'

export default function NewLessonPage() {
  const router = useRouter()
  const [classes, setClasses] = useState<Class[]>([])
  const [classId, setClassId] = useState('')
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState('SS1')
  const [description, setDescription] = useState('')
  const [objectives, setObjectives] = useState<string[]>([''])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('classes').select('*').eq('teacher_id', user.id).order('created_at')
        .then(({ data }) => {
          if (data) {
            setClasses(data as Class[])
            if (data.length > 0) setClassId(data[0].id)
          }
        })
    })
  }, [])

  function addObjective() { setObjectives([...objectives, '']) }
  function removeObjective(i: number) { setObjectives(objectives.filter((_, idx) => idx !== i)) }
  function updateObjective(i: number, v: string) {
    const updated = [...objectives]; updated[i] = v; setObjectives(updated)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!classId) { setError('Please select a class first.'); return }
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { data, error: err } = await supabase.from('lessons').insert({
      class_id: classId,
      title: title.trim(),
      subject: subject.trim(),
      level,
      description: description.trim(),
      objectives: objectives.filter((o) => o.trim().length > 0),
      status: 'draft',
    }).select('id').single()

    if (err || !data) { setError(err?.message ?? 'Failed to create lesson'); setLoading(false); return }
    router.push(`/teacher/lessons/${data.id}`)
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <Link href="/teacher/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-6">
        <ArrowLeft className="w-4 h-4" /> Back
      </Link>
      <h1 className="text-xl font-bold text-slate-100 mb-6">Create New Lesson</h1>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 mb-4">
          {error}
        </div>
      )}

      {classes.length === 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm rounded-xl px-4 py-3 mb-4">
          You have no classes yet. <Link href="/teacher/classes/new" className="underline">Create a class first.</Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5">
        <div>
          <label className="label" htmlFor="class">Class</label>
          <select id="class" className="input" value={classId} onChange={(e) => setClassId(e.target.value)} required>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.level})</option>
            ))}
          </select>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="title">Lesson title</label>
            <input id="title" className="input" placeholder="e.g. Photosynthesis in Plants"
              value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
          </div>
          <div>
            <label className="label" htmlFor="subject">Subject</label>
            <input id="subject" className="input" placeholder="e.g. Biology"
              value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={100} />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="level">Level</label>
          <select id="level" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
            {SCHOOL_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="desc">Description</label>
          <textarea id="desc" className="input" rows={3} placeholder="Brief overview of the lesson…"
            value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </div>

        <div>
          <label className="label">Learning objectives</label>
          <div className="space-y-2">
            {objectives.map((obj, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className="input" placeholder={`Objective ${i + 1}`}
                  value={obj} onChange={(e) => updateObjective(i, e.target.value)} />
                {objectives.length > 1 && (
                  <button type="button" onClick={() => removeObjective(i)}
                    className="text-slate-500 hover:text-red-400 p-1 shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button type="button" onClick={addObjective}
            className="mt-2 text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
            <Plus className="w-3 h-3" /> Add objective
          </button>
        </div>

        <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2" disabled={loading || !classId}>
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {loading ? 'Creating…' : 'Create Lesson & Continue'}
        </button>
      </form>
    </div>
  )
}
