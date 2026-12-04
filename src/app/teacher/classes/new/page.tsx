'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { SCHOOL_LEVELS } from '@/lib/validation/schemas'

export default function NewClassPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [level, setLevel] = useState<string>('SS1')
  const [subject, setSubject] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/sign-in'); return }

    const { error: err } = await supabase.from('classes').insert({
      teacher_id: user.id,
      name: name.trim(),
      level,
      subject: subject.trim(),
    })

    if (err) { setError(err.message); setLoading(false); return }
    router.push('/teacher/dashboard')
  }

  return (
    <div className="p-6 max-w-lg mx-auto">
      <Link href="/teacher/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-200 mb-6">
        <ArrowLeft className="w-4 h-4" /> Back
      </Link>

      <h1 className="text-xl font-bold text-slate-100 mb-6">Create New Class</h1>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3 mb-4">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4">
        <div>
          <label className="label" htmlFor="name">Class name</label>
          <input id="name" className="input" placeholder="e.g. SS1 Biology — Set A" value={name}
            onChange={(e) => setName(e.target.value)} required maxLength={100} />
        </div>

        <div>
          <label className="label" htmlFor="level">School level</label>
          <select id="level" className="input" value={level} onChange={(e) => setLevel(e.target.value)}>
            {SCHOOL_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="subject">Subject</label>
          <input id="subject" className="input" placeholder="e.g. Biology" value={subject}
            onChange={(e) => setSubject(e.target.value)} required maxLength={100} />
        </div>

        <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2" disabled={loading}>
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {loading ? 'Creating…' : 'Create Class'}
        </button>
      </form>
    </div>
  )
}
