'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BookOpen, Users, PlusCircle, ChevronRight,
  FlaskConical, Pencil, Trash2, CheckCircle,
  FileText, GraduationCap, Search, ArrowUpDown,
  AlertTriangle,
} from 'lucide-react'

// ---- Types ------------------------------------------------------------------
interface ClassRow {
  id: string
  name: string
  level: string
  subject: string
  created_at: string
  lesson_count: number
}

interface LessonRow {
  id: string
  title: string
  status: string
  is_demo: boolean
  updated_at: string
  class_id: string
}

interface Props {
  teacherName: string
  classes: ClassRow[]
  lessons: LessonRow[]
  totalLessons: number
  publishedCount: number
  draftCount: number
}

// ---- Helpers ----------------------------------------------------------------
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

function StatusBadge({ status }: { status: string }) {
  if (status === 'published')
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-teal-500/20 text-teal-300 border border-teal-500/30">
        <CheckCircle className="w-3 h-3" /> Published
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-700/60 text-slate-400 border border-slate-600">
      <FileText className="w-3 h-3" /> Draft
    </span>
  )
}

// ---- Confirm modal ----------------------------------------------------------
function DeleteModal({
  title,
  onConfirm,
  onCancel,
  busy,
}: {
  title: string
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-[#1a1f35] border border-slate-700 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2 rounded-full bg-red-500/15 shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <div className="font-semibold text-slate-100 text-sm">Delete lesson?</div>
            <div className="text-slate-400 text-xs mt-1">
              <span className="text-slate-200 font-medium">&ldquo;{title}&rdquo;</span> and all its
              questions, assessments, and student attempts will be permanently removed.
              This cannot be undone.
            </div>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-1.5 rounded-lg text-sm text-slate-300 border border-slate-600 hover:bg-slate-700/50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="px-4 py-1.5 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-50 flex items-center gap-1.5"
          >
            {busy ? (
              <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

// ---- Stat card --------------------------------------------------------------
function StatCard({
  value, label, color, icon: Icon, href,
}: {
  value: number; label: string; color: string; icon: React.ElementType; href: string
}) {
  return (
    <Link
      href={href}
      className="relative overflow-hidden rounded-2xl p-5 flex items-center justify-between group transition-all border border-white/5 hover:border-white/10"
      style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.02) 100%)' }}
    >
      <div>
        <div className={`text-3xl font-bold ${color}`}>{value}</div>
        <div className="text-xs text-slate-400 mt-1 font-medium">{label}</div>
      </div>
      <div className={`p-3 rounded-xl bg-white/5 ${color} opacity-80`}>
        <Icon className="w-5 h-5" />
      </div>
      <ChevronRight className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 group-hover:text-slate-400 transition-colors" />
    </Link>
  )
}

// ---- Main component ---------------------------------------------------------
export function TeacherDashboardClient({
  teacherName,
  classes: initialClasses,
  lessons: initialLessons,
  totalLessons,
  publishedCount,
  draftCount,
}: Props) {
  const router = useRouter()

  // Local state so deletes refresh without full navigation
  const [lessons, setLessons] = useState(initialLessons)

  // Counts track the FULL lesson dataset (not just the recent-10 visible list).
  // Seeded from the server's full-dataset counts; decremented on each delete.
  const [totalCount, setTotalCount] = useState(totalLessons)
  const [pubCount, setPubCount] = useState(publishedCount)
  const [draftCountState, setDraftCountState] = useState(draftCount)

  // Class search / sort
  const [classSearch, setClassSearch] = useState('')
  const [classSortAsc, setClassSortAsc] = useState(true)

  const filteredClasses = useMemo(() => {
    const q = classSearch.toLowerCase()
    const filtered = initialClasses.filter(
      c => c.name.toLowerCase().includes(q) || c.subject.toLowerCase().includes(q)
    )
    return [...filtered].sort((a, b) =>
      classSortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
    )
  }, [initialClasses, classSearch, classSortAsc])

  // Lesson delete
  const [pendingDelete, setPendingDelete] = useState<LessonRow | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)

  async function handleDelete() {
    if (!pendingDelete) return
    setDeleteBusy(true)
    setDeleteError('')
    try {
      const res = await fetch(`/api/teacher/lessons/${pendingDelete.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? `HTTP ${res.status}`)
      }
      // Read the deleted lesson's status from the current state snapshot
      // BEFORE any setState call.  Updater functions must stay pure (no
      // side-effect setters inside them) because React may invoke them more
      // than once in development (Strict Mode double-invoke).
      const removedLesson = lessons.find(l => l.id === pendingDelete.id)
      setLessons(prev => prev.filter(l => l.id !== pendingDelete.id))
      if (removedLesson) {
        setTotalCount(c => Math.max(0, c - 1))
        if (removedLesson.status === 'published') setPubCount(c => Math.max(0, c - 1))
        if (removedLesson.status === 'draft')     setDraftCountState(c => Math.max(0, c - 1))
      }
      setPendingDelete(null)
      // Refresh page data (class lesson counts come from server)
      router.refresh()
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setDeleteBusy(false)
    }
  }

  const firstName = teacherName.split(' ')[0] || 'Teacher'

  return (
    <>
      {pendingDelete && (
        <DeleteModal
          title={pendingDelete.title}
          onConfirm={handleDelete}
          onCancel={() => { setPendingDelete(null); setDeleteError('') }}
          busy={deleteBusy}
        />
      )}

      <div className="p-4 sm:p-6 max-w-5xl mx-auto">

        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-100">
            Good day, {firstName} 👋
          </h1>
          <p className="text-slate-400 text-sm mt-1">Manage your classes and lessons from here.</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <StatCard value={initialClasses.length} label="Classes"   color="text-indigo-400"  icon={Users}        href="/teacher/classes/new" />
          <StatCard value={totalCount}              label="Lessons"   color="text-violet-400" icon={BookOpen}      href="/teacher/lessons/new" />
          <StatCard value={pubCount}                label="Published" color="text-teal-400"   icon={CheckCircle}  href="/teacher/dashboard" />
          <StatCard value={draftCountState}         label="Drafts"    color="text-amber-400"  icon={FileText}     href="/teacher/dashboard" />
        </div>

        {/* Quick actions */}
        <div className="flex flex-wrap gap-3 mb-8">
          <Link
            href="/teacher/classes/new"
            className="btn-primary flex items-center gap-2 text-sm"
          >
            <PlusCircle className="w-4 h-4" /> New Class
          </Link>
          <Link
            href="/teacher/lessons/new"
            className="btn-secondary flex items-center gap-2 text-sm"
          >
            <PlusCircle className="w-4 h-4" /> New Lesson
          </Link>
        </div>

        {/* Your Classes */}
        <section className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
              <GraduationCap className="w-4 h-4 text-indigo-400" /> Your Classes
            </h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search classes..."
                  value={classSearch}
                  onChange={e => setClassSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-800/60 border border-slate-700 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 w-40"
                />
              </div>
              <button
                onClick={() => setClassSortAsc(v => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-slate-800/60 border border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-500"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Sort: {classSortAsc ? 'A→Z' : 'Z→A'}
              </button>
            </div>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="card text-center py-8 text-slate-500 text-sm">
              {classSearch ? 'No classes match your search.' : 'No classes yet — create one above.'}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredClasses.map(cls => (
                <div
                  key={cls.id}
                  className="card flex flex-wrap items-center gap-3"
                >
                  {/* Icon */}
                  <div className="p-2.5 rounded-xl bg-indigo-500/15 shrink-0">
                    <Users className="w-4 h-4 text-indigo-400" />
                  </div>

                  {/* Name + meta */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-100 text-sm">{cls.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{cls.level} · {cls.subject}</div>
                    <Link
                      href={`/teacher/classes/${cls.id}/gap`}
                      className="text-xs text-indigo-400 hover:text-indigo-300 mt-0.5 inline-block"
                    >
                      View Learning Gap →
                    </Link>
                  </div>

                  {/* Active badge */}
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-500/15 text-teal-300 border border-teal-500/25">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 inline-block" /> Active
                  </span>

                  {/* Created */}
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
                    <span className="text-slate-600">Created</span>
                    {formatDate(cls.created_at)}
                  </div>

                  {/* Lesson count */}
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                    {cls.lesson_count} Lesson{cls.lesson_count !== 1 ? 's' : ''}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/teacher/classes/${cls.id}/gap`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-700/50 text-slate-400 border border-slate-600 hover:bg-slate-700 transition-colors"
                    >
                      <ChevronRight className="w-3 h-3" /> View Gap
                    </Link>
                  </div>

                  <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Lessons */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-200">
              <BookOpen className="w-4 h-4 text-violet-400" /> Recent Lessons
            </h2>
            <Link
              href="/teacher/lessons"
              className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
            >
              View All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {deleteError && (
            <div className="mb-3 px-3 py-2 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {deleteError}
            </div>
          )}

          {lessons.length === 0 ? (
            <div className="card text-center py-8 text-slate-500 text-sm">
              No lessons yet —{' '}
              <Link href="/teacher/lessons/new" className="text-indigo-400 hover:text-indigo-300">
                create one
              </Link>.
            </div>
          ) : (
            <div className="space-y-2">
              {lessons.map(lesson => (
                <div
                  key={lesson.id}
                  className="card flex flex-wrap items-center gap-3 hover:border-slate-700 transition-colors"
                >
                  {/* Icon */}
                  <div className="p-2 rounded-lg bg-violet-500/10 shrink-0">
                    <BookOpen className="w-3.5 h-3.5 text-violet-400" />
                  </div>

                  {/* Title + demo badge */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-100 text-sm truncate flex items-center gap-2">
                      {lesson.title}
                      {lesson.is_demo && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-400 shrink-0">
                          <FlaskConical className="w-3 h-3" /> Demo
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 hidden sm:block">
                      {formatDate(lesson.updated_at)}
                    </div>
                  </div>

                  {/* Status */}
                  <StatusBadge status={lesson.status} />

                  {/* Date (mobile fallback) */}
                  <div className="text-xs text-slate-500 sm:hidden">
                    {formatDate(lesson.updated_at)}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/teacher/lessons/${lesson.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 hover:bg-indigo-500/25 transition-colors"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </Link>
                    <button
                      onClick={() => { setDeleteError(''); setPendingDelete(lesson) }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>

                  <Link href={`/teacher/lessons/${lesson.id}`}>
                    <ChevronRight className="w-4 h-4 text-slate-600 hover:text-slate-400" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>
    </>
  )
}
